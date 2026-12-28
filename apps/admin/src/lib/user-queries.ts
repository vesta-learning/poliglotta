// Shared D1 queries for user listings and activity inspection (used by admin and moderation-agent routes).
import type { UserRole } from './http.ts'

export interface UserSummaryRow {
  id: string
  username: string | null
  email: string
  ruolo: UserRole
  trusted: number
  public_profile: number | null
  bio: string | null
  website_url: string | null
  github_url: string | null
  linkedin_url: string | null
  avatar_px: string | null
  studying: string | null
  known: string | null
  created_at: string
  credibility: number
  xp: number
  level: number
  votes_aligned: number
  votes_misaligned: number
  teacher_agreements: number
  suspended: number
}

function buildUsersFilter(opts: { q?: string; role?: string }): { where: string; params: (string | number)[] } {
  const q = (opts.q ?? '').trim().toLowerCase()
  const role = (opts.role ?? '').trim()
  const clauses: string[] = []
  const params: (string | number)[] = []

  if (q) {
    const like = `%${q}%`
    clauses.push("(LOWER(COALESCE(p.username, '')) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.id) LIKE ?)")
    params.push(like, like, like)
  }
  if (role) {
    clauses.push('(u.ruolo = ? OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = ?))')
    params.push(role, role)
  }
  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  }
}

export async function countUsers(
  db: D1Database,
  opts: { q?: string; role?: string } = {},
): Promise<number> {
  const { where, params } = buildUsersFilter(opts)
  const query =
    'SELECT COUNT(*) AS n ' +
    'FROM utenti u ' +
    'LEFT JOIN user_profiles p ON p.user_id = u.id ' +
    where
  const row = await db.prepare(query).bind(...params).first<{ n: number }>()
  return Number(row?.n) || 0
}

export async function fetchUsersWithReputation(
  db: D1Database,
  opts: { q?: string; role?: string; limit?: number; offset?: number } = {},
): Promise<UserSummaryRow[]> {
  const limit = Math.max(1, Math.min(200, Math.floor(opts.limit ?? 200)))
  const offset = Math.max(0, Math.floor(opts.offset ?? 0))
  const { where, params } = buildUsersFilter(opts)
  const query =
    'SELECT u.id, p.username, u.email, u.ruolo, u.trusted, p.public_profile, ' +
    'p.bio, p.website_url, p.github_url, p.linkedin_url, ' +
    'a.pixel_art AS avatar_px, l.studying, l.known, u.created_at, ' +
    'COALESCE(r.credibility, 1.0) AS credibility, COALESCE(r.xp, 0) AS xp, COALESCE(r.level, 1) AS level, ' +
    'COALESCE(r.votes_aligned, 0) AS votes_aligned, COALESCE(r.votes_misaligned, 0) AS votes_misaligned, ' +
    'COALESCE(r.teacher_agreements, 0) AS teacher_agreements, ' +
    'CASE WHEN s.editor IS NOT NULL THEN 1 ELSE 0 END AS suspended ' +
    'FROM utenti u ' +
    'LEFT JOIN user_profiles p ON p.user_id = u.id ' +
    'LEFT JOIN user_avatars a ON a.user_id = u.id ' +
    'LEFT JOIN profile_languages l ON l.user_id = u.id ' +
    'LEFT JOIN user_reputation r ON r.user_id = u.id ' +
    'LEFT JOIN suspended_editors s ON s.editor = u.id ' +
    `${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`
  const stmt = db.prepare(query).bind(...params, limit, offset)
  const { results } = await stmt.all<UserSummaryRow>()
  return results ?? []
}

export async function fetchUserActivityBundle(db: D1Database, userId: string) {
  const userRow = await db
    .prepare(
      'SELECT u.id, p.username, u.email, u.ruolo, u.trusted, u.created_at, ' +
        'CASE WHEN s.editor IS NOT NULL THEN 1 ELSE 0 END AS suspended ' +
        'FROM utenti u ' +
        'LEFT JOIN user_profiles p ON p.user_id = u.id ' +
        'LEFT JOIN suspended_editors s ON s.editor = u.id ' +
        'WHERE u.id = ?',
    )
    .bind(userId)
    .first<Record<string, unknown>>()

  if (!userRow) return null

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

  return {
    userRow,
    content_revisions: revisions.results ?? [],
    teacher_verdicts: verdicts.results ?? [],
    editorial_changes: editorialChanges.results ?? [],
  }
}
