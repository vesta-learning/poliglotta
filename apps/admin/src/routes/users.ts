import { PROGRESS_CATALOG_V1, packCloudProgress, unpackCloudProgress } from '@poliglotta/core'
import { isAdminAccessConfigured, isSessionAdminElevated, type AccessEnv } from '../access.ts'
import { generaSalt, generaToken, hashPassword } from '../auth.ts'
import { hashSessionToken } from '../crypto.ts'
import type { Env } from './auth.ts'
import { formatReputation } from './reputation.ts'
import {
  readJsonObject,
  assignedRoles,
  parseRoles,
  hasRole,
  revokeUserApiTokens,
  sha256Hex,
  randomHex,
  TRANSLATOR_TOKEN_ROLES,
  USER_ROLES,
  type AuthUser,
  type UserRole,
} from '../lib/http.ts'
import { countUsers, fetchUserActivityBundle, fetchUsersWithReputation } from '../lib/user-queries.ts'

export { USER_ROLES }
export type { AuthUser, UserRole }

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  let raw = ''
  for (let i = 0; i < 24; i++) {
    raw += RECOVERY_ALPHABET[bytes[i]! % RECOVERY_ALPHABET.length]
  }
  return `PG-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}`
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '')
}

const utf8Encoder = new TextEncoder()
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000
const MAX_PROGRESS_BYTES = 500 * 1024
// Stored byte cap after PGZ1 deflate compression: bounds D1 even at 2,000 accounts (2,000 * 64 KiB ~= 131 MB).
const MAX_STORED_PROGRESS_BYTES = 64 * 1024
const USERNAME_RE = /^[a-z0-9_-]{3,30}$/
export const FORBIDDEN_USERNAME_CHARS_RE = /[\u0000-\u001f\u007f\ufeff\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069]/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}

const PIXEL_ART_RE = /^PX1:[0-9a-f]{6}(?:[0-9a-f]{6}){0,15}:[0-9a-f]{256}$/

function parseOptionalUrl(
  value: unknown,
  field: string,
  opts: { defaultHost?: string } = {},
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined }
  if (value === null) return { ok: true, value: null }
  if (typeof value !== 'string') {
    return { ok: false, error: `${field} deve essere una stringa URL valida` }
  }
  let trimmed = value.trim()
  if (!trimmed) return { ok: true, value: null }
  // Reject protocol-relative URLs (e.g. //evil.example.org/payload)
  if (trimmed.startsWith('//')) {
    return { ok: false, error: `${field} deve essere un URL https:// valido` }
  }
  // Reject explicit non-https schemes (e.g. http:, javascript:, data:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https:\/\//i.test(trimmed)) {
      return { ok: false, error: `${field} deve essere un URL https:// valido` }
    }
  } else if (opts.defaultHost === 'github.com' && /^@?[a-zA-Z0-9-]{1,39}$/.test(trimmed)) {
    trimmed = `https://github.com/${trimmed.replace(/^@+/, '')}`
  } else if (trimmed.includes('.')) {
    trimmed = `https://${trimmed.replace(/^\/+/, '')}`
  }
  if (trimmed.length > 500 || !isValidHttpsUrl(trimmed)) {
    return { ok: false, error: `${field} deve essere un URL https:// valido` }
  }
  return { ok: true, value: trimmed }
}

function buildFallbackUsername(userId: string): string {
  const clean = userId.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20)
  const base = clean.length >= 1 ? `user-${clean}` : `user-${crypto.randomUUID().slice(0, 8)}`
  return base.slice(0, 30)
}

export async function handleRegister(req: Request, env: Env): Promise<Response> {
  const body = await readJsonObject(req)
  if (!body) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  const rawUsername = typeof body.username === 'string' ? body.username : ''
  if (FORBIDDEN_USERNAME_CHARS_RE.test(rawUsername)) {
    return Response.json(
      { error: 'Username non valido: usare 3-30 caratteri (a-z, 0-9, _, -)' },
      { status: 400 },
    )
  }
  const username = rawUsername.trim().toLowerCase()
  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!USERNAME_RE.test(username)) {
    return Response.json(
      { error: 'Username non valido: usare 3-30 caratteri (a-z, 0-9, _, -)' },
      { status: 400 },
    )
  }
  const email = rawEmail || `${username}@users.poliglotta.local`
  if (rawEmail && (rawEmail.length > 254 || !EMAIL_RE.test(rawEmail))) {
    return Response.json({ error: 'Indirizzo email non valido' }, { status: 400 })
  }
  if (password.length < 8) {
    return Response.json({ error: 'La password deve avere almeno 8 caratteri' }, { status: 400 })
  }

  const existingEmail = await env.DB.prepare('SELECT id FROM utenti WHERE LOWER(email) = ?')
    .bind(email)
    .first<{ id: string }>()
  if (existingEmail) {
    return Response.json({ error: rawEmail ? 'Email già registrata' : 'Username già in uso' }, { status: 409 })
  }

  const existingUsername = await env.DB.prepare('SELECT user_id FROM user_profiles WHERE LOWER(username) = ?')
    .bind(username)
    .first<{ user_id: string }>()
  if (existingUsername) {
    return Response.json({ error: 'Username già in uso' }, { status: 409 })
  }

  const salt = generaSalt()
  const passwordHash = await hashPassword(password, salt)
  const recoveryCode = generateRecoveryCode()
  const recoveryHash = await sha256Hex(normalizeRecoveryCode(recoveryCode))
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const token = generaToken()
  const storedToken = await hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()

  try {
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, ?, 0, ?)',
      ).bind(id, email, `${salt}:${passwordHash}`, 'student', now),
      env.DB.prepare(
        'INSERT INTO user_profiles (user_id, username, public_profile, website_url, github_url, linkedin_url, bio, recovery_hash, updated_at) VALUES (?, ?, 0, NULL, NULL, NULL, NULL, ?, ?)',
      ).bind(id, username, recoveryHash, now),
      env.DB.prepare('INSERT INTO sessioni (token, user_id, expires_at) VALUES (?, ?, ?)').bind(
        storedToken,
        id,
        expiresAt,
      ),
    ])
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    if (message.includes('registration_capacity')) {
      return Response.json({ error: 'Registrazioni temporaneamente chiuse. Puoi continuare come ospite.' }, { status: 503 })
    }
    if (/UNIQUE constraint failed: (utenti\.email|user_profiles\.username)/i.test(message)) {
      return Response.json({ error: 'Username o email già registrati' }, { status: 409 })
    }
    throw err
  }

  return Response.json(
    {
      token,
      expiresAt,
      recovery_code: recoveryCode,
      user: { id, username, ...(rawEmail ? { email: rawEmail } : {}), ruolo: 'student' as const },
    },
    { status: 201 },
  )
}

export async function handleRecoverAccount(req: Request, env: Env): Promise<Response> {
  const body = await readJsonObject(req)
  if (!body) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const rawUsername = typeof body.username === 'string' ? body.username : ''
  if (FORBIDDEN_USERNAME_CHARS_RE.test(rawUsername)) {
    return Response.json(
      { error: 'Username non valido: usare 3-30 caratteri (a-z, 0-9, _, -)' },
      { status: 400 },
    )
  }
  const username = rawUsername.trim().toLowerCase()
  const rawCode = typeof body.recovery_code === 'string' ? body.recovery_code : ''
  const newPassword = typeof body.new_password === 'string' ? body.new_password : ''
  if (!USERNAME_RE.test(username) || !rawCode.trim()) {
    return Response.json({ error: 'Username e codice di recupero richiesti' }, { status: 400 })
  }
  if (newPassword.length < 8) {
    return Response.json({ error: 'La nuova password deve avere almeno 8 caratteri' }, { status: 400 })
  }
  const codeHash = await sha256Hex(normalizeRecoveryCode(rawCode))
  const row = await env.DB.prepare(
    `SELECT u.id, u.ruolo, p.username, p.recovery_hash
     FROM user_profiles p
     JOIN utenti u ON u.id = p.user_id
     WHERE LOWER(p.username) = ? AND u.id NOT IN (SELECT editor FROM suspended_editors)`,
  )
    .bind(username)
    .first<{ id: string; ruolo: UserRole; username: string; recovery_hash: string | null }>()

  if (!row || !row.recovery_hash || row.recovery_hash !== codeHash) {
    return Response.json({ error: 'Username o codice di recupero non validi' }, { status: 401 })
  }

  const salt = generaSalt()
  const passwordHash = await hashPassword(newPassword, salt)
  const nextRecoveryCode = generateRecoveryCode()
  const nextRecoveryHash = await sha256Hex(normalizeRecoveryCode(nextRecoveryCode))
  const token = generaToken()
  const storedToken = await hashSessionToken(token)
  const now = new Date().toISOString()
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()

  // Only the winner of the recovery-code swap can mutate credentials in this transaction.
  const guard = ' AND EXISTS (SELECT 1 FROM user_profiles WHERE user_id = ? AND recovery_hash = ?)'
  const guarded = (sql: string, ...args: string[]) => env.DB.prepare(sql + guard).bind(...args, row.id, nextRecoveryHash)
  const [swap] = await env.DB.batch([
    env.DB.prepare('UPDATE user_profiles SET recovery_hash = ?, updated_at = ? WHERE user_id = ? AND recovery_hash = ?')
      .bind(nextRecoveryHash, now, row.id, codeHash),
    guarded('UPDATE utenti SET password_hash = ? WHERE id = ?', salt + ':' + passwordHash, row.id),
    guarded('DELETE FROM user_totp WHERE user_id = ?', row.id),
    guarded('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ?)', row.id),
    guarded('UPDATE agent_tokens SET revoked_at = ? WHERE created_by = ? AND revoked_at IS NULL', now, row.id),
    guarded('UPDATE contributor_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', now, row.id),
    guarded('DELETE FROM sessioni WHERE user_id = ?', row.id),
    guarded('INSERT INTO sessioni (token,user_id,expires_at) SELECT ?,?,? WHERE 1', storedToken, row.id, expiresAt),
  ])
  if (!swap?.meta.changes) return Response.json({error:'Codice non valido'}, {status:401})

  return Response.json({
    token,
    expiresAt,
    recovery_code: nextRecoveryCode,
    user: { id: row.id, username: row.username, ruolo: row.ruolo },
  })
}

export async function handleGetMe(
  db: D1Database,
  utente: AuthUser,
  env: AccessEnv = {},
  sessionToken: string | null = null,
): Promise<Response> {
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.ruolo, u.trusted,
              p.username, p.public_profile, p.website_url, p.github_url, p.linkedin_url, p.bio, p.recovery_hash, l.studying, l.known,
              r.credibility, r.xp, r.votes_aligned, r.votes_misaligned, r.teacher_agreements,
              t.enabled AS totp_enabled,
              a.pixel_art AS avatar_px
       FROM utenti u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_reputation r ON r.user_id = u.id
       LEFT JOIN profile_languages l ON l.user_id = u.id
       LEFT JOIN user_totp t ON t.user_id = u.id
       LEFT JOIN user_avatars a ON a.user_id = u.id
       WHERE u.id = ?`,
    )
    .bind(utente.id)
    .first<{
      id: string
      email: string
      password_hash: string
      ruolo: UserRole
      trusted: number
      username: string | null
      public_profile: number | null
      website_url: string | null
      github_url: string | null
      linkedin_url: string | null
      bio: string | null
      recovery_hash: string | null
      studying: string | null
      known: string | null
      credibility: number | null
      xp: number | null
      votes_aligned: number | null
      votes_misaligned: number | null
      teacher_agreements: number | null
      totp_enabled: number | null
      avatar_px: string | null
    }>()

  if (!row) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }

  const reputation = formatReputation({
    credibility: row.credibility ?? 1.0,
    xp: row.xp ?? 0,
    votes_aligned: row.votes_aligned ?? 0,
    votes_misaligned: row.votes_misaligned ?? 0,
    teacher_agreements: row.teacher_agreements ?? 0,
  })
  const ruoli = await assignedRoles(db, row)
  const isAdmin = ruoli.includes('admin')
  const adminAccessRequired = isAdmin && isAdminAccessConfigured(env)
  const elevation = isAdmin
    ? await isSessionAdminElevated(db, sessionToken)
    : { elevated: false, expiresAt: null }

  return Response.json({
    user: {
      id: row.id,
      email: row.email,
      ruolo: row.ruolo,
      ruoli,
      trusted: Boolean(row.trusted),
      username: row.username ?? null,
      public_profile: Boolean(row.public_profile),
      website_url: row.website_url ?? null,
      github_url: row.github_url ?? null,
      linkedin_url: row.linkedin_url ?? null,
      bio: row.bio ?? null,
      avatar_px: row.avatar_px ?? null,
      ...(row.studying ? { languages: { studying: JSON.parse(row.studying), known: JSON.parse(row.known || "[]") } } : {}),
      reputation,
      security: {
        totp_enabled: Boolean(row.totp_enabled),
        has_password: Boolean(row.password_hash && !row.password_hash.startsWith('locked:')),
        has_recovery_code: Boolean(row.recovery_hash),
        admin_access_required: adminAccessRequired,
        admin_elevated: adminAccessRequired ? elevation.elevated : isAdmin,
        admin_zt_verified: elevation.elevated,
        admin_elevated_until: elevation.expiresAt,
      },
    },
  })
}

export async function handleUpdateProfile(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  if (!body) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  let publicProfileInput: boolean | undefined
  if (body.public_profile !== undefined) {
    if (typeof body.public_profile !== 'boolean') {
      return Response.json({ error: 'public_profile deve essere un booleano' }, { status: 400 })
    }
    publicProfileInput = body.public_profile
  }

  const websiteParsed = parseOptionalUrl(body.website_url, 'website_url')
  if (!websiteParsed.ok) return Response.json({ error: websiteParsed.error }, { status: 400 })

  const githubParsed = parseOptionalUrl(body.github_url, 'github_url', { defaultHost: 'github.com' })
  if (!githubParsed.ok) return Response.json({ error: githubParsed.error }, { status: 400 })

  let avatarPxInput: string | null | undefined
  if (body.avatar_px !== undefined) {
    if (body.avatar_px === null || body.avatar_px === '') {
      avatarPxInput = null
    } else if (typeof body.avatar_px === 'string' && PIXEL_ART_RE.test(body.avatar_px.trim())) {
      avatarPxInput = body.avatar_px.trim()
    } else {
      return Response.json({ error: 'Formato avatar pixel-art non valido' }, { status: 400 })
    }
  }

  const linkedinParsed = parseOptionalUrl(body.linkedin_url, 'linkedin_url')
  if (!linkedinParsed.ok) return Response.json({ error: linkedinParsed.error }, { status: 400 })

  let bioInput: string | null | undefined
  if (body.bio !== undefined) {
    if (body.bio === null) {
      bioInput = null
    } else if (typeof body.bio !== 'string') {
      return Response.json({ error: 'bio deve essere una stringa' }, { status: 400 })
    } else {
      const trimmed = body.bio.trim()
      if (trimmed.length > 240) {
        return Response.json({ error: 'bio non può superare 240 caratteri' }, { status: 400 })
      }
      bioInput = trimmed || null
    }
  }

  const existing = await db
    .prepare(
      'SELECT user_id, username, public_profile, website_url, github_url, linkedin_url, bio, updated_at FROM user_profiles WHERE user_id = ?',
    )
    .bind(utente.id)
    .first<{
      user_id: string
      username: string
      public_profile: number
      website_url: string | null
      github_url: string | null
      linkedin_url: string | null
      bio: string | null
      updated_at: string
    }>()

  let username = existing?.username ?? buildFallbackUsername(utente.id)
  if (!existing) {
    const taken = await db
      .prepare('SELECT user_id FROM user_profiles WHERE LOWER(username) = ?')
      .bind(username)
      .first<{ user_id: string }>()
    if (taken) {
      username = `user-${crypto.randomUUID().slice(0, 12)}`
    }
  }

  const publicProfile = publicProfileInput ?? Boolean(existing?.public_profile)
  const websiteUrl = websiteParsed.value !== undefined ? websiteParsed.value : (existing?.website_url ?? null)
  const githubUrl = githubParsed.value !== undefined ? githubParsed.value : (existing?.github_url ?? null)
  const linkedinUrl =
    linkedinParsed.value !== undefined ? linkedinParsed.value : (existing?.linkedin_url ?? null)
  const bio = bioInput !== undefined ? bioInput : (existing?.bio ?? null)
  const now = new Date().toISOString()

  const profile = db
    .prepare(
      `INSERT INTO user_profiles (user_id, username, public_profile, website_url, github_url, linkedin_url, bio, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         public_profile = excluded.public_profile,
         website_url = excluded.website_url,
         github_url = excluded.github_url,
         linkedin_url = excluded.linkedin_url,
         bio = excluded.bio,
         updated_at = excluded.updated_at`,
    )
    .bind(utente.id, username, publicProfile ? 1 : 0, websiteUrl, githubUrl, linkedinUrl, bio, now)
  const stmts: D1PreparedStatement[] = [profile]
  if (body.languages !== undefined) {
    const langs = body.languages as { studying?: unknown; known?: unknown } | null
    const valid = (codes: unknown): codes is string[] => Array.isArray(codes) && codes.length <= 50 &&
      codes.every(code => typeof code === 'string' && /^[a-z]{2,3}$/.test(code))
    if (!valid(langs?.studying) || !valid(langs?.known))
      return Response.json({ error: 'Usa codici ISO delle lingue' }, { status: 400 })
    stmts.push(db.prepare(
      'INSERT OR REPLACE INTO profile_languages (user_id, studying, known) VALUES (?, ?, ?)',
    ).bind(utente.id, JSON.stringify([...new Set(langs.studying)]), JSON.stringify([...new Set(langs.known)])))
  }
  if (avatarPxInput !== undefined) {
    if (avatarPxInput === null) {
      stmts.push(db.prepare('DELETE FROM user_avatars WHERE user_id = ?').bind(utente.id))
    } else {
      stmts.push(db.prepare(
        `INSERT INTO user_avatars (user_id, pixel_art, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET pixel_art = excluded.pixel_art, updated_at = excluded.updated_at`,
      ).bind(utente.id, avatarPxInput, now))
    }
  }
  if (stmts.length === 1) await profile.run()
  else await db.batch(stmts)


  return Response.json({
    profile: {
      user_id: utente.id,
      username,
      public_profile: publicProfile,
      website_url: websiteUrl,
      github_url: githubUrl,
      linkedin_url: linkedinUrl,
      bio,
      ...(avatarPxInput !== undefined ? { avatar_px: avatarPxInput } : {}),
      updated_at: now,
    },
  })
}

export async function handleGetProgress(db: D1Database, utente: AuthUser): Promise<Response> {
  const row = await db
    .prepare('SELECT payload, updated_at FROM user_progress WHERE user_id = ?')
    .bind(utente.id)
    .first<{ payload: string; updated_at: string }>()

  if (!row) {
    return Response.json({ payload: null, updated_at: null })
  }

  let parsed: unknown = row.payload
  try {
    parsed = await unpackCloudProgress(row.payload, [PROGRESS_CATALOG_V1])
  } catch {
    parsed = row.payload
  }

  return Response.json({ payload: parsed, updated_at: row.updated_at })
}

async function clearProgress(db: D1Database, userId:string) {
  // The next reputation read must replace the study component even within the cache window.
  await db.batch([
    db.prepare('DELETE FROM user_progress WHERE user_id = ?').bind(userId),
    db.prepare("UPDATE user_xp_snapshots SET xp_recomputed_at='1970-01-01T00:00:00Z',completed_json='{}' WHERE user_id=?").bind(userId),
    db.prepare('DELETE FROM league_stats_cache'),
  ])
}

export async function handleDeleteProgress(db: D1Database, utente: AuthUser): Promise<Response> {
  await clearProgress(db,utente.id)
  return Response.json({ ok: true, cleared: true })
}

export async function handleAdminDeleteUserProgress(
  userId: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  const target = await db.prepare('SELECT id FROM utenti WHERE id = ?').bind(userId).first<{ id: string }>()
  if (!target) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  await clearProgress(db,userId)
  return Response.json({ ok: true, id: userId, cleared: true })
}

export async function handleSaveProgress(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  const value = 'payload' in body ? (body as Record<string, unknown>).payload : body
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return Response.json({ error: 'Payload progress non valido' }, { status: 400 })
  }

  if (value === undefined) {
    return Response.json({ error: 'payload richiesto' }, { status: 400 })
  }

  const serialized = JSON.stringify(value)
  if (utf8Encoder.encode(serialized).byteLength > MAX_PROGRESS_BYTES) {
    return Response.json({ error: 'Progress payload supera il limite di 500 KB' }, { status: 413 })
  }

  const stored = await packCloudProgress(value, PROGRESS_CATALOG_V1)
  if (utf8Encoder.encode(stored).byteLength > MAX_STORED_PROGRESS_BYTES) {
    return Response.json({ error: 'Progress compresso supera il limite di 64 KB' }, { status: 413 })
  }

  const expected = body && typeof body === 'object' && 'updated_at' in body
    ? (body as Record<string, unknown>).updated_at
    : null
  if (expected !== null && (typeof expected !== 'string' || !Number.isFinite(Date.parse(expected)) || Date.parse(expected) >= 8.64e15)) {
    return Response.json({ error: 'updated_at non valido' }, { status: 400 })
  }

  // The revision is server-generated and strictly increasing, even within one millisecond.
  const now = new Date(Math.max(Date.now(), expected === null ? 0 : Date.parse(expected) + 1)).toISOString()
  const result = expected === null
    ? await db.prepare(
      'INSERT INTO user_progress (user_id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING',
    ).bind(utente.id, stored, now).run()
    : await db.prepare(
      'UPDATE user_progress SET payload = ?, updated_at = ? WHERE user_id = ? AND updated_at = ?',
    ).bind(stored, now, utente.id, expected).run()
  if (!result.meta.changes) {
    return Response.json({ error: 'Cloud progress changed. Restore before syncing again.' }, { status: 409 })
  }

  return Response.json({ payload: value, updated_at: now })
}

export async function handleLeaderboard(db: D1Database, course: string | null = null): Promise<Response> {
  const match = course === 'de' ? "LIKE 'de-%'" : course === 'en' ? "NOT LIKE 'de-%'" : ''
  const scope = (alias: string) => match ? ' AND ' + alias + '.item_slug ' + match : ''
  const { results } = await db
    .prepare(
      `SELECT
         p.username,
         u.ruolo,
         (
           (SELECT COUNT(*) FROM proposte pr
            WHERE pr.user_id = u.id AND pr.status = 'approved'${scope('pr')}
              AND NOT EXISTS (
                SELECT 1 FROM content_revisions cr
                WHERE cr.proposal_id = pr.id
              ))
           +
           (SELECT COUNT(*) FROM content_revisions cr
            WHERE cr.author_id = u.id AND cr.reverted_at IS NULL${scope('cr')})
         ) AS contributions,
         (SELECT GROUP_CONCAT(DISTINCT CASE WHEN c.item_slug LIKE 'de-%' THEN 'de' ELSE 'en' END)
          FROM (
            SELECT author_id AS owner, item_slug FROM content_revisions WHERE reverted_at IS NULL
            UNION ALL
            SELECT user_id, item_slug FROM proposte pr WHERE status='approved'
              AND NOT EXISTS (SELECT 1 FROM content_revisions cr WHERE cr.proposal_id=pr.id)
          ) c WHERE c.owner=u.id) AS courses,
         p.website_url,
         p.github_url,
         p.linkedin_url,
         p.bio, l.studying, l.known,
         COALESCE(r.credibility, 1.0) AS credibility,
         MAX(0, COALESCE(r.xp, 0) - COALESCE(s.study_xp, 0)) AS xp,
         COALESCE(r.votes_aligned, 0) AS votes_aligned,
         COALESCE(r.votes_misaligned, 0) AS votes_misaligned,
         COALESCE(r.teacher_agreements, 0) AS teacher_agreements
       FROM utenti u
       JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_reputation r ON r.user_id = u.id
       LEFT JOIN profile_languages l ON l.user_id = u.id
       LEFT JOIN user_xp_snapshots s ON s.user_id = u.id
       WHERE p.public_profile = 1 AND u.id NOT IN (SELECT editor FROM suspended_editors) ${match ? 'AND contributions > 0' : ''}
       ORDER BY ${match ? 'contributions' : '(contributions * 50 + MAX(0, COALESCE(r.xp, 0) - COALESCE(s.study_xp, 0)))'} DESC, p.username ASC
       LIMIT 100`,
    )
    .all<{
      username: string
      ruolo: UserRole
      courses: string | null
      contributions: number
      website_url: string | null
      github_url: string | null
      linkedin_url: string | null
      bio: string | null
      studying: string | null
      known: string | null
      credibility: number
      xp: number
      votes_aligned: number
      votes_misaligned: number
      teacher_agreements: number
    }>()

  return Response.json({
    leaderboard: (results ?? []).map((row) => ({
      username: row.username,
      ruolo: row.ruolo,
      contributions: Number(row.contributions),
      courses: row.courses?.split(",").sort() ?? [],
      website_url: row.website_url ?? null,
      github_url: row.github_url ?? null,
      linkedin_url: row.linkedin_url ?? null,
      bio: row.bio ?? null,
      ...(row.studying ? { languages: { studying: JSON.parse(row.studying), known: JSON.parse(row.known || "[]") } } : {}),
      reputation: formatReputation({
        credibility: row.credibility,
        xp: row.xp,
        votes_aligned: row.votes_aligned,
        votes_misaligned: row.votes_misaligned,
        teacher_agreements: row.teacher_agreements,
      }),
    })),
  })
}

export async function handleAdminListUsers(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, new Set(['admin', 'moderator']))) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const url = new URL(req.url)
  const q = url.searchParams.get('q')?.trim().toLowerCase() ?? ''
  const rawPage = Number(url.searchParams.get('page') ?? '1')
  const rawLimit = Number(url.searchParams.get('limit') ?? '20')
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(200, Math.floor(rawLimit)) : 20
  const offset = (page - 1) * limit
  const [results, total] = await Promise.all([
    fetchUsersWithReputation(db, { q, limit, offset }),
    countUsers(db, { q }),
  ])

  const isAdminCaller = hasRole(utente, 'admin')
  return Response.json(
    {
      users: await Promise.all(results.map(async (row) => {
        let languages: { studying: string[]; known: string[] } | null = null
        if (row.studying) {
          try {
            languages = {
              studying: JSON.parse(row.studying),
              known: JSON.parse(row.known || '[]'),
            }
          } catch {
            languages = null
          }
        }
        return {
          id: row.id,
          username: row.username ?? null,
          ...(isAdminCaller ? { email: row.email } : {}),
          ruolo: row.ruolo,
          trusted: Boolean(row.trusted),
          public_profile: Boolean(row.public_profile),
          bio: row.bio ?? null,
          website_url: row.website_url ?? null,
          github_url: row.github_url ?? null,
          linkedin_url: row.linkedin_url ?? null,
          avatar_px: row.avatar_px ?? null,
          languages,
          suspended: Boolean(row.suspended),
          xp: Number(row.xp) || 0,
          level: Number(row.level) || 1,
          created_at: row.created_at,
          ruoli: await assignedRoles(db, row),
        }
      })),
      total,
      page,
      page_size: limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function handleAdminSetUserRole(
  userId: string,
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const body = await readJsonObject(req)
  const ruoli = parseRoles(body?.ruoli ?? body?.ruolo)
  if (!ruoli) {
    return Response.json(
      { error: `Ruolo non valido. Ammessi: ${USER_ROLES.join(', ')}` },
      { status: 400 },
    )
  }

  const ruolo = ruoli.at(-1)!
  const target = await db.prepare('SELECT id, ruolo FROM utenti WHERE id = ?').bind(userId).first<{ id: string; ruolo: string }>()
  if (!target) return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  const targetRoles = await assignedRoles(db, { id: target.id, ruolo: target.ruolo as UserRole })
  if (targetRoles.includes('admin') && !ruoli.includes('admin')) {
    return Response.json({ error: 'Il ruolo admin non può essere rimosso' }, { status: 400 })
  }
  if (!targetRoles.includes('admin') && ruoli.includes('admin')) {
    return Response.json({ error: 'Il ruolo admin è riservato e non può essere assegnato' }, { status: 400 })
  }
  await db.batch([
    db.prepare('UPDATE utenti SET ruolo = ? WHERE id = ?').bind(ruolo, userId),
    db.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(userId),
    ...ruoli.filter(role => role !== ruolo).map(role =>
      db.prepare('INSERT INTO user_roles(user_id, role) VALUES (?, ?)').bind(userId, role)),
  ])
  const stillAdmin = ruoli.includes('admin')
  const stillTranslator = ruoli.some(r => TRANSLATOR_TOKEN_ROLES.has(r))
  if (!stillAdmin || !stillTranslator) {
    await revokeUserApiTokens(db, userId, {
      agent: !stillTranslator,
      contributor: false,
      adminElevation: !stillAdmin,
    })
  }
  return Response.json({ id: userId, ruolo, ruoli })
}

export async function handleAdminGetUserActivity(
  userId: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, new Set(['admin', 'moderator']))) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const bundle = await fetchUserActivityBundle(db, userId)
  if (!bundle) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  const { userRow, content_revisions, teacher_verdicts, editorial_changes } = bundle

  return Response.json(
    {
      user: {
        id: userRow.id,
        username: userRow.username ?? null,
        email: userRow.email,
        ruolo: userRow.ruolo,
        ruoli: await assignedRoles(db, { id: userId, ruolo: userRow.ruolo as UserRole }),
        trusted: Boolean(userRow.trusted),
        suspended: Boolean(userRow.suspended),
        created_at: userRow.created_at,
      },
      content_revisions,
      teacher_verdicts,
      editorial_changes,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function deleteOrAnonymizeUser(
  db: D1Database,
  userId: string,
  actorId: string,
  reason: string,
): Promise<{ deleted: string; mode: 'hard' | 'anonymized' }> {
  await db.batch([
    db.prepare('DELETE FROM admin_elevations WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ?)').bind(userId),
    db.prepare('DELETE FROM user_totp WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_progress WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_reputation WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_elo WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM reputation_events WHERE user_id = ?').bind(userId),
    db.prepare('UPDATE community_contributions SET token_id=NULL WHERE token_id IN (SELECT id FROM contributor_tokens WHERE user_id=?)').bind(userId),
    db.prepare('DELETE FROM user_xp_snapshots WHERE user_id=?').bind(userId),
    db.prepare('DELETE FROM report_authors WHERE user_id=?').bind(userId),
    db.prepare('DELETE FROM neutral_votes WHERE user_id=?').bind(userId),
    db.prepare('DELETE FROM contributor_tokens WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM contribution_votes WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM question_votes WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM profile_languages WHERE user_id = ?').bind(userId),
  ])

  const checks = await Promise.all([
    db.prepare('SELECT 1 AS x FROM content_revisions WHERE author_id = ? OR approved_by = ? OR reverted_by = ? LIMIT 1').bind(userId, userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM proposte WHERE user_id = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM teacher_verdicts WHERE teacher_id = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM editorial_changes WHERE author = ? OR reviewed_by = ? LIMIT 1').bind(userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM community_contributions WHERE user_id = ? OR reviewed_by = ? LIMIT 1').bind(userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM editor_events WHERE actor = ? OR editor = ? LIMIT 1').bind(userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM agent_tokens WHERE created_by = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM inviti WHERE created_by = ? LIMIT 1').bind(userId).first(),
  ])
  const hasHistory = checks.some(Boolean)

  if (hasHistory) {
    const now = new Date().toISOString()
    await db.batch([
      db.prepare('DELETE FROM user_avatars WHERE user_id = ?').bind(userId),
      db.prepare("UPDATE utenti SET email = ?, password_hash = 'locked:deleted', ruolo = 'student', trusted = 0 WHERE id = ?")
        .bind(`deleted-${userId}@deleted.local`, userId),
      db.prepare('INSERT INTO editor_events (actor, editor, action, reason, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(actorId, userId, 'suspend', reason, now),
    ])
    return { deleted: userId, mode: 'anonymized' }
  }

  await db.prepare('DELETE FROM utenti WHERE id = ?').bind(userId).run()
  return { deleted: userId, mode: 'hard' }
}

export async function handleAdminDeleteUser(
  userId: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  if (userId === utente.id) {
    return Response.json({ error: 'Non puoi eliminare il tuo stesso account admin' }, { status: 400 })
  }

  const target = await db
    .prepare('SELECT id, ruolo FROM utenti WHERE id = ?')
    .bind(userId)
    .first<{ id: string; ruolo: UserRole }>()

  if (!target) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  if (target.ruolo === 'admin') {
    return Response.json({ error: 'Non puoi eliminare un altro account admin' }, { status: 403 })
  }

  const result = await deleteOrAnonymizeUser(
    db,
    userId,
    utente.id,
    'Account eliminato e anonimizzato dall’amministratore',
  )
  return Response.json(result)
}

export async function handleCreateContributorTranslatorToken(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, TRANSLATOR_TOKEN_ROLES)) {
    return Response.json(
      { error: 'Serve il ruolo contributor (o superiore) per generare un token traduttore LLM' },
      { status: 403 },
    )
  }

  const body = await readJsonObject(req)
  const rawName = typeof body?.name === 'string' ? body.name.trim() : ''
  const name = (rawName || `contributor-${utente.id.slice(0, 8)}`).slice(0, 60)
  const id = crypto.randomUUID()
  const token = `pg_agent_${randomHex(32)}`
  const tokenHash = await sha256Hex(token)
  const createdAt = new Date().toISOString()
  const scopes = ['translations:read', 'translations:write']

  await db
    .prepare(
      'INSERT INTO agent_tokens (id, name, token_hash, scopes, created_by, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    )
    .bind(id, name, tokenHash, scopes.join(','), utente.id, createdAt)
    .run()

  return Response.json({ id, name, token, scopes, created_at: createdAt }, { status: 201 })
}
