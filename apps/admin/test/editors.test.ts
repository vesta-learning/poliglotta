import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test, vi } from 'vitest'
import worker from '../src/index.ts'
import { handleApproveProposal } from '../src/routes/proposals.ts'
import { handleSalvaItem, handleSalvaQuestions } from '../src/routes/items.ts'

function fixture() {
  const sql = new DatabaseSync(':memory:')
  const schema = readFileSync('apps/admin/schema.sql', 'utf8')
  sql.exec(schema)
  sql.exec(schema)
  for (const id of ['owner', 'editor', 'other']) {
    sql
      .prepare("INSERT INTO utenti VALUES(?,?,'unused',?,1,'now')")
      .run(id, id, id === 'owner' ? 'admin' : 'editor')
    sql.prepare("INSERT INTO sessioni VALUES(?,?,'2099-01-01')").run(id, id)
  }
  sql.exec("INSERT INTO inviti VALUES('old','editor','editor',0,'2099-01-01')")
  const DB = {
    prepare(query: string) {
      const stmt = sql.prepare(query)
      let args: (number | string)[] = []
      return {
        bind(...values: (number | string)[]) {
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
  function api(path: string, token = '', data?: unknown) {
    return worker.fetch(
      new Request('https://local.test/api/' + path, {
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        method: data ? 'POST' : 'GET',
        body: JSON.stringify(data),
      }),
      { DB },
    )
  }
  return { api, DB, sql }
}

test('suspension isolates pending work and reinstatement cannot restore old privileges', async () => {
  const { api, DB, sql } = fixture()
  const actor = { id: 'editor', ruolo: 'editor', trusted: true }
  const save = vi.fn()
  const storage = { salvaItem: save, salvaPool: save } as unknown as Parameters<typeof handleSalvaItem>[2]
  const write = (index: number) =>
    (index % 2 ? handleSalvaItem : handleSalvaQuestions)(
      'test',
      new Request('https://local.test', { method: 'PUT', body: '{}' }),
      storage,
      DB,
      actor,
    )
  for (let i = 0; i < 100; i++) expect((await write(i)).status).toBe(202)
  const decision = { action: 'suspend', reason: 'Controllo editoriale' }
  expect((await api('items/test')).status).toBe(401)
  expect((await api('editors', 'editor')).status).toBe(403)
  expect((await api('editors/editor', 'other', decision)).status).toBe(403)
  expect((await api('editors/owner', 'owner', decision)).status).toBe(403)
  expect((await api('editors/editor', 'owner', { ...decision, reason: ' ' })).status).toBe(400)
  expect((await api('editors/editor', 'owner', decision)).status).toBe(200)
  expect((await api('editors/editor', 'owner', decision)).status).toBe(409)
  expect((await write(1)).status).toBe(403)
  expect((await api('editors', 'editor')).status).toBe(401)
  expect((await api('editors', 'other')).status).toBe(403)
  expect(sql.prepare('SELECT used FROM inviti').get()?.used).toBe(1)
  expect(await (await api('editors', 'owner')).json()).toMatchObject({
    editors: [
      { id: 'editor', pending: 100, held: 100, suspended: 1 },
      { id: 'other', held: 0, suspended: 0 },
    ],
    events: [{ actor: 'owner', ...decision }],
  })
  expect((await api('editors/editor', 'owner', { ...decision, action: 'reinstate' })).status).toBe(200)
  expect((await api('editors', 'editor')).status).toBe(401)
  for (const { id } of sql.prepare('SELECT id FROM proposte').all()) {
    expect(
      (await handleApproveProposal(String(id), DB, storage, { id: 'owner', ruolo: 'admin' })).status,
    ).toBe(403)
  }
  expect(save).not.toHaveBeenCalled()
  const id = sql.prepare('SELECT id FROM proposte LIMIT 1').get()?.id
  for (const status of [200, 409])
    expect((await api('proposals/' + id + '/reject', 'owner', {})).status).toBe(status)
  expect((await write(1)).status).toBe(202)
  sql.close()
})

test('invitations grant only editor access once and suspension blocks login', async () => {
  const { api, sql } = fixture()
  expect((await api('auth/invite', 'owner', { ruolo: 'admin' })).status).toBe(400)
  const { code } = (await (await api('auth/invite', 'owner', {})).json()) as { code: string }
  const data = { email: 'new@example.test', password: 'only a fixture', code }
  expect((await api('auth/register-invite', '', data)).status).toBe(200)
  expect((await api('auth/register-invite', '', { ...data, email: 'second@example.test' })).status).toBe(400)
  const { user } = (await (await api('auth/login', '', data)).json()) as {
    user: { id: string; ruolo: string }
  }
  expect(user.ruolo).toBe('editor')
  for (const action of ['suspend', 'reinstate']) {
    expect((await api('editors/' + user.id, 'owner', { action, reason: 'Test' })).status).toBe(200)
    expect((await api('auth/login', '', data)).status).toBe(action === 'suspend' ? 401 : 200)
  }
  sql.close()
})
