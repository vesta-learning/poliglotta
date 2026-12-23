import { generaSalt, generaToken, hashPassword } from '../auth.ts'
import type { Env } from './auth.ts'
import { formatReputation } from './reputation.ts'
import { sha256Hex } from './agent.ts'

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateRecoveryCode(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let raw = ''
  for (let i = 0; i < 16; i++) {
    raw += RECOVERY_ALPHABET[bytes[i]! % RECOVERY_ALPHABET.length]
  }
  return `PG-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '')
}

export const USER_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000
const MAX_PROGRESS_BYTES = 500 * 1024
const USERNAME_RE = /^[a-z0-9_-]{3,30}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ROLE_SET = new Set<string>(USER_ROLES)

export interface AuthUser {
  id: string
  email: string
  ruolo: UserRole
  trusted: boolean
}

function isValidHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}

function parseOptionalUrl(
  value: unknown,
  field: string,
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined }
  if (value === null) return { ok: true, value: null }
  if (typeof value !== 'string') {
    return { ok: false, error: `${field} deve essere una stringa URL https:// valida` }
  }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, value: null }
  if (trimmed.length > 500 || !isValidHttpsUrl(trimmed)) {
    return { ok: false, error: `${field} deve essere un URL https:// valido` }
  }
  return { ok: true, value: trimmed }
}

async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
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

  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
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
        token,
        id,
        expiresAt,
      ),
    ])
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    if (message.includes('UNIQUE') || message.includes('constraint')) {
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
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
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
  const now = new Date().toISOString()
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()

  await env.DB.batch([
    env.DB.prepare('UPDATE utenti SET password_hash = ? WHERE id = ?').bind(`${salt}:${passwordHash}`, row.id),
    env.DB.prepare('UPDATE user_profiles SET recovery_hash = ?, updated_at = ? WHERE user_id = ?').bind(
      nextRecoveryHash,
      now,
      row.id,
    ),
    env.DB.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(row.id),
    env.DB.prepare('INSERT INTO sessioni (token, user_id, expires_at) VALUES (?, ?, ?)').bind(
      token,
      row.id,
      expiresAt,
    ),
  ])

  return Response.json({
    token,
    expiresAt,
    recovery_code: nextRecoveryCode,
    user: { id: row.id, username: row.username, ruolo: row.ruolo },
  })
}

export async function handleGetMe(db: D1Database, utente: AuthUser): Promise<Response> {
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.ruolo, u.trusted,
              p.username, p.public_profile, p.website_url, p.github_url, p.linkedin_url, p.bio, l.studying, l.known,
              r.credibility, r.xp, r.votes_aligned, r.votes_misaligned, r.teacher_agreements
       FROM utenti u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_reputation r ON r.user_id = u.id
       LEFT JOIN profile_languages l ON l.user_id = u.id
       WHERE u.id = ?`,
    )
    .bind(utente.id)
    .first<{
      id: string
      email: string
      ruolo: UserRole
      trusted: number
      username: string | null
      public_profile: number | null
      website_url: string | null
      github_url: string | null
      linkedin_url: string | null
      bio: string | null
      studying: string | null
      known: string | null
      credibility: number | null
      xp: number | null
      votes_aligned: number | null
      votes_misaligned: number | null
      teacher_agreements: number | null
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

  return Response.json({
    user: {
      id: row.id,
      email: row.email,
      ruolo: row.ruolo,
      trusted: Boolean(row.trusted),
      username: row.username ?? null,
      public_profile: Boolean(row.public_profile),
      website_url: row.website_url ?? null,
      github_url: row.github_url ?? null,
      linkedin_url: row.linkedin_url ?? null,
      bio: row.bio ?? null,
      ...(row.studying ? { languages: { studying: JSON.parse(row.studying), known: JSON.parse(row.known || "[]") } } : {}),
      reputation,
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

  const githubParsed = parseOptionalUrl(body.github_url, 'github_url')
  if (!githubParsed.ok) return Response.json({ error: githubParsed.error }, { status: 400 })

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
  if (body.languages !== undefined) {
    const langs = body.languages as { studying?: unknown; known?: unknown } | null
    const valid = (codes: unknown): codes is string[] => Array.isArray(codes) && codes.length <= 50 &&
      codes.every(code => typeof code === 'string' && /^[a-z]{2,3}$/.test(code))
    if (!valid(langs?.studying) || !valid(langs?.known))
      return Response.json({ error: 'Usa codici ISO delle lingue' }, { status: 400 })
    await db.batch([profile, db.prepare(
      'INSERT OR REPLACE INTO profile_languages (user_id, studying, known) VALUES (?, ?, ?)',
    ).bind(utente.id, JSON.stringify([...new Set(langs.studying)]), JSON.stringify([...new Set(langs.known)]))])
  } else await profile.run()


  return Response.json({
    profile: {
      user_id: utente.id,
      username,
      public_profile: publicProfile,
      website_url: websiteUrl,
      github_url: githubUrl,
      linkedin_url: linkedinUrl,
      bio,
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
    parsed = JSON.parse(row.payload)
  } catch {
    parsed = row.payload
  }

  return Response.json({ payload: parsed, updated_at: row.updated_at })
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

  const value =
    body && typeof body === 'object' && !Array.isArray(body) && 'payload' in body
      ? (body as Record<string, unknown>).payload
      : body

  if (value === undefined) {
    return Response.json({ error: 'payload richiesto' }, { status: 400 })
  }

  const serialized = JSON.stringify(value)
  if (new TextEncoder().encode(serialized).byteLength > MAX_PROGRESS_BYTES) {
    return Response.json({ error: 'Progress payload supera il limite di 500 KB' }, { status: 413 })
  }

  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO user_progress (user_id, payload, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         payload = excluded.payload,
         updated_at = excluded.updated_at`,
    )
    .bind(utente.id, serialized, now)
    .run()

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
         COALESCE(r.xp, 0) AS xp,
         COALESCE(r.votes_aligned, 0) AS votes_aligned,
         COALESCE(r.votes_misaligned, 0) AS votes_misaligned,
         COALESCE(r.teacher_agreements, 0) AS teacher_agreements
       FROM utenti u
       JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_reputation r ON r.user_id = u.id
       LEFT JOIN profile_languages l ON l.user_id = u.id
       WHERE p.public_profile = 1 ${match ? 'AND contributions > 0' : ''}
       ORDER BY ${match ? 'contributions' : '(contributions * 50 + COALESCE(r.xp, 0))'} DESC, p.username ASC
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
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const url = new URL(req.url)
  const q = url.searchParams.get('q')?.trim().toLowerCase() ?? ''

  const selectCols =
    `SELECT u.id, p.username, u.email, u.ruolo, u.trusted, p.public_profile, u.created_at, ` +
    `COALESCE(r.xp, 0) AS xp, COALESCE(r.level, 1) AS level, ` +
    `CASE WHEN s.editor IS NOT NULL THEN 1 ELSE 0 END AS suspended ` +
    `FROM utenti u ` +
    `LEFT JOIN user_profiles p ON p.user_id = u.id ` +
    `LEFT JOIN user_reputation r ON r.user_id = u.id ` +
    `LEFT JOIN suspended_editors s ON s.editor = u.id `

  const stmt = q
    ? db
        .prepare(
          `${selectCols} WHERE LOWER(COALESCE(p.username, '')) LIKE ? OR LOWER(u.email) LIKE ? ORDER BY u.created_at DESC LIMIT 200`,
        )
        .bind(`%${q}%`, `%${q}%`)
    : db.prepare(`${selectCols} ORDER BY u.created_at DESC LIMIT 200`)

  const { results } = await stmt.all<{
    id: string
    username: string | null
    email: string
    ruolo: UserRole
    trusted: number
    public_profile: number | null
    created_at: string
    xp: number
    level: number
    suspended: number
  }>()

  return Response.json(
    {
      users: (results ?? []).map((row) => ({
        id: row.id,
        username: row.username ?? null,
        email: row.email,
        ruolo: row.ruolo,
        trusted: Boolean(row.trusted),
        public_profile: Boolean(row.public_profile),
        suspended: Boolean(row.suspended),
        xp: Number(row.xp) || 0,
        level: Number(row.level) || 1,
        created_at: row.created_at,
      })),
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
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const body = await readJsonObject(req)
  const ruolo = typeof body?.ruolo === 'string' ? body.ruolo.trim() : ''
  if (!ROLE_SET.has(ruolo)) {
    return Response.json(
      { error: `Ruolo non valido. Ammessi: ${USER_ROLES.join(', ')}` },
      { status: 400 },
    )
  }

  const result = await db
    .prepare('UPDATE utenti SET ruolo = ? WHERE id = ?')
    .bind(ruolo, userId)
    .run()

  if (!result.meta?.changes) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }

  return Response.json({ id: userId, ruolo })
}

export async function handleAdminGetUserActivity(
  userId: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }

  const userRow = await db
    .prepare(
      `SELECT u.id, p.username, u.email, u.ruolo, u.trusted, u.created_at,
              CASE WHEN s.editor IS NOT NULL THEN 1 ELSE 0 END AS suspended
       FROM utenti u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN suspended_editors s ON s.editor = u.id
       WHERE u.id = ?`,
    )
    .bind(userId)
    .first<Record<string, unknown>>()

  if (!userRow) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }

  const [revisions, verdicts, editorialChanges] = await Promise.all([
    db
      .prepare(
        'SELECT id, item_slug, tipo, author_id, approved_by, proposal_id, prev_payload, next_payload, created_at, reverted_at, reverted_by, revert_reason FROM content_revisions WHERE author_id = ? ORDER BY created_at DESC LIMIT 100',
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        'SELECT id, record_id, teacher_id, verdict, edited_payload, note, created_at FROM teacher_verdicts WHERE teacher_id = ? ORDER BY created_at DESC LIMIT 100',
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        'SELECT id, author, record_id, revision, source_locale, content, reason, status, reviewed_by, created_at FROM editorial_changes WHERE author = ? ORDER BY created_at DESC LIMIT 100',
      )
      .bind(userId)
      .all(),
  ])

  return Response.json(
    {
      user: {
        id: userRow.id,
        username: userRow.username ?? null,
        email: userRow.email,
        ruolo: userRow.ruolo,
        trusted: Boolean(userRow.trusted),
        suspended: Boolean(userRow.suspended),
        created_at: userRow.created_at,
      },
      content_revisions: revisions.results ?? [],
      teacher_verdicts: verdicts.results ?? [],
      editorial_changes: editorialChanges.results ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function handleAdminDeleteUser(
  userId: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (utente.ruolo !== 'admin') {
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

  await db.batch([
    db.prepare('DELETE FROM sessioni WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_progress WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM user_reputation WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM question_votes WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM profile_languages WHERE user_id = ?').bind(userId),
  ])

  const checks = await Promise.all([
    db.prepare('SELECT 1 AS x FROM content_revisions WHERE author_id = ? OR approved_by = ? OR reverted_by = ? LIMIT 1').bind(userId, userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM proposte WHERE user_id = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM teacher_verdicts WHERE teacher_id = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM editorial_changes WHERE author = ? OR reviewed_by = ? LIMIT 1').bind(userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM editor_events WHERE actor = ? OR editor = ? LIMIT 1').bind(userId, userId).first(),
    db.prepare('SELECT 1 AS x FROM agent_tokens WHERE created_by = ? LIMIT 1').bind(userId).first(),
    db.prepare('SELECT 1 AS x FROM inviti WHERE created_by = ? LIMIT 1').bind(userId).first(),
  ])
  const hasHistory = checks.some(Boolean)

  if (hasHistory) {
    const now = new Date().toISOString()
    await db
      .prepare("UPDATE utenti SET email = ?, password_hash = 'deleted', ruolo = 'student', trusted = 0 WHERE id = ?")
      .bind(`deleted-${userId}@deleted.local`, userId)
      .run()
    await db
      .prepare('INSERT INTO editor_events (actor, editor, action, reason, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(utente.id, userId, 'suspend', 'Account eliminato e anonimizzato dall’amministratore', now)
      .run()
    return Response.json({ deleted: userId, mode: 'anonymized' })
  }

  await db.prepare('DELETE FROM utenti WHERE id = ?').bind(userId).run()
  return Response.json({ deleted: userId, mode: 'hard' })
}

const TRANSLATOR_TOKEN_ROLES = new Set<string>(['contributor', 'teacher', 'moderator', 'editor', 'admin'])

export async function handleCreateContributorTranslatorToken(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!TRANSLATOR_TOKEN_ROLES.has(utente.ruolo)) {
    return Response.json(
      { error: 'Serve il ruolo contributor (o superiore) per generare un token traduttore LLM' },
      { status: 403 },
    )
  }

  const body = await readJsonObject(req)
  const rawName = typeof body?.name === 'string' ? body.name.trim() : ''
  const name = (rawName || `contributor-${utente.id.slice(0, 8)}`).slice(0, 60)
  const id = crypto.randomUUID()
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  const rawHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  const token = `pg_agent_${rawHex}`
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
