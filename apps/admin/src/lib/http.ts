// Shared role constants, locale list, JSON parsing, error helpers, and Web Crypto utilities for apps/admin.

export const USER_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const REVIEWER_ROLES = new Set<string>(['teacher', 'editor', 'admin'])
export const AUTHORITATIVE_VERDICT_ROLES = new Set<string>(['teacher', 'admin'])
export const STAFF_ROLES = new Set<string>(['teacher', 'moderator', 'editor', 'admin'])
export const TRANSLATOR_TOKEN_ROLES = new Set<string>(['contributor', 'teacher', 'editor', 'admin'])

export const SUPPORTED_LOCALES = [
  'ar', 'de', 'en', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh',
] as const

export interface AuthUser {
  id: string
  email: string
  ruolo: UserRole
  ruoli?: UserRole[]
  trusted: boolean
}

export function jsonError(error: string, status = 400): Response {
  return Response.json({ error }, { status })
}

export function forbidden(error = 'Permessi insufficienti'): Response {
  return jsonError(error, 403)
}

export async function readJsonObject(req: Request, maxBytes = 200_000): Promise<Record<string, unknown> | null> {
  try {
    const raw = await req.text()
    if (!raw || raw.length > maxBytes) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

export async function readJsonValue(req: Request, maxBytes = 500_000): Promise<unknown> {
  const raw = await req.text()
  if (!raw || raw.length > maxBytes) return undefined
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return toHex(new Uint8Array(digest))
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

export function hasRole(user: AuthUser, roles: ReadonlySet<string> | string): boolean {
  const allowed = typeof roles === 'string' ? new Set([roles]) : roles
  return (user.ruoli ?? [user.ruolo]).some(role => allowed.has(role))
}

export function parseRoles(value: unknown): UserRole[] | null {
  const roles = Array.isArray(value) ? value : [value]
  if (!roles.length || roles.some(role => !USER_ROLES.includes(role as UserRole))) return null
  return USER_ROLES.filter(role => roles.includes(role))
}

export async function assignedRoles(db: D1Database, user: Pick<AuthUser, 'id' | 'ruolo'>): Promise<UserRole[]> {
  const rows = await db.prepare('SELECT role FROM user_roles WHERE user_id = ?').bind(user.id).all<{ role: UserRole }>()
  return parseRoles([user.ruolo, ...(rows.results ?? []).map(row => row.role)]) ?? [user.ruolo]
}

const ROLE_WEIGHTS: Record<UserRole, number> = { student: 1, contributor: 1.5, moderator: 1.5, teacher: 3, editor: 2, admin: 3 }
export function roleVoteWeight(user: AuthUser): number {
  return Math.max(...(user.ruoli ?? [user.ruolo]).map(role => ROLE_WEIGHTS[role]))
}

export async function revokeUserApiTokens(
  db: D1Database,
  userId: string,
  opts: { agent?: boolean; contributor?: boolean; adminElevation?: boolean } = {},
): Promise<void> {
  const { agent = true, contributor = true, adminElevation = true } = opts
  const now = new Date().toISOString()
  const stmts: D1PreparedStatement[] = []
  if (adminElevation) {
    stmts.push(
      db
        .prepare('DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT token FROM sessioni WHERE user_id = ?)')
        .bind(userId),
    )
  }
  if (agent) {
    stmts.push(
      db.prepare('UPDATE agent_tokens SET revoked_at = ? WHERE created_by = ? AND revoked_at IS NULL').bind(now, userId),
    )
  }
  if (contributor) {
    stmts.push(
      db.prepare('UPDATE contributor_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(now, userId),
    )
  }
  if (stmts.length) await db.batch(stmts)
}
