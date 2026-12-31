import { expect, test } from 'vitest'
import { generaSalt, hashPassword } from '../src/auth.ts'
import { totpCodeWebCrypto, verifyTotpWebCrypto } from '../src/totp.ts'
import worker from '../src/index.ts'
import { createTestDb, createWorkerCaller } from './helpers.ts'

async function makeAccessFixture(email = 'admin@example.org') {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const publicJwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey & { kid?: string; alg?: string }
  publicJwk.kid = 'test-kid-1'
  publicJwk.alg = 'RS256'
  const teamDomain = 'poliglotta-test.cloudflareaccess.com'
  const aud = 'test-audience-123456'

  const encB64Url = (input: string | Uint8Array) => {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
    let s = ''
    for (const b of bytes) s += String.fromCharCode(b)
    return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  }

  async function signJwt(overrides: Record<string, unknown> = {}) {
    const nowSec = Math.floor(Date.now() / 1000)
    const header = encB64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-kid-1' }))
    const payload = encB64Url(
      JSON.stringify({
        iss: `https://${teamDomain}`,
        aud: [aud],
        exp: nowSec + 300,
        nbf: nowSec - 10,
        email,
        ...overrides,
      }),
    )
    const data = new TextEncoder().encode(`${header}.${payload}`)
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, data))
    return `${header}.${payload}.${encB64Url(sig)}`
  }

  return {
    env: {
      CF_ACCESS_TEAM_DOMAIN: teamDomain,
      CF_ACCESS_AUD: aud,
      ADMIN_ACCESS_EMAIL: email,
      SITE_ORIGIN: 'https://poliglotta.org',
      CF_ACCESS_JWKS_JSON: JSON.stringify({ keys: [publicJwk] }),
    },
    signJwt,
  }
}

async function seedAdmin(sql: ReturnType<typeof createTestDb>['sql'], id = 'admin-1', email = 'admin@example.org', password = 'admin-password-123') {
  const salt = generaSalt()
  const hash = await hashPassword(password, salt)
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, 'admin', 1, '2026-01-01T00:00:00.000Z')")
    .run(id, email, `${salt}:${hash}`)
  sql.prepare("INSERT INTO sessioni VALUES (?, ?, '2099-01-01T00:00:00.000Z')").run(`tok-${id}`, id)
  return { id, email, password, token: `tok-${id}` }
}

test('TOTP setup, replay protection, login 2FA, disable, and recovery clear TOTP', async () => {
  const { sql, DB } = createTestDb()
  const call = createWorkerCaller(DB)

  const reg = (await (await call('/api/auth/register', {
    body: { username: 'totp_user', password: 'strong-password-1' },
  })).json()) as { token: string; recovery_code: string; user: { id: string } }

  // Wrong password rejected for TOTP setup
  expect((await call('/api/me/totp/setup', { token: reg.token, body: { password: 'wrong' } })).status).toBe(401)

  // Start setup
  const setupRes = await call('/api/me/totp/setup', { token: reg.token, body: { password: 'strong-password-1' } })
  expect(setupRes.status).toBe(200)
  const setup = (await setupRes.json()) as { secret: string; otpauth_uri: string }
  expect(setup.secret.length).toBeGreaterThanOrEqual(26)
  expect(setup.otpauth_uri).toContain('otpauth://totp/Poliglotta')

  // Verify wrong code fails
  expect((await call('/api/me/totp/verify', { token: reg.token, body: { code: '000000' } })).status).toBe(401)

  // Verify real code activates TOTP
  const nowCode = await totpCodeWebCrypto(setup.secret)
  const verifyRes = await call('/api/me/totp/verify', { token: reg.token, body: { code: nowCode } })
  expect(verifyRes.status).toBe(200)
  expect(((await verifyRes.json()) as { enabled: boolean }).enabled).toBe(true)

  // /api/me reflects totp_enabled: true
  const me = (await (await call('/api/me', { token: reg.token })).json()) as { user: { security: { totp_enabled: boolean } } }
  expect(me.user.security.totp_enabled).toBe(true)

  // Login without TOTP returns 401 totp_required: true
  const loginNoTotp = await call('/api/auth/login', { body: { identifier: 'totp_user', password: 'strong-password-1' } })
  expect(loginNoTotp.status).toBe(401)
  expect(((await loginNoTotp.json()) as { totp_required?: boolean }).totp_required).toBe(true)

  // Replay of the exact same 30s step code used during verify is rejected
  const replayRes = await call('/api/auth/login', {
    body: { identifier: 'totp_user', password: 'strong-password-1', totp_code: nowCode },
  })
  expect(replayRes.status).toBe(401)

  // Next 30s step code succeeds
  const nextStepCode = await totpCodeWebCrypto(setup.secret, Date.now() + 30_000)
  const loginOk = await call('/api/auth/login', {
    body: { identifier: 'totp_user', password: 'strong-password-1', totp_code: nextStepCode },
  })
  expect(loginOk.status).toBe(200)

  // Offline verifyTotpWebCrypto helper check
  const directCheck = await verifyTotpWebCrypto(setup.secret, nextStepCode, { timeMs: Date.now() + 30_000 })
  expect(directCheck.valid).toBe(true)

  // Recovery clears TOTP and rotates recovery code
  const recRes = await call('/api/auth/recover', {
    body: { username: 'totp_user', recovery_code: reg.recovery_code, new_password: 'new-password-22' },
  })
  expect(recRes.status).toBe(200)
  const recData = (await recRes.json()) as { token: string }
  const meAfter = (await (await call('/api/me', { token: recData.token })).json()) as { user: { security: { totp_enabled: boolean } } }
  expect(meAfter.user.security.totp_enabled).toBe(false)

  sql.close()
})

test('password change revokes other sessions, recovery code rotates, and logout-all clears all sessions', async () => {
  const { sql, DB } = createTestDb()
  const call = createWorkerCaller(DB)

  const reg = (await (await call('/api/auth/register', {
    body: { username: 'pw_user', password: 'old-password-1' },
  })).json()) as { token: string; recovery_code: string }
  const second = (await (await call('/api/auth/login', {
    body: { identifier: 'pw_user', password: 'old-password-1' },
  })).json()) as { token: string }

  const ch = await call('/api/me/password', {
    token: reg.token,
    body: { current_password: 'old-password-1', new_password: 'new-password-99' },
  })
  expect(ch.status).toBe(200)
  expect((await call('/api/me', { token: reg.token })).status).toBe(200)
  expect((await call('/api/me', { token: second.token })).status).toBe(401)

  const rot = await call('/api/me/recovery-code', {
    token: reg.token,
    body: { password: 'new-password-99' },
  })
  expect(rot.status).toBe(200)
  const rotData = (await rot.json()) as { recovery_code: string }
  expect(rotData.recovery_code).toMatch(/^PG-([A-Z0-9]{4}-){5}[A-Z0-9]{4}$/)
  expect(rotData.recovery_code).not.toBe(reg.recovery_code)

  expect((await call('/api/auth/logout-all', { token: reg.token, method: 'POST' })).status).toBe(200)
  expect((await call('/api/me', { token: reg.token })).status).toBe(401)

  sql.close()
})

test('self-service account deletion supports hard delete, anonymized delete, and blocks sole admin', async () => {
  const { sql, DB } = createTestDb()
  const call = createWorkerCaller(DB)
  const admin = await seedAdmin(sql)

  // Sole admin cannot self-delete
  const adminDel = await call('/api/me/delete', {
    token: admin.token,
    body: { password: admin.password, confirm_username: 'DELETE' },
  })
  expect(adminDel.status).toBe(403)

  // Fresh student gets hard deleted
  const fresh = (await (await call('/api/auth/register', {
    body: { username: 'bye_fresh', password: 'password-1234' },
  })).json()) as { token: string; user: { id: string } }

  expect(
    (await call('/api/me/delete', { token: fresh.token, body: { password: 'wrong', confirm_username: 'BYE_FRESH-DELETE' } })).status,
  ).toBe(401)
  expect(
    (await call('/api/me/delete', { token: fresh.token, body: { password: 'password-1234', confirm_username: 'bye_fresh' } })).status,
  ).toBe(400)
  expect(
    (await call('/api/me/delete', { token: fresh.token, body: { password: 'password-1234', confirm_username: 'DELETE' } })).status,
  ).toBe(400)

  const delFresh = await call('/api/me', {
    method: 'DELETE',
    token: fresh.token,
    body: { password: 'password-1234', confirm_username: 'BYE_FRESH-DELETE' },
  })
  expect(delFresh.status).toBe(200)
  expect(await delFresh.json()).toEqual({ deleted: true, id: fresh.user.id, mode: 'hard' })
  expect(sql.prepare('SELECT id FROM utenti WHERE id = ?').get(fresh.user.id)).toBeUndefined()

  // User with contribution history is anonymized and locked
  const hist = (await (await call('/api/auth/register', {
    body: { username: 'bye_hist', password: 'password-1234' },
  })).json()) as { token: string; user: { id: string } }
  sql
    .prepare(
      "INSERT INTO proposte (id, user_id, item_slug, tipo, payload, status, created_at) VALUES ('p1', ?, 'past-simple', 'item', '{}', 'approved', '2026-01-01T00:00:00.000Z')",
    )
    .run(hist.user.id)

  const delHist = await call('/api/me/delete', {
    token: hist.token,
    body: { password: 'password-1234', confirm_username: 'BYE_HIST-DELETE' },
  })
  expect(delHist.status).toBe(200)
  expect(await delHist.json()).toEqual({ deleted: true, id: hist.user.id, mode: 'anonymized' })
  const row = sql.prepare('SELECT email, password_hash FROM utenti WHERE id = ?').get(hist.user.id) as {
    email: string
    password_hash: string
  }
  expect(row.email).toContain('@deleted.local')
  expect(row.password_hash).toBe('locked:deleted')
  expect((await call('/api/auth/login', { body: { identifier: row.email, password: 'password-1234' } })).status).toBe(401)

  sql.close()
})

test('Cloudflare Zero Trust Access gates admin mutations while leaving students and teachers unaffected', async () => {
  const { sql, DB } = createTestDb()
  const admin = await seedAdmin(sql, 'admin-zt', 'admin@example.org')
  const { env, signJwt } = await makeAccessFixture('admin@example.org')
  const runtime = { DB, ...env }

  const regRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'learner_zt', password: 'password-1234' }),
    }),
    runtime,
  )
  expect(regRes.status).toBe(201)
  const learner = (await regRes.json()) as { token: string; user: { id: string } }

  // Un-elevated admin mutation returns 403 admin_access_required
  const blockedRole = await worker.fetch(
    new Request(`https://staff.poliglotta.org/api/admin/users/${learner.user.id}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruolo: 'teacher' }),
    }),
    runtime,
  )
  expect(blockedRole.status).toBe(403)
  expect(((await blockedRole.json()) as { admin_access_required?: boolean }).admin_access_required).toBe(true)

  // Start elevation flow (via non-Access-prefixed /api/auth/zt-start alias)
  const startRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/zt-start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}` },
    }),
    runtime,
  )
  expect(startRes.status).toBe(200)
  const startData = (await startRes.json()) as { required: boolean; elevate_url: string }
  expect(startData.required).toBe(true)

  // Wrong email JWT is rejected
  const wrongEmailJwt = await signJwt({ email: 'attacker@example.org' })
  const badElevate = await worker.fetch(
    new Request(startData.elevate_url, { headers: { 'Cf-Access-Jwt-Assertion': wrongEmailJwt } }),
    runtime,
  )
  expect(badElevate.status).toBe(403)

  // Valid admin Access JWT elevates session and redirects to poliglotta.org/dashboard/
  const validJwt = await signJwt()
  const okElevate = await worker.fetch(
    new Request(startData.elevate_url, { headers: { 'Cf-Access-Jwt-Assertion': validJwt } }),
    runtime,
  )
  expect(okElevate.status).toBe(302)
  expect(okElevate.headers.get('Location')).toBe('https://poliglotta.org/dashboard/?elevated=1')

  // Nonce cannot be reused
  const reused = await worker.fetch(
    new Request(startData.elevate_url, { headers: { 'Cf-Access-Jwt-Assertion': validJwt } }),
    runtime,
  )
  expect(reused.status).toBe(400)

  // Now admin mutation succeeds!
  const allowedRole = await worker.fetch(
    new Request(`https://staff.poliglotta.org/api/admin/users/${learner.user.id}/role`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ruolo: 'teacher' }),
    }),
    runtime,
  )
  expect(allowedRole.status).toBe(200)

  // Teacher can access teacher review endpoints without Zero Trust elevation
  const teacherQueue = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/review/queue', {
      headers: { Authorization: `Bearer ${learner.token}` },
    }),
    runtime,
  )
  expect(teacherQueue.status).toBe(200)

  sql.close()
})

test('Zero Trust mode=login auto-bootstraps sole admin, exchanges one-time code, and allows elevated credential recovery', async () => {
  const { sql, DB } = createTestDb()
  const { env, signJwt } = await makeAccessFixture('admin@example.org')
  const runtime = { DB, ...env }

  // Missing or wrong-email JWT is rejected
  const noJwt = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/admin-elevate?mode=login'),
    runtime,
  )
  expect(noJwt.status).toBe(403)
  const wrongJwt = await signJwt({ email: 'intruder@example.org' })
  const badLogin = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/admin-elevate?mode=login', {
      headers: { 'Cf-Access-Jwt-Assertion': wrongJwt },
    }),
    runtime,
  )
  expect(badLogin.status).toBe(403)

  // Valid JWT auto-bootstraps the sole admin (no default password in DB)
  const validJwt = await signJwt()
  const ztRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/admin-elevate?mode=login', {
      headers: { 'Cf-Access-Jwt-Assertion': validJwt },
    }),
    runtime,
  )
  expect(ztRes.status).toBe(302)
  const location = ztRes.headers.get('Location') || ''
  const match = location.match(/^https:\/\/poliglotta\.org\/account\/#zt_code=([a-f0-9]{64})$/)
  expect(match).not.toBeNull()
  const code = match![1]!

  // One-time exchange succeeds via non-Access-prefixed /api/auth/zt-exchange alias
  const exRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/zt-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }),
    runtime,
  )
  expect(exRes.status).toBe(200)
  const ex = (await exRes.json()) as {
    token: string
    admin_elevated: boolean
    user: { id: string; username: string; email: string; ruoli: string[] }
  }
  expect(ex.admin_elevated).toBe(true)
  expect(ex.user.username).toBe('admin')
  expect(ex.user.ruoli).toContain('admin')

  // Code cannot be exchanged twice
  const exReuse = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/admin-elevate/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }),
    runtime,
  )
  expect(exReuse.status).toBe(400)

  // /api/me reports has_password: false before setting a personal password
  const meBefore = (await (
    await worker.fetch(
      new Request('https://staff.poliglotta.org/api/me', {
        headers: { Authorization: `Bearer ${ex.token}` },
      }),
      runtime,
    )
  ).json()) as { user: { security: { has_password: boolean; admin_zt_verified: boolean } } }
  expect(meBefore.user.security.has_password).toBe(false)
  expect(meBefore.user.security.admin_zt_verified).toBe(true)

  // Elevated admin sets password without current_password
  const setPw = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/password', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_password: 'brand-new-admin-pass' }),
    }),
    runtime,
  )
  expect(setPw.status).toBe(200)

  // Elevated admin changes username without password (rejects invalid)
  const badUn = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/username', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'a!' }),
    }),
    runtime,
  )
  expect(badUn.status).toBe(400)
  const okUn = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/username', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'chief_admin' }),
    }),
    runtime,
  )
  expect(okUn.status).toBe(200)
  expect(await okUn.json()).toEqual({ ok: true, username: 'chief_admin' })

  // Duplicate username returns 409
  const regOther = (await (
    await worker.fetch(
      new Request('https://staff.poliglotta.org/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'regular_user', password: 'password-1234' }),
      }),
      runtime,
    )
  ).json()) as { token: string }
  const dupUn = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/username', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'regular_user' }),
    }),
    runtime,
  )
  expect(dupUn.status).toBe(409)

  // Non-elevated user still requires password for username/password/totp/recovery changes
  for (const [path, payload] of [
    ['/api/me/username', { username: 'new_regular' }],
    ['/api/me/password', { new_password: 'other-password-99' }],
    ['/api/me/totp/setup', {}],
    ['/api/me/totp/disable', {}],
    ['/api/me/recovery-code', {}],
  ] as const) {
    const res = await worker.fetch(
      new Request(`https://staff.poliglotta.org${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${regOther.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
      runtime,
    )
    expect(res.status).toBe(401)
  }

  // Elevated admin can start/verify/disable TOTP and rotate recovery code without old password or lost phone
  const setupRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/setup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    runtime,
  )
  expect(setupRes.status).toBe(200)
  const setupData = (await setupRes.json()) as { secret: string }
  const codeNow = await totpCodeWebCrypto(setupData.secret)
  expect(
    (
      await worker.fetch(
        new Request('https://staff.poliglotta.org/api/me/totp/verify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: codeNow }),
        }),
        runtime,
      )
    ).status,
  ).toBe(200)
  const rotRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/recovery-code', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    runtime,
  )
  expect(rotRes.status).toBe(200)
  expect(((await rotRes.json()) as { recovery_code: string }).recovery_code).toMatch(/^PG-/)
  const disRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/disable', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ex.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    runtime,
  )
  expect(disRes.status).toBe(200)

  // Normal login with new username & password works, and non-elevated session requires password for changes
  const normalLoginRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'chief_admin', password: 'brand-new-admin-pass' }),
    }),
    runtime,
  )
  expect(normalLoginRes.status).toBe(200)
  const normalAdmin = (await normalLoginRes.json()) as { token: string }
  const blockedNoPw = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/username', {
      method: 'POST',
      headers: { Authorization: `Bearer ${normalAdmin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'another_admin' }),
    }),
    runtime,
  )
  expect(blockedNoPw.status).toBe(401)

  sql.close()
})

test('security headers, CORS allowlist, Content-Type, and cookie CSRF protections', async () => {
  const { sql, DB } = createTestDb()
  const runtime = { DB }

  // Register a user and verify security headers + Content-Type + Cache-Control
  const regRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://poliglotta.org' },
      body: JSON.stringify({ username: 'sec_user', password: 'password-1234' }),
    }),
    runtime,
  )
  expect(regRes.status).toBe(201)
  expect(regRes.headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(regRes.headers.get('X-Frame-Options')).toBe('DENY')
  expect(regRes.headers.get('Referrer-Policy')).toBe('no-referrer')
  expect(regRes.headers.get('Cache-Control')).toBe('no-store')
  expect(regRes.headers.get('Content-Type')).toContain('application/json')
  expect(regRes.headers.get('Access-Control-Allow-Origin')).toBe('https://poliglotta.org')
  expect(regRes.headers.get('Vary')).toContain('Origin')
  expect(regRes.headers.get('Access-Control-Allow-Credentials')).toBeNull()

  // Login returns JSON Content-Type and no-store
  const loginRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'sec_user', password: 'password-1234' }),
    }),
    runtime,
  )
  expect(loginRes.status).toBe(200)
  expect(loginRes.headers.get('Content-Type')).toContain('application/json')
  expect(loginRes.headers.get('Cache-Control')).toBe('no-store')
  expect(loginRes.headers.get('X-Frame-Options')).toBe('DENY')
  const { token } = (await loginRes.json()) as { token: string }

  // Disallowed Origin & null Origin must not be reflected in CORS header
  for (const badOrigin of ['https://evil.example', 'https://poliglotta.org.evil.example', 'null']) {
    const pre = await worker.fetch(
      new Request('https://staff.poliglotta.org/api/me', {
        method: 'OPTIONS',
        headers: { Origin: badOrigin },
      }),
      runtime,
    )
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(pre.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(pre.headers.get('X-Frame-Options')).toBe('DENY')
  }

  // Allowed localhost origin is reflected on preflight
  const localPre = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4173' },
    }),
    runtime,
  )
  expect(localPre.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4173')
  expect(localPre.headers.get('Vary')).toContain('Origin')

  // Cookie parser must not match prefixed cookie names like my_session=
  const badCookie = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me', {
      headers: { Cookie: `my_session=${token}` },
    }),
    runtime,
  )
  expect(badCookie.status).toBe(401)

  // Real session cookie works for GET
  const goodCookieGet = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me', {
      headers: { Cookie: `other=1; session=${token}` },
    }),
    runtime,
  )
  expect(goodCookieGet.status).toBe(200)

  // CSRF guard blocks cookie-authenticated state-changing requests from untrusted Origin
  for (const badOrigin of ['https://evil.example', 'null']) {
    const csrfBlocked = await worker.fetch(
      new Request('https://staff.poliglotta.org/api/votes', {
        method: 'POST',
        headers: {
          Cookie: `session=${token}`,
          Origin: badOrigin,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ record_id: 'q-csrf', vote: 'good' }),
      }),
      runtime,
    )
    expect(csrfBlocked.status).toBe(403)
  }

  // Cookie-authenticated state-changing request from allowed origin succeeds
  const csrfAllowed = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/votes', {
      method: 'POST',
      headers: {
        Cookie: `session=${token}`,
        Origin: 'https://poliglotta.org',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ record_id: 'q-csrf', vote: 'good' }),
    }),
    runtime,
  )
  expect(csrfAllowed.status).toBe(200)

  sql.close()
})

test('hashes sessioni.token at rest, encrypts user_totp.secret when keyed, and emits X-Request-Id', async () => {
  const { sql, DB } = createTestDb()
  const keyA = 'test-totp-encryption-key-alpha-32b'
  const keyB = 'test-totp-encryption-key-beta-wrong'
  const runtime = { DB, TOTP_ENCRYPTION_KEY: keyA }

  // Register stores sha256: digest in sessioni.token (never plaintext)
  const regRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hash_user', password: 'strong-password-1' }),
    }),
    runtime,
  )
  expect(regRes.status).toBe(201)
  expect(regRes.headers.get('X-Request-Id')).toBeTruthy()
  const regData = (await regRes.json()) as { token: string; recovery_code: string }
  const storedAfterReg = sql.prepare('SELECT token FROM sessioni LIMIT 1').get() as { token: string }
  expect(storedAfterReg.token.startsWith('sha256:')).toBe(true)
  expect(storedAfterReg.token).not.toBe(regData.token)

  // Raw token works
  const meOk = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me', {
      headers: { Authorization: `Bearer ${regData.token}` },
    }),
    runtime,
  )
  expect(meOk.status).toBe(200)
  expect(meOk.headers.get('X-Request-Id')).toBeTruthy()

  // Replaying stored digest as Bearer is rejected
  const replayDigest = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me', {
      headers: { Authorization: `Bearer ${storedAfterReg.token}` },
    }),
    runtime,
  )
  expect(replayDigest.status).toBe(401)

  // TOTP setup encrypts secret at rest
  const setupRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/setup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'strong-password-1' }),
    }),
    runtime,
  )
  expect(setupRes.status).toBe(200)
  const setupData = (await setupRes.json()) as { secret: string }
  const totpRow = sql.prepare('SELECT secret FROM user_totp LIMIT 1').get() as { secret: string }
  expect(totpRow.secret.startsWith('enc:v1:')).toBe(true)
  expect(totpRow.secret).not.toContain(setupData.secret)

  // Missing or wrong key fails closed (503) on verify
  const codeNow = await totpCodeWebCrypto(setupData.secret)
  const noKeyVerify = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codeNow }),
    }),
    { DB },
  )
  expect(noKeyVerify.status).toBe(503)
  const wrongKeyVerify = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codeNow }),
    }),
    { DB, TOTP_ENCRYPTION_KEY: keyB },
  )
  expect(wrongKeyVerify.status).toBe(503)

  // Right key verifies and enables TOTP
  const verifyOk = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/me/totp/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: codeNow }),
    }),
    runtime,
  )
  expect(verifyOk.status).toBe(200)

  // Logout deletes the hashed session cleanly
  const logoutRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${regData.token}` },
    }),
    runtime,
  )
  expect(logoutRes.status).toBe(200)
  expect(sql.prepare('SELECT count(*) AS n FROM sessioni').get()).toEqual({ n: 0 })

  // Recovery creates a new hashed session and clears TOTP
  const recRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'hash_user',
        recovery_code: regData.recovery_code,
        new_password: 'new-strong-password-2',
      }),
    }),
    runtime,
  )
  expect(recRes.status).toBe(200)
  const storedAfterRec = sql.prepare('SELECT token FROM sessioni LIMIT 1').get() as { token: string }
  expect(storedAfterRec.token.startsWith('sha256:')).toBe(true)

  // Legacy plaintext TOTP row opportunistically upgrades to enc:v1: on valid login
  const recData = (await recRes.json()) as { token: string }
  const plainSecret = 'JBSWY3DPEHPK3PXP'
  const userId = (sql.prepare('SELECT user_id FROM user_profiles WHERE username = ?').get('hash_user') as { user_id: string }).user_id
  sql.prepare("INSERT INTO user_totp (user_id, secret, enabled, last_step, created_at, verified_at) VALUES (?, ?, 1, NULL, '2026-01-01', '2026-01-01')").run(userId, plainSecret)
  const legacyLoginCode = await totpCodeWebCrypto(plainSecret)
  const login = () => worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'hash_user', password: 'new-strong-password-2', totp_code: legacyLoginCode }),
    }),
    runtime,
  )
  const logins = await Promise.all([login(), login()])
  expect(logins.map(r => r.status).sort()).toEqual([200, 401])
  expect(sql.prepare('SELECT count(*) AS n FROM sessioni').get()).toEqual({ n: 2 })
  const upgradedRow = sql.prepare('SELECT secret FROM user_totp WHERE user_id = ?').get(userId) as { secret: string }
  expect(upgradedRow.secret.startsWith('enc:v1:')).toBe(true)
  expect(recData.token).toBeTruthy()

  sql.close()
})

test('Worker enforces strict security headers, 413 Content-Length guard, and 0008 hot-query indexes/pruning', async () => {
  const { sql, DB } = createTestDb()

  // Security headers on HTTPS /api/health
  const healthRes = await worker.fetch(new Request('https://staff.poliglotta.org/api/health'), { DB })
  expect(healthRes.status).toBe(200)
  expect(healthRes.headers.get('Content-Security-Policy')).toBe("default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  expect(healthRes.headers.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()')
  expect(healthRes.headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains')
  expect(healthRes.headers.get('Cache-Control')).toBe('no-store')

  // 413 guard on oversized Content-Length, 400 on invalid Content-Length
  const tooLarge = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': String(600 * 1024) },
      body: '{}',
    }),
    { DB },
  )
  expect(tooLarge.status).toBe(413)

  const invalidLen = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': 'abc' },
      body: '{}',
    }),
    { DB },
  )
  expect(invalidLen.status).toBe(400)

  // Verify migration 0008 indexes exist in sqlite_master
  const indexNames = new Set(
    (sql.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as Array<{ name: string }>).map((r) => r.name),
  )
  for (const idx of [
    'proposte_status_created',
    'proposte_user_status',
    'inviti_creator_used',
    'editorial_changes_status_created',
    'editorial_changes_record_status',
    'translation_drafts_status_created',
    'translation_drafts_change',
    'teacher_verdicts_teacher',
    'admin_elevated_sessions_expiry',
  ]) {
    expect(indexNames.has(idx), `missing index ${idx}`).toBe(true)
  }

  // Verify prune_expired_elevations trigger removes expired rows on insert
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('u-elev', 'elev@example.org', 's:h', 'admin', 1, '2026-01-01T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni (token, user_id, expires_at) VALUES ('tok-elev-exp', 'u-elev', '2099-01-01T00:00:00.000Z')").run()
  sql.prepare("INSERT INTO sessioni (token, user_id, expires_at) VALUES ('tok-elev-new', 'u-elev', '2099-01-01T00:00:00.000Z')").run()
  sql.prepare("INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES ('n-exp', 'tok-elev-exp', 'u-elev', '2000-01-01T00:00:00.000Z')").run()
  sql.prepare("INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at) VALUES ('tok-elev-exp', 'elev@example.org', '2000-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z')").run()
  sql.prepare("INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES ('n-new', 'tok-elev-new', 'u-elev', '2099-01-01T00:00:00.000Z')").run()

  expect(sql.prepare("SELECT count(*) AS n FROM admin_elevations WHERE nonce='n-exp'").get()).toEqual({ n: 0 })
  expect(sql.prepare("SELECT count(*) AS n FROM admin_elevated_sessions WHERE session_token='tok-elev-exp'").get()).toEqual({ n: 0 })
  expect(sql.prepare("SELECT count(*) AS n FROM admin_elevations WHERE nonce='n-new'").get()).toEqual({ n: 1 })

  sql.close()
})
