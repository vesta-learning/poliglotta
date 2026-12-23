// Shared role constants, locale list, JSON parsing, error helpers, and Web Crypto utilities for apps/admin.

export const USER_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const REVIEWER_ROLES = new Set<string>(['teacher', 'moderator', 'admin'])
export const STAFF_ROLES = new Set<string>(['teacher', 'moderator', 'editor', 'admin'])
export const TRANSLATOR_TOKEN_ROLES = new Set<string>(['contributor', 'teacher', 'moderator', 'editor', 'admin'])

export const SUPPORTED_LOCALES = [
  'ar', 'de', 'en', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh',
] as const

export interface AuthUser {
  id: string
  email: string
  ruolo: UserRole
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
