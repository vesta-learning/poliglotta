import { constantTimeEqual, generaSalt, generaToken, hashPassword, verificaPassword } from '../auth.ts'
import type { AccessEnv } from '../access.ts'
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashSessionToken,
  isEncryptedTotpSecret,
  TotpDecryptError,
  TotpKeyUnavailableError,
} from '../crypto.ts'
import { assignedRoles, jsonError } from '../lib/http.ts'
import { verifyTotpWebCrypto } from '../totp.ts'
import { SESSION_TTL_MS, type UserRole } from './users.ts'

export interface Env extends AccessEnv {
  DB: D1Database
  BOOTSTRAP_ADMIN_PASSWORD?: string
  TOTP_ENCRYPTION_KEY?: string
}

export async function handleBootstrap(req: Request, env: Env): Promise<Response> {
  let body: { password?: string }
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonError('JSON non valido', 400)
    }
    body = parsed as { password?: string }
  } catch {
    return jsonError('JSON non valido', 400)
  }
  const { password } = body
  const bootstrapSecret = env.BOOTSTRAP_ADMIN_PASSWORD
  if (!bootstrapSecret) return Response.json({ error: 'Bootstrap disabilitato' }, { status: 403 })

  if (!password || !constantTimeEqual(password, bootstrapSecret)) {
    return jsonError('Password di bootstrap errata', 401)
  }

  // Verifica se esiste già un admin
  const { results } = await env.DB.prepare('SELECT * FROM utenti WHERE ruolo = ?').bind('admin').all()
  if (results && results.length > 0) {
    return jsonError('Bootstrap già eseguito', 400)
  }

  const salt = generaSalt()
  const passwordHash = await hashPassword(password, salt)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  await env.DB.prepare(
    'INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, 'admin@poliglotta.local', `${salt}:${passwordHash}`, 'admin', 1, now)
    .run()

  return Response.json({ success: true, email: 'admin@poliglotta.local' })
}

export async function handleLogin(req: Request, env: Env): Promise<Response> {
  let body: {
    email?: string
    username?: string
    identifier?: string
    password?: string
    totp_code?: string
    totp?: string
  }
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonError('JSON non valido', 400)
    }
    body = parsed as typeof body
  } catch {
    return jsonError('JSON non valido', 400)
  }
  const { email, username, identifier, password, totp_code, totp } = body
  const rawTotp =
    typeof totp_code === 'string' && totp_code.trim()
      ? totp_code.trim()
      : typeof totp === 'string' && totp.trim()
        ? totp.trim()
        : ''
  const rawLogin =
    typeof identifier === 'string' && identifier.trim()
      ? identifier.trim()
      : typeof email === 'string' && email.trim()
        ? email.trim()
        : typeof username === 'string' && username.trim()
          ? username.trim()
          : ''

  if (!rawLogin || !password) {
    return jsonError('Email/username e password richieste', 400)
  }

  const lookup = rawLogin.toLowerCase()
  const user = await env.DB.prepare(
    `SELECT u.id, u.email, u.password_hash, u.ruolo, u.trusted, p.username, a.pixel_art AS avatar_px, l.studying, l.known
     FROM utenti u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN user_avatars a ON a.user_id = u.id
     LEFT JOIN profile_languages l ON l.user_id = u.id
     WHERE u.id IN (
       SELECT id FROM utenti WHERE LOWER(email) = ?
       UNION ALL SELECT user_id FROM user_profiles WHERE LOWER(username) = ?
     )
       AND u.id NOT IN (SELECT editor FROM suspended_editors)`,
  )
    .bind(lookup, lookup)
    .first<{
      id: string
      email: string
      password_hash: string
      ruolo: UserRole
      trusted: number
      username: string | null
      avatar_px: string | null
      studying: string | null
      known: string | null
    }>()

  if (!user) {
    return jsonError('Credenziali non valide', 401)
  }

  // Non-loginable institutional accounts (e.g. universalcefr reference reviewer) are rejected before PBKDF2.
  if (!user.password_hash || user.password_hash.startsWith('locked:')) {
    return jsonError('Credenziali non valide', 401)
  }

  const [salt, hash] = user.password_hash.split(':')
  if (!salt || !hash || !(await verificaPassword(password, hash, salt))) {
    return jsonError('Credenziali non valide', 401)
  }

  const totpRow = await env.DB.prepare(
    'SELECT secret, enabled, last_step FROM user_totp WHERE user_id = ? AND enabled = 1',
  )
    .bind(user.id)
    .first<{ secret: string; enabled: number; last_step: number | null }>()

  if (totpRow) {
    if (!rawTotp) {
      return Response.json(
        { error: 'Inserisci il codice a 6 cifre della tua app di autenticazione', totp_required: true },
        { status: 401 },
      )
    }
    let totpSecret: string
    try {
      totpSecret = await decryptTotpSecret(totpRow.secret, env.TOTP_ENCRYPTION_KEY)
    } catch (err) {
      if (err instanceof TotpKeyUnavailableError || err instanceof TotpDecryptError) {
        return Response.json(
          { error: 'Chiave di cifratura TOTP non disponibile o non valida' },
          { status: 503 },
        )
      }
      throw err
    }
    const verified = await verifyTotpWebCrypto(totpSecret, rawTotp, { lastStep: totpRow.last_step })
    if (!verified.valid || verified.step === undefined) {
      return Response.json(
        { error: 'Codice TOTP non valido o già utilizzato', totp_required: true },
        { status: 401 },
      )
    }
    if (env.TOTP_ENCRYPTION_KEY?.trim() && !isEncryptedTotpSecret(totpRow.secret)) {
      const encrypted = await encryptTotpSecret(totpSecret, env.TOTP_ENCRYPTION_KEY)
      await env.DB.prepare('UPDATE user_totp SET last_step = ?, secret = ? WHERE user_id = ?')
        .bind(verified.step, encrypted, user.id)
        .run()
    } else {
      await env.DB.prepare('UPDATE user_totp SET last_step = ? WHERE user_id = ?')
        .bind(verified.step, user.id)
        .run()
    }
  }

  const token = generaToken()
  const storedToken = await hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()
  const session = await env.DB.prepare(
    'INSERT INTO sessioni (token,user_id,expires_at) SELECT ?,id,? FROM utenti WHERE id=? AND id NOT IN (SELECT editor FROM suspended_editors) RETURNING user_id',
  )
    .bind(storedToken, expiresAt, user.id)
    .first()
  if (!session) return Response.json({ error: 'Account non attivo' }, { status: 403 })

  return Response.json({
    token,
    expiresAt,
    user: {
      id: user.id,
      email: user.email,
      username: user.username ?? null,
      ruolo: user.ruolo,
      ruoli: await assignedRoles(env.DB, user),
      trusted: Boolean(user.trusted),
      totp_enabled: Boolean(totpRow),
      avatar_px: user.avatar_px ?? null,
      ...(user.studying || user.known
        ? { languages: { studying: JSON.parse(user.studying || '[]'), known: JSON.parse(user.known || '[]') } }
        : {}),
    },
  })
}

export async function handleCreaInvito(req: Request, env: Env, utente: any): Promise<Response> {
  if (utente.ruolo !== 'admin') {
    return jsonError('Solo gli admin possono creare inviti', 403)
  }
  const { ruolo = 'editor' } = (await req.json().catch(() => ({}))) as { ruolo?: string }
  if (ruolo !== 'editor') return Response.json({ error: 'Sono ammessi solo inviti editor' }, { status: 400 })
  const code = generaToken().slice(0, 16)
  const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString()

  await env.DB.prepare(
    'INSERT INTO inviti (code, created_by, ruolo, used, expires_at) VALUES (?, ?, ?, 0, ?)',
  )
    .bind(code, utente.id, ruolo, expiresAt)
    .run()

  return Response.json({ code, expiresAt })
}

export async function handleRiscattaInvito(req: Request, env: Env): Promise<Response> {
  const { code, email, password } = (await req.json()) as { code?: string; email?: string; password?: string }
  if (!code || !email || !password) {
    return jsonError('Dati incompleti', 400)
  }

  const invito = await env.DB.prepare('SELECT * FROM inviti WHERE code = ? AND used = 0').bind(code).first<{
    code: string
    ruolo: 'admin' | 'editor'
    expires_at: string
  }>()

  if (!invito || invito.ruolo !== 'editor' || !(Date.parse(invito.expires_at) > Date.now())) {
    return jsonError('Invito non valido o scaduto', 400)
  }

  const salt = generaSalt()
  const passwordHash = await hashPassword(password, salt)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  // Recheck the invitation after hashing and consume it in the same transaction.
  const [created] = await env.DB.batch([
    env.DB.prepare(
      `
      INSERT INTO utenti (id,email,password_hash,ruolo,trusted,created_at)
      SELECT ?,?,?,'editor',0,? FROM inviti
      WHERE code=? AND used=0 AND ruolo='editor' AND expires_at>?
        AND created_by IN (SELECT id FROM utenti WHERE ruolo='admin')
    `,
    ).bind(id, email, `${salt}:${passwordHash}`, now, code, now),
    env.DB.prepare(
      `
      UPDATE inviti SET used=1 WHERE code=? AND used=0 AND EXISTS(SELECT 1 FROM utenti WHERE id=?)
    `,
    ).bind(code, id),
  ])
  if (!created?.meta.changes) return Response.json({ error: 'Invito non disponibile' }, { status: 409 })
  return Response.json({ success: true, email })
}
