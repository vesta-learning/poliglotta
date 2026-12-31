import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { createTestDb } from './helpers.ts'
import { isAdminAccessPartiallyConfigured, requireAdminZeroTrust } from '../src/access.ts'
import { FsBackend, GitHubBackend } from '../src/backend/storage.ts'
import { pruneExpiredAuthState } from '../src/rate-limit.ts'
import { changeEditor } from '../src/routes/editors.ts'
import { handleCreaSegnalazione, handleEliminaSegnalazione, handleRisolviSegnalazione } from '../src/routes/reports.ts'
import { handleRollbackRevision } from '../src/routes/revisions.ts'
import { handleSalvaItem } from '../src/routes/items.ts'
import { handleTeacherVerdict, recomputeUserXp } from '../src/routes/reputation.ts'
import { handleLogoutAll } from '../src/routes/security.ts'
import { editorial } from '../src/routes/translations.ts'
import { handleAdminListUsers, handleAdminSetUserRole } from '../src/routes/users.ts'

function setupDb() {
  const { sql, DB } = createTestDb({ doubleApplySchema: false })
  const now = new Date().toISOString()
  for (const [id, email, ruolo] of [
    ['admin-1', 'admin@example.org', 'admin'],
    ['mod-1', 'mod@example.org', 'moderator'],
    ['stu-1', 'student@example.org', 'student'],
  ] as const) {
    sql
      .prepare('INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, ?, 1, ?)')
      .run(id, email, 'locked:test', ruolo, now)
  }
  return { sql, db: DB }
}

describe('RBAC audit hardening', () => {
  it('allows moderators to resolve/reopen/delete reports, blocks students, and rejects malformed JSON', async () => {
    const { sql, db } = setupDb()
    try {
      const unauth = await handleCreaSegnalazione(
        new Request('https://staff.example.org/api/reports', {
          method: 'POST',
          body: JSON.stringify({ domandaId: 'q-1', messaggio: 'Refuso' }),
        }),
        db,
      )
      expect(unauth.status).toBe(401)

      const bad = await handleCreaSegnalazione(
        new Request('https://staff.example.org/api/reports', { method: 'POST', body: '{bad-json' }),
        db,
        { id: 'stu-1' },
      )
      expect(bad.status).toBe(400)

      const created = await handleCreaSegnalazione(
        new Request('https://staff.example.org/api/reports', {
          method: 'POST',
          body: JSON.stringify({ domandaId: '  q-1  ', messaggio: '  Refuso  ' }),
        }),
        db,
        { id: 'stu-1' },
      )
      expect(created.status).toBe(200)
      const { id } = (await created.json()) as { id: string }

      // Student cannot resolve or delete
      expect((await handleRisolviSegnalazione(id, db, { id: 'stu-1', ruolo: 'student' })).status).toBe(403)
      expect((await handleEliminaSegnalazione(id, db, { id: 'stu-1', ruolo: 'student' })).status).toBe(403)

      // Moderator can resolve, reopen, and delete
      const resOk = await handleRisolviSegnalazione(
        id,
        db,
        { id: 'mod-1', ruolo: 'moderator' },
        new Request(`https://staff.example.org/api/reports/${id}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ status: 'resolved' }),
        }),
      )
      expect(resOk.status).toBe(200)
      expect((await resOk.json() as { status: string }).status).toBe('resolved')

      const reopenOk = await handleRisolviSegnalazione(
        id,
        db,
        { id: 'mod-1', ruolo: 'moderator' },
        new Request(`https://staff.example.org/api/reports/${id}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ status: 'open' }),
        }),
      )
      expect(reopenOk.status).toBe(200)
      expect((await reopenOk.json() as { status: string }).status).toBe('open')

      const delOk = await handleEliminaSegnalazione(id, db, { id: 'mod-1', ruolo: 'moderator' })
      expect(delOk.status).toBe(200)
      expect((await handleEliminaSegnalazione(id, db, { id: 'mod-1', ruolo: 'moderator' })).status).toBe(404)
    } finally {
      sql.close()
    }
  })

  it('redacts user emails from moderator listings and blocks sole-admin self-demotion', async () => {
    const { sql, db } = setupDb()
    try {
      const modList = await handleAdminListUsers(
        new Request('https://staff.example.org/api/admin/users'),
        db,
        { id: 'mod-1', email: 'mod@example.org', ruolo: 'moderator', trusted: true },
      )
      expect(modList.status).toBe(200)
      const modBody = (await modList.json()) as { users: Array<{ email?: string }> }
      expect(modBody.users.length).toBe(3)
      for (const u of modBody.users) expect(u.email).toBeUndefined()

      const adminList = await handleAdminListUsers(
        new Request('https://staff.example.org/api/admin/users'),
        db,
        { id: 'admin-1', email: 'admin@example.org', ruolo: 'admin', trusted: true },
      )
      const adminBody = (await adminList.json()) as { users: Array<{ email?: string }> }
      expect(adminBody.users.some((u) => u.email === 'student@example.org')).toBe(true)

      const selfDemote = await handleAdminSetUserRole(
        'admin-1',
        new Request('https://staff.example.org/api/admin/users/admin-1/role', {
          method: 'POST',
          body: JSON.stringify({ ruoli: ['editor'] }),
        }),
        db,
        { id: 'admin-1', email: 'admin@example.org', ruolo: 'admin', trusted: true },
      )
      expect(selfDemote.status).toBe(400)
    } finally {
      sql.close()
    }
  })

  it('blocks an admin from self-approving translation drafts minted by their own agent token', async () => {
    const { sql, db } = setupDb()
    try {
      const now = new Date().toISOString()
      sql
        .prepare(
          "INSERT INTO agent_tokens (id, name, token_hash, scopes, created_by, created_at) VALUES ('tok-self', 'Self', 'h1', 'translations:read,translations:write', 'admin-1', ?)",
        )
        .run(now)
      sql
        .prepare(
          "INSERT INTO editorial_changes (id, author, record_id, revision, source_locale, content, reason, status, created_at) VALUES ('chg-1', 'mod-1', 'be-positive', '0123456789abcdef', 'en', '{\"en\":\"Use be.\"}', 'Fix', 'approved', ?)",
        )
        .run(now)
      sql
        .prepare(
          "INSERT INTO translation_drafts (id, change_id, locale, content, agent_id, status, created_at) VALUES ('dr-1', 'chg-1', 'de', 'Verwende be.', 'tok-self', 'pending', ?)",
        )
        .run(now)

      const res = await editorial(
        new Request('https://staff.example.org/api/editorial/decision', {
          method: 'POST',
          body: JSON.stringify({ kind: 'translation', id: 'dr-1', status: 'approved' }),
        }),
        db,
        { id: 'admin-1', email: 'admin@example.org', ruolo: 'admin', trusted: true },
      )
      expect(res.status).toBe(409)
    } finally {
      sql.close()
    }
  })

  it('resolves taxonomy <category>/ subdirectories in FsBackend and fails loudly on GitHubBackend PUT errors', async () => {
    const contentRoot = fileURLToPath(new URL('../../../content', import.meta.url))
    const fsBackend = new FsBackend(contentRoot)
    const item = await fsBackend.leggiItem('be-positive', 'en')
    expect(item).not.toBeNull()
    expect(await fsBackend.leggiItem('../invalid', 'en')).toBeNull()
    await expect(fsBackend.salvaItem('../invalid', { id: 'x' }, 'en')).rejects.toThrow(/Invalid slug/)

    const origFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const method = init?.method || 'GET'
      const u = String(url)
      if (method === 'PUT') return new Response('Server exploded', { status: 500 })
      if (u.includes('raw.githubusercontent.com') && u.includes('/foundations/')) {
        return new Response('id: be-positive', { status: 200 })
      }
      if (u.includes('api.github.com/repos/') && !u.includes('?ref=')) {
        return new Response(JSON.stringify({ sha: 'abc123' }), { status: 200 })
      }
      if (u.includes('?ref=')) {
        return new Response(JSON.stringify([{ name: 'foundations', type: 'dir' }]), { status: 200 })
      }
      return new Response('Not found', { status: 404 })
    }) as typeof fetch
    try {
      const gh = new GitHubBackend('vesta-learning/poliglotta', 'tok-test', 'main')
      const loaded = await gh.leggiItem('be-positive', 'en')
      expect(loaded?.id).toBe('be-positive')
      await expect(gh.salvaItem('be-positive', { id: 'be-positive', category: 'foundations' }, 'en')).rejects.toThrow(
        /GitHub PUT .* failed \(500\)/,
      )
    } finally {
      globalThis.fetch = origFetch
    }
  })

  it('fails closed on partial/required Zero Trust config, prevents double rollback, and revokes tokens on suspend/logout-all', async () => {
    const { sql, db } = setupDb()
    try {
      const adminUser = { id: 'admin-1', email: 'admin@example.org', ruolo: 'admin' as const, trusted: true }
      const partialEnv = { DB: db, CF_ACCESS_TEAM_DOMAIN: 'example.cloudflareaccess.com' }
      expect(isAdminAccessPartiallyConfigured(partialEnv)).toBe(true)
      const partialGate = await requireAdminZeroTrust(
        new Request('https://staff.example.org/api/items/be-positive', { method: 'PUT' }),
        partialEnv,
        adminUser,
        null,
      )
      expect(partialGate?.status).toBe(503)

      const requiredGate = await requireAdminZeroTrust(
        new Request('https://staff.example.org/api/items/be-positive', { method: 'PUT' }),
        { DB: db, REQUIRE_ADMIN_ACCESS: '1' },
        adminUser,
        null,
      )
      expect(requiredGate?.status).toBe(503)

      const now = new Date().toISOString()
      // Atomic double-rollback TOCTOU guard
      sql
        .prepare(
          "INSERT INTO content_revisions (id, item_slug, tipo, author_id, approved_by, prev_payload, next_payload, created_at) VALUES ('rev-1', 'be-positive', 'item', 'mod-1', 'admin-1', ?, ?, ?)",
        )
        .run(JSON.stringify({ id: 'be-positive', v: 1 }), JSON.stringify({ id: 'be-positive', v: 2 }), now)
      const mockStorage = {
        leggiItem: async () => null,
        salvaItem: async () => {},
        leggiPool: async () => null,
        salvaPool: async () => {},
        assegnaId: async () => 1,
        ritiraId: async () => {},
      }
      const r1 = await handleRollbackRevision(
        'rev-1',
        new Request('https://staff.example.org/api/revisions/rev-1/rollback', { method: 'POST', body: '{}' }),
        db,
        mockStorage,
        adminUser,
      )
      expect(r1.status).toBe(200)
      const r2 = await handleRollbackRevision(
        'rev-1',
        new Request('https://staff.example.org/api/revisions/rev-1/rollback', { method: 'POST', body: '{}' }),
        db,
        mockStorage,
        adminUser,
      )
      expect(r2.status).toBe(409)

      // Token revocation on editor suspend & logout-all
      sql
        .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('ed-1', 'ed@example.org', 'locked:test', 'editor', 1, ?)")
        .run(now)
      sql
        .prepare("INSERT INTO agent_tokens (id, name, token_hash, scopes, created_by, created_at) VALUES ('tok-ed', 'Ed', 'h-ed', 'translations:read', 'ed-1', ?)")
        .run(now)
      sql
        .prepare("INSERT INTO contributor_tokens (id, user_id, name, token_hash, scopes, created_at) VALUES ('ct-ed', 'ed-1', 'EdPAT', 'h-ct', 'contrib:write', ?)")
        .run(now)
      const susp = await changeEditor(
        db,
        { id: 'admin-1', ruolo: 'admin' },
        'ed-1',
        new Request('https://staff.example.org/api/editors/ed-1', {
          method: 'POST',
          body: JSON.stringify({ action: 'suspend', reason: 'Audit check' }),
        }),
      )
      expect(susp.status).toBe(200)
      expect((sql.prepare("SELECT revoked_at FROM agent_tokens WHERE id='tok-ed'").get() as { revoked_at: string | null }).revoked_at).not.toBeNull()
      expect((sql.prepare("SELECT revoked_at FROM contributor_tokens WHERE id='ct-ed'").get() as { revoked_at: string | null }).revoked_at).not.toBeNull()

      sql
        .prepare("INSERT INTO sessioni (token, user_id, expires_at) VALUES ('sess-a1', 'admin-1', ?)")
        .run(new Date(Date.now() + 3600_000).toISOString())
      sql
        .prepare("INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at) VALUES ('sess-a1', 'admin@example.org', ?, ?)")
        .run(now, new Date(Date.now() + 3600_000).toISOString())
      sql
        .prepare("INSERT INTO agent_tokens (id, name, token_hash, scopes, created_by, created_at) VALUES ('tok-a1', 'A1', 'h-a1', 'translations:read', 'admin-1', ?)")
        .run(now)
      const lo = await handleLogoutAll(db, adminUser)
      expect(lo.status).toBe(200)
      expect((sql.prepare("SELECT revoked_at FROM agent_tokens WHERE id='tok-a1'").get() as { revoked_at: string | null }).revoked_at).not.toBeNull()
      expect(sql.prepare("SELECT session_token FROM admin_elevated_sessions WHERE session_token='sess-a1'").get()).toBeUndefined()
    } finally {
      sql.close()
    }
  })

  it('prunes expired sessioni, admin_elevations, and admin_elevated_sessions while preserving active rows', async () => {
    const { sql, db } = setupDb()
    try {
      const past = new Date(Date.now() - 3600_000).toISOString()
      const future = new Date(Date.now() + 3600_000).toISOString()
      const now = new Date().toISOString()
      sql.prepare("INSERT INTO sessioni (token, user_id, expires_at) VALUES ('s-act', 'admin-1', ?)").run(future)
      sql.prepare("INSERT INTO sessioni (token, user_id, expires_at) VALUES ('s-exp', 'admin-1', ?)").run(future)
      sql.prepare("UPDATE sessioni SET expires_at = ? WHERE token = 's-exp'").run(past)
      sql.prepare("INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES ('n-exp', 's-act', 'admin-1', ?)").run(past)
      sql.prepare("INSERT INTO admin_elevations (nonce, session_token, user_id, expires_at) VALUES ('n-act', 's-act', 'admin-1', ?)").run(future)
      sql.prepare("INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at) VALUES ('s-exp', 'admin@example.org', ?, ?)").run(now, past)
      sql.prepare("INSERT INTO admin_elevated_sessions (session_token, verified_email, verified_at, expires_at) VALUES ('s-act', 'admin@example.org', ?, ?)").run(now, future)

      await pruneExpiredAuthState(db, now)

      expect(sql.prepare("SELECT token FROM sessioni WHERE token='s-exp'").get()).toBeUndefined()
      expect(sql.prepare("SELECT token FROM sessioni WHERE token='s-act'").get()).toBeTruthy()
      expect(sql.prepare("SELECT nonce FROM admin_elevations WHERE nonce='n-exp'").get()).toBeUndefined()
      expect(sql.prepare("SELECT nonce FROM admin_elevations WHERE nonce='n-act'").get()).toBeTruthy()
      expect(sql.prepare("SELECT session_token FROM admin_elevated_sessions WHERE session_token='s-exp'").get()).toBeUndefined()
      expect(sql.prepare("SELECT session_token FROM admin_elevated_sessions WHERE session_token='s-act'").get()).toBeTruthy()
    } finally {
      sql.close()
    }
  })

  it('enforces Wikipedia-style authoritative verdict roles (editor 403, teacher/admin 201) and derived daily XP recompute', async () => {
    const { sql, db } = setupDb()
    try {
      const now = new Date().toISOString()
      sql.prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('ed-2', 'ed2@example.org', 'locked:test', 'editor', 1, ?)").run(now)
      sql.prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('tc-1', 'tc1@example.org', 'locked:test', 'teacher', 1, ?)").run(now)

      const edRes = await handleTeacherVerdict(
        new Request('https://staff.example.org/api/review/verdict', {
          method: 'POST',
          body: JSON.stringify({ record_id: 'q-role', verdict: 'correct' }),
        }),
        db,
        { id: 'ed-2', email: 'ed2@example.org', ruolo: 'editor', trusted: true },
      )
      expect(edRes.status).toBe(403)

      const tcRes = await handleTeacherVerdict(
        new Request('https://staff.example.org/api/review/verdict', {
          method: 'POST',
          body: JSON.stringify({ record_id: 'q-role', verdict: 'correct' }),
        }),
        db,
        { id: 'tc-1', email: 'tc1@example.org', ruolo: 'teacher', trusted: true },
      )
      expect(tcRes.status).toBe(201)

      // Seed editorial XP = 50 and user_progress with 2 lessons + 1 test + 3 vocab + 1 listening
      sql.prepare("INSERT INTO user_reputation VALUES ('stu-1', 1.2, 50, 1, 2, 0, 0, ?)").run(now)
      const progressV1 = {
        'polyglotta.studio.a1.v1': { scores: { 'be-positive': '5 / 5', 'be-negative': '4 / 5' }, tests: { Presentarsi: '8 / 10' } },
        'polyglotta.vocab.en.a1.v1': { 'en-a1-be': { known: true }, 'en-a1-have': { known: true }, 'en-a1-do': { known: true }, 'en-a1-go': { known: false } },
        'polyglotta.listening.en.a1.v1': { 'en-listen-a1-bc': { done: true } },
      }
      sql.prepare("INSERT INTO user_progress (user_id, payload, updated_at) VALUES ('stu-1', ?, ?)").run(JSON.stringify({progress:progressV1}), now)

      const t0 = Date.parse('2026-12-27T10:00:00.000Z')
      const r1 = await recomputeUserXp(db, 'stu-1', { nowMs: t0 })
      // 2*15 + 1*25 + 3*2 + 1*10 = 71 study_xp + 50 editorial_xp = 121
      expect(r1.recomputed).toBe(true)
      expect(r1.study_xp).toBe(71)
      expect(r1.editorial_xp).toBe(50)
      expect(r1.xp).toBe(121)

      // Calling again 1 hour later skips recompute (24h throttle)
      const rThrottled = await recomputeUserXp(db, 'stu-1', { nowMs: t0 + 3_600_000 })
      expect(rThrottled.recomputed).toBe(false)
      expect(rThrottled.xp).toBe(121)

      // Remove 1 lesson and add 1 test; after 24h, study_xp recalculates cleanly without drift!
      const progressV2 = {
        'polyglotta.studio.a1.v1': { scores: { 'be-positive': '5 / 5' }, tests: { Presentarsi: '8 / 10', Oggetti: '9 / 10' } },
        'polyglotta.vocab.en.a1.v1': { 'en-a1-be': { known: true }, 'en-a1-have': { known: true }, 'en-a1-do': { known: true } },
        'polyglotta.listening.en.a1.v1': { 'en-listen-a1-bc': { done: true } },
      }
      sql.prepare("UPDATE user_progress SET payload = ?, updated_at = ? WHERE user_id = 'stu-1'").run(JSON.stringify(progressV2), now)
      const r2 = await recomputeUserXp(db, 'stu-1', { nowMs: t0 + 25 * 3_600_000 })
      // 1*15 + 2*25 + 3*2 + 1*10 = 81 study_xp + 50 editorial_xp = 131
      expect(r2.recomputed).toBe(true)
      expect(r2.study_xp).toBe(81)
      expect(r2.editorial_xp).toBe(50)
      expect(r2.xp).toBe(131)
    } finally {
      sql.close()
    }
  })

  it('allows multi-role teacher+editor users to queue item proposals while blocking students', async () => {
    const { sql, db } = setupDb()
    try {
      const now = new Date().toISOString()
      sql
        .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('te-1', 'te@example.org', 'locked:test', 'teacher', 1, ?)")
        .run(now)
      sql.prepare("INSERT INTO user_roles (user_id, role) VALUES ('te-1', 'editor')").run()

      const fakeStorage = {
        leggiItem: async () => null,
        salvaItem: async () => {},
        leggiPool: async () => null,
        salvaPool: async () => {},
        assegnaId: async () => 1,
        ritiraId: async () => {},
      }

      const okRes = await handleSalvaItem(
        'articles-basic',
        new Request('https://staff.example.org/api/items/articles-basic', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Updated' }),
        }),
        fakeStorage,
        db,
        { id: 'te-1', ruolo: 'teacher', ruoli: ['teacher', 'editor'] },
      )
      expect(okRes.status).toBe(202)
      const count = sql.prepare("SELECT count(*) AS n FROM proposte WHERE user_id = 'te-1'").get() as { n: number }
      expect(count.n).toBe(1)

      const blockedRes = await handleSalvaItem(
        'articles-basic',
        new Request('https://staff.example.org/api/items/articles-basic', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Nope' }),
        }),
        fakeStorage,
        db,
        { id: 'stu-1', ruolo: 'student', ruoli: ['student'] },
      )
      expect(blockedRes.status).toBe(403)
    } finally {
      sql.close()
    }
  })
})
