export const MAX_JSON_BODY_BYTES = 512 * 1024

export function checkRequestBodyLimit(req: Request, maxBytes = MAX_JSON_BODY_BYTES): Response | null {
  const method = req.method.toUpperCase()
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH') return null
  const raw = req.headers.get('Content-Length')
  if (raw === null || raw.trim() === '') return null
  const length = Number(raw)
  if (!Number.isFinite(length) || length < 0 || !Number.isInteger(length)) {
    return Response.json({ error: 'Content-Length non valido' }, { status: 400 })
  }
  if (length > maxBytes) {
    return Response.json({ error: 'Payload troppo grande' }, { status: 413 })
  }
  return null
}

export function applySecurityHeaders(
  req: Request,
  response: Response,
  requestId: string,
  isAllowedOrigin: (origin: string) => boolean,
): Response {
  const url = new URL(req.url)
  const path = url.pathname
  response.headers.set('X-Request-Id', requestId)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (url.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  if (path.startsWith('/api/')) {
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'no-store')
    }
    if (!response.headers.has('Content-Security-Policy')) {
      response.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    }
  }
  const origin = req.headers.get('Origin')
  if (origin && isAllowedOrigin(origin)) {
    response.headers.set('Access-Control-Allow-Origin', origin)
    response.headers.append('Vary', 'Origin')
  }
  return response
}
