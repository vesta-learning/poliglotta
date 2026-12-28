import { expect, test } from 'vitest'
import { createTestDb, createWorkerCaller } from './helpers.ts'

const THIRTY_DAYS_MS = 30 * 24 * 3600 * 1000

function fixture() {
  const { sql, DB } = createTestDb()

  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, 'unused', 'admin', 1, '2026-01-01T00:00:00.000Z')")
    .run('admin-1', 'admin@poliglotta.local')
  sql.prepare("INSERT INTO sessioni VALUES ('admin-tok', 'admin-1', '2099-01-01T00:00:00.000Z')").run()

  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, 'unused', 'editor', 1, '2026-01-01T00:00:00.000Z')")
    .run('editor-1', 'editor@poliglotta.local')
  sql.prepare("INSERT INTO sessioni VALUES ('editor-tok', 'editor-1', '2099-01-01T00:00:00.000Z')").run()

  const call = createWorkerCaller(DB)
  return { call, sql }
}

test('registration creates student account, 30-day session, private profile by default, and rejects duplicates', async () => {
  const { call, sql } = fixture()

  // Registration validation errors
  expect(
    (await call('/api/auth/register', { body: { username: 'ab', email: 'a@b.co', password: 'password123' } })).status,
  ).toBe(400)
  expect(
    (await call('/api/auth/register', { body: { username: 'valid_user', email: 'not-an-email', password: 'password123' } })).status,
  ).toBe(400)
  expect(
    (await call('/api/auth/register', { body: { username: 'valid_user', email: 'a@b.co', password: 'short' } })).status,
  ).toBe(400)

  const before = Date.now()
  const regRes = await call('/api/auth/register', {
    body: {
      username: 'Mario_Rossi',
      email: 'Mario@Example.com',
      password: 'strong-password-1',
    },
  })
  expect(regRes.status).toBe(201)
  const reg = (await regRes.json()) as {
    token: string
    expiresAt: string
    user: { id: string; username: string; email: string; ruolo: string }
  }
  expect(reg.token.length).toBeGreaterThan(20)
  expect(reg.user).toMatchObject({
    username: 'mario_rossi',
    email: 'mario@example.com',
    ruolo: 'student',
  })

  const expiryMs = Date.parse(reg.expiresAt) - before
  expect(expiryMs).toBeGreaterThan(THIRTY_DAYS_MS - 60_000)
  expect(expiryMs).toBeLessThan(THIRTY_DAYS_MS + 60_000)

  // Profile defaults to public_profile = false (0 in DB)
  const meRes = await call('/api/me', { token: reg.token })
  expect(meRes.status).toBe(200)
  const me = (await meRes.json()) as {
    user: { username: string; ruolo: string; public_profile: boolean; website_url: string | null }
  }
  expect(me.user.username).toBe('mario_rossi')
  expect(me.user.ruolo).toBe('student')
  expect(me.user.public_profile).toBe(false)

  const dbProfile = sql
    .prepare('SELECT public_profile FROM user_profiles WHERE user_id = ?')
    .get(reg.user.id) as { public_profile: number }
  expect(dbProfile.public_profile).toBe(0)

  // Duplicate email -> 409
  expect(
    (await call('/api/auth/register', { body: { username: 'other_user', email: 'mario@example.com', password: 'password123' } })).status,
  ).toBe(409)

  // Duplicate username -> 409
  expect(
    (await call('/api/auth/register', { body: { username: 'mario_rossi', email: 'other@example.com', password: 'password123' } })).status,
  ).toBe(409)

  sql.close()
})

test('login works with both email and username and issues ~30-day session', async () => {
  const { call, sql } = fixture()

  const regRes = await call('/api/auth/register', {
    body: { username: 'alice_99', email: 'alice@example.org', password: 'my-secret-password' },
  })
  expect(regRes.status).toBe(201)

  const beforeEmail = Date.now()
  const emailLoginRes = await call('/api/auth/login', {
    body: { email: 'alice@example.org', password: 'my-secret-password' },
  })
  expect(emailLoginRes.status).toBe(200)
  const emailLogin = (await emailLoginRes.json()) as {
    token: string
    expiresAt: string
    user: { email: string; username: string }
  }
  expect(emailLogin.user.email).toBe('alice@example.org')
  expect(emailLogin.user.username).toBe('alice_99')
  const emailTtl = Date.parse(emailLogin.expiresAt) - beforeEmail
  expect(emailTtl).toBeGreaterThan(THIRTY_DAYS_MS - 60_000)
  expect(emailTtl).toBeLessThan(THIRTY_DAYS_MS + 60_000)

  const beforeUsername = Date.now()
  const userLoginRes = await call('/api/auth/login', {
    body: { username: 'ALICE_99', password: 'my-secret-password' },
  })
  expect(userLoginRes.status).toBe(200)
  const userLogin = (await userLoginRes.json()) as {
    token: string
    expiresAt: string
    user: { email: string; username: string }
  }
  expect(userLogin.user.username).toBe('alice_99')
  const userTtl = Date.parse(userLogin.expiresAt) - beforeUsername
  expect(userTtl).toBeGreaterThan(THIRTY_DAYS_MS - 60_000)

  const idLoginRes = await call('/api/auth/login', {
    body: { identifier: 'alice_99', password: 'my-secret-password' },
  })
  expect(idLoginRes.status).toBe(200)

  const badLogin = await call('/api/auth/login', {
    body: { username: 'alice_99', password: 'wrong-password' },
  })
  expect(badLogin.status).toBe(401)

  sql.close()
})

test('cloud progress PUT/GET round-trips cleanly and enforces 500 KB cap', async () => {
  const { call, sql } = fixture()

  const reg = (await (
    await call('/api/auth/register', {
      body: { username: 'learner1', email: 'learner1@example.org', password: 'password123' },
    })
  ).json()) as { token: string }

  // Initially empty
  const emptyRes = await call('/api/me/progress', { token: reg.token })
  expect(emptyRes.status).toBe(200)
  expect(await emptyRes.json()).toEqual({ payload: null, updated_at: null })

  // Save & round-trip
  const progressPayload = { completed: ['present-simple', 'past-simple'], streak: 7, xp: 420 }
  const putRes = await call('/api/me/progress', {
    token: reg.token,
    method: 'PUT',
    body: { payload: progressPayload },
  })
  expect(putRes.status).toBe(200)
  const saved = (await putRes.json()) as { payload: unknown; updated_at: string }
  expect(saved.payload).toEqual(progressPayload)
  expect(saved.updated_at).toBeTruthy()

  const getRes = await call('/api/me/progress', { token: reg.token })
  expect(getRes.status).toBe(200)
  const loaded = (await getRes.json()) as { payload: unknown; updated_at: string }
  expect(loaded.payload).toEqual(progressPayload)
  expect(loaded.updated_at).toBe(saved.updated_at)

  const next = await call('/api/me/progress', {
    token: reg.token, method: 'PUT',
    body: { payload: { xp: 500 }, updated_at: saved.updated_at },
  })
  expect(next.status).toBe(200)
  const updated = await next.json() as { updated_at: string }
  expect(updated.updated_at).not.toBe(saved.updated_at)
  const stale = await call('/api/me/progress', {
    token: reg.token, method: 'PUT',
    body: { payload: { xp: 1 }, updated_at: saved.updated_at },
  })
  expect(stale.status).toBe(409)
  const after = await call('/api/me/progress', { token: reg.token })
  expect(await after.json()).toEqual({ payload: { xp: 500 }, updated_at: updated.updated_at })

  // Oversized payload > 500 KB -> 413
  const huge = { blob: 'x'.repeat(501 * 1024) }
  const hugeRes = await call('/api/me/progress', {
    token: reg.token,
    method: 'PUT',
    body: { payload: huge },
  })
  expect(hugeRes.status).toBe(413)

  // Real repetitive progress snapshot using canonical catalog IDs compresses into PGB2. bitmap envelope
  const sampleLessonIds = (await import('@poliglotta/core')).PROGRESS_CATALOG_V1.lessons.slice(0, 34).filter((x): x is string => Boolean(x))
  const sampleQIds = (await import('@poliglotta/core')).PROGRESS_CATALOG_V1.questions.slice(0, 400).filter((x): x is string => Boolean(x))
  const richProgress = {
    progress: {
      'polyglotta.studio.en.a1.v1': {
        scores: Object.fromEntries(sampleLessonIds.map((slug, i) => [slug, `${i % 10} / 10`])),
        attempts: Object.fromEntries(sampleQIds.map((qid, i) => [qid, (i % 4) + 1])),
        first: Object.fromEntries(sampleQIds.map((qid, i) => [qid, { at: 1767225600000 + i * 60000, ok: i % 3 !== 0 }])),
      },
    },
  }
  const richRes = await call('/api/me/progress', {
    token: reg.token,
    method: 'PUT',
    body: { payload: richProgress, updated_at: updated.updated_at },
  })
  expect(richRes.status).toBe(200)
  const storedRow = sql.prepare('SELECT payload FROM user_progress').get() as { payload: string }
  expect(storedRow.payload.startsWith('PGB2.')).toBe(true)
  expect(storedRow.payload.length).toBeLessThan(JSON.stringify(richProgress).length / 10)
  const richBack = await call('/api/me/progress', { token: reg.token })
  expect(((await richBack.json()) as { payload: unknown }).payload).toEqual(richProgress)

  // Legacy uncompressed JSON row remains readable without migration
  sql.prepare('UPDATE user_progress SET payload = ?').run(JSON.stringify({ legacy: true }))
  const legacyRes = await call('/api/me/progress', { token: reg.token })
  expect(legacyRes.status).toBe(200)
  expect(((await legacyRes.json()) as { payload: unknown }).payload).toEqual({ legacy: true })

  // Incompressible payload exceeding 64 KiB stored cap -> 413
  const rng = new Uint8Array(64 * 1024)
  for (let i = 0; i < rng.length; i += 65_536) crypto.getRandomValues(rng.subarray(i, Math.min(i + 65_536, rng.length)))
  const noisy = { data: Array.from(rng, (b) => b.toString(16).padStart(2, '0')).join('') }
  const noisyRes = await call('/api/me/progress', {
    token: reg.token,
    method: 'PUT',
    body: { payload: noisy, updated_at: updated.updated_at },
  })
  expect(noisyRes.status).toBe(413)

  sql.close()
})

test('profile update validates https URLs, upserts legacy accounts, and toggles public leaderboard safely', async () => {
  const { call, sql } = fixture()

  const pubReg = (await (
    await call('/api/auth/register', {
      body: { username: 'public_contrib', email: 'pub-secret@example.org', password: 'password123' },
    })
  ).json()) as { token: string; user: { id: string } }

  const privReg = (await (
    await call('/api/auth/register', {
      body: { username: 'private_contrib', email: 'priv-secret@example.org', password: 'password123' },
    })
  ).json()) as { token: string; user: { id: string } }

  // Reject non-https URLs
  expect(
    (await call('/api/me/profile', {
      token: pubReg.token,
      method: 'PUT',
      body: { website_url: 'http://example.org' },
    })).status,
  ).toBe(400)
  expect(
    (await call('/api/me/profile', {
      token: pubReg.token,
      method: 'PUT',
      body: { github_url: 'javascript:alert(1)' },
    })).status,
  ).toBe(400)
  expect(
    (await call('/api/me/profile', {
      token: pubReg.token,
      method: 'PUT',
      body: { linkedin_url: 'ftp://linkedin.com/in/test' },
    })).status,
  ).toBe(400)

  // Schemeless URLs normalize automatically to https://
  const normRes = await call('/api/me/profile', {
    token: pubReg.token,
    method: 'PUT',
    body: { website_url: 'mario.example.org', github_url: 'github.com/mario-dev' },
  })
  expect(normRes.status).toBe(200)
  const normData = (await normRes.json()) as { profile: { website_url: string; github_url: string } }
  expect(normData.profile.website_url).toBe('https://mario.example.org')
  expect(normData.profile.github_url).toBe('https://github.com/mario-dev')

  // Bare GitHub username normalizes to https://github.com/<user>
  const ghUserRes = await call('/api/me/profile', {
    token: pubReg.token,
    method: 'PUT',
    body: { github_url: 'octocat' },
  })
  expect(ghUserRes.status).toBe(200)
  expect(((await ghUserRes.json()) as { profile: { github_url: string } }).profile.github_url).toBe('https://github.com/octocat')

  // Compact 16x16 pixel-art avatar saves, returns via /api/me, rejects invalid strings, and clears on null
  const samplePx = 'PX1:112233ffffff:' + '01'.repeat(128)
  expect(
    (await call('/api/me/profile', { token: pubReg.token, method: 'PUT', body: { avatar_px: 'invalid' } })).status,
  ).toBe(400)
  expect(
    (await call('/api/me/profile', { token: pubReg.token, method: 'PUT', body: { avatar_px: samplePx } })).status,
  ).toBe(200)
  const mePx = (await (await call('/api/me', { token: pubReg.token })).json()) as { user: { avatar_px: string | null } }
  expect(mePx.user.avatar_px).toBe(samplePx)
  expect(
    (await call('/api/me/profile', { token: pubReg.token, method: 'PUT', body: { avatar_px: null } })).status,
  ).toBe(200)
  const meCleared = (await (await call('/api/me', { token: pubReg.token })).json()) as { user: { avatar_px: string | null } }
  expect(meCleared.user.avatar_px).toBeNull()
  expect(
    (await call('/api/me/profile', {
      token: pubReg.token,
      method: 'PUT',
      body: { bio: 'a'.repeat(241) },
    })).status,
  ).toBe(400)

  // Accept valid https URLs and opt in to public profile
  const updRes = await call('/api/me/profile', {
    token: pubReg.token,
    method: 'PUT',
    body: {
      public_profile: true,
      website_url: 'https://mario.example.org',
      github_url: 'https://github.com/mario',
      linkedin_url: 'https://www.linkedin.com/in/mario',
      bio: 'Docente di inglese',
    },
  })
  expect(updRes.status).toBe(200)
  const upd = (await updRes.json()) as {
    profile: { public_profile: boolean; website_url: string; bio: string }
  }
  expect(upd.profile.public_profile).toBe(true)
  expect(upd.profile.website_url).toBe('https://mario.example.org')
  expect(upd.profile.bio).toBe('Docente di inglese')

  // Legacy account (no user_profiles row) can upsert cleanly
  const legacyRes = await call('/api/me/profile', {
    token: 'editor-tok',
    method: 'PUT',
    body: { public_profile: false, bio: 'Legacy editor' },
  })
  expect(legacyRes.status).toBe(200)

  // Seed approved proposals and revisions:
  // public_contrib:
  //   - prop-1 (approved, NO revision row) -> +1
  //   - prop-2 (approved, linked active revision rev-2) -> +1 (no double count)
  //   - prop-3 (approved, linked reverted revision rev-3) -> 0
  //   - rev-4 (direct active revision, no proposal_id) -> +1
  //   Total expected = 3
  sql
    .prepare("INSERT INTO proposte VALUES ('prop-1', ?, 's1', 'item', '{}', 'approved', '2026-01-01')")
    .run(pubReg.user.id)
  sql
    .prepare("INSERT INTO proposte VALUES ('prop-2', ?, 's2', 'item', '{}', 'approved', '2026-01-02')")
    .run(pubReg.user.id)
  sql
    .prepare("INSERT INTO proposte VALUES ('prop-3', ?, 's3', 'item', '{}', 'approved', '2026-01-03')")
    .run(pubReg.user.id)
  sql
    .prepare("INSERT INTO content_revisions VALUES ('rev-2', 's2', 'item', ?, 'admin-1', 'prop-2', NULL, '{}', '2026-01-02', NULL, NULL, NULL)")
    .run(pubReg.user.id)
  sql
    .prepare("INSERT INTO content_revisions VALUES ('rev-3', 's3', 'item', ?, 'admin-1', 'prop-3', NULL, '{}', '2026-01-03', '2026-01-04', 'admin-1', 'reverted')")
    .run(pubReg.user.id)
  sql
    .prepare("INSERT INTO content_revisions VALUES ('rev-4', 's4', 'question', ?, 'admin-1', NULL, NULL, '{}', '2026-01-04', NULL, NULL, NULL)")
    .run(pubReg.user.id)

  // private_contrib has 5 approved proposals but public_profile = 0 -> must NOT appear
  for (let i = 0; i < 5; i++) {
    sql
      .prepare("INSERT INTO proposte VALUES (?, ?, 's1', 'item', '{}', 'approved', '2026-01-01')")
      .run(`priv-prop-${i}`, privReg.user.id)
  }

  sql.prepare("UPDATE content_revisions SET item_slug='de-sein' WHERE id='rev-4'").run()
  for (const [course, contributions] of [['de', 1], ['en', 2]]) {
    const result = await call('/api/leaderboard?course=' + course)
    expect(await result.json()).toMatchObject({ leaderboard: [{ username: 'public_contrib', contributions }] })
  }
  // PUBLIC leaderboard endpoint (no auth header)
  const lbRes = await call('/api/leaderboard')
  expect(lbRes.status).toBe(200)
  const rawText = await lbRes.text()
  expect(rawText).not.toContain('email')
  expect(rawText).not.toContain('password_hash')
  expect(rawText).not.toContain('pub-secret@example.org')
  expect(rawText).not.toContain('priv-secret@example.org')
  const lb = JSON.parse(rawText) as {
    leaderboard: Array<{
      username: string
      ruolo: string
      contributions: number
      website_url: string | null
      github_url: string | null
      linkedin_url: string | null
      bio: string | null
    }>
  }
  expect(lb.leaderboard).toEqual([
    {
      username: 'public_contrib',
      ruolo: 'student',
      contributions: 3,
      courses: ['de','en'],
      website_url: 'https://mario.example.org',
      github_url: 'https://github.com/mario',
      linkedin_url: 'https://www.linkedin.com/in/mario',
      bio: 'Docente di inglese',
      reputation: {
        level: 1,
        badge: 'Apprendista',
        ring: 'slate',
        icon: 'seed',
        credibility: 1,
        xp: 0,
        votes_aligned: 0,
        votes_misaligned: 0,
        teacher_agreements: 0,
        next_level_xp: 100,
      },
    },
  ])

  const profile = await call('/api/me/profile', {
    token: pubReg.token, method: 'PUT', body: {languages: {studying: ['de','de'], known: ['it']}},
  })
  expect(profile.status).toBe(200)
  expect(await (await call('/api/leaderboard')).json()).toMatchObject({
    leaderboard: [{languages: {studying: ['de'],known: ['it']}}],
  })
  sql.close()
})

test('admin user list, search, and role promotion enforce RBAC', async () => {
  const { call, sql } = fixture()

  const studentReg = (await (
    await call('/api/auth/register', {
      body: { username: 'prof_giulia', email: 'giulia@school.it', password: 'password123' },
    })
  ).json()) as { token: string; user: { id: string } }

  // Unauthenticated -> 401
  expect((await call('/api/admin/users')).status).toBe(401)
  expect((await call(`/api/admin/users/${studentReg.user.id}/role`, { body: { ruolo: 'teacher' } })).status).toBe(401)

  // Non-admin (student & editor) -> 403
  expect((await call('/api/admin/users', { token: studentReg.token })).status).toBe(403)
  expect((await call('/api/admin/users', { token: 'editor-tok' })).status).toBe(403)
  expect(
    (await call(`/api/admin/users/${studentReg.user.id}/role`, {
      token: studentReg.token,
      body: { ruolo: 'admin' },
    })).status,
  ).toBe(403)
  expect(
    (await call(`/api/admin/users/${studentReg.user.id}/role`, {
      token: 'editor-tok',
      body: { ruolo: 'teacher' },
    })).status,
  ).toBe(403)

  // Admin searches by substring
  const searchRes = await call('/api/admin/users?q=giulia', { token: 'admin-tok' })
  expect(searchRes.status).toBe(200)
  const searchData = (await searchRes.json()) as {
    users: Array<{ id: string; username: string | null; email: string; ruolo: string }>
  }
  expect(searchData.users).toHaveLength(1)
  expect(searchData.users[0]).toMatchObject({
    id: studentReg.user.id,
    username: 'prof_giulia',
    email: 'giulia@school.it',
    ruolo: 'student',
  })

  // Invalid role -> 400
  expect(
    (await call(`/api/admin/users/${studentReg.user.id}/role`, {
      token: 'admin-tok',
      body: { ruolo: 'superadmin' },
    })).status,
  ).toBe(400)

  // Missing user -> 404
  expect(
    (await call('/api/admin/users/does-not-exist/role', {
      token: 'admin-tok',
      body: { ruolo: 'moderator' },
    })).status,
  ).toBe(404)

  // Promote student -> teacher -> moderator
  const teacherRes = await call(`/api/admin/users/${studentReg.user.id}/role`, {
    token: 'admin-tok',
    body: { ruolo: 'teacher' },
  })
  expect(teacherRes.status).toBe(200)
  expect(await teacherRes.json()).toEqual({ id: studentReg.user.id, ruolo: 'teacher', ruoli: ['teacher'] })

  const modRes = await call(`/api/admin/users/${studentReg.user.id}/role`, {
    token: 'admin-tok',
    body: { ruolo: 'moderator' },
  })
  expect(modRes.status).toBe(200)
  expect(await modRes.json()).toEqual({ id: studentReg.user.id, ruolo: 'moderator', ruoli: ['moderator'] })

  const meAfter = (await (await call('/api/me', { token: studentReg.token })).json()) as {
    user: { ruolo: string }
  }
  expect(meAfter.user.ruolo).toBe('moderator')

  // Worker /admin redirects to unified /dashboard/ which includes Utenti & Ruoli without innerHTML
  const redir = await call('/admin')
  expect(redir.status).toBe(302)
  expect(redir.headers.get('Location')).toBe('https://poliglotta.org/dashboard/')
  const { readFileSync } = await import('node:fs')
  const staffSrc = readFileSync('scripts/ui/staff-page-client.js', 'utf8')
  const staffI18n = readFileSync('scripts/ui/staff-i18n.js', 'utf8')
  expect(staffSrc + '\n' + staffI18n).toContain('Utenti & Ruoli')
  expect(staffSrc).not.toContain('innerHTML')

  sql.close()
})

test('email-free registration issues a one-time recovery code that rotates on account recovery', async () => {
  const { call, sql } = fixture()

  const regRes = await call('/api/auth/register', {
    body: { username: 'privacy_user', password: 'initial-password-1' },
  })
  expect(regRes.status).toBe(201)
  const regBody = (await regRes.json()) as {
    token: string
    recovery_code: string
    user: { id: string; username: string; ruolo: string }
  }
  expect(regBody.recovery_code).toMatch(/^PG-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  expect(regBody.user.username).toBe('privacy_user')
  expect(regBody.user.ruolo).toBe('student')

  // Wrong recovery code rejected
  expect(
    (
      await call('/api/auth/recover', {
        body: {
          username: 'privacy_user',
          recovery_code: 'PG-AAAA-BBBB-CCCC-DDDD',
          new_password: 'new-password-2',
        },
      })
    ).status,
  ).toBe(401)

  // Valid recovery code resets password, invalidates old code & old session, and returns a new recovery code
  const recRes = await call('/api/auth/recover', {
    body: {
      username: 'privacy_user',
      recovery_code: regBody.recovery_code,
      new_password: 'new-password-2',
    },
  })
  expect(recRes.status).toBe(200)
  const recBody = (await recRes.json()) as { token: string; recovery_code: string }
  expect(recBody.recovery_code).toMatch(/^PG-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  expect(recBody.recovery_code).not.toBe(regBody.recovery_code)

  // Old session and old recovery code are invalidated
  expect((await call('/api/me', { token: regBody.token })).status).toBe(401)
  expect(
    (
      await call('/api/auth/recover', {
        body: {
          username: 'privacy_user',
          recovery_code: regBody.recovery_code,
          new_password: 'another-password-3',
        },
      })
    ).status,
  ).toBe(401)

  // Login with new password succeeds
  const loginRes = await call('/api/auth/login', {
    body: { username: 'privacy_user', password: 'new-password-2' },
  })
  expect(loginRes.status).toBe(200)

  sql.close()
})

test('username-only registration enables submission without granting moderation access', async () => {
  const { call, sql } = fixture()
  const body = { domandaId: 'subject-pronouns', messaggio: 'Check the pronoun' }
  expect((await call('/api/reports', { body })).status).toBe(401)
  const registration = await call('/api/auth/register', { body: { username: 'student_qa', password: 'testing-only-123' } })
  expect(registration.status).toBe(201)
  const { token } = await registration.json() as { token: string }
  expect((await call('/api/reports', { token, body })).status).toBe(200)
  expect((await call('/api/reports', { token })).status).toBe(403)
  expect(sql.prepare('SELECT messaggio FROM segnalazioni').get()?.messaggio).toBe(body.messaggio)
})

test('admin user activity, safe delete/anonymize, and contributor translator token', async () => {
  const { call, sql } = fixture()
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('clean-u', 'clean@poliglotta.local', 'unused', 'student', 0, '2026-01-02T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('clean-tok', 'clean-u', '2099-01-01T00:00:00.000Z')").run()
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('contrib-u', 'contrib@poliglotta.local', 'unused', 'contributor', 0, '2026-01-02T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('contrib-tok', 'contrib-u', '2099-01-01T00:00:00.000Z')").run()
  sql
    .prepare(
      "INSERT INTO content_revisions (id, item_slug, tipo, author_id, approved_by, proposal_id, prev_payload, next_payload, created_at) " +
      "VALUES ('rev-u1', 'subject-pronouns', 'item', 'editor-1', 'admin-1', NULL, '{}', '{}', '2026-01-03T00:00:00.000Z')",
    )
    .run()

  // Admin lists users with suspended/xp/level metadata
  const listRes = await call('/api/admin/users', { token: 'admin-tok' })
  expect(listRes.status).toBe(200)
  const listBody = (await listRes.json()) as { users: { id: string; suspended: boolean; xp: number }[] }
  expect(listBody.users.some((u) => u.id === 'clean-u' && u.suspended === false && u.xp === 0)).toBe(true)

  // Activity endpoint is admin-only
  expect((await call('/api/admin/users/editor-1/activity', { token: 'editor-tok' })).status).toBe(403)
  const actRes = await call('/api/admin/users/editor-1/activity', { token: 'admin-tok' })
  expect(actRes.status).toBe(200)
  const actBody = (await actRes.json()) as { content_revisions: { id: string }[] }
  expect(actBody.content_revisions).toHaveLength(1)

  // Delete guards: cannot delete self or another admin
  expect((await call('/api/admin/users/admin-1', { token: 'admin-tok', method: 'DELETE' })).status).toBe(400)
  expect((await call('/api/admin/users/clean-u', { token: 'editor-tok', method: 'DELETE' })).status).toBe(403)

  // Hard delete user with no FK history
  const delClean = await call('/api/admin/users/clean-u', { token: 'admin-tok', method: 'DELETE' })
  expect(delClean.status).toBe(200)
  expect(((await delClean.json()) as { mode: string }).mode).toBe('hard')
  expect(sql.prepare('SELECT id FROM utenti WHERE id = ?').get('clean-u')).toBeUndefined()

  // Anonymize user with revision history
  const delHist = await call('/api/admin/users/editor-1', { token: 'admin-tok', method: 'DELETE' })
  expect(delHist.status).toBe(200)
  expect(((await delHist.json()) as { mode: string }).mode).toBe('anonymized')
  const anon = sql.prepare('SELECT email, ruolo FROM utenti WHERE id = ?').get('editor-1') as { email: string; ruolo: string }
  expect(anon.email).toBe('deleted-editor-1@deleted.local')
  expect(anon.ruolo).toBe('student')

  // Contributor can self-issue a translation-only LLM token
  const tokRes = await call('/api/me/translator-token', { token: 'contrib-tok', method: 'POST', body: { name: 'hindi-llm' } })
  expect(tokRes.status).toBe(201)
  const tokBody = (await tokRes.json()) as { token: string; scopes: string[] }
  expect(tokBody.token.startsWith('pg_agent_')).toBe(true)
  expect(tokBody.scopes).toEqual(['translations:read', 'translations:write'])

  // Token works on manifest, blocked on reports
  expect((await call('/api/agent/manifest', { token: tokBody.token })).status).toBe(200)
  expect((await call('/api/agent/reports', { token: tokBody.token })).status).toBe(403)

  // Student cannot issue a translator token
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('stud-u', 'stud@poliglotta.local', 'unused', 'student', 0, '2026-01-02T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('stud-tok', 'stud-u', '2099-01-01T00:00:00.000Z')").run()
  expect((await call('/api/me/translator-token', { token: 'stud-tok', method: 'POST', body: {} })).status).toBe(403)

  sql.close()
})

test('signup ceiling leaves existing profiles and sessions usable', async () => {
  const { call, sql } = fixture()
  sql.exec(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<1998)
    INSERT INTO utenti SELECT 'u'||i, 'u'||i||'@example.org', 'unused', 'student', 0, '2026-01-01' FROM n`)
  const result = await call('/api/auth/register', {body:{username:'over_limit',password:'password123'}})
  expect(result.status).toBe(503)
  expect(sql.prepare('SELECT count(*) AS n FROM utenti').get()?.n).toBe(2000)
  expect((await call('/api/me/progress',{token:'admin-tok'})).status).toBe(200)
})

test('admits the 2000th account, keeps sign-in working and prunes expired sessions only', async () => {
  const { call, sql } = fixture()
  sql.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<1997)
    INSERT INTO utenti SELECT 'user'||i, 'user'||i||'@example.org','unused','student',0,'2026-01-01' FROM n;
    INSERT INTO sessioni VALUES ('expired','admin-1','2020-01-01T00:00:00.000Z');`)
  const body = { username:'last_student', password:crypto.randomUUID() }
  expect((await call('/api/auth/register',{body})).status).toBe(201)
  expect((await call('/api/auth/register',{body:{...body,username:'over_limit'}})).status).toBe(503)
  expect((await call('/api/auth/login',{body})).status).toBe(200)
  expect(sql.prepare("SELECT count(*) n FROM utenti").get()?.n).toBe(2000)
  expect(sql.prepare("SELECT token FROM sessioni WHERE token='expired'").get()).toBeUndefined()
  expect(sql.prepare("SELECT token FROM sessioni WHERE token='admin-tok'").get()).toBeDefined()
})

test('recovery rotates codes, revokes sessions across two devices, preserves progress, and revokes contributor token separately', async () => {
  const { call, sql } = fixture()

  const reg = (await (
    await call('/api/auth/register', {
      body: { username: 'two_device_user', password: 'initial-password-1' },
    })
  ).json()) as { token: string; recovery_code: string }

  // Second device login
  const devB = (await (
    await call('/api/auth/login', {
      body: { username: 'two_device_user', password: 'initial-password-1' },
    })
  ).json()) as { token: string }

  // Save cloud progress from Device A
  const progress = { progress: { 'polyglotta.studio.en.a1.v1': { scores: { 'be-positive': '9 / 10' } } } }
  const saveRes = await call('/api/me/progress', {
    token: reg.token,
    method: 'PUT',
    body: { payload: progress },
  })
  expect(saveRes.status).toBe(200)

  // Issue personal contributor token (pg_pat_*)
  const patRes = await call('/api/me/contrib-token', {
    token: reg.token,
    method: 'POST',
    body: { name: 'Laptop helper' },
  })
  expect(patRes.status).toBe(201)
  const pat = (await patRes.json()) as { id: string; token: string }

  // Recover account -> rotates recovery code and invalidates both Device A and Device B sessions
  const recRes = await call('/api/auth/recover', {
    body: {
      username: 'two_device_user',
      recovery_code: reg.recovery_code,
      new_password: 'rotated-password-2',
    },
  })
  expect(recRes.status).toBe(200)
  const rec = (await recRes.json()) as { token: string; recovery_code: string }
  expect(rec.recovery_code).not.toBe(reg.recovery_code)

  // Old recovery code rejected
  expect(
    (
      await call('/api/auth/recover', {
        body: {
          username: 'two_device_user',
          recovery_code: reg.recovery_code,
          new_password: 'third-password-3',
        },
      })
    ).status,
  ).toBe(401)

  // Old sessions from both devices rejected
  expect((await call('/api/me', { token: reg.token })).status).toBe(401)
  expect((await call('/api/me', { token: devB.token })).status).toBe(401)

  // Saved study progress remains completely intact on recovered session
  const restored = (await (await call('/api/me/progress', { token: rec.token })).json()) as { payload: unknown }
  expect(restored.payload).toEqual(progress)

  // Contributor token revocation is verified independently
  expect((await call('/api/me/contrib-tokens', { token: rec.token })).status).toBe(200)
  const revokeRes = await call(`/api/me/contrib-tokens/${pat.id}/revoke`, {
    token: rec.token,
    method: 'POST',
    body: {},
  })
  expect(revokeRes.status).toBe(200)
  expect((await call('/api/contrib/tasks', { token: pat.token })).status).toBe(401)

  sql.close()
})

test('concurrent signup bursts enforce rate window, prune expired rate_limits, and guard the 2000-account cap', async () => {
  const { call, sql } = fixture()

  // Seed 20 expired rate-limit entries; fresh signup window prunes up to 16 boundedly
  const insertExpired = sql.prepare('INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 5, 1000)')
  for (let i = 0; i < 20; i++) insertExpired.run(`auth_register:old-${i}`)

  const burstHeaders = { 'CF-Connecting-IP': '198.51.100.42' }
  const first = await call('/api/auth/register', {
    headers: burstHeaders,
    rateLimitMax: '2',
    body: { username: 'burst_one', password: 'password123' },
  })
  expect(first.status).toBe(201)
  const remainingExpired = (sql.prepare('SELECT count(*) AS n FROM rate_limits WHERE reset_at = 1000').get() as { n: number }).n
  expect(remainingExpired).toBe(4)

  const second = await call('/api/auth/register', {
    headers: burstHeaders,
    rateLimitMax: '2',
    body: { username: 'burst_two', password: 'password123' },
  })
  expect(second.status).toBe(201)

  const third = await call('/api/auth/register', {
    headers: burstHeaders,
    rateLimitMax: '2',
    body: { username: 'burst_three', password: 'password123' },
  })
  expect(third.status).toBe(429)
  expect(Number(third.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

  // Shared network: different IP still succeeds up to the 2000-account boundary
  sql.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<1995)
    INSERT INTO utenti SELECT 'cap'||i, 'cap'||i||'@example.org', 'unused', 'student', 0, '2026-01-01' FROM n`)
  const results = await Promise.all([
    call('/api/auth/register', { headers: { 'CF-Connecting-IP': '198.51.100.51' }, body: { username: 'cap_a', password: 'password123' } }),
    call('/api/auth/register', { headers: { 'CF-Connecting-IP': '198.51.100.52' }, body: { username: 'cap_b', password: 'password123' } }),
  ])
  expect(results.map((r) => r.status).sort()).toEqual([201, 503])
  expect((sql.prepare('SELECT count(*) AS n FROM utenti').get() as { n: number }).n).toBe(2000)

  sql.close()
})

test('admin users pagination, profile fields, locked admin role, and progress reset endpoints', async () => {
  const { call, sql } = fixture()
  sql.prepare('INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, ?, 1, ?)').run(
    'adm-1',
    'admin@example.org',
    'x:y',
    'admin',
    '2026-01-01T00:00:00.000Z',
  )
  sql.prepare('INSERT INTO sessioni (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    'adm-tok',
    'adm-1',
    '2099-01-01T00:00:00.000Z',
  )

  const regRes = await call('/api/auth/register', {
    body: { username: 'rich_learner', password: 'password123' },
  })
  const reg = (await regRes.json()) as { token: string; user: { id: string } }
  const pxArt = 'PX1:' + '112233445566' + ':' + '0'.repeat(256)

  // Save profile with bio, avatar_px, and languages
  const profRes = await call('/api/me/profile', {
    method: 'PUT',
    token: reg.token,
    body: {
      bio: 'Hello poliglotta!',
      avatar_px: pxArt,
      languages: { studying: ['de'], known: ['it'] },
    },
  })
  expect(profRes.status).toBe(200)

  // Paginated list includes pagination metadata and profile fields
  const listRes = await call('/api/admin/users?page=1&limit=20', { token: 'adm-tok' })
  expect(listRes.status).toBe(200)
  const listData = (await listRes.json()) as {
    users: Array<{ id: string; bio: string | null; avatar_px: string | null; languages: { studying: string[]; known: string[] } | null }>
    total: number
    page: number
    page_size: number
    total_pages: number
  }
  expect(listData.page).toBe(1)
  expect(listData.page_size).toBe(20)
  expect(listData.total).toBeGreaterThanOrEqual(2)
  expect(listData.total_pages).toBeGreaterThanOrEqual(1)
  const found = listData.users.find((u) => u.id === reg.user.id)
  expect(found).toMatchObject({
    bio: 'Hello poliglotta!',
    avatar_px: pxArt,
    languages: { studying: ['de'], known: ['it'] },
  })

  // Granting admin to non-admin is rejected (400)
  const grantAdmin = await call(`/api/admin/users/${reg.user.id}/role`, {
    token: 'adm-tok',
    body: { ruoli: ['editor', 'admin'] },
  })
  expect(grantAdmin.status).toBe(400)

  // Removing admin from admin is rejected (400)
  const removeAdmin = await call('/api/admin/users/adm-1/role', {
    token: 'adm-tok',
    body: { ruoli: ['editor'] },
  })
  expect(removeAdmin.status).toBe(400)

  // Save and clear own cloud progress via DELETE /api/me/progress
  const saveSelf = await call('/api/me/progress', {
    method: 'PUT',
    token: reg.token,
    body: { payload: { progress: { 'polyglotta.en.a1': { v: 1 } } }, updated_at: null },
  })
  expect(saveSelf.status).toBe(200)
  const delSelf = await call('/api/me/progress', { method: 'DELETE', token: reg.token })
  expect(delSelf.status).toBe(200)
  expect(await delSelf.json()).toEqual({ ok: true, cleared: true })
  const afterSelf = (await (await call('/api/me/progress', { method: 'GET', token: reg.token })).json()) as {
    payload: unknown
    updated_at: unknown
  }
  expect(afterSelf).toEqual({ payload: null, updated_at: null })

  // Save again, verify non-admin gets 403 on admin progress delete, admin gets 200
  const saveAgain = await call('/api/me/progress', {
    method: 'PUT',
    token: reg.token,
    body: { payload: { progress: { 'polyglotta.de.a1': { v: 2 } } }, updated_at: null },
  })
  expect(saveAgain.status).toBe(200)
  const nonAdminDel = await call(`/api/admin/users/${reg.user.id}/progress`, {
    method: 'DELETE',
    token: reg.token,
  })
  expect(nonAdminDel.status).toBe(403)
  const adminDel = await call(`/api/admin/users/${reg.user.id}/progress`, {
    method: 'DELETE',
    token: 'adm-tok',
  })
  expect(adminDel.status).toBe(200)
  expect(await adminDel.json()).toEqual({ ok: true, id: reg.user.id, cleared: true })
  const afterAdmin = (await (await call('/api/me/progress', { method: 'GET', token: reg.token })).json()) as {
    payload: unknown
    updated_at: unknown
  }
  expect(afterAdmin).toEqual({ payload: null, updated_at: null })

  sql.close()
})
