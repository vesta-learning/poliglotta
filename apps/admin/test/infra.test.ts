import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import worker from '../src/index.ts'

function makeFixture() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('apps/admin/schema.sql', 'utf8'))
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('u-1', 'student@example.org', 'unused', 'student', 0, '2026-01-01T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('tok-1', 'u-1', '2099-01-01T00:00:00.000Z')").run()

  const DB = {
    prepare(query: string) {
      const stmt = sql.prepare(query)
      let args: (number | string | null)[] = []
      return {
        bind(...values: (number | string | null)[]) {
          args = values
          return this
        },
        async first() {
          return stmt.get(...args) ?? null
        },
        async all() {
          return { results: stmt.all(...args) }
        },
        run() {
          return { meta: stmt.run(...args) }
        },
      }
    },
    async batch(statements: { run(): unknown }[]) {
      return statements.map((s) => s.run())
    },
  } as unknown as D1Database

  const call = (
    path: string,
    opts: { method?: string; headers?: Record<string, string>; body?: unknown; rateLimitMax?: string } = {},
  ) =>
    worker.fetch(
      new Request('https://admin.poliglotta.org' + path, {
        method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
        headers: {
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers ?? {}),
        },
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      }),
      { DB, ...(opts.rateLimitMax ? { RATE_LIMIT_MAX: opts.rateLimitMax } : {}) },
    )

  return { call, sql }
}

describe('admin worker infra readiness', () => {
  it('serves /api/health with security headers and verifies DB connectivity', async () => {
    const { call } = makeFixture()
    const res = await call('/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, service: 'poliglotta-admin', db: 'ok' })
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer')
  })

  it('enforces CORS allowlist and omits ACAO for untrusted origins', async () => {
    const { call } = makeFixture()
    const prod = await call('/api/health', { headers: { Origin: 'https://poliglotta.org' } })
    expect(prod.headers.get('Access-Control-Allow-Origin')).toBe('https://poliglotta.org')

    const local = await call('/api/health', { headers: { Origin: 'http://127.0.0.1:4173' } })
    expect(local.headers.get('Access-Control-Allow-Origin')).toBe('http://127.0.0.1:4173')

    const evil = await call('/api/health', { headers: { Origin: 'https://evil.example.com' } })
    expect(evil.headers.get('Access-Control-Allow-Origin')).toBeNull()

    const preflight = await call('/api/health', { method: 'OPTIONS', headers: { Origin: 'https://poliglotta.org' } })
    expect(preflight.headers.get('Access-Control-Max-Age')).toBe('86400')
  })

  it('throttles repeated auth and report requests per client IP with 429 and Retry-After', async () => {
    const { call } = makeFixture()
    const ipA = { 'CF-Connecting-IP': '198.51.100.10' }
    const ipB = { 'CF-Connecting-IP': '198.51.100.20' }

    const r1 = await call('/api/auth/login', { headers: ipA, body: { identifier: 'nobody', password: 'wrong' }, rateLimitMax: '2' })
    const r2 = await call('/api/auth/login', { headers: ipA, body: { identifier: 'nobody', password: 'wrong' }, rateLimitMax: '2' })
    const r3 = await call('/api/auth/login', { headers: ipA, body: { identifier: 'nobody', password: 'wrong' }, rateLimitMax: '2' })
    expect(r1.status).toBe(401)
    expect(r2.status).toBe(401)
    expect(r3.status).toBe(429)
    expect(Number(r3.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

    const otherIp = await call('/api/auth/login', { headers: ipB, body: { identifier: 'nobody', password: 'wrong' }, rateLimitMax: '2' })
    expect(otherIp.status).toBe(401)

    const authHeaders = { ...ipA, Authorization: 'Bearer tok-1' }
    const rep1 = await call('/api/reports', { headers: authHeaders, body: { domandaId: 'q1', messaggio: 'test' }, rateLimitMax: '2' })
    const rep2 = await call('/api/reports', { headers: authHeaders, body: { domandaId: 'q1', messaggio: 'test' }, rateLimitMax: '2' })
    const rep3 = await call('/api/reports', { headers: authHeaders, body: { domandaId: 'q1', messaggio: 'test' }, rateLimitMax: '2' })
    expect(rep1.status).toBe(200)
    expect(rep2.status).toBe(200)
    expect(rep3.status).toBe(429)
  })
})
