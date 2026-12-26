/**
 * Account security endpoints: RFC 6238 TOTP 2FA, password change,
 * recovery code rotation, logout-all, self-service account deletion,
 * and Cloudflare Zero Trust Access admin elevation.
 */
import { isAdminAccessConfigured, verifyCloudflareAccessJwt, type AccessEnv } from '../access.ts'
import { generaSalt, hashPassword, verificaPassword } from '../auth.ts'
import { hasRole, randomHex, readJsonObject, sha256Hex, type AuthUser } from '../lib/http.ts'
import { buildOtpAuthUri, generateBase32Secret, verifyTotpWebCrypto } from '../totp.ts'
import { deleteOrAnonymizeUser, generateRecoveryCode, normalizeRecoveryCode } from './users.ts'

const ELEVATION_NONCE_TTL_MS = 5 * 60 * 1000
const ELEVATION_SESSION_TTL_MS = 8 * 60 * 60 * 1000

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

async function verifyActiveTotpIfEnabled(
  db: D1Database,
  userId: string,
  rawCode: unknown,
): Promise<{ ok: true; enabled: boolean } | { ok: false; response: Response }> {
  const row = await db
    .prepare('SELECT secret, enabled, last_step FROM user_totp WHERE user_id = ? AND enabled = 1')
    .bind(userId)
    .first<{ secret: string; enabled: number; last_step: number | null }>()
  if (!row) return { ok: true, enabled: false }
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
  const check = await verifyTotpWebCrypto(row.secret, code, { lastStep: row.last_step })
  if (!check.valid || check.step === undefined) {
    return {
      ok: false,
      response: Response.json(
        { error: 'Codice TOTP non valido o già utilizzato', totp_required: true },
        { status: 401 },
      ),
    }
  }
  await db.prepare('UPDATE user_totp SET last_step = ? WHERE user_id = ?')
    .bind(check.step, userId)
    .run()
  return { ok: true, enabled: true }
}

export async function handleTotpSetup(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, password))) {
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
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO user_totp (user_id, secret, enabled, last_step, created_at, verified_at)
       VALUES (?, ?, 0, NULL, ?, NULL)
       ON CONFLICT(user_id) DO UPDATE SET
         secret = excluded.secret,
         enabled = 0,
         last_step = NULL,
         created_at = excluded.created_at,
         verified_at = NULL`,
    )
    .bind(utente.id, secret, now)
    .run()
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
  const check = await verifyTotpWebCrypto(row.secret, code)
  if (!check.valid || check.step === undefined) {
    return Response.json({ error: 'Codice TOTP non valido' }, { status: 401 })
  }
  const now = new Date().toISOString()
  await db
    .prepare('UPDATE user_totp SET enabled = 1, last_step = ?, verified_at = ? WHERE user_id = ?')
    .bind(check.step, now, utente.id)
    .run()
  return Response.json({ enabled: true, verified_at: now })
}

export async function handleTotpDisable(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, password))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code ?? body?.code)
  if (!totpCheck.ok) return totpCheck.response
  await db.prepare('DELETE FROM user_totp WHERE user_id = ?').bind(utente.id).run()
  return Response.json({ enabled: false })
}

export async function handleChangePassword(
  req: Request,
  db: D1Database,
  utente: AuthUser,
  currentSessionToken: string | null,
): Promise<Response> {
  const body = await readJsonObject(req)
  const currentPassword = typeof body?.current_password === 'string' ? body.current_password : ''
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : ''
  if (newPassword.length < 8 || newPassword.length > 128) {
    return Response.json({ error: 'La nuova password deve avere tra 8 e 128 caratteri' }, { status: 400 })
  }
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, currentPassword))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code)
  if (!totpCheck.ok) return totpCheck.response

  const salt = generaSalt()
  const newHash = await hashPassword(newPassword, salt)
  const statements = [
    db.prepare('UPDATE utenti SET password_hash = ? WHERE id = ?').bind(`${salt}:${newHash}`, utente.id),
    currentSessionToken
      ? db.prepare('DELETE FROM sessioni WHERE user_id = ? AND token != ?').bind(utente.id, currentSessionToken)
      : db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(utente.id),
  ]
  await db.batch(statements)
  return Response.json({ ok: true })
}

export async function handleRotateRecoveryCode(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, password))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code)
  if (!totpCheck.ok) return totpCheck.response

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
  await db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(utente.id).run()
  return Response.json({ ok: true })
}

export async function handleDeleteMyAccount(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  const password = typeof body?.password === 'string' ? body.password : ''
  const confirmUsername = typeof body?.confirm_username === 'string' ? body.confirm_username.trim() : ''

  const user = await loadPasswordAndProfile(db, utente.id)
  if (!user || !(await verifyCurrentPassword(user.password_hash, password))) {
    return Response.json({ error: 'Password attuale non valida' }, { status: 401 })
  }
  const totpCheck = await verifyActiveTotpIfEnabled(db, utente.id, body?.totp_code)
  if (!totpCheck.ok) return totpCheck.response

  const expectedUsername = (user.username || '').toLowerCase()
  const confirmed =
    confirmUsername.toUpperCase() === 'DELETE' ||
    (expectedUsername && confirmUsername.toLowerCase().replace(/^@+/, '') === expectedUsername)
  if (!confirmed) {
    return Response.json(
      { error: 'Conferma digitando il tuo username o DELETE' },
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
  if (!isAdminAccessConfigured(env)) {
    return new Response(null, { status: 302, headers: { Location: `${siteOrigin}/staff/` } })
  }

  const url = new URL(req.url)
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
    headers: { Location: `${siteOrigin}/staff/?elevated=1` },
  })
}
