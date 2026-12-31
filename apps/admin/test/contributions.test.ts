import { expect, test } from 'vitest'
import { createTestDb, createWorkerCaller } from './helpers.ts'

function fixture() {
  const { sql, DB } = createTestDb()
  const seedUser = (id: string, email: string, ruolo: string, username: string) => {
    sql
      .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, 'unused', ?, 1, '2026-01-01T00:00:00.000Z')")
      .run(id, email, ruolo)
    sql
      .prepare("INSERT INTO user_profiles (user_id, username, public_profile, website_url, github_url, linkedin_url, bio, updated_at) VALUES (?, ?, 1, NULL, NULL, NULL, NULL, '2026-01-01T00:00:00.000Z')")
      .run(id, username)
    sql.prepare("INSERT INTO sessioni VALUES (?, ?, '2099-01-01T00:00:00.000Z')").run(`tok-${id}`, id)
  }

  seedUser('admin-1', 'admin@example.org', 'admin', 'admin_u')
  seedUser('teacher-1', 'prof@example.org', 'teacher', 'prof_anna')
  seedUser('alice', 'alice@example.org', 'student', 'alice_s')
  seedUser('bob', 'bob@example.org', 'student', 'bob_s')
  seedUser('carol', 'carol@example.org', 'student', 'carol_s')
  seedUser('dave', 'dave@example.org', 'student', 'dave_s')
  seedUser('mallory', 'mallory@example.org', 'student', 'mallory_s')

  // Seed an approved editorial source so /api/contrib/tasks returns real translation jobs
  sql
    .prepare(
      "INSERT INTO editorial_changes (id, author, record_id, revision, source_locale, content, reason, status, reviewed_by) " +
      "VALUES ('ec-1', 'admin-1', 'subject-pronouns', '1234567890abcdef', 'en', ?, 'approved seed', 'approved', 'teacher-1')",
    )
    .run(JSON.stringify({ en: 'Subject pronouns replace the noun.', prompt: 'Tom and I -> ___', answer: 'we' }))

  const call = createWorkerCaller(DB)
  return { call, sql }
}

test('student self-registers, connects Codex via personal pg_pat_* token, passes CC BY 4.0 check, and gets crowd + teacher + chained trust settlement', async () => {
  const { call, sql } = fixture()

  const signup = await call('/api/auth/register', {
    body: { username: 'student_agent', password: crypto.randomUUID() },
  })
  expect(signup.status).toBe(201)
  const student = await signup.json() as { token: string; user: { id: string } }

  // 1. Public discovery guide exposes schema & CC BY 4.0 rules
  const guideRes = await call('/api/contrib/guide')
  expect(guideRes.status).toBe(200)
  const guide = (await guideRes.json()) as {
    schema: { accepted_output_licenses: string[]; example_submission: Record<string, unknown> }
  }
  expect(guide.schema.accepted_output_licenses).toContain('CC-BY-4.0')

  // 2. Student Alice issues a personal pg_pat_* contributor token (NO contributor role required!)
  const tokRes = await call('/api/me/contrib-token', {
    token: student.token,
    body: { name: 'codex-desktop' },
  })
  expect(tokRes.status).toBe(201)
  const tok = (await tokRes.json()) as { id: string; token: string; scopes: string[] }
  expect(tok.token.startsWith('pg_pat_')).toBe(true)

  // List tokens never leaks token_hash
  const listTokRes = await call('/api/me/contrib-tokens', { token: student.token })
  const listTok = (await listTokRes.json()) as { tokens: Record<string, unknown>[] }
  expect(listTok.tokens).toHaveLength(1)
  expect(listTok.tokens[0]?.token_hash).toBeUndefined()

  // pg_pat_* cannot access admin or editor routes
  expect((await call('/api/admin/users', { token: tok.token })).status).toBe(401)
  expect((await call('/api/editors', { token: tok.token })).status).toBe(401)

  // 3. LLM fetches open tasks using Alice's pg_pat_* token
  const tasksRes = await call('/api/contrib/tasks?locale=es', { token: tok.token })
  expect(tasksRes.status).toBe(200)
  const tasks = (await tasksRes.json()) as { tasks: { target_id: string; target_locales: string[] }[] }
  expect(tasks.tasks).toHaveLength(1)
  expect(tasks.tasks[0]?.target_id).toBe('subject-pronouns')
  expect(tasks.tasks[0]?.target_locales).toEqual(['es'])

  // 4. Batch submission: 1 valid CC BY 4.0 + 3 rejected (NC license, textbook copyright, XSS)
  const submitRes = await call('/api/contrib/submit', {
    token: tok.token,
    body: {
      items: [
        guide.schema.example_submission,
        {
          ...guide.schema.example_submission,
          target_id: 'bad-nc',
          provenance: {
            original_work: false,
            source_license: 'CC-BY-NC-4.0',
            ai_assisted: false,
            attribution_note: 'Non-commercial source',
          },
        },
        {
          ...guide.schema.example_submission,
          target_id: 'bad-copy',
          fields: { text: 'From Oxford University Press © 2025.' },
        },
        {
          ...guide.schema.example_submission,
          target_id: 'bad-xss',
          fields: { text: '<script>alert(1)</script> Hola' },
        },
      ],
    },
  })
  expect(submitRes.status).toBe(201)
  const subBody = (await submitRes.json()) as {
    attributed_to: string
    submitted_count: number
    rejected_count: number
    submitted: { id: string }[]
  }
  expect(subBody.attributed_to).toBe(student.user.id)
  expect(subBody.submitted_count).toBe(1)
  expect(subBody.rejected_count).toBe(3)
  const contribId = subBody.submitted[0]!.id

  // 5. Historical co-vote agreement between Bob and Dave on another item (tests 2-hop trust chain!)
  await call('/api/votes', { token: 'tok-bob', body: { record_id: 'past-q1', vote: 'good' } })
  await call('/api/votes', { token: 'tok-dave', body: { record_id: 'past-q1', vote: 'good' } })

  // 6. Crowd voting: self-vote blocked, 3 good-faith peers approve vs 1 malicious rejects
  expect(
    (await call(`/api/contrib/submissions/${contribId}/vote`, { token: tok.token, body: { vote: 'approve' } })).status,
  ).toBe(403)

  // Give peers enough reputation weight to cross quorum (4.0)
  sql.prepare("INSERT OR REPLACE INTO user_reputation VALUES ('bob', 2.0, 500, 3, 5, 0, 0, '2026-01-01')").run()
  sql.prepare("INSERT OR REPLACE INTO user_reputation VALUES ('carol', 2.0, 500, 3, 5, 0, 0, '2026-01-01')").run()
  sql.prepare("INSERT OR REPLACE INTO user_reputation VALUES (?, 1.5, 200, 2, 2, 0, 0, '2026-01-01')").run(student.user.id)

  const vBob = await call(`/api/contrib/submissions/${contribId}/vote`, {
    token: 'tok-bob',
    body: { vote: 'approve' },
  })
  expect(vBob.status).toBe(200)
  await call(`/api/contrib/submissions/${contribId}/vote`, { token: 'tok-carol', body: { vote: 'approve' } })
  const vMal = await call(`/api/contrib/submissions/${contribId}/vote`, {
    token: 'tok-mallory',
    body: { vote: 'reject', reason: 'spam' },
  })
  const malBody = (await vMal.json()) as { status: string; crowd_consensus: { status: string } }
  expect(malBody.status).toBe('crowd_ready')
  expect(malBody.crowd_consensus.status).toBe('crowd_likely_good')

  expect((await call(`/api/contrib/submissions/${contribId}/vote`, {
    token: 'tok-teacher-1', body: { vote: 'approve' },
  })).status).toBe(200)
  // 7. Professor approves -> settles Alice + Bob/Carol/Mallory + chains to Dave (co-voted with Bob on past-q1!)
  const decRes = await call(`/api/contrib/submissions/${contribId}/decision`, {
    token: 'tok-teacher-1',
    body: { decision: 'approved', note: 'Ottima traduzione spagnola!' },
  })
  expect(decRes.status).toBe(200)
  const dec = (await decRes.json()) as {
    settled_voters: number
    chained_updates: number
    author_settlement: { xp_delta: number; elo_delta: number }
  }
  expect(dec.settled_voters).toBe(3)
  expect(sql.prepare("SELECT COUNT(*) AS n FROM reputation_events WHERE user_id = 'teacher-1'").get()?.n).toBe(0)
  expect(dec.author_settlement.xp_delta).toBe(35)
  expect(dec.author_settlement.elo_delta).toBeGreaterThan(0)
  expect(dec.chained_updates).toBeGreaterThanOrEqual(1)

  // Duplicate decision returns 409 (no double credit)
  expect(
    (await call(`/api/contrib/submissions/${contribId}/decision`, {
      token: 'tok-teacher-1',
      body: { decision: 'approved' },
    })).status,
  ).toBe(409)

  // Verify Alice, Bob, Mallory, and chained Dave Elo + ledger!
  const aliceRep = (await (await call('/api/reputation/me', { token: tok.token })).json()) as {
    reputation: { xp: number }
    elo: { rating: number; wins: number }
  }
  expect(aliceRep.reputation.xp).toBe(235)
  expect(aliceRep.elo.rating).toBeGreaterThan(1000)
  expect(aliceRep.elo.wins).toBe(1)

  const malloryRep = (await (await call('/api/reputation/me', { token: 'tok-mallory' })).json()) as {
    elo: { rating: number; losses: number }
  }
  expect(malloryRep.elo.rating).toBeLessThan(1000)
  expect(malloryRep.elo.losses).toBe(1)

  const daveRep = (await (await call('/api/reputation/me', { token: 'tok-dave' })).json()) as {
    reputation: { xp: number; credibility: number }
    elo: { rating: number; chain_bonus: number }
  }
  expect(daveRep.reputation.xp).toBeGreaterThan(0)
  expect(daveRep.reputation.credibility).toBeGreaterThan(1.0)
  expect(daveRep.elo.rating).toBeGreaterThan(1000)
  expect(daveRep.elo.chain_bonus).toBeGreaterThan(0)

  const ledgerRes = await call('/api/reputation/ledger', { token: 'tok-dave' })
  const ledger = (await ledgerRes.json()) as { events: { kind: string; depth: number }[] }
  expect(ledger.events.some((e) => e.kind === 'chain_hop_1' && e.depth === 1)).toBe(true)

  // 8. Revoking personal token immediately locks it out
  const revRes = await call(`/api/me/contrib-tokens/${tok.id}/revoke`, { token: student.token, method: 'POST' })
  expect(revRes.status).toBe(200)
  expect((await call('/api/contrib/tasks', { token: tok.token })).status).toBe(401)

  sql.close()
})

test('UI suggestions stay pending until a separate reviewer decides', async () => {
  const { call } = fixture()
  const body = {
    kind: 'translation', course: 'ui', level: 'A1', target_id: 'ui.downloads.en.json',
    source_locale: 'en', target_locale: 'it', license: 'CC-BY-4.0',
    fields: { source: 'Full Corpus JSON', text: 'Corpus completo in JSON' },
    provenance: { original_work: true, ai_assisted: false, attribution_note: 'Poliglotta UI translation' },
  }
  const submit = (data: unknown) => call('/api/contrib/submit', { token: 'tok-alice', body: data })
  expect((await submit({ ...body, fields: { text: 'Senza originale' } })).status).toBe(400)
  expect((await submit(body)).status).toBe(201)
  expect((await submit(body)).status).toBe(200)
  const list = await call('/api/contrib/submissions?course=ui&status=pending', { token: 'tok-teacher-1' })
  const { submissions } = await list.json() as { submissions: { id: string; fields: unknown }[] }
  expect(submissions).toHaveLength(1)
  expect(submissions[0]?.fields).toEqual(body.fields)
  const decide = (token: string) => call('/api/contrib/submissions/' + submissions[0]!.id + '/decision',
    { token, body: { decision: 'approved' } })
  expect((await decide('tok-alice')).status).toBe(403)
  expect((await decide('tok-teacher-1')).status).toBe(200)
})

test('cursor listing paginates equal-score submissions without repeats or gaps', async () => {
  const { call, sql } = fixture()
  for (const target of ['first', 'second']) {
    const res = await call('/api/contrib/submit', { token: 'tok-alice', body: {
      kind: 'translation', course: 'ui', level: 'A1', target_id: 'ui.' + target,
      source_locale: 'en', target_locale: 'it', license: 'CC-BY-4.0',
      fields: { source: 'Example', text: 'Esempio' },
      provenance: { original_work: true, ai_assisted: false, attribution_note: 'Local test' },
    } })
    expect(res.status).toBe(201)
  }
  const page = async (after: string) => (await call('/api/contrib/submissions?limit=1&after=' + after,
    { token: 'tok-teacher-1' })).json() as Promise<{next_cursor: string, submissions: {id: string}[]}>
  const first = await page('')
  const second = await page(first.next_cursor)
  expect(first.next_cursor).toBe(first.submissions[0]?.id)
  expect(second.next_cursor).toBe(second.submissions[0]?.id)
  expect(first.next_cursor < second.next_cursor).toBe(true)
  expect(await page(second.next_cursor)).toEqual({ submissions: [], next_cursor: null })
  sql.close()
})
