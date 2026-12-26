// Lightweight D1-backed fixed-window rate limiter for auth and report endpoints.

export interface RateLimitResult {
  allowed: boolean
  retryAfterSec: number
}

function clientIdentifier(req: Request): string {
  const cfIp = req.headers.get('CF-Connecting-IP')?.trim()
  if (cfIp) return cfIp.slice(0, 64)
  const forwarded = req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
  if (forwarded) return forwarded.slice(0, 64)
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
): Promise<RateLimitResult> {
  if (!db || typeof db.prepare !== 'function') {
    return { allowed: true, retryAfterSec: 0 }
  }
  const parsedOverride = overrideMax ? Number(overrideMax) : NaN
  const max = Number.isFinite(parsedOverride) && parsedOverride > 0 ? Math.floor(parsedOverride) : limit
  const key = `${bucket}:${clientIdentifier(req)}`
  const now = Date.now()
  try {
    const existing = await db
      .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
      .bind(key)
      .first<{ count: number; reset_at: number }>()

    if (!existing || existing.reset_at <= now) {
      await db
        .prepare(
          'INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ' +
            'ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at',
        )
        .bind(key, now + windowMs)
        .run()
      // Bound expired rate-limit rows per fresh window without scanning the whole table.
      await db
        .prepare(
          'DELETE FROM rate_limits WHERE key IN (SELECT key FROM rate_limits WHERE reset_at <= ? ORDER BY reset_at LIMIT 16)',
        )
        .bind(now)
        .run()
      await pruneExpiredAuthState(db, new Date(now).toISOString())
      return { allowed: true, retryAfterSec: 0 }
    }

    if (existing.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.reset_at - now) / 1000))
      return { allowed: false, retryAfterSec }
    }

    await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run()
    return { allowed: true, retryAfterSec: 0 }
  } catch {
    // Fail open if rate_limits table has not been migrated yet.
    return { allowed: true, retryAfterSec: 0 }
  }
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
