import { describe, expect, test } from 'vitest'
import worker from '../src/index.ts'
import { createTestDb, createWorkerCaller } from './helpers.ts'

function rawCall(
  DB: D1Database,
  path: string,
  {
    method = 'POST',
    rawBody = '',
    token,
    contentType = 'application/json',
  }: { method?: string; rawBody?: string; token?: string | undefined; contentType?: string } = {},
) {
  return worker.fetch(
    new Request('https://staff.poliglotta.org' + path, {
      method,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(method !== 'GET' ? { 'Content-Type': contentType } : {}),
      },
      ...(method !== 'GET' ? { body: rawBody } : {}),
    }),
    { DB } as Parameters<typeof worker.fetch>[1],
  )
}

async function seedLearner(DB: D1Database, username = 'fuzz_learner') {
  const call = createWorkerCaller(DB)
  const res = await call('/api/auth/register', {
    body: { username, password: 'strong-fuzz-password-1' },
  })
  expect(res.status).toBe(201)
  return (await res.json()) as { token: string; user: { id: string } }
}

describe('API fuzz and security resilience', () => {
  test('rejects malformed JSON and non-object roots with 4xx (never 5xx)', async () => {
    const { DB } = createTestDb()
    const user = await seedLearner(DB)

    const badBodies = [
      '',
      '{',
      '{"username":"abc",',
      'not-json-at-all',
      'null',
      '[]',
      '"hello"',
      '42',
      'true',
      '\x00\x01\x02',
    ]

    const targets: Array<{ path: string; method: string; auth: boolean }> = [
      { path: '/api/auth/register', method: 'POST', auth: false },
      { path: '/api/auth/login', method: 'POST', auth: false },
      { path: '/api/me/profile', method: 'PUT', auth: true },
      { path: '/api/me/username', method: 'POST', auth: true },
      { path: '/api/me/progress', method: 'PUT', auth: true },
      { path: '/api/reports', method: 'POST', auth: true },
      { path: '/api/proposals', method: 'POST', auth: true },
      { path: '/api/translations/suggest', method: 'POST', auth: false },
    ]

    for (const target of targets) {
      for (const rawBody of badBodies) {
        const res = await rawCall(DB, target.path, {
          method: target.method,
          rawBody,
          token: target.auth ? user.token : undefined,
        })
        expect(
          res.status,
          `${target.method} ${target.path} with body ${JSON.stringify(rawBody)} returned ${res.status}`,
        ).toBeGreaterThanOrEqual(400)
        expect(
          res.status,
          `${target.method} ${target.path} with body ${JSON.stringify(rawBody)} returned 5xx`,
        ).toBeLessThan(500)
      }
    }
  })

  test('never pollutes Object.prototype from crafted JSON payloads', async () => {
    const { DB } = createTestDb()
    const user = await seedLearner(DB, 'proto_user')

    const pollutionPayloads = [
      '{"username":"safe_p1","password":"strong-password-1","__proto__":{"polluted":true}}',
      '{"constructor":{"prototype":{"polluted":true}},"bio":"hi"}',
      '{"prototype":{"polluted":true},"website_url":"https://example.org"}',
      '{"data":{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}}',
      '{"revision_id":"rev-1","reason":"bad","__proto__":{"polluted":true}}',
      '{"item_id":"a1","body":"test","__proto__":{"polluted":true}}',
    ]

    const paths = [
      { path: '/api/auth/register', method: 'POST', auth: false },
      { path: '/api/me/profile', method: 'PUT', auth: true },
      { path: '/api/me/progress', method: 'PUT', auth: true },
      { path: '/api/reports', method: 'POST', auth: true },
      { path: '/api/proposals', method: 'POST', auth: true },
    ]

    for (const { path, method, auth } of paths) {
      for (const rawBody of pollutionPayloads) {
        const res = await rawCall(DB, path, {
          method,
          rawBody,
          token: auth ? user.token : undefined,
        })
        expect(res.status, `${method} ${path} should not 500 on pollution payload`).toBeLessThan(500)
        expect(({} as Record<string, unknown>).polluted).toBeUndefined()
        expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined()
      }
    }
  })

  test('rejects homoglyph, bidi-override, zero-width, control-char, and oversized usernames', async () => {
    const { DB } = createTestDb()
    const call = createWorkerCaller(DB)
    const user = await seedLearner(DB, 'valid_user')

    const hostileUsernames = [
      'аdmin', // Cyrillic U+0430
      'αdmin', // Greek alpha U+03B1
      'admin\u202enimda', // RLO bidi override
      '\u2066user\u2069', // LRI/PDI bidi isolates
      'user\u200bname', // Zero-width space
      '\ufeffusername', // BOM
      'user\x00name', // NUL byte
      'user\r\nname', // CRLF injection
      'user name', // whitespace
      'user/../../etc', // path traversal chars
      'user<script>', // angle brackets
      'ab', // too short
      'a'.repeat(31), // too long
      'a'.repeat(256), // very long
      'user😀name', // emoji
      'café', // non-ASCII diacritic
    ]

    for (const username of hostileUsernames) {
      const regRes = await call('/api/auth/register', {
        body: { username, password: 'strong-password-1' },
      })
      expect(regRes.status, `register should reject ${JSON.stringify(username)}`).toBe(400)

      const renameRes = await call('/api/me/username', {
        token: user.token,
        body: { username, password: 'strong-fuzz-password-1' },
      })
      expect(renameRes.status, `username change should reject ${JSON.stringify(username)}`).toBe(400)
    }
  })

  test('rejects oversized progress payloads and oversized bio fields', async () => {
    const { DB } = createTestDb()
    const call = createWorkerCaller(DB)
    const user = await seedLearner(DB, 'size_user')

    const hugeProgress = await call('/api/me/progress', {
      method: 'PUT',
      token: user.token,
      body: { data: { blob: 'x'.repeat(520 * 1024) } },
    })
    expect([400, 413]).toContain(hugeProgress.status)

    const hugeBio = await call('/api/me/profile', {
      method: 'PUT',
      token: user.token,
      body: { bio: 'b'.repeat(241) },
    })
    expect(hugeBio.status).toBe(400)

    const badAvatar = await call('/api/me/profile', {
      method: 'PUT',
      token: user.token,
      body: { avatar_px: 'javascript:alert(1)' },
    })
    expect(badAvatar.status).toBe(400)
  })

  test('rejects unsafe URL schemes in profile links', async () => {
    const { DB } = createTestDb()
    const call = createWorkerCaller(DB)
    const user = await seedLearner(DB, 'url_user')

    const unsafeUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'http://insecure.example.org',
      '//evil.example.org/payload',
      'ftp://files.example.org',
    ]

    for (const url of unsafeUrls) {
      for (const field of ['website_url', 'github_url', 'linkedin_url'] as const) {
        const res = await call('/api/me/profile', {
          method: 'PUT',
          token: user.token,
          body: { [field]: url },
        })
        expect(res.status, `${field} should reject ${url}`).toBe(400)
      }
    }
  })

  test('handles path traversal and SQLi-like inputs safely without data loss', async () => {
    const { sql, DB } = createTestDb()
    await seedLearner(DB, 'intact_user')
    const countBefore = (sql.prepare('SELECT COUNT(*) AS c FROM utenti').get() as { c: number }).c

    const hostilePaths = [
      '/api/../../etc/passwd',
      '/api/%2e%2e%2f%2e%2e%2fetc/passwd',
      '/api/leaderboard?period=%27;%20DROP%20TABLE%20utenti;%20--',
      '/api/leaderboard?limit=-999999',
      '/api/revisions?id=%27%20OR%201=1--',
      '/api/health?probe=%00',
    ]

    for (const path of hostilePaths) {
      const res = await rawCall(DB, path, { method: 'GET' })
      expect(res.status, `GET ${path} should not return 5xx`).toBeLessThan(500)
    }

    const countAfter = (sql.prepare('SELECT COUNT(*) AS c FROM utenti').get() as { c: number }).c
    expect(countAfter).toBe(countBefore)
  })
})
