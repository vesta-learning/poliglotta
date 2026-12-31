import { createVerdictSync } from '../../../scripts/studio/verdict-sync.js'
import { it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { studioServer, createAgentToken, revokeAgentToken } from '../../../scripts/studio/admin-server.mjs'
import { totpCode } from '../../../scripts/studio/totp.mjs'

it('isolates private pages, consumes the login once and persists simulated reports across restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-admin-'))
  writeFileSync(
    join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample"}]}</script>Private',
  )
  try {
    for (const pass of [1, 2]) {
      const { server, code } = studioServer(dir)
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      try {
        const address = server.address()
        if (!address || typeof address === 'string') throw Error()
        const origin = 'http://127.0.0.1:' + address.port
        const login = () =>
          fetch(origin + '/login', {
            method: 'POST',
            headers: { origin },
            body: new URLSearchParams({ code }),
            redirect: 'manual',
          })
        expect((await fetch(origin + '/index.html')).status).toBe(401)
        expect((await fetch(origin + '/reports')).status).toBe(401)
        const res = await login()
        expect(res.status).toBe(303)
        expect((await login()).status).toBe(401)
        const cookie = res.headers.get('set-cookie')!.split(';')[0]!
        const headers = { origin, cookie }
        expect(await (await fetch(origin + '/', { headers })).text()).toContain('Private')
        const post = { method: 'POST', headers, body: JSON.stringify({ record: 'sample', text: 'Test' }) }
        expect((await fetch(origin + '/reports', { ...post, headers: { cookie } })).status).toBe(403)
        if (pass === 1) expect((await fetch(origin + '/reports', post)).status).toBe(200)
        expect((await (await fetch(origin + '/reports', { headers })).json()).reports).toHaveLength(1)
        const logoutRes = await fetch(origin + '/logout', { method: 'POST', headers, redirect: 'manual' })
        expect(logoutRes.status).toBe(303)
        expect((await fetch(origin + '/reports', { headers })).status).toBe(401)
      } finally {
        server.close()
        await once(server, 'close')
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('authenticates local admin with email, random scrypt password and RFC 6238 TOTP', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-admin-totp-'))
  writeFileSync(
    join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample"}]}</script>Private',
  )
  const { server, createdAccount } = studioServer(dir, join(dir, 'simulation.sqlite'), {
    adminEmail: 'owner@example.org',
  })
  expect(createdAccount).not.toBeNull()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const origin = 'http://127.0.0.1:' + address.port
    const postLogin = (fields: Record<string, string>) =>
      fetch(origin + '/login', {
        method: 'POST',
        headers: { origin },
        body: new URLSearchParams(fields),
        redirect: 'manual',
      })

    const html = await (await fetch(origin + '/')).text()
    expect(html).toContain('Codice TOTP')

    expect(
      (
        await postLogin({
          email: createdAccount!.email,
          password: 'wrong-password',
          totp: totpCode(createdAccount!.totpSecret),
        })
      ).status,
    ).toBe(401)

    expect(
      (
        await postLogin({
          email: createdAccount!.email,
          password: createdAccount!.password,
          totp: '000000',
        })
      ).status,
    ).toBe(401)

    const ok = await postLogin({
      email: createdAccount!.email,
      password: createdAccount!.password,
      totp: totpCode(createdAccount!.totpSecret),
    })
    expect(ok.status).toBe(303)
    const cookie = ok.headers.get('set-cookie')!.split(';')[0]!
    const data = await (await fetch(origin + '/reports', { headers: { cookie } })).json()
    expect(data.user).toBe('owner@example.org')
  } finally {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }
})

it('scopes LLM reviewer Bearer tokens strictly to advisory API endpoints', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-admin-agent-'))
  writeFileSync(
    join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample","prompt":"He ___ here."}]}</script>Private',
  )
  const { server, db } = studioServer(dir, join(dir, 'simulation.sqlite'))
  const agent = createAgentToken(db, 'test-harness', 1)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const origin = 'http://127.0.0.1:' + address.port
    const headers = { Authorization: 'Bearer ' + agent.token, 'Content-Type': 'application/json' }

    // Unauthenticated rejected
    expect((await fetch(origin + '/api/agent/manifest')).status).toBe(401)
    // Agent token CANNOT access admin endpoints
    expect((await fetch(origin + '/reports', { headers })).status).toBe(401)

    const manifest = await (await fetch(origin + '/api/agent/manifest', { headers })).json()
    expect(manifest.restrictions).toContain('cannot-approve')

    const rec = await (await fetch(origin + '/api/agent/records/sample', { headers })).json()
    expect(rec.record.id).toBe('sample')

    expect(
      (
        await fetch(origin + '/api/agent/reviews', {
          method: 'POST',
          headers,
          body: JSON.stringify({ record_id: 'sample', opinion: 'approve', reason: 'bad' }),
        })
      ).status,
    ).toBe(400)

    const created = await fetch(origin + '/api/agent/reviews', {
      method: 'POST',
      headers,
      body: JSON.stringify({ record_id: 'sample', opinion: 'support', reason: 'Grammar is accurate.' }),
    })
    expect(created.status).toBe(201)

    const reviews = await (await fetch(origin + '/api/agent/reviews', { headers })).json()
    expect(reviews.reviews).toHaveLength(1)
    expect(reviews.reviews[0].agent_label).toBe('test-harness')

    // Revoking immediately blocks access
    expect(revokeAgentToken(db, agent.id)).toBe(true)
    expect((await fetch(origin + '/api/agent/manifest', { headers })).status).toBe(401)
  } finally {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }
})

it('opens straight into local admin when localAutoLogin is enabled', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-admin-auto-'))
  writeFileSync(
    join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample"}]}</script>DirectAdmin',
  )
  const { server } = studioServer(dir, join(dir, 'simulation.sqlite'), { localAutoLogin: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const origin = 'http://127.0.0.1:' + address.port
    const home = await fetch(origin + '/')
    expect(home.status).toBe(200)
    expect(await home.text()).toContain('DirectAdmin')
    const reports = await fetch(origin + '/reports')
    expect(reports.status).toBe(200)
    expect((await reports.json()).user).toBe('local-admin')
  } finally {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }
})

it('persists newly authored draft items and accepts verdicts on them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-admin-items-'))
  writeFileSync(
    join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample"}]}</script>ItemsAdmin',
  )
  const { server } = studioServer(dir, join(dir, 'simulation.sqlite'), { localAutoLogin: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const origin = 'http://127.0.0.1:' + address.port
    const headers = { origin, 'Content-Type': 'application/json' }

    const bad = await fetch(origin + '/items/new', {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: 'bad id!', slug: 's' }),
    })
    expect(bad.status).toBe(400)

    const payload = {
      id: 'present-be-draft-abc123',
      slug: 'present-be',
      level: 'A1',
      type: 'Pratica',
      title: 'Essere al presente',
      prompt: 'She ___ here and I ___ there.',
      answer: 'is | am',
      reason: 'Nuovo esercizio multi-blank',
    }
    const created = await fetch(origin + '/items/new', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
    expect(created.status).toBe(201)


    const listRes = await (await fetch(origin + '/items/new')).json()
    expect(listRes.items).toHaveLength(1)
    expect(listRes.items[0].id).toBe('present-be-draft-abc123')
    expect(listRes.items[0].isCustomDraft).toBe(true)

    const verdictRes = await fetch(origin + '/verdicts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        record_id: 'present-be-draft-abc123',
        verdict: 'edited',
        note: 'Controllato',
      }),
    })
    expect(verdictRes.status).toBe(201)
  } finally {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }
})

it('exposes an authenticated verdict baseline and rejects stale first saves and deleted baselines', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-verdict-baseline-'))
  writeFileSync(join(dir, 'index.html'),
    '<script id="data">{"packets":[],"records":[{"level":"A1","id":"sample"}]}</script>Private')
  const { server, code } = studioServer(dir, join(dir, 'simulation.sqlite'))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing address')
    const origin = 'http://127.0.0.1:' + address.port
    const path = origin + '/verdicts?record_id=sample'
    expect((await fetch(path)).status).toBe(401)
    const login = await fetch(origin + '/login', {
      method: 'POST', headers: { origin }, body: new URLSearchParams({ code }), redirect: 'manual',
    })
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!
    const headers = { origin, cookie, 'Content-Type': 'application/json' }
    expect(await (await fetch(path, { headers })).json()).toMatchObject({
      base_verdict_id: 'empty', current: null,
    })
    expect((await fetch(origin + '/verdicts?record_id=unknown', { headers })).status).toBe(400)
    const save = (base: string, note: string) => fetch(origin + '/verdicts', {
      method: 'POST', headers,
      body: JSON.stringify({ record_id: 'sample', verdict: 'correct', base_verdict_id: base, note }),
    })
    const client = createVerdictSync((path: string, options: RequestInit = {}) =>
      fetch(origin + path, {...options, headers: {...headers, ...(options.headers || {})}}))
    await client.capture('sample')
    const created = await save('empty', 'first')
    expect(created.status).toBe(201)
    const staleClientSave = await client.save({record_id:'sample',verdict:'edited',note:'client proposal'})
    expect(staleClientSave.status).toBe(409)
    expect(staleClientSave.data).toMatchObject({proposed:{note:'client proposal'},current:{note:'first'}})


    const createdBody = await created.json() as { verdict_id: string }
    const baseline = await (await fetch(path, { headers })).json() as { base_verdict_id: string }
    expect(baseline.base_verdict_id).toBe(createdBody.verdict_id)
    const conflict = await save('empty', 'stale proposal')
    expect(conflict.status).toBe(409)
    expect(await conflict.json()).toMatchObject({
      current: { id: createdBody.verdict_id, note: 'first' },
      proposed: { note: 'stale proposal' },
    })
    expect((await save(baseline.base_verdict_id, 'next')).status).toBe(201)
    await fetch(origin + '/verdicts/reset', { method: 'POST', headers })
    const deleted = await save(baseline.base_verdict_id, 'after deletion')
    expect(deleted.status).toBe(409)
    expect(await deleted.json()).toMatchObject({ current: null, current_verdict_id: 'empty' })
  } finally {
    server.close()
    await once(server, 'close')
    rmSync(dir, { recursive: true, force: true })
  }
})

it('upgrades a staff-only preview and registers a student while preserving existing sessions', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const dir = mkdtempSync(join(tmpdir(), 'pg-legacy-'))
  writeFileSync(join(dir,'index.html'), '<script id="data">{"packets":[],"records":[]}</script>')
  const old = new DatabaseSync(join(dir, 'simulation.sqlite'))
  old.exec(`CREATE TABLE utenti (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
    ruolo TEXT NOT NULL CHECK (ruolo IN ('admin', 'editor')), trusted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    INSERT INTO utenti VALUES ('staff','staff@example.org','unused','editor',1,'2026-01-01');
    CREATE TABLE sessioni(token TEXT PRIMARY KEY,user_id TEXT REFERENCES utenti(id) ON DELETE CASCADE, expires_at TEXT);
    INSERT INTO sessioni VALUES ('existing','staff','2099-01-01');`)
  old.close()
  const { server, db } = studioServer(dir)
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw Error()
    const register = () => fetch('http://127.0.0.1:'+address.port+'/api/auth/register', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username:'learner_test',password:crypto.randomUUID()})
    })
    expect((await register()).status).toBe(201)
    expect((await register()).status).toBe(409)
    expect(db.prepare("SELECT user_id FROM sessioni WHERE token='existing'").get()?.user_id).toBe('staff')
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  } finally {
    server.close()
    await once(server, "close")
    rmSync(dir,{recursive:true,force:true})
  }
})

it('reads legacy votes and reports without destructive migration', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const dir = mkdtempSync(join(tmpdir(), 'pg-legacy-votes-'))
  writeFileSync(join(dir, 'index.html'), '<script id="data">{"packets":[],"records":[]}</script>')
  const old = new DatabaseSync(join(dir, 'simulation.sqlite'))
  old.exec(`CREATE TABLE utenti (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
    ruolo TEXT NOT NULL CHECK (ruolo IN ('student', 'contributor', 'moderator', 'teacher', 'editor', 'admin')),
    trusted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    INSERT INTO utenti VALUES ('u1','u1@example.org','unused','student',0,'2026-01-01');
    CREATE TABLE question_votes (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
      vote TEXT NOT NULL CHECK (vote IN ('good', 'bad')), weight REAL NOT NULL DEFAULT 1.0, reason TEXT, created_at TEXT NOT NULL,
      UNIQUE(record_id, user_id));
    CREATE TABLE vote_ratings (record_id TEXT NOT NULL, user_id TEXT NOT NULL, rating INTEGER NOT NULL CHECK (rating IN (1,2,4,5)),
      PRIMARY KEY (record_id, user_id));
    INSERT INTO question_votes VALUES ('v1','be-positive','u1','good',1.0,NULL,'2026-01-01');
    INSERT INTO vote_ratings VALUES ('be-positive','u1',5);
    CREATE TABLE segnalazioni (id TEXT PRIMARY KEY, domanda_id TEXT NOT NULL, messaggio TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')), created_at TEXT NOT NULL);
    INSERT INTO segnalazioni VALUES ('s1','be-positive','Typo','open','2026-01-01');`)
  old.close()
  const { server, db } = studioServer(dir)
  try {
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='vote_ratings'").get()).toBeDefined()
    expect(db.prepare("SELECT vote, rating, updated_at FROM question_ballots WHERE id='v1'").get()).toEqual({
      vote: 'good',
      rating: 5,
      updated_at: '2026-01-01',
    })
    expect(db.prepare("SELECT id, user_id FROM segnalazioni LEFT JOIN report_authors ON report_id=id WHERE id='s1'").get()).toEqual({
      id: 's1',
      user_id: null,
    })
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
