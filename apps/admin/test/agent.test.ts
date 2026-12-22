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

  const call = (path: string, token = '', method = 'GET', data?: unknown) =>
    worker.fetch(
      new Request('https://admin.poliglotta.org' + path, {
        method,
        headers: {
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
      }),
      { DB },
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
