/**
 * Account security endpoints: RFC 6238 TOTP 2FA, password change,
 * recovery code rotation, logout-all, self-service account deletion,
 * and Cloudflare Zero Trust Access admin elevation.
 */
import { isAdminAccessConfigured, isSessionAdminElevated, verifyCloudflareAccessJwt, type AccessEnv } from '../access.ts'
import { generaSalt, generaToken, hashPassword, verificaPassword } from '../auth.ts'
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashSessionToken,
  isEncryptedTotpSecret,
  TotpDecryptError,
  TotpKeyUnavailableError,
} from '../crypto.ts'
import { assignedRoles, hasRole, randomHex, readJsonObject, sha256Hex, type AuthUser, type UserRole } from '../lib/http.ts'
import { buildOtpAuthUri, generateBase32Secret, verifyTotpWebCrypto } from '../totp.ts'
import {
  deleteOrAnonymizeUser,
  FORBIDDEN_USERNAME_CHARS_RE,
  generateRecoveryCode,
  normalizeRecoveryCode,
  SESSION_TTL_MS,
} from './users.ts'

const ELEVATION_NONCE_TTL_MS = 5 * 60 * 1000
const EXCHANGE_CODE_TTL_MS = 2 * 60 * 1000
const ELEVATION_SESSION_TTL_MS = 8 * 60 * 60 * 1000
const USERNAME_RE = /^[a-z0-9_-]{3,30}$/

async function isAdminElevatedBypass(
  db: D1Database,
  utente: AuthUser,
  sessionToken: string | null,
): Promise<boolean> {
  if (!hasRole(utente, 'admin') || !sessionToken) return false
  const elev = await isSessionAdminElevated(db, sessionToken)
  return elev.elevated
}

async function loadPasswordAndProfile(db: D1Database, userId: string) {
  return await db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.ruolo, p.username
       FROM utenti u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ? AND u.id NOT IN (SELECT editor FROM suspended_editors)`,
    )
    .bind(userId)
    .first<{
      id: string
      email: string
      password_hash: string
      ruolo: string
      username: string | null
    }>()
}

async function verifyCurrentPassword(passwordHash: string, password: string): Promise<boolean> {
  if (!password || !passwordHash || passwordHash.startsWith('locked:')) return false
  const [salt, hash] = passwordHash.split(':')
  if (!salt || !hash) return false
  return await verificaPassword(password, hash, salt)
}

export async function verifyActiveTotpIfEnabled(
  db: D1Database,
  userId: string,
  rawCode: unknown,
  totpEncryptionKey?: string,
): Promise<{ ok: true; enabled: boolean; storedSecret: string | null } | { ok: false; response: Response }> {
  const row = await db
    .prepare('SELECT secret, enabled, last_step FROM user_totp WHERE user_id = ? AND enabled = 1')
    .bind(userId)
    .first<{ secret: string; enabled: number; last_step: number | null }>()
  if (!row) return { ok: true, enabled: false, storedSecret: null }
  const code = typeof rawCode === 'string' ? rawCode.trim() : ''
  if (!code) {
    return {
      ok: false,
      response: Response.json(
        { error: 'Inserisci il codice TOTP a 6 cifre', totp_required: true },
        { status: 401 },
      ),
    }
  }
  let secret: string
  try {
    secret = await decryptTotpSecret(row.secret, totpEncryptionKey)
  } catch (err) {
    if (err instanceof TotpKeyUnavailableError || err instanceof TotpDecryptError) {
      return {
        ok: false,
        response: Response.json(
          { error: 'Chiave di cifratura TOTP non disponibile o non valida' },
          { status: 503 },
        ),
      }
    }
    throw err
  }
  const check = await verifyTotpWebCrypto(secret, code, { lastStep: row.last_step })
  // The verification may race a second request or a replacement of the factor.
  // Only the request that consumes this step on the original row can proceed.
  if (check.valid && check.step !== undefined) {
    const storedSecret = totpEncryptionKey?.trim() && !isEncryptedTotpSecret(row.secret)
      ? await encryptTotpSecret(secret, totpEncryptionKey)
      : row.secret
    const consumed = await db.prepare(
      `UPDATE user_totp SET last_step = ?, secret = ?
       WHERE user_id = ? AND enabled = 1 AND secret = ?
         AND (last_step IS NULL OR last_step < ?)
       RETURNING user_id`,
    ).bind(check.step, storedSecret, userId, row.secret, check.step).first()
    if (consumed) return { ok: true, enabled: true, storedSecret }
  }
  return {
    ok: false,
    response: Response.json(
      { error: 'Codice TOTP non valido o già utilizzato', totp_required: true },
      { status: 401 },
    ),
  }
}

export async function handleTotpSetup(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  sessionToken: string | null = null,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const bypass = await isAdminElevatedBypass(db, utente, sessionToken)
  if (!bypass && !(await verifyCurrentPassword(user.password_hash, password))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const existing = await db
    .prepare('SELECT enabled FROM user_totp WHERE user_id = ?')
    .bind(utente.id)
    .first<{ enabled: number }>()
  if (existing?.enabled) {
    return Response.json({ error: 'La 2FA (TOTP) è già attiva su questo account' }, { status: 409 })
  }
  const secret = generateBase32Secret(20)
  const storedSecret = await encryptTotpSecret(secret, totpEncryptionKey)
  const now = new Date().toISOString()
  const pending = await db
    .prepare(
      `INSERT INTO user_totp (user_id, secret, enabled, last_step, created_at, verified_at)
       VALUES (?, ?, 0, NULL, ?, NULL)
       ON CONFLICT(user_id) DO UPDATE SET
         secret = excluded.secret,
         enabled = 0,
         last_step = NULL,
         created_at = excluded.created_at,
         verified_at = NULL
       WHERE user_totp.enabled = 0 RETURNING user_id`,
    )
    .bind(utente.id, storedSecret, now)
    .first()
  if (!pending) return Response.json({ error: 'La 2FA (TOTP) è già attiva' }, { status: 409 })
  const account = user.username || user.email
  return Response.json({
    secret,
    otpauth_uri: buildOtpAuthUri({ accountName: account, secret, issuer: 'Poliglotta' }),
    issuer: 'Poliglotta',
    account,
  })
}

export async function handleTotpVerify(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  const row = await db
    .prepare('SELECT secret, enabled FROM user_totp WHERE user_id = ?')
    .bind(utente.id)
    .first<{ secret: string; enabled: number }>()
  if (!row) {
    return Response.json({ error: 'Nessuna configurazione TOTP avviata' }, { status: 404 })
  }
  if (row.enabled) {
    return Response.json({ error: 'La 2FA (TOTP) è già attiva' }, { status: 409 })
  }
  let secret: string
  try {
    secret = await decryptTotpSecret(row.secret, totpEncryptionKey)
  } catch (err) {
    if (err instanceof TotpKeyUnavailableError || err instanceof TotpDecryptError) {
      return Response.json(
        { error: 'Chiave di cifratura TOTP non disponibile o non valida' },
        { status: 503 },
      )
    }
    throw err
  }
  const check = await verifyTotpWebCrypto(secret, code)
  if (!check.valid || check.step === undefined) {
    return Response.json({ error: 'Codice TOTP non valido' }, { status: 401 })
  }
  const now = new Date().toISOString()
  const storedSecret = totpEncryptionKey?.trim() && !isEncryptedTotpSecret(row.secret)
    ? await encryptTotpSecret(secret, totpEncryptionKey)
    : row.secret
  const activated = await db.prepare(
    `UPDATE user_totp SET enabled = 1, last_step = ?, verified_at = ?, secret = ?
     WHERE user_id = ? AND enabled = 0 AND secret = ? RETURNING user_id`,
  ).bind(check.step, now, storedSecret, utente.id, row.secret).first()
  if (!activated) return Response.json({ error: 'Configurazione TOTP cambiata' }, { status: 409 })
  return Response.json({ enabled: true, verified_at: now })
}

export async function handleTotpDisable(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  sessionToken: string | null = null,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const bypass = await isAdminElevatedBypass(db, utente, sessionToken)
  if (!bypass) {
    if (!(await verifyCurrentPassword(user.password_hash, password))) {
      return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
    }
    const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code ?? body?.code, totpEncryptionKey)
    if (!totpCheck.ok) return totpCheck.response
    const removed = await db.prepare(
      'DELETE FROM user_totp WHERE user_id = ? AND (enabled = 0 OR secret = ?) RETURNING user_id',
    ).bind(utente.id, totpCheck.storedSecret).first()
    if (!removed) return Response.json({ error: 'Configurazione TOTP cambiata o assente' }, { status: 409 })
  } else {
    await db.prepare('DELETE FROM user_totp WHERE user_id = ?').bind(utente.id).run()
  }
  return Response.json({ enabled: false })
}

export async function handleChangePassword(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  currentSessionToken: string | null,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const currentPassword = typeof body?.current_password === 'string' ? body.current_password : ''
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : ''
  if (newPassword.length < 8 || newPassword.length > 128) {
    return Response.json({ error: 'La nuova password deve avere tra 8 e 128 caratteri' }, { status: 400 })
  }
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const bypass = await isAdminElevatedBypass(db, utente, currentSessionToken)
  if (!bypass) {
    if (!(await verifyCurrentPassword(user.password_hash, currentPassword))) {
      return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
    }
    const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code, totpEncryptionKey)
    if (!totpCheck.ok) return totpCheck.response
  }

  const salt = generaSalt()
  const newHash = await hashPassword(newPassword, salt)
  const now = new Date().toISOString()
  await db.batch([
    db.prepare('UPDATE utenti SET password_hash = ? WHERE id = ?').bind(`${salt}:${newHash}`, utente.id),
    currentSessionToken
      ? db
          .prepare('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ? AND token != ?)')
          .bind(utente.id, currentSessionToken)
      : db
          .prepare('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ?)')
          .bind(utente.id),
    db.prepare('UPDATE agent_tokens SET revoked_at = ? WHERE created_by = ? AND revoked_at IS NULL').bind(now, utente.id),
    db.prepare('UPDATE contributor_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(now, utente.id),
    currentSessionToken
      ? db.prepare('DELETE FROM sessioni WHERE user_id = ? AND token != ?').bind(utente.id, currentSessionToken)
      : db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(utente.id),
  ])
  return Response.json({ ok: true })
}

export async function handleChangeUsername(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  sessionToken: string | null = null,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const rawUsername = typeof body?.username === 'string' ? body.username : ''
  if (FORBIDDEN_USERNAME_CHARS_RE.test(rawUsername)) {
    return Response.json(
      { error: 'Username non valido: usare 3-30 caratteri (a-z, 0-9, _, -)' },
      { status: 400 },
    )
  }
  const username = rawUsername.trim().toLowerCase().replace(/^@+/, '')
  if (!USERNAME_RE.test(username)) {
    return Response.json(
      { error: 'Username non valido: usare 3-30 caratteri (a-z, 0-9, _, -)' },
      { status: 400 },
    )
  }
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const bypass = await isAdminElevatedBypass(db, utente, sessionToken)
  if (!bypass) {
    const password = typeof body?.password === 'string' ? body.password : ''
    if (!(await verifyCurrentPassword(user.password_hash, password))) {
      return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
    }
    const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code, totpEncryptionKey)
    if (!totpCheck.ok) return totpCheck.response
  }

  const taken = await db
    .prepare('SELECT user_id FROM user_profiles WHERE LOWER(username) = ? AND user_id != ?')
    .bind(username, utente.id)
    .first<{ user_id: string }>()
  if (taken) {
    return Response.json({ error: 'Username già in uso' }, { status: 409 })
  }

  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO user_profiles (user_id, username, public_profile, updated_at)
       VALUES (?, ?, 0, ?)
       ON CONFLICT(user_id) DO UPDATE SET username = excluded.username, updated_at = excluded.updated_at`,
    )
    .bind(utente.id, username, now)
    .run()

  return Response.json({ ok: true, username })
}

export async function handleRotateRecoveryCode(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  sessionToken: string | null = null,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const bypass = await isAdminElevatedBypass(db, utente, sessionToken)
  if (!bypass) {
    if (!(await verifyCurrentPassword(user.password_hash, password))) {
      return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
    }
    const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code, totpEncryptionKey)
    if (!totpCheck.ok) return totpCheck.response
  }

  const recoveryCode = generateRecoveryCode()
  const recoveryHash = await sha256Hex(normalizeRecoveryCode(recoveryCode))
  const now = new Date().toISOString()

  if (user.username) {
    await db
      .prepare('UPDATE user_profiles SET recovery_hash = ?, updated_at = ? WHERE user_id = ?')
      .bind(recoveryHash, now, utente.id)
      .run()
  } else {
    const fallbackUsername = `user-${utente.id.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20)}`
    await db
      .prepare(
        `INSERT INTO user_profiles (user_id, username, public_profile, website_url, github_url, linkedin_url, bio, recovery_hash, updated_at)
         VALUES (?, ?, 0, NULL, NULL, NULL, NULL, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET recovery_hash = excluded.recovery_hash, updated_at = excluded.updated_at`,
      )
      .bind(utente.id, fallbackUsername, recoveryHash, now)
      .run()
  }

  return Response.json({ recovery_code: recoveryCode })
}

export async function handleLogoutAll(db: D1Database, utente: AuthUser): Promise<Response> {
  const now = new Date().toISOString()
  await db.batch([
    db
      .prepare('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ?)')
      .bind(utente.id),
    db.prepare('UPDATE agent_tokens SET revoked_at = ? WHERE created_by = ? AND revoked_at IS NULL').bind(now, utente.id),
    db.prepare('UPDATE contributor_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(now, utente.id),
    db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(utente.id),
  ])
  return Response.json({ ok: true })
}

export async function handleDeleteMyAccount(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  totpEncryptionKey?: string,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const confirmUsername = typeof body?.confirm_username === 'string' ? body.confirm_username.trim() : ''

  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, password))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code, totpEncryptionKey)
  if (!totpCheck.ok) return totpCheck.response

  const expectedUsername = (user.username || '').toUpperCase()
  const requiredToken = expectedUsername ? `${expectedUsername}-DELETE` : 'DELETE'
  const confirmed = confirmUsername.toUpperCase().replace(/^@+/, '') === requiredToken
  if (!confirmed) {
    return Response.json(
      { error: `Conferma digitando "${requiredToken}"` },
      { status: 400 },
    )
  }

  if (hasRole(utente, 'admin')) {
    const others = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM utenti WHERE ruolo = 'admin' AND id != ? AND id NOT IN (SELECT editor FROM suspended_editors)",
      )
      .bind(utente.id)
      .first<{ n: number }>()
    if (!others || Number(others.n) === 0) {
      return Response.json(
        { error: 'Non puoi eliminare l’unico account amministratore attivo.' },
        { status: 403 },
      )
    }
  }

  const result = await deleteOrAnonymizeUser(db, utente.id, utente.id, 'Account eliminato dall’utente')
  return Response.json({ deleted: true, id: result.deleted, mode: result.mode })
}

export async function handleAdminElevateStart(
  req: Request,
  env: AccessEnv & { DB: D1Database },
  utente: AuthUser,
  sessionToken: string | null,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Solo l’amministratore può avviare la verifica Zero Trust' }, { status: 403 })
  }
  if (!isAdminAccessConfigured(env)) {
    return Response.json({ required: false, elevated: true })
  }
  if (!sessionToken) {
    return Response.json({ error: 'Sessione non valida' }, { status: 401 })
  }
  const nowIso = new Date().toISOString()
  const expiresAt = new Date(Date.now() + ELEVATION_NONCE_TTL_MS).toISOString()
  const nonce = randomHex(32)

  await env.DB.batch([
    env.DB.prepare('DELETE FROM admin_elevations WHERE expires_at <= ?').bind(nowIso),
    env.DB.prepare(
      'INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES (?, ?, ?, ?)',
    ).bind(nonce, sessionToken, utente.id, expiresAt),
  ])

  const elevateUrl = new URL(`/api/auth/admin-elevate?nonce=${encodeURIComponent(nonce)}`, req.url).href
  return Response.json({ required: true, elevate_url: elevateUrl, expires_at: expiresAt })
}

export async function handleAdminElevateComplete(
  req: Request,
  env: AccessEnv & { DB: D1Database },
): Promise<Response> {
  const siteOrigin = (env.SITE_ORIGIN || 'https://poliglotta.org').replace(/\/+$/, '')
  const url = new URL(req.url)

  // Direct Zero Trust admin login & emergency credential recovery (no default password).
  if (url.searchParams.get('mode') === 'login') {
    if (!isAdminAccessConfigured(env)) {
      return Response.json({ error: 'Cloudflare Zero Trust non configurato sul Worker' }, { status: 403 })
    }
    const jwtCheck = await verifyCloudflareAccessJwt(req, env)
    if (!jwtCheck.ok) {
      return Response.json({ error: jwtCheck.reason }, { status: 403 })
    }

    let adminRow = await env.DB.prepare(
      `SELECT id, email, ruolo, trusted
       FROM utenti
       WHERE ruolo = 'admin' AND LOWER(email) = ? AND id NOT IN (SELECT editor FROM suspended_editors)
       LIMIT 1`,
    )
      .bind(jwtCheck.email.toLowerCase())
      .first<{ id: string; email: string; ruolo: string; trusted: number }>()

    if (!adminRow) {
      adminRow = await env.DB.prepare(
        `SELECT id, email, ruolo, trusted
         FROM utenti
         WHERE ruolo = 'admin' AND id NOT IN (SELECT editor FROM suspended_editors)
         ORDER BY created_at ASC
         LIMIT 1`,
      ).first<{ id: string; email: string; ruolo: string; trusted: number }>()
    }

    const nowIso = new Date().toISOString()
    if (!adminRow) {
      const id = 'u-' + crypto.randomUUID()
      const takenAdmin = await env.DB.prepare('SELECT user_id FROM user_profiles WHERE LOWER(username) = ?')
        .bind('admin')
        .first<{ user_id: string }>()
      const username = takenAdmin ? `admin-${id.slice(2, 6)}` : 'admin'
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, 'locked:zt-bootstrap', 'admin', 1, ?)",
        ).bind(id, jwtCheck.email, nowIso),
        env.DB.prepare(
          'INSERT INTO user_profiles (user_id, username, public_profile, updated_at) VALUES (?, ?, 0, ?)',
        ).bind(id, username, nowIso),
      ])
      adminRow = { id, email: jwtCheck.email, ruolo: 'admin', trusted: 1 }
    }

    const placeholderStored = await hashSessionToken(generaToken())
    const sessionExpiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()
    const elevatedUntil = new Date(Date.now() + ELEVATION_SESSION_TTL_MS).toISOString()
    const exchangeCode = randomHex(32)
    const exchangeExpiresAt = new Date(Date.now() + EXCHANGE_CODE_TTL_MS).toISOString()

    await env.DB.batch([
      env.DB.prepare('DELETE FROM admin_elevations WHERE expires_at <= ?').bind(nowIso),
      env.DB.prepare('INSERT INTO sessioni (token, user_id, expires_at) VALUES (?, ?, ?)').bind(
        placeholderStored,
        adminRow.id,
        sessionExpiresAt,
      ),
      env.DB.prepare(
        `INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(session_token) DO UPDATE SET
           verified_email = excluded.verified_email,
           verified_at = excluded.verified_at,
           expires_at = excluded.expires_at`,
      ).bind(placeholderStored, jwtCheck.email, nowIso, elevatedUntil),
      env.DB.prepare(
        'INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES (?, ?, ?, ?)',
      ).bind(exchangeCode, placeholderStored, adminRow.id, exchangeExpiresAt),
    ])

    return new Response(null, {
      status: 302,
      headers: {
        Location: `${siteOrigin}/account/#zt_code=${exchangeCode}`,
        'Cache-Control': 'no-store',
      },
    })
  }

  if (!isAdminAccessConfigured(env)) {
    return new Response(null, { status: 302, headers: { Location: `${siteOrigin}/dashboard/` } })
  }

  const nonce = (url.searchParams.get('nonce') || '').trim()
  if (!/^[a-f0-9]{64}$/.test(nonce)) {
    return Response.json({ error: 'Nonce di elevazione non valido' }, { status: 400 })
  }

  const jwtCheck = await verifyCloudflareAccessJwt(req, env)
  if (!jwtCheck.ok) {
    return Response.json({ error: jwtCheck.reason }, { status: 403 })
  }

  const row = await env.DB.prepare(
    'DELETE FROM admin_elevations WHERE nonce = ? RETURNING session_token, user_id, expires_at',
  )
    .bind(nonce)
    .first<{ session_token: string; user_id: string; expires_at: string }>()

  if (!row || !(Date.parse(row.expires_at) > Date.now())) {
    return Response.json({ error: 'Richiesta di verifica scaduta o già usata' }, { status: 400 })
  }

  const nowIso = new Date().toISOString()
  const elevatedUntil = new Date(Date.now() + ELEVATION_SESSION_TTL_MS).toISOString()
  await env.DB.prepare(
    `INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(session_token) DO UPDATE SET
       verified_email = excluded.verified_email,
       verified_at = excluded.verified_at,
       expires_at = excluded.expires_at`,
  )
    .bind(row.session_token, jwtCheck.email, nowIso, elevatedUntil)
    .run()

  return new Response(null, {
    status: 302,
    headers: { Location: `${siteOrigin}/dashboard/?elevated=1` },
  })
}

export async function handleAdminElevateExchange(
  req: Request,
  env: AccessEnv & { DB: D1Database },
): Promise<Response> {
  const body = await readJsonObject(req)
  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  if (!/^[a-f0-9]{64}$/.test(code)) {
    return Response.json({ error: 'Codice di accesso non valido' }, { status: 400 })
  }

  const row = await env.DB.prepare(
    'DELETE FROM admin_elevations WHERE nonce = ? RETURNING session_token, user_id, expires_at',
  )
    .bind(code)
    .first<{ session_token: string; user_id: string; expires_at: string }>()

  if (!row || !(Date.parse(row.expires_at) > Date.now())) {
    return Response.json({ error: 'Codice di accesso scaduto o già usato' }, { status: 400 })
  }

  const userRow = await env.DB.prepare(
    `SELECT s.expires_at, u.id, u.email, u.ruolo, u.trusted, p.username
     FROM sessioni s
     JOIN utenti u ON u.id = s.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE s.token = ? AND u.id NOT IN (SELECT editor FROM suspended_editors)`,
  )
    .bind(row.session_token)
    .first<{
      expires_at: string
      id: string
      email: string
      ruolo: UserRole
      trusted: number
      username: string | null
    }>()

  if (!userRow || !(Date.parse(userRow.expires_at) > Date.now())) {
    return Response.json({ error: 'Sessione non valida o scaduta' }, { status: 401 })
  }

  const ruoli = await assignedRoles(env.DB, userRow)
  if (!ruoli.includes('admin')) {
    return Response.json({ error: 'Accesso riservato all’amministratore' }, { status: 403 })
  }

  const elev = await env.DB.prepare(
    'SELECT verified_email, verified_at, expires_at FROM admin_elevated_sessions WHERE session_token = ?',
  )
    .bind(row.session_token)
    .first<{ verified_email: string; verified_at: string; expires_at: string }>()

  const rawToken = generaToken()
  const newStored = await hashSessionToken(rawToken)
  const swapBatch = [
    env.DB.prepare('INSERT INTO sessioni (token, user_id, expires_at) VALUES (?, ?, ?)').bind(
      newStored,
      userRow.id,
      userRow.expires_at,
    ),
  ]
  if (elev) {
    swapBatch.push(
      env.DB.prepare(
        `INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at)
         VALUES (?, ?, ?, ?)`,
      ).bind(newStored, elev.verified_email, elev.verified_at, elev.expires_at),
    )
  }
  swapBatch.push(env.DB.prepare('DELETE FROM sessioni WHERE token = ?').bind(row.session_token))
  await env.DB.batch(swapBatch)

  return Response.json(
    {
      token: rawToken,
      expiresAt: userRow.expires_at,
      admin_elevated: true,
      user: {
        id: userRow.id,
        email: userRow.email,
        username: userRow.username ?? null,
        ruolo: userRow.ruolo,
        ruoli,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
