/**
 * Pure WebCrypto Cloudflare Zero Trust Access JWT verifier (RS256).
 * Protects ONLY privileged admin-only operations while keeping students,
 * teachers, editors, and moderators on seamless Poliglotta login.
 */
import { hasRole, type AuthUser } from './lib/http.ts'

export interface AccessEnv {
  CF_ACCESS_TEAM_DOMAIN?: string
  CF_ACCESS_AUD?: string
  ADMIN_ACCESS_EMAIL?: string
  REQUIRE_ADMIN_ACCESS?: string
  SITE_ORIGIN?: string
  /** Test-only override to avoid live HTTPS fetches during offline unit tests. */
  CF_ACCESS_JWKS_JSON?: string
}

interface JwkEntry extends JsonWebKey {
  kid?: string
  alg?: string
}

interface JwksCacheEntry {
  url: string
  expiresAt: number
  keys: JwkEntry[]
}

const JWKS_TTL_MS = 10 * 60 * 1000
let jwksCache: JwksCacheEntry | null = null

export function normalizeTeamDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase()
}

export function isAdminAccessConfigured(env: AccessEnv): boolean {
  return Boolean(
    env.CF_ACCESS_TEAM_DOMAIN?.trim() &&
      env.CF_ACCESS_AUD?.trim() &&
      env.ADMIN_ACCESS_EMAIL?.trim(),
  )
}

export function isAdminAccessPartiallyConfigured(env: AccessEnv): boolean {
  const present = [
    env.CF_ACCESS_TEAM_DOMAIN?.trim(),
    env.CF_ACCESS_AUD?.trim(),
    env.ADMIN_ACCESS_EMAIL?.trim(),
  ].filter(Boolean).length
  return present > 0 && present < 3
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (input.length % 4)) % 4)
  const bin = atob(padded)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

function decodeBase64UrlJson<T>(segment: string): T {
  const text = new TextDecoder().decode(base64UrlToBytes(segment))
  return JSON.parse(text) as T
}

function extractAccessJwt(req: Request): string | null {
  const header = req.headers.get('Cf-Access-Jwt-Assertion')
  if (header && header.trim()) return header.trim()
  const cookie = req.headers.get('Cookie') || ''
  const match = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)
  return match ? decodeURIComponent(match[1]!) : null
}

async function fetchJwks(env: AccessEnv, teamDomain: string): Promise<JwkEntry[]> {
  if (env.CF_ACCESS_JWKS_JSON) {
    const parsed = JSON.parse(env.CF_ACCESS_JWKS_JSON) as { keys?: JwkEntry[] }
    return Array.isArray(parsed.keys) ? parsed.keys : []
  }
  const certsUrl = `https://${teamDomain}/cdn-cgi/access/certs`
  if (jwksCache && jwksCache.url === certsUrl && jwksCache.expiresAt > Date.now()) {
    return jwksCache.keys
  }
  const res = await fetch(certsUrl, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error('Unable to fetch Cloudflare Access certs')
  const data = (await res.json()) as { keys?: JwkEntry[] }
  const keys = Array.isArray(data.keys) ? data.keys : []
  jwksCache = { url: certsUrl, expiresAt: Date.now() + JWKS_TTL_MS, keys }
  return keys
}

export async function verifyCloudflareAccessJwt(
  req: Request,
  env: AccessEnv,
): Promise<{ ok: true; email: string } | { ok: false; reason: string }> {
  if (!isAdminAccessConfigured(env)) {
    return { ok: false, reason: 'Cloudflare Access non configurato' }
  }
  const jwt = extractAccessJwt(req)
  if (!jwt) {
    return { ok: false, reason: 'Token Cloudflare Access mancante' }
  }
  const parts = jwt.split('.')
  if (parts.length !== 3) {
    return { ok: false, reason: 'Formato JWT non valido' }
  }

  let header: { alg?: string; kid?: string }
  let payload: { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; email?: string }
  try {
    header = decodeBase64UrlJson(parts[0]!)
    payload = decodeBase64UrlJson(parts[1]!)
  } catch {
    return { ok: false, reason: 'JWT non leggibile' }
  }

  if (header.alg !== 'RS256') {
    return { ok: false, reason: 'Algoritmo JWT non ammesso' }
  }

  const teamDomain = normalizeTeamDomain(env.CF_ACCESS_TEAM_DOMAIN!)
  const expectedIssuer = `https://${teamDomain}`
  const iss = typeof payload.iss === 'string' ? payload.iss.replace(/\/+$/, '').toLowerCase() : ''
  if (iss !== expectedIssuer) {
    return { ok: false, reason: 'Issuer JWT non valido' }
  }

  const expectedAud = env.CF_ACCESS_AUD!.trim()
  const audList = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === 'string'
      ? [payload.aud]
      : []
  if (!audList.includes(expectedAud)) {
    return { ok: false, reason: 'Audience JWT non valida' }
  }

  const nowSec = Math.floor(Date.now() / 1000)
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, reason: 'JWT scaduto' }
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 60) {
    return { ok: false, reason: 'JWT non ancora valido' }
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  const allowedEmail = env.ADMIN_ACCESS_EMAIL!.trim().toLowerCase()
  if (!email || email !== allowedEmail) {
    return { ok: false, reason: 'Email Cloudflare Access non autorizzata' }
  }

  let keys: JwkEntry[]
  try {
    keys = await fetchJwks(env, teamDomain)
  } catch {
    return { ok: false, reason: 'Impossibile verificare chiavi pubbliche Cloudflare Access' }
  }

  const candidates = header.kid ? keys.filter((k) => k.kid === header.kid) : keys
  if (!candidates.length) {
    return { ok: false, reason: 'Chiave pubblica JWT non trovata' }
  }

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  const sigBytes = base64UrlToBytes(parts[2]!)

  for (const jwk of candidates) {
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      )
      const valid = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        key,
        sigBytes.buffer as ArrayBuffer,
        signedBytes.buffer as ArrayBuffer,
      )
      if (valid) return { ok: true, email }
    } catch {
      // Try next matching candidate key
    }
  }
  return { ok: false, reason: 'Firma JWT non valida' }
}

export async function isSessionAdminElevated(
  db: D1Database,
  sessionToken: string | null,
): Promise<{ elevated: boolean; expiresAt: string | null }> {
  if (!sessionToken) return { elevated: false, expiresAt: null }
  const row = await db
    .prepare('SELECT expires_at FROM admin_elevated_sessions WHERE session_token = ?')
    .bind(sessionToken)
    .first<{ expires_at: string }>()
  if (!row || !(Date.parse(row.expires_at) > Date.now())) {
    return { elevated: false, expiresAt: null }
  }
  return { elevated: true, expiresAt: row.expires_at }
}

export async function requireAdminZeroTrust(
  req: Request,
  env: AccessEnv & { DB: D1Database },
  utente: AuthUser,
  sessionToken: string | null,
): Promise<Response | null> {
  if (!hasRole(utente, 'admin')) {
    return null
  }
  if (!isAdminAccessConfigured(env)) {
    if (env.REQUIRE_ADMIN_ACCESS === '1' || isAdminAccessPartiallyConfigured(env)) {
      return Response.json(
        {
          error: 'Configurazione Cloudflare Zero Trust incompleta',
          admin_access_required: true,
        },
        { status: 503 },
      )
    }
    return null
  }
  const elevated = await isSessionAdminElevated(env.DB, sessionToken)
  if (elevated.elevated) return null
  const jwtCheck = await verifyCloudflareAccessJwt(req, env)
  if (jwtCheck.ok) return null
  return Response.json(
    {
      error: 'Verifica Cloudflare Zero Trust richiesta per azioni admin',
      admin_access_required: true,
    },
    { status: 403 },
  )
}
