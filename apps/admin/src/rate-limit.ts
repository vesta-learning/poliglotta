// Lightweight D1-backed fixed-window rate limiter for auth and report endpoints.

export interface RateLimitResult {
  allowed: boolean
  retryAfterSec: number
}

function clientIdentifier(req: Request): string {
  const cfIp = req.headers.get('CF-Connecting-IP')?.trim()
  if (cfIp) return cfIp.slice(0, 64)
  return 'local'
}

export async function pruneExpiredAuthState(db: D1Database, nowIso = new Date().toISOString()): Promise<void> {
  if (!db || typeof db.prepare !== 'function') return
  const statements = [
    'DELETE FROM admin_elevated_sessions WHERE session_token IN (SELECT session_token FROM admin_elevated_sessions WHERE expires_at <= ? ORDER BY expires_at LIMIT 32)',
    'DELETE FROM admin_elevations WHERE nonce IN (SELECT nonce FROM admin_elevations WHERE expires_at <= ? ORDER BY expires_at LIMIT 32)',
    'DELETE FROM sessioni WHERE token IN (SELECT token FROM sessioni WHERE expires_at <= ? ORDER BY expires_at LIMIT 32)',
  ]
  for (const sql of statements) {
    try {
      await db.prepare(sql).bind(nowIso).run()
    } catch {
      // Ignore missing optional tables on minimal test schemas.
    }
  }
}

export async function checkRateLimit(
  db: D1Database,
  bucket: string,
  req: Request,
  limit: number,
  windowMs: number,
  overrideMax?: string,
  actor?: string,
): Promise<RateLimitResult> {
  const max = Number.isSafeInteger(Number(overrideMax)) && Number(overrideMax) > 0 ? Number(overrideMax) : limit
  const source = actor ? 'actor:' + actor : 'ip:' + clientIdentifier(req)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bucket + ':' + source))
  const key = bucket + ':' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  const now = Date.now()
  const row = await db.prepare(`
    INSERT INTO rate_limits (key,count,reset_at) VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET
      count = CASE WHEN reset_at <= ? THEN 1 ELSE MIN(count+1, ?) END,
      reset_at = CASE WHEN reset_at <= ? THEN excluded.reset_at ELSE reset_at END
    RETURNING count,reset_at`).bind(key, now + windowMs, now, max + 1, now)
    .first<{ count:number; reset_at:number }>()
  if (!row) throw Error('Rate limit unavailable')
  if (row.count === 1) {
    await db.prepare('DELETE FROM rate_limits WHERE key IN (SELECT key FROM rate_limits WHERE reset_at <= ? ORDER BY reset_at LIMIT 16)').bind(now).run()
    await pruneExpiredAuthState(db, new Date(now).toISOString())
  }
  return row.count <= max ? { allowed:true, retryAfterSec:0 }
    : { allowed:false, retryAfterSec:Math.max(1, Math.ceil((row.reset_at-now)/1000)) }
}

export function rateLimitResponse(retryAfterSec: number): Response {
  return Response.json(
    {
      error: 'Troppe richieste. Riprova tra poco.',
      retry_after: retryAfterSec,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSec),
      },
    },
  )
}
