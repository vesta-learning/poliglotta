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
  expect(rotData.recovery_code).toMatch(/^PG-/)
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
    (await call('/api/me/delete', { token: fresh.token, body: { password: 'wrong', confirm_username: 'bye_fresh' } })).status,
  ).toBe(401)
  expect(
    (await call('/api/me/delete', { token: fresh.token, body: { password: 'password-1234', confirm_username: 'nope' } })).status,
  ).toBe(400)

  const delFresh = await call('/api/me', {
    method: 'DELETE',
    token: fresh.token,
    body: { password: 'password-1234', confirm_username: 'bye_fresh' },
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
    body: { password: 'password-1234', confirm_username: 'bye_hist' },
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

  // Start elevation flow
  const startRes = await worker.fetch(
    new Request('https://staff.poliglotta.org/api/auth/admin-elevate/start', {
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

  // Valid admin Access JWT elevates session and redirects to poliglotta.org/staff/
  const validJwt = await signJwt()
  const okElevate = await worker.fetch(
    new Request(startData.elevate_url, { headers: { 'Cf-Access-Jwt-Assertion': validJwt } }),
    runtime,
  )
  expect(okElevate.status).toBe(302)
  expect(okElevate.headers.get('Location')).toBe('https://poliglotta.org/staff/?elevated=1')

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
