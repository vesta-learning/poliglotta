import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import worker from '../src/index.ts'

function fixture() {
  const sql = new DatabaseSync(':memory:')
  const schema = readFileSync('apps/admin/schema.sql', 'utf8')
  sql.exec(schema)
  for (const id of ['owner', 'editor']) {
    sql
      .prepare("INSERT INTO utenti VALUES(?,?,'unused',?,1,'now')")
      .run(id, `${id}@poliglotta.local`, id === 'owner' ? 'admin' : 'editor')
    sql.prepare("INSERT INTO sessioni VALUES(?,?,'2099-01-01')").run(id, id)
  }
  sql
    .prepare("INSERT INTO segnalazioni VALUES('rep-1','subject-pronouns-exam-2','Controllare il pronome','open','2026-01-01T00:00:00.000Z')")
    .run()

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
      sql.exec('BEGIN')
      try {
        const results = statements.map((s) => s.run())
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  } as unknown as D1Database

  const call = (path: string, token = '', method = 'GET', data?: unknown, STORAGE?: unknown) =>
    worker.fetch(
      new Request('https://admin.poliglotta.org' + path, {
        method,
        headers: {
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
      }),
      { DB, ...(STORAGE ? { STORAGE } : {}) } as Parameters<typeof worker.fetch>[1],
    )

  return { call, sql }
}

test('online LLM reviewer API lifecycle and strict isolation', async () => {
  const { call } = fixture()

  // Unauthenticated request to agent endpoint fails with 401
  expect((await call('/api/agent/manifest')).status).toBe(401)

  // Non-admin editor cannot create or list agent tokens
  expect((await call('/api/admin/agent-tokens', 'editor', 'GET')).status).toBe(403)
  expect((await call('/api/admin/agent-tokens', 'editor', 'POST', { name: 'bot' })).status).toBe(403)

  // Admin creates a scoped agent token
  const createRes = await call('/api/admin/agent-tokens', 'owner', 'POST', { name: 'reviewer-llm' })
  expect(createRes.status).toBe(201)
  const created = (await createRes.json()) as { id: string; name: string; token: string; scopes: string[] }
  expect(created.token.startsWith('pg_agent_')).toBe(true)

  // Listing tokens never leaks token_hash
  const listRes = await call('/api/admin/agent-tokens', 'owner', 'GET')
  expect(listRes.status).toBe(200)
  const listBody = (await listRes.json()) as { tokens: Record<string, unknown>[] }
  expect(listBody.tokens).toHaveLength(1)
  expect(listBody.tokens[0]?.token_hash).toBeUndefined()

  // Agent inspects manifest and open reports
  const manifestRes = await call('/api/agent/manifest', created.token, 'GET')
  expect(manifestRes.status).toBe(200)
  const manifest = (await manifestRes.json()) as { role: string }
  expect(manifest.role).toBe('advisory-reviewer')

  const reportsRes = await call('/api/agent/reports?status=open', created.token, 'GET')
  expect(reportsRes.status).toBe(200)
  const reportsBody = (await reportsRes.json()) as { reports: { id: string }[] }
  expect(reportsBody.reports).toHaveLength(1)
  expect(reportsBody.reports[0]?.id).toBe('rep-1')

  // Agent submits advisory review and lists it
  const revRes = await call('/api/agent/reviews', created.token, 'POST', {
    record_id: 'subject-pronouns-exam-2',
    opinion: 'support',
    reason: 'La correzione del pronome migliora la concordanza.',
  })
  expect(revRes.status).toBe(201)

  const revsRes = await call('/api/agent/reviews?record_id=subject-pronouns-exam-2', created.token, 'GET')
  expect(revsRes.status).toBe(200)
  const revsBody = (await revsRes.json()) as { reviews: { agent_name: string; opinion: string }[] }
  expect(revsBody.reviews).toHaveLength(1)
  expect(revsBody.reviews[0]?.agent_name).toBe('reviewer-llm')
  expect(revsBody.reviews[0]?.opinion).toBe('support')

  // Agent token CANNOT access human admin or editor routes
  expect((await call('/api/editors', created.token, 'GET')).status).toBe(401)
  expect((await call('/api/proposals', created.token, 'GET')).status).toBe(401)
  expect((await call('/api/admin/agent-tokens', created.token, 'GET')).status).toBe(401)

  // Non-admin editor cannot revoke agent token
  expect((await call(`/api/admin/agent-tokens/${created.id}/revoke`, 'editor', 'POST')).status).toBe(403)

  // Admin revokes token; subsequent calls fail with 401
  const revokeRes = await call(`/api/admin/agent-tokens/${created.id}/revoke`, 'owner', 'POST')
  expect(revokeRes.status).toBe(200)
  expect((await call('/api/agent/manifest', created.token, 'GET')).status).toBe(401)
})

test('only approved sources reach a translator, drafts require separate human review', async () => {
  const {call,sql}=fixture()
  const tokenRes=await call('/api/admin/agent-tokens','owner','POST',{
    name:'translation-bot',scopes:['translations:read','translations:write'],
  })
  const agent=await tokenRes.json() as {id:string; token:string}
  const jobs='/api/agent/translations'
  const source={record:'subject-pronouns',revision:'1234567890abcdef',source:'it',
    reason:'private note',values:{prompt:'Pronouns',it:'Il soggetto è singolare.'}}
  const change=await (await call('/api/editorial','editor','POST',source)).json() as {id:string}
  const decision={kind:'source',id:change.id,status:'approved'}
  const decide=(data:unknown,user='owner')=>call('/api/editorial/decision',user,'POST',data)
  expect((await decide(decision,'editor')).status).toBe(403)
  expect((await decide(decision,agent.token)).status).toBe(401)
  expect((await call('/api/agent/reports',agent.token)).status).toBe(403)
  expect(await (await call(jobs,agent.token)).json()).toEqual({jobs:[]})
  expect((await decide(decision)).status).toBe(200)
  const data=await (await call(jobs,agent.token)).json() as {jobs:{targets:string[]}[]}
  expect(data.jobs[0]?.targets).toHaveLength(14)
  expect(JSON.stringify(data)).not.toContain('private note')
  const draft={id:change.id,locale:'es',text:'El sujeto es singular.',revision:source.revision}
  expect((await call(jobs,agent.token,'POST',{...draft,revision:'stale'})).status).toBe(409)
  expect((await call(jobs,agent.token,'POST',draft)).status).toBe(201)
  expect((await call(jobs,agent.token,'POST',draft)).status).toBe(409)
  const state=await (await call('/api/editorial','owner')).json() as {drafts:{id:string;status:string}[]}
  expect(state.drafts[0]?.status).toBe('pending')
  expect((await decide({kind:'translation',id:state.drafts[0]?.id,status:'approved'})).status).toBe(200)
  expect((await decide({...decision,status:'rejected'})).status).toBe(200)
  expect(await (await call(jobs,agent.token)).json()).toEqual({jobs:[]})
  await call('/api/admin/agent-tokens/'+agent.id+'/revoke','owner','POST')
  expect((await call(jobs,agent.token)).status).toBe(401)
  sql.close()
})

test('moderation agent can audit users, rollback revisions, promote non-admins, and grant bonuses', async () => {
  const { call, sql } = fixture()
  const savedItems: { slug: string; data: unknown }[] = []
  const mockStorage = {
    async caricaItem() { return null },
    async caricaPool() { return null },
    async salvaItem(slug: string, data: unknown) { savedItems.push({ slug, data }) },
    async salvaPool() {},
  }
  sql
    .prepare(
      "INSERT INTO content_revisions (id, item_slug, tipo, author_id, approved_by, proposal_id, prev_payload, next_payload, created_at) " +
      "VALUES ('rev-1', 'subject-pronouns', 'item', 'editor', 'owner', NULL, '{\"title\":\"Original\"}', '{\"title\":\"Bad\"}', '2026-01-02T00:00:00.000Z')",
    )
    .run()

  // Default advisory token cannot access moderation endpoints
  const advRes = await call('/api/admin/agent-tokens', 'owner', 'POST', { name: 'advisory-bot' })
  const adv = (await advRes.json()) as { token: string }
  expect((await call('/api/agent/users', adv.token, 'GET')).status).toBe(403)
  expect((await call('/api/agent/users/editor/activity', adv.token, 'GET')).status).toBe(403)
  expect((await call('/api/agent/users/editor/promote', adv.token, 'POST', { role: 'teacher', reason: 'ok' })).status).toBe(403)
  expect((await call('/api/agent/users/editor/bonus', adv.token, 'POST', { xp_delta: 50, reason: 'ok' })).status).toBe(403)
  expect((await call('/api/agent/revisions/rev-1/rollback', adv.token, 'POST', { reason: 'bad' }, mockStorage)).status).toBe(403)

  // Scoped moderation token
  const modRes = await call('/api/admin/agent-tokens', 'owner', 'POST', {
    name: 'mod-llm',
    scopes: ['moderation:read', 'moderation:write'],
  })
  expect(modRes.status).toBe(201)
  const mod = (await modRes.json()) as { token: string }

  const manifest = (await (await call('/api/agent/manifest', mod.token)).json()) as { role: string; tools: { path: string }[] }
  expect(manifest.role).toBe('moderation-agent')
  expect(manifest.tools.some((t) => t.path.startsWith('/api/agent/users'))).toBe(true)
  expect(manifest.tools.some((t) => t.path === '/api/agent/users/:userId/bonus')).toBe(true)

  const usersBody = (await (await call('/api/agent/users?role=editor', mod.token)).json()) as { users: { id: string }[] }
  expect(usersBody.users.map((u) => u.id)).toEqual(['editor'])

  const actBody = (await (await call('/api/agent/users/editor/activity', mod.token)).json()) as {
    user: { id: string }
    content_revisions: { id: string }[]
  }
  expect(actBody.user.id).toBe('editor')
  expect(actBody.content_revisions).toHaveLength(1)
  expect(actBody.content_revisions[0]?.id).toBe('rev-1')

  // Cannot promote to admin or modify admin account
  expect((await call('/api/agent/users/editor/promote', mod.token, 'POST', { role: 'admin', reason: 'nope' })).status).toBe(403)
  expect((await call('/api/agent/users/owner/promote', mod.token, 'POST', { role: 'student', reason: 'nope' })).status).toBe(403)

  // Promote editor to teacher & trusted
  const promoRes = await call('/api/agent/users/editor/promote', mod.token, 'POST', {
    role: 'teacher',
    trusted: true,
    reason: 'Ottime revisioni verificate',
  })
  expect(promoRes.status).toBe(200)
  const promoBody = (await promoRes.json()) as { user: { ruolo: string; trusted: boolean } }
  expect(promoBody.user.ruolo).toBe('teacher')
  expect(promoBody.user.trusted).toBe(true)

  // Grant XP & credibility bonus
  const bonusRes = await call('/api/agent/users/editor/bonus', mod.token, 'POST', {
    xp_delta: 150,
    credibility_delta: 0.25,
    reason: 'Contributi accurati',
  })
  expect(bonusRes.status).toBe(200)
  const bonusBody = (await bonusRes.json()) as { reputation: { xp: number; credibility: number; level: number } }
  expect(bonusBody.reputation.xp).toBe(150)
  expect(bonusBody.reputation.credibility).toBe(1.25)
  expect(bonusBody.reputation.level).toBe(2)

  // Rollback malicious revision with audited agent reason
  const rbRes = await call('/api/agent/revisions/rev-1/rollback', mod.token, 'POST', { reason: 'Modifica non corretta' }, mockStorage)
  expect(rbRes.status).toBe(200)
  expect(savedItems).toEqual([{ slug: 'subject-pronouns', data: { title: 'Original' } }])
  const revRow = sql.prepare('SELECT reverted_at, revert_reason FROM content_revisions WHERE id = ?').get('rev-1') as {
    reverted_at: string | null
    revert_reason: string | null
  }
  expect(revRow.reverted_at).toBeTruthy()
  expect(revRow.revert_reason).toBe('[agent:mod-llm] Modifica non corretta')

  sql.close()
})

test('contributor LLM translator workflow filters by locale and awards XP on human approval', async () => {
  const { call, sql } = fixture()
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('contrib-t', 'contrib-t@poliglotta.local', 'unused', 'contributor', 0, '2026-01-01T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('contrib-t-tok', 'contrib-t', '2099-01-01T00:00:00.000Z')").run()

  // Contributor generates personal LLM translator token
  const tokRes = await call('/api/me/translator-token', 'contrib-t-tok', 'POST', { name: 'hindi-helper' })
  expect(tokRes.status).toBe(201)
  const { token } = (await tokRes.json()) as { token: string }

  // Editor submits source change and admin approves it
  const source = {
    record: 'subject-pronouns',
    revision: 'abcdef1234567890',
    source: 'it',
    reason: 'Chiarezza',
    values: { prompt: 'Pronouns', it: 'Usa sempre il soggetto.' },
  }
  const change = (await (await call('/api/editorial', 'editor', 'POST', source)).json()) as { id: string }
  expect((await call('/api/editorial/decision', 'owner', 'POST', { kind: 'source', id: change.id, status: 'approved' })).status).toBe(200)

  // Agent requests only Hindi jobs
  const jobsRes = await call('/api/agent/translations?locale=hi', token, 'GET')
  expect(jobsRes.status).toBe(200)
  const jobsBody = (await jobsRes.json()) as { jobs: { id: string; targets: string[] }[] }
  expect(jobsBody.jobs).toHaveLength(1)
  expect(jobsBody.jobs[0]?.targets).toEqual(['hi'])

  // Unsupported locale rejected
  expect((await call('/api/agent/translations?locale=xx', token, 'GET')).status).toBe(400)

  // Agent submits Hindi draft
  const subRes = await call('/api/agent/translations', token, 'POST', {
    id: change.id,
    revision: source.revision,
    locale: 'hi',
    text: 'हमेशा कर्ता का उपयोग करें।',
  })
  expect(subRes.status).toBe(201)

  // After submitting Hindi, ?locale=hi returns no remaining jobs
  const afterJobs = (await (await call('/api/agent/translations?locale=hi', token, 'GET')).json()) as { jobs: unknown[] }
  expect(afterJobs.jobs).toHaveLength(0)

  // Admin approves draft; contributor automatically receives +25 XP and +0.02 credibility
  const state = (await (await call('/api/editorial', 'owner')).json()) as { drafts: { id: string; locale: string }[] }
  const hiDraft = state.drafts.find((d) => d.locale === 'hi')!
  const approveRes = await call('/api/editorial/decision', 'owner', 'POST', {
    kind: 'translation',
    id: hiDraft.id,
    status: 'approved',
  })
  expect(approveRes.status).toBe(200)
  const approveBody = (await approveRes.json()) as { ok: boolean; rewarded_user_id: string; xp_awarded: number }
  expect(approveBody).toEqual({ ok: true, rewarded_user_id: 'contrib-t', xp_awarded: 25 })

  const rep = sql
    .prepare('SELECT xp, credibility, teacher_agreements FROM user_reputation WHERE user_id = ?')
    .get('contrib-t') as { xp: number; credibility: number; teacher_agreements: number }
  expect(rep.xp).toBe(25)
  expect(rep.credibility).toBe(1.02)
  expect(rep.teacher_agreements).toBe(1)

  sql.close()
})
