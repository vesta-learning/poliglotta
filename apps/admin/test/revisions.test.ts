import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import type { ContentStorage } from '../src/backend/storage.ts'
import worker from '../src/index.ts'

function createMemoryStorage(initial?: {
  items?: Record<string, unknown>
  pools?: Record<string, unknown>
}) {
  const items = new Map<string, unknown>(Object.entries(initial?.items ?? {}))
  const pools = new Map<string, unknown>(Object.entries(initial?.pools ?? {}))

  const storage: ContentStorage = {
    async leggiItem(slug: string) {
      return items.has(slug) ? structuredClone(items.get(slug)) : null
    },
    async salvaItem(slug: string, data: unknown) {
      items.set(slug, structuredClone(data))
    },
    async leggiPool(slug: string) {
      return pools.has(slug) ? structuredClone(pools.get(slug)) : null
    },
    async salvaPool(slug: string, data: unknown) {
      pools.set(slug, structuredClone(data))
    },
    async assegnaId() {
      return 1
    },
    async ritiraId() {},
  }

  return { storage, items, pools }
}

function fixture(initial?: { items?: Record<string, unknown>; pools?: Record<string, unknown> }) {
  const sql = new DatabaseSync(':memory:')
  const schema = readFileSync('apps/admin/schema.sql', 'utf8')
  sql.exec(schema)
  sql.exec(schema)

  for (const id of ['admin', 'editor1', 'malicious']) {
    sql
      .prepare("INSERT INTO utenti VALUES(?, ?, 'unused', ?, 1, 'now')")
      .run(id, `${id}@poliglotta.local`, id === 'admin' ? 'admin' : 'editor')
    sql.prepare("INSERT INTO sessioni VALUES(?, ?, '2099-01-01')").run(id, id)
  }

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
        async run() {
          return { meta: stmt.run(...args) }
        },
      }
    },
  } as unknown as D1Database

  const mem = createMemoryStorage(initial)

  function api(path: string, options: { token?: string; method?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = {}
    if (options.token) headers.Authorization = `Bearer ${options.token}`
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    return worker.fetch(
      new Request(`https://local.test/api/${path}`, {
        method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
        headers,
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      }),
      { DB, STORAGE: mem.storage },
    )
  }

  return { api, DB, sql, ...mem }
}

test('approving a proposal records a revision with exact prev_payload and next_payload', async () => {
  const initialItem = { slug: 'past-simple', title: 'Past Simple v1', level: 'A2' }
  const updatedItem = { slug: 'past-simple', title: 'Past Simple v2', level: 'A2' }
  const { api, items, sql } = fixture({ items: { 'past-simple': initialItem } })

  // Editor submits a proposal via PUT /api/items/past-simple
  const propRes = await api('items/past-simple', {
    token: 'editor1',
    method: 'PUT',
    body: updatedItem,
  })
  expect(propRes.status).toBe(202)
  const { proposta: proposalId } = (await propRes.json()) as { proposta: string }

  // Admin approves the proposal
  const approveRes = await api(`proposals/${proposalId}/approve`, {
    token: 'admin',
    method: 'POST',
  })
  expect(approveRes.status).toBe(200)
  expect(items.get('past-simple')).toEqual(updatedItem)

  // Verify revision record via GET /api/revisions
  const listRes = await api('revisions?slug=past-simple&author=editor1&active=1', { token: 'admin' })
  expect(listRes.status).toBe(200)
  const { revisions } = (await listRes.json()) as {
    revisions: Array<{
      id: string
      item_slug: string
      tipo: string
      author_id: string
      approved_by: string
      proposal_id: string
      prev_payload: string | null
      next_payload: string
      reverted_at: string | null
    }>
  }

  expect(revisions).toHaveLength(1)
  expect(revisions[0]).toMatchObject({
    item_slug: 'past-simple',
    tipo: 'item',
    author_id: 'editor1',
    approved_by: 'admin',
    proposal_id: proposalId,
    prev_payload: JSON.stringify(initialItem),
    next_payload: JSON.stringify(updatedItem),
    reverted_at: null,
  })
  sql.close()
})

test('rolling back a single revision restores prev_payload and returns 409 on repeat rollback', async () => {
  const v1 = { item: 'past-simple', questions: [{ id: 'ps-1', prompt: 'v1' }] }
  const v2 = { item: 'past-simple', questions: [{ id: 'ps-1', prompt: 'v2' }] }
  const { api, pools, sql } = fixture({ pools: { 'past-simple': v1 } })

  // Direct admin save records a revision too
  const saveRes = await api('questions/past-simple', {
    token: 'admin',
    method: 'PUT',
    body: v2,
  })
  expect(saveRes.status).toBe(200)
  expect(pools.get('past-simple')).toEqual(v2)

  const { revisions } = (await (await api('revisions', { token: 'admin' })).json()) as {
    revisions: Array<{ id: string }>
  }
  expect(revisions).toHaveLength(1)
  const revId = revisions[0]!.id

  // Rollback the revision
  const rbRes = await api(`revisions/${revId}/rollback`, {
    token: 'admin',
    method: 'POST',
    body: { reason: 'Errore di battitura' },
  })
  expect(rbRes.status).toBe(200)
  expect(await rbRes.json()).toEqual({
    reverted: revId,
    item_slug: 'past-simple',
    tipo: 'question',
    restored: true,
  })
  expect(pools.get('past-simple')).toEqual(v1)

  // Verify reverted_at is set and active=1 filters it out
  const activeRes = await api('revisions?active=1', { token: 'admin' })
  expect(((await activeRes.json()) as { revisions: unknown[] }).revisions).toHaveLength(0)

  const allRes = await api('revisions', { token: 'admin' })
  const allRevs = ((await allRes.json()) as { revisions: Array<{ reverted_at: string | null; reverted_by: string; revert_reason: string }> }).revisions
  expect(allRevs[0]!.reverted_at).not.toBeNull()
  expect(allRevs[0]!.reverted_by).toBe('admin')
  expect(allRevs[0]!.revert_reason).toBe('Errore di battitura')

  // Rolling back an already-reverted revision returns 409
  const repeatRes = await api(`revisions/${revId}/rollback`, {
    token: 'admin',
    method: 'POST',
  })
  expect(repeatRes.status).toBe(409)

  // Missing revision returns 404
  const missingRes = await api('revisions/nonexistent-id/rollback', {
    token: 'admin',
    method: 'POST',
  })
  expect(missingRes.status).toBe(404)
  sql.close()
})

test('optimistic concurrency rejects stale base_revision and If-Match with 409 returning both payloads', async () => {
  const initialItem = { slug: 'be-positive', title: 'Be positive', level: 'A1' }
  const { api, items, sql } = fixture({ items: { 'be-positive': initialItem } })

  const getRes = await api('items/be-positive', { token: 'admin' })
  expect(getRes.status).toBe(200)
  const etag = getRes.headers.get('ETag')
  expect(etag).toMatch(/^"[0-9a-f]{64}"$/)
  const baseHash = etag!.replace(/^"|"$/g, '')

  // First save succeeds with matching base_revision and returns next revision_hash
  const v2 = { slug: 'be-positive', title: 'Be positive v2', level: 'A1' }
  const okRes = await api('items/be-positive', {
    token: 'admin',
    method: 'PUT',
    body: { ...v2, base_revision: baseHash },
  })
  expect(okRes.status).toBe(200)
  const okBody = (await okRes.json()) as { success: boolean; revision_id: string; revision_hash: string }
  expect(okBody.success).toBe(true)
  expect(okBody.revision_hash).toMatch(/^[0-9a-f]{64}$/)
  expect(items.get('be-positive')).toEqual(v2)

  // Stale save with old base_revision fails with 409 and returns both current & proposed
  const vStale = { slug: 'be-positive', title: 'Stale overwrite', level: 'A1' }
  const conflictRes = await api('items/be-positive', {
    token: 'admin',
    method: 'PUT',
    body: { ...vStale, base_revision: baseHash },
  })
  expect(conflictRes.status).toBe(409)
  const conflictBody = (await conflictRes.json()) as {
    conflict: boolean
    base_revision: string
    current_revision: string
    current: unknown
    proposed: unknown
  }
  expect(conflictBody.conflict).toBe(true)
  expect(conflictBody.base_revision).toBe(baseHash)
  expect(conflictBody.current_revision).toBe(okBody.revision_hash)
  expect(conflictBody.current).toEqual(v2)
  expect(conflictBody.proposed).toEqual(vStale)
  expect(items.get('be-positive')).toEqual(v2)
  sql.close()
})

test('rolling back a brand-new item with null prev_payload marks reverted with prev_payload_missing', async () => {
  const { api, sql } = fixture()
  const saveRes = await api('items/brand-new', {
    token: 'admin',
    method: 'PUT',
    body: { slug: 'brand-new', title: 'Nuovo' },
  })
  expect(saveRes.status).toBe(200)
  const { revision_id: revId } = (await saveRes.json()) as { revision_id: string }

  const rbRes = await api(`revisions/${revId}/rollback`, {
    token: 'admin',
    method: 'POST',
  })
  expect(rbRes.status).toBe(200)
  expect(await rbRes.json()).toEqual({
    reverted: revId,
    item_slug: 'brand-new',
    tipo: 'item',
    restored: false,
    prev_payload_missing: true,
  })
  sql.close()
})

test('rolling back all revisions by a malicious author restores exact pre-author state across sequential edits and multiple items', async () => {
  const originalItemA = { slug: 'item-a', title: 'Clean A', level: 'A1' }
  const originalItemB = { slug: 'item-b', title: 'Clean B', level: 'B1' }
  const originalPoolB = { item: 'item-b', questions: [{ id: 'b-1', prompt: 'Clean Q' }] }
  const { api, items, pools, sql } = fixture({
    items: { 'item-a': originalItemA, 'item-b': originalItemB },
    pools: { 'item-b': originalPoolB },
  })

  async function proposeAndApprove(
    authorToken: string,
    kind: 'items' | 'questions',
    slug: string,
    payload: unknown,
  ) {
    const pRes = await api(`${kind}/${slug}`, {
      token: authorToken,
      method: 'PUT',
      body: payload,
    })
    expect(pRes.status).toBe(202)
    const { proposta } = (await pRes.json()) as { proposta: string }
    const aRes = await api(`proposals/${proposta}/approve`, {
      token: 'admin',
      method: 'POST',
    })
    expect(aRes.status).toBe(200)
  }

  // Good editor makes a valid edit to item-b first (should remain intact after malicious author rollback)
  const goodItemB = { slug: 'item-b', title: 'Good Edit B', level: 'B1' }
  await proposeAndApprove('editor1', 'items', 'item-b', goodItemB)

  // Malicious author makes TWO sequential edits to item-a and ONE edit to item-b pool
  await proposeAndApprove('malicious', 'items', 'item-a', { slug: 'item-a', title: 'Vandalized 1', level: 'A1' })
  await proposeAndApprove('malicious', 'items', 'item-a', { slug: 'item-a', title: 'Vandalized 2', level: 'A1' })
  await proposeAndApprove('malicious', 'questions', 'item-b', {
    item: 'item-b',
    questions: [{ id: 'b-1', prompt: 'Vandalized Q' }],
  })

  expect(items.get('item-a')).toEqual({ slug: 'item-a', title: 'Vandalized 2', level: 'A1' })
  expect(pools.get('item-b')).toEqual({ item: 'item-b', questions: [{ id: 'b-1', prompt: 'Vandalized Q' }] })

  // Admin rolls back everything by malicious author
  const massRes = await api('revisions/author/malicious/rollback', {
    token: 'admin',
    method: 'POST',
    body: { reason: 'Account compromesso' },
  })
  expect(massRes.status).toBe(200)
  const massBody = (await massRes.json()) as {
    author_id: string
    reverted_count: number
    reverted_ids: string[]
  }
  expect(massBody.author_id).toBe('malicious')
  expect(massBody.reverted_count).toBe(3)
  expect(massBody.reverted_ids).toHaveLength(3)

  // Exact pre-author snapshots are restored for every touched item/pool
  expect(items.get('item-a')).toEqual(originalItemA)
  expect(pools.get('item-b')).toEqual(originalPoolB)
  // Good editor's edit to item-b is untouched
  expect(items.get('item-b')).toEqual(goodItemB)

  // Re-running mass rollback is a clean no-op
  const repeatMassRes = await api('revisions/author/malicious/rollback', {
    token: 'admin',
    method: 'POST',
  })
  expect(repeatMassRes.status).toBe(200)
  expect(await repeatMassRes.json()).toEqual({
    author_id: 'malicious',
    reverted_count: 0,
    reverted_ids: [],
  })
  sql.close()
})

test('non-admin editors receive 403 and unauthenticated requests receive 401 on all /api/revisions* endpoints', async () => {
  const { api, sql } = fixture()

  // Unauthenticated -> 401
  expect((await api('revisions')).status).toBe(401)
  expect((await api('revisions/some-id/rollback', { method: 'POST' })).status).toBe(401)
  expect((await api('revisions/author/editor1/rollback', { method: 'POST' })).status).toBe(401)

  // Non-admin editor -> 403
  expect((await api('revisions', { token: 'editor1' })).status).toBe(403)
  expect((await api('revisions/some-id/rollback', { token: 'editor1', method: 'POST' })).status).toBe(403)
  expect((await api('revisions/author/malicious/rollback', { token: 'editor1', method: 'POST' })).status).toBe(403)

  sql.close()
})
