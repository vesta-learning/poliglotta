import { expect, test } from 'vitest'
import {
  clampCredibility,
  clampElo,
  computeChainedTrustUpdates,
  computeLevel,
  eloVoteWeight,
} from '@poliglotta/core'
import worker from '../src/index.ts'
import { applyReputationEvent } from '../src/routes/reputation.ts'
import { createTestDb, createWorkerCaller } from './helpers.ts'

function fixture() {
  const { sql, DB } = createTestDb()

  const seedUser = (id: string, email: string, ruolo: string, username: string, publicProfile = 0) => {
    sql
      .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, 'hash-secret', ?, 1, '2026-01-01T00:00:00.000Z')")
      .run(id, email, ruolo)
    sql
      .prepare("INSERT INTO user_profiles (user_id, username, public_profile, website_url, github_url, linkedin_url, bio, updated_at) VALUES (?, ?, ?, NULL, NULL, NULL, NULL, '2026-01-01T00:00:00.000Z')")
      .run(id, username, publicProfile)
    sql.prepare("INSERT INTO sessioni VALUES (?, ?, '2099-01-01T00:00:00.000Z')").run(`tok-${id}`, id)
  }

  seedUser('admin-1', 'admin@poliglotta.local', 'admin', 'admin_user', 0)
  seedUser('mod-1', 'mod@poliglotta.local', 'moderator', 'mod_user', 0)
  seedUser('teacher-1', 't1@school.it', 'teacher', 'prof_anna', 1)
  seedUser('teacher-2', 't2@school.it', 'teacher', 'prof_marco', 1)
  seedUser('teacher-3', 't3@school.it', 'teacher', 'prof_elena', 0)
  seedUser('student-hi', 'hi@student.it', 'student', 'luca_hi', 1)
  seedUser('student-lo', 'lo@student.it', 'student', 'sara_lo', 1)
  seedUser('student-priv', 'priv@student.it', 'student', 'hidden_user', 0)
  seedUser('editor-1', 'ed@poliglotta.local', 'editor', 'ed_user', 0)

  const call = createWorkerCaller(DB)
  return { call, sql }
}

test('computeLevel and clampCredibility enforce 5-tier badge progression and bounds', () => {
  expect(clampCredibility(0.1)).toBe(0.4)
  expect(clampCredibility(0.4)).toBe(0.4)
  expect(clampCredibility(1.234)).toBe(1.23)
  expect(clampCredibility(3.5)).toBe(3.0)

  // Level 1: Apprendista (0-99 XP)
  expect(computeLevel(0, 1.0)).toEqual({
    level: 1,
    badge: 'Apprendista',
    ring: 'slate',
    icon: 'seed',
    next_level_xp: 100,
  })
  expect(computeLevel(99, 2.5).badge).toBe('Apprendista')

  // Level 2: Esploratore (100+ XP, even if credibility < 1.2)
  expect(computeLevel(100, 0.8)).toEqual({
    level: 2,
    badge: 'Esploratore',
    ring: 'copper',
    icon: 'compass',
    next_level_xp: 300,
  })
  expect(computeLevel(500, 1.19).level).toBe(2)

  // Level 3: Revisore (300+ XP && cred >= 1.2)
  expect(computeLevel(300, 1.2)).toEqual({
    level: 3,
    badge: 'Revisore',
    ring: 'emerald',
    icon: 'check',
    next_level_xp: 700,
  })
  expect(computeLevel(800, 1.49).level).toBe(3)

  // Level 4: Mentore (700+ XP && cred >= 1.5)
  expect(computeLevel(700, 1.5)).toEqual({
    level: 4,
    badge: 'Mentore',
    ring: 'gold',
    icon: 'star',
    next_level_xp: 1500,
  })
  expect(computeLevel(2000, 1.99).level).toBe(4)

  // Level 5: Maestro (1500+ XP && cred >= 2.0)
  expect(computeLevel(1500, 2.0)).toEqual({
    level: 5,
    badge: 'Maestro',
    ring: 'royal',
    icon: 'crown',
    next_level_xp: null,
  })
})

test('weighted voting, upsert, and priority queue ordering', async () => {
  const { call, sql } = fixture()

  // Seed different credibilities
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-hi', 2.5, 400, 3, 10, 0, 0, '2026-01-01')")
    .run()
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-lo', 0.5, 10, 1, 0, 5, 0, '2026-01-01')")
    .run()

  // Validation errors
  expect(
    (await call('/api/votes', { token: 'tok-student-hi', body: { record_id: '', vote: 'bad' } })).status,
  ).toBe(400)
  expect(
    (await call('/api/votes', { token: 'tok-student-hi', body: { record_id: 'q-1', vote: 'meh' } })).status,
  ).toBe(400)

  // student-hi votes 'bad' on q-high (weight 2.5 -> 2.5 * 2 + 1 = 6.0)
  const v1 = await call('/api/votes', {
    token: 'tok-student-hi',
    body: { record_id: 'q-high', vote: 'bad', reason: 'Risposta ambigua' },
  })
  expect(v1.status).toBe(200)
  expect(await v1.json()).toEqual({ record_id: 'q-high', vote: 'bad', rating: 2, weight: 2.5 })

  // student-lo votes 'bad' on q-low (weight 0.5 -> 0.5 * 2 + 1 = 2.0)
  const v2 = await call('/api/votes', {
    token: 'tok-student-lo',
    body: { record_id: 'q-low', vote: 'bad' },
  })
  expect(v2.status).toBe(200)
  expect(await v2.json()).toEqual({ record_id: 'q-low', vote: 'bad', rating: 2, weight: 1 })

  // student-hi votes 'good' on q-good (weight 2.5 -> -2.5 * 0.4 + 0 = -1.0)
  const v3 = await call('/api/votes', {
    token: 'tok-student-hi',
    body: { record_id: 'q-good', vote: 'good' },
  })
  expect(v3.status).toBe(200)

  // Upsert: student-lo changes q-low from 'bad' to 'good' (now -0.5 * 0.4 = -0.2)
  const vUpsert = await call('/api/votes', {
    token: 'tok-student-lo',
    body: { record_id: 'q-low', vote: 'good' },
  })
  expect(vUpsert.status).toBe(200)
  expect(await vUpsert.json()).toEqual({ record_id: 'q-low', vote: 'good', rating: 4, weight: 1 })

  // Queue ordering: q-high (6.0) > q-low (-0.2) > q-good (-1.0)
  const qRes = await call('/api/review/queue', { token: 'tok-teacher-1' })
  expect(qRes.status).toBe(200)
  const qBody = (await qRes.json()) as {
    queue: Array<{
      record_id: string
      bad_votes: number
      good_votes: number
      priority_score: number
      verdicts_count: number
    }>
  }
  expect(qBody.queue.map((x) => x.record_id)).toEqual(['q-high', 'q-low', 'q-good'])
  expect(qBody.queue[0]).toMatchObject({ bad_votes: 1, good_votes: 0, priority_score: 6, verdicts_count: 0 })
  expect(qBody.queue[1]).toMatchObject({ bad_votes: 0, good_votes: 1, priority_score: -0.4, verdicts_count: 0 })
  expect(qBody.queue[2]).toMatchObject({ bad_votes: 0, good_votes: 1, priority_score: -1, verdicts_count: 0 })

  sql.close()
})

test('teacher ground-truth verdicts settle aligned/misaligned voters and clamp credibility to [0.4, 3.0]', async () => {
  const { call, sql } = fixture()

  // Near-bound reputations to verify clamping
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-hi', 2.95, 290, 2, 0, 0, 0, '2026-01-01')")
    .run()
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-lo', 0.42, 0, 1, 0, 0, 0, '2026-01-01')")
    .run()

  // Case 1: verdict = 'correct' (student-hi voted good -> aligned +0.12 clamped to 3.0, +25 XP -> 315 XP & level 3!)
  // student-lo voted bad -> misaligned -0.10 clamped to 0.4
  await call('/api/votes', { token: 'tok-student-hi', body: { record_id: 'q-c', vote: 'good' } })
  await call('/api/votes', { token: 'tok-student-lo', body: { record_id: 'q-c', vote: 'bad' } })

  const verdictCorrectRes = await call('/api/review/verdict', {
    token: 'tok-teacher-1',
    body: { record_id: 'q-c', verdict: 'correct', note: 'Frase corretta' },
  })
  expect(verdictCorrectRes.status).toBe(201)
  const vc = (await verdictCorrectRes.json()) as {
    verdict_id: string
    record_id: string
    verdict: string
    settled_voters: number
    consensus_teachers: number
  }
  expect(vc).toMatchObject({
    record_id: 'q-c',
    verdict: 'correct',
    settled_voters: 2,
    consensus_teachers: 0,
  })

  const hiAfter1 = (await (await call('/api/reputation/me', { token: 'tok-student-hi' })).json()) as {
    reputation: { credibility: number; xp: number; level: number; badge: string; votes_aligned: number; votes_misaligned: number }
  }
  expect(hiAfter1.reputation).toMatchObject({
    credibility: 3.0,
    xp: 315,
    level: 3,
    badge: 'Revisore',
    votes_aligned: 1,
    votes_misaligned: 0,
  })

  const loAfter1 = (await (await call('/api/reputation/me', { token: 'tok-student-lo' })).json()) as {
    reputation: { credibility: number; xp: number; level: number; votes_aligned: number; votes_misaligned: number }
  }
  expect(loAfter1.reputation).toMatchObject({
    credibility: 0.4,
    xp: 0,
    level: 1,
    votes_aligned: 0,
    votes_misaligned: 1,
  })

  // Case 2: verdict = 'edited' (treated same as 'wrong': bad -> +0.15, +30 XP; good -> -0.08)
  await call('/api/votes', { token: 'tok-student-hi', body: { record_id: 'q-e', vote: 'good' } })
  await call('/api/votes', { token: 'tok-student-lo', body: { record_id: 'q-e', vote: 'bad' } })

  const editorVerdictRes = await call('/api/review/verdict', {
    token: 'tok-editor-1',
    body: { record_id: 'q-e', verdict: 'edited', edited_payload: '{"fix":true}', note: 'Corretto refuso' },
  })
  expect(editorVerdictRes.status).toBe(403)

  const verdictEditRes = await call('/api/review/verdict', {
    token: 'tok-teacher-1',
    body: { record_id: 'q-e', verdict: 'edited', edited_payload: '{"fix":true}', note: 'Corretto refuso' },
  })
  expect(verdictEditRes.status).toBe(201)

  const hiAfter2 = (await (await call('/api/reputation/me', { token: 'tok-student-hi' })).json()) as {
    reputation: { credibility: number; xp: number; votes_aligned: number; votes_misaligned: number }
  }
  expect(hiAfter2.reputation).toMatchObject({
    credibility: 2.92,
    xp: 315,
    votes_aligned: 1,
    votes_misaligned: 1,
  })

  const loAfter2 = (await (await call('/api/reputation/me', { token: 'tok-student-lo' })).json()) as {
    reputation: { credibility: number; xp: number; votes_aligned: number; votes_misaligned: number }
  }
  expect(loAfter2.reputation).toMatchObject({
    credibility: 0.55,
    xp: 30,
    votes_aligned: 1,
    votes_misaligned: 1,
  })

  // Case 3: verdicts_count and reliability_score updated in priority queue
  const qRes = await call('/api/review/queue', { token: 'tok-admin-1' })
  const qBody = (await qRes.json()) as {
    queue: Array<{
      record_id: string
      verdicts_count: number
      correct_verdicts: number
      wrong_verdicts: number
      reliability_score: number
    }>
  }
  const qc = qBody.queue.find((x) => x.record_id === 'q-c')
  const qe = qBody.queue.find((x) => x.record_id === 'q-e')
  expect(qc?.verdicts_count).toBe(1)
  expect(qc?.correct_verdicts).toBe(1)
  expect(qc?.wrong_verdicts).toBe(0)
  expect(qc!.reliability_score).toBeGreaterThan(55)
  expect(qe?.verdicts_count).toBe(1)
  expect(qe?.correct_verdicts).toBe(0)
  expect(qe?.wrong_verdicts).toBe(1)
  expect(qe!.reliability_score).toBeGreaterThanOrEqual(0)
  expect(qe!.reliability_score).toBeLessThan(qc!.reliability_score)

  sql.close()
})

test('multi-teacher consensus bonus awards each account once per record', async () => {
  const { call, sql } = fixture()

  // teacher-2 also casts a vote on q-cons
  await call('/api/votes', { token: 'tok-teacher-2', body: { record_id: 'q-cons', vote: 'bad' } })

  // teacher-1 submits 'wrong' first -> no consensus yet
  const v1 = (await (
    await call('/api/review/verdict', {
      token: 'tok-teacher-1',
      body: { record_id: 'q-cons', verdict: 'wrong' },
    })
  ).json()) as { consensus_teachers: number }
  expect(v1.consensus_teachers).toBe(0)

  // teacher-1 repeating the same verdict must NOT trigger self-consensus
  const vRepeat = (await (
    await call('/api/review/verdict', {
      token: 'tok-teacher-1',
      body: { record_id: 'q-cons', verdict: 'wrong' },
    })
  ).json()) as { consensus_teachers: number }
  expect(vRepeat.consensus_teachers).toBe(0)

  // teacher-3 submits a different verdict ('correct') -> no consensus bonus
  const vDisagree = (await (
    await call('/api/review/verdict', {
      token: 'tok-teacher-3',
      body: { record_id: 'q-cons', verdict: 'correct' },
    })
  ).json()) as { consensus_teachers: number }
  expect(vDisagree.consensus_teachers).toBe(0)

  // teacher-2 agrees with teacher-1 ('wrong') -> BOTH teacher-1 and teacher-2 get +0.10 cred, +40 XP, +1 teacher_agreements
  const v2 = (await (
    await call('/api/review/verdict', {
      token: 'tok-teacher-2',
      body: { record_id: 'q-cons', verdict: 'wrong' },
    })
  ).json()) as { consensus_teachers: number }
  expect(v2.consensus_teachers).toBe(1)

  const t1Rep = (await (await call('/api/reputation/me', { token: 'tok-teacher-1' })).json()) as {
    reputation: { credibility: number; xp: number; teacher_agreements: number }
  }
  expect(t1Rep.reputation).toMatchObject({
    credibility: 1.1,
    xp: 40,
    teacher_agreements: 1,
  })

  // Prior voter settlement precludes an additional consensus award.
  const t2Rep = (await (await call('/api/reputation/me', { token: 'tok-teacher-2' })).json()) as {
    reputation: { credibility: number; xp: number; teacher_agreements: number; level: number; badge: string }
  }
  expect(t2Rep.reputation).toMatchObject({
    credibility: 1.15,
    xp: 30,
    teacher_agreements: 0,
    level: 1,
    badge: 'Apprendista',
  })

  // Changing verdicts cannot pay a second agreement bonus to an awarded reviewer.
  await call('/api/review/verdict', { token: 'tok-teacher-1', body: { record_id: 'q-cons', verdict: 'edited' } })
  await call('/api/review/verdict', { token: 'tok-teacher-2', body: { record_id: 'q-cons', verdict: 'edited' } })
  await call('/api/votes', { token: 'tok-teacher-1', body: { record_id: 'q-cons', vote: 'bad' } })
  await call('/api/review/verdict', { token: 'tok-teacher-2', body: { record_id: 'q-cons', verdict: 'wrong' } })
  expect(sql.prepare("SELECT COUNT(*) AS n FROM reputation_events WHERE record_id = 'q-cons' AND user_id = 'teacher-1'").get()?.n).toBe(1)
  expect(sql.prepare("SELECT COUNT(*) AS n FROM reputation_events WHERE record_id = 'q-cons' AND user_id = 'teacher-2'").get()?.n).toBe(1)

  // teacher-3 got no agreement bonus
  const t3Rep = (await (await call('/api/reputation/me', { token: 'tok-teacher-3' })).json()) as {
    reputation: { credibility: number; xp: number; teacher_agreements: number }
  }
  expect(t3Rep.reputation).toMatchObject({
    credibility: 1.0,
    xp: 0,
    teacher_agreements: 0,
  })

  sql.close()
})

test('RBAC enforces 401 unauthenticated and 403 for non-reviewers, and admin HTML has Revisione linguistica without innerHTML', async () => {
  const { call, sql } = fixture()

  // Unauthenticated -> 401 on all 4 endpoints
  expect((await call('/api/votes', { body: { record_id: 'q-1', vote: 'good' } })).status).toBe(401)
  expect((await call('/api/reputation/me')).status).toBe(401)
  expect((await call('/api/review/queue')).status).toBe(401)
  expect((await call('/api/review/verdict', { body: { record_id: 'q-1', verdict: 'correct' } })).status).toBe(401)

  // Students and editors -> 403 on review endpoints
  for (const tok of ['tok-student-hi', 'tok-mod-1']) {
    expect((await call('/api/review/queue', { token: tok })).status).toBe(403)
    expect(
      (await call('/api/review/verdict', { token: tok, body: { record_id: 'q-1', verdict: 'correct' } })).status,
    ).toBe(403)
  }

  // Teacher, moderator, admin -> 200 on queue
  for (const tok of ['tok-teacher-1', 'tok-editor-1', 'tok-admin-1']) {
    expect((await call('/api/review/queue', { token: tok })).status).toBe(200)
  }

  // Worker /admin redirects to unified /dashboard/ which includes Revisione linguistica without innerHTML
  const redir = await call('/admin')
  expect(redir.status).toBe(302)
  expect(redir.headers.get('Location')).toBe('https://poliglotta.org/dashboard/')
  const { readFileSync } = await import('node:fs')
  const staffSrc = readFileSync('scripts/ui/staff-page-client.js', 'utf8')
  const staffI18n = readFileSync('scripts/ui/staff-i18n.js', 'utf8')
  expect(staffSrc + '\n' + staffI18n).toContain('Revisione linguistica')
  expect(staffSrc).not.toContain('innerHTML')

  sql.close()
})

test('GET /api/me and GET /api/leaderboard include reputation, rank by contributions*50+xp, and never leak emails', async () => {
  const { call, sql } = fixture()

  // luca_hi: 0 contributions, 1600 XP, cred 2.2 -> score 1600, Maestro
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-hi', 2.2, 1600, 5, 40, 2, 0, '2026-01-01')")
    .run()
  // sara_lo: 2 approved proposals (100) + 60 XP -> score 160, Apprendista
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-lo', 1.0, 60, 1, 2, 0, 0, '2026-01-01')")
    .run()
  sql
    .prepare("INSERT INTO proposte VALUES ('p1', 'student-lo', 's1', 'item', '{}', 'approved', '2026-01-01')")
    .run()
  sql
    .prepare("INSERT INTO proposte VALUES ('p2', 'student-lo', 's2', 'item', '{}', 'approved', '2026-01-01')")
    .run()
  // hidden_user: 1000 XP, public_profile = 0 -> must NOT appear
  sql
    .prepare("INSERT INTO user_reputation VALUES ('student-priv', 2.5, 1000, 4, 20, 0, 0, '2026-01-01')")
    .run()

  // GET /api/me includes reputation
  const meRes = await call('/api/me', { token: 'tok-student-hi' })
  expect(meRes.status).toBe(200)
  const meBody = (await meRes.json()) as {
    user: {
      username: string
      reputation: {
        level: number
        badge: string
        ring: string
        icon: string
        credibility: number
        xp: number
        votes_aligned: number
        votes_misaligned: number
        teacher_agreements: number
        next_level_xp: number | null
      }
    }
  }
  expect(meBody.user.reputation).toEqual({
    level: 5,
    badge: 'Maestro',
    ring: 'royal',
    icon: 'crown',
    credibility: 2.2,
    xp: 1600,
    votes_aligned: 40,
    votes_misaligned: 2,
    teacher_agreements: 0,
    next_level_xp: null,
  })

  // GET /api/leaderboard ranks by contributions*50 + xp DESC, omits private profiles & emails
  const lbRes = await call('/api/leaderboard')
  expect(lbRes.status).toBe(200)
  const raw = await lbRes.text()
  expect(raw).not.toContain('email')
  expect(raw).not.toContain('password_hash')
  expect(raw).not.toContain('hi@student.it')
  expect(raw).not.toContain('lo@student.it')
  expect(raw).not.toContain('priv@student.it')
  expect(raw).not.toContain('hidden_user')

  const lbBody = JSON.parse(raw) as {
    leaderboard: Array<{
      username: string
      contributions: number
      reputation: { level: number; badge: string; xp: number; credibility: number }
    }>
  }
  expect(lbBody.leaderboard.map((u) => u.username)).toEqual(['luca_hi', 'sara_lo', 'prof_anna', 'prof_marco'])
  expect(lbBody.leaderboard[0]?.reputation).toMatchObject({
    level: 5,
    badge: 'Maestro',
    xp: 1600,
    credibility: 2.2,
  })
  expect(lbBody.leaderboard[1]?.contributions).toBe(2)
  expect(lbBody.leaderboard[1]?.reputation).toMatchObject({
    level: 1,
    badge: 'Apprendista',
    xp: 60,
    credibility: 1.0,
  })

  sql.close()
})

test('extreme ratings, course isolation and neutral withdrawal', async () => {
  const { call, sql } = fixture()
  const token = 'tok-teacher-1'
  const cast = (vote: string, rating: number) => call('/api/votes', {
    token, body: { record_id: 'de-sein', vote, rating },
  })
  const queue = async (course: string) => (await call('/api/review/queue?course=' + course, { token })).json()
  expect((await cast('bad', 5)).status).toBe(400)
  expect((await cast('bad', 1)).status).toBe(200)
  expect(await queue('de')).toMatchObject({queue: [{ priority_score: 10 }]})
  expect(await queue('en')).toMatchObject({queue: []})
  await cast('good', 5)
  expect(await queue('de')).toMatchObject({queue: [{ priority_score: -1.8 }]})
  await cast('neutral', 3)
  expect(await queue('de')).toMatchObject({queue: []})
  sql.close()
})

test('teacher verdict updates Elo, writes audit ledger, and propagates trust chain across historical co-voters', async () => {
  const { call, sql } = fixture()
  // student-hi and student-lo previously agreed on 'hist-q1'
  await call('/api/votes', { token: 'tok-student-hi', body: { record_id: 'hist-q1', vote: 'good' } })
  await call('/api/votes', { token: 'tok-student-lo', body: { record_id: 'hist-q1', vote: 'good' } })
  // Only student-hi votes on 'new-q2'
  await call('/api/votes', { token: 'tok-student-hi', body: { record_id: 'new-q2', vote: 'good' } })

  const vRes = await call('/api/review/verdict', {
    token: 'tok-teacher-1',
    body: { record_id: 'new-q2', verdict: 'correct' },
  })
  expect(vRes.status).toBe(201)
  const vBody = (await vRes.json()) as { settled_voters: number; chained_updates: number }
  expect(vBody.settled_voters).toBe(1)
  expect(vBody.chained_updates).toBe(1)

  // student-hi gained direct Elo + win
  const hiMe = (await (await call('/api/reputation/me', { token: 'tok-student-hi' })).json()) as {
    elo: { rating: number; wins: number }
    recent_events: { kind: string }[]
  }
  expect(hiMe.elo.rating).toBeGreaterThan(1000)
  expect(hiMe.elo.wins).toBe(1)
  expect(hiMe.recent_events[0]?.kind).toBe('teacher_direct')

  // student-lo received bounded depth-1 chained Elo + credibility + XP
  const loMe = (await (await call('/api/reputation/me', { token: 'tok-student-lo' })).json()) as {
    reputation: { xp: number; credibility: number }
    elo: { rating: number; chain_bonus: number }
  }
  expect(loMe.reputation.xp).toBeGreaterThan(0)
  expect(loMe.reputation.credibility).toBeGreaterThan(1.0)
  expect(loMe.elo.rating).toBeGreaterThan(1000)
  expect(loMe.elo.chain_bonus).toBeGreaterThan(0)

  sql.close()
})

test('multiple roles take one highest weight and own verdicts do not reward the voter', async () => {
  const { call, sql } = fixture()
  const token = 'tok-teacher-1'
  await call('/api/admin/users/teacher-1/role', {
    token: 'tok-admin-1', body: { ruoli: ['moderator', 'teacher', 'editor'] },
  })
  const me = await (await call('/api/me', { token })).json()
  expect(me.user.ruoli).toEqual(['moderator', 'teacher', 'editor'])
  const vote = await (await call('/api/votes', { token, body: { record_id: 'own', vote: 'good' } })).json()
  expect(vote.weight).toBe(3)
  const verdict = await (await call('/api/review/verdict', { token, body: { record_id: 'own', verdict: 'correct' } })).json()
  expect(verdict.settled_voters).toBe(0)
  expect(sql.prepare("SELECT COUNT(*) AS n FROM reputation_events WHERE user_id='teacher-1'").get()?.n).toBe(0)
  const confidence = await (await call('/api/review/verdict?record_id=own&record_id=empty', { token })).json()
  expect(confidence.items).toMatchObject([{ record_id: 'own', reliability_score: 71, good_weight: 0 }, { record_id: 'empty', reliability_score: 50 }])
  await call('/api/review/verdict', { token, body: { record_id: 'own', verdict: 'wrong' } })
  const updated = await (await call('/api/review/verdict?record_id=own', { token })).json()
  const queue = await (await call('/api/review/queue', { token })).json()
  expect(updated.items).toMatchObject([{ record_id: 'own', reliability_score: 29, good_weight: 0, correct_verdicts: 0, wrong_verdicts: 1 }])
  expect(queue.queue).toMatchObject([{ record_id: 'own', reliability_score: 29, good_weight: 0, correct_verdicts: 0, wrong_verdicts: 1 }])
  sql.close()
})

test('Elo and voting abuse vectors: rate limiting, rating bounds, neutral cleanup, and collusion caps', async () => {
  const { sql, DB } = createTestDb()
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('t-rl', 'trl@example.org', 'hash', 'teacher', 1, '2026-01-01T00:00:00.000Z')")
    .run()
  sql.prepare("INSERT INTO sessioni VALUES ('tok-t-rl', 't-rl', '2099-01-01T00:00:00.000Z')").run()

  // Extreme / non-integer / NaN-equivalent ratings are rejected
  const call = createWorkerCaller(DB)
  for (const bad of [6, -5, 4.5, '5', true]) {
    const res = await call('/api/votes', {
      token: 'tok-t-rl',
      body: { record_id: 'q-bad-rating', vote: 'good', rating: bad },
    })
    expect(res.status).toBe(400)
  }

  // Neutral rating (3) is persisted in question_votes with weight = 0 and excluded from priority queues
  expect((await call('/api/votes', { token: 'tok-t-rl', body: { record_id: 'q-wd', vote: 'bad', rating: 1 } })).status).toBe(200)
  expect(sql.prepare("SELECT rating FROM question_ballots WHERE record_id = 'q-wd' AND user_id = 't-rl'").get()?.rating).toBe(1)
  expect((await call('/api/votes', { token: 'tok-t-rl', body: { record_id: 'q-wd', vote: 'neutral', rating: 3 } })).status).toBe(200)
  const neutralRow = sql.prepare("SELECT vote, rating, weight FROM question_ballots WHERE record_id = 'q-wd' AND user_id = 't-rl'").get()
  expect(neutralRow).toMatchObject({ vote: 'neutral', rating: 3, weight: 0 })

  // GET /api/votes/me returns the user's active votes including neutral rating 3
  const myVotesRes = await call('/api/votes/me', { token: 'tok-t-rl' })
  expect(myVotesRes.status).toBe(200)
  const myVotes = (await myVotesRes.json()) as { votes: Record<string, { vote: string; rating: number }> }
  expect(myVotes.votes['q-wd']).toEqual({ vote: 'neutral', rating: 3 })

  // DELETE /api/votes removes the vote completely
  expect((await call('/api/votes?record_id=q-wd', { token: 'tok-t-rl', method: 'DELETE' })).status).toBe(200)
  expect(sql.prepare("SELECT COUNT(*) AS n FROM question_ballots WHERE record_id = 'q-wd' AND user_id = 't-rl'").get()?.n).toBe(0)

  // POST /api/votes with vote: 'clear' also removes the vote
  expect((await call('/api/votes', { token: 'tok-t-rl', body: { record_id: 'q-wd2', vote: 'good', rating: 5 } })).status).toBe(200)
  expect((await call('/api/votes', { token: 'tok-t-rl', body: { record_id: 'q-wd2', vote: 'clear', rating: 0 } })).status).toBe(200)
  expect(sql.prepare("SELECT COUNT(*) AS n FROM question_ballots WHERE record_id = 'q-wd2' AND user_id = 't-rl'").get()?.n).toBe(0)

  // Rate limiting protects /api/votes and /api/review/verdict
  sql.exec('DELETE FROM rate_limits')
  const limitedEnv = { DB, RATE_LIMIT_MAX: '2' }
  const postVote = (recordId: string) =>
    worker.fetch(
      new Request('https://staff.poliglotta.org/api/votes', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok-t-rl',
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.42',
        },
        body: JSON.stringify({ record_id: recordId, vote: 'good' }),
      }),
      limitedEnv,
    )
  expect((await postVote('rl-1')).status).toBe(200)
  expect((await postVote('rl-2')).status).toBe(200)
  const rl3 = await postVote('rl-3')
  expect(rl3.status).toBe(429)
  expect(Number(rl3.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

  const postVerdict = (recordId: string) =>
    worker.fetch(
      new Request('https://staff.poliglotta.org/api/review/verdict', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer tok-t-rl',
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.43',
        },
        body: JSON.stringify({ record_id: recordId, verdict: 'correct' }),
      }),
      { DB, RATE_LIMIT_MAX: '1' },
    )
  expect((await postVerdict('rv-1')).status).toBe(201)
  expect((await postVerdict('rv-2')).status).toBe(429)

  // Core math handles NaN/Infinity/extreme values safely
  expect(clampCredibility(NaN)).toBe(1.0)
  expect(clampCredibility(Infinity)).toBe(1.0)
  expect(clampElo(NaN)).toBe(1000)
  expect(clampElo(99999)).toBe(2400)
  expect(clampElo(-99999)).toBe(400)
  expect(eloVoteWeight(99999, 999)).toBeLessThanOrEqual(4.5)
  expect(eloVoteWeight(-99999, -999)).toBeGreaterThanOrEqual(0.3)

  // Colluding pair with 10,000 co-votes + cycle + self-loop is strictly capped
  const updates = computeChainedTrustUpdates({
    anchors: [{ userId: 'anchor', direction: 1, strength: 100 }],
    peerAgreements: [
      { userA: 'anchor', userB: 'anchor', sharedAgreements: 999 },
      { userA: 'anchor', userB: 'colluder-1', sharedAgreements: 10_000 },
      { userA: 'colluder-1', userB: 'anchor', sharedAgreements: 10_000 },
      { userA: 'colluder-1', userB: 'colluder-2', sharedAgreements: 10_000 },
      { userA: 'colluder-2', userB: 'colluder-3', sharedAgreements: 10_000 },
    ],
    maxDepth: 2,
    maxRecipients: 25,
  })
  expect(updates.map((u) => u.userId)).toEqual(['colluder-1', 'colluder-2'])
  expect(updates[0]!.credibilityDelta).toBeLessThanOrEqual(0.05)
  expect(updates[0]!.eloDelta).toBeLessThanOrEqual(10)
  expect(updates[0]!.xpDelta).toBeLessThanOrEqual(8)
  expect(updates[1]!.credibilityDelta).toBeLessThanOrEqual(0.02)
  expect(updates[1]!.eloDelta).toBeLessThanOrEqual(4)
  expect(updates[1]!.xpDelta).toBeLessThanOrEqual(2)

  sql.close()
})

test('applyReputationEvent applies concurrent deltas atomically without lost updates', async () => {
  const { sql, DB } = createTestDb()
  sql
    .prepare("INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES ('race-u', 'race@example.org', 'locked:test', 'student', 0, '2026-01-01T00:00:00.000Z')")
    .run()

  const events = [
    ...Array.from({ length: 6 }, (_, i) => ({
      userId: 'race-u',
      kind: 'vote_aligned',
      sourceId: `src-${i}`,
      xpDelta: 20,
      credibilityDelta: 0.05,
      eloDelta: 12,
      matchOutcome: 'win' as const,
      votesAlignedDelta: 1,
    })),
    // Duplicate sourceId must be ignored idempotently
    {
      userId: 'race-u',
      kind: 'vote_aligned',
      sourceId: 'src-0',
      xpDelta: 999,
      credibilityDelta: 1.0,
      eloDelta: 100,
      matchOutcome: 'win' as const,
      votesAlignedDelta: 1,
    },
  ]

  const results = await Promise.all(events.map((ev) => applyReputationEvent(DB, ev)))
  expect(results.filter((r) => r.applied).length).toBe(6)

  const rep = sql.prepare("SELECT xp, credibility, level, votes_aligned FROM user_reputation WHERE user_id = 'race-u'").get() as {
    xp: number
    credibility: number
    level: number
    votes_aligned: number
  }
  expect(rep.xp).toBe(120)
  expect(rep.credibility).toBe(1.3)
  expect(rep.level).toBe(2)
  expect(rep.votes_aligned).toBe(6)

  const elo = sql.prepare("SELECT rating, matches, wins, losses FROM user_elo WHERE user_id = 'race-u'").get() as {
    rating: number
    matches: number
    wins: number
    losses: number
  }
  expect(elo.rating).toBe(1072)
  expect(elo.matches).toBe(6)
  expect(elo.wins).toBe(6)
  expect(elo.losses).toBe(0)

  const user = sql.prepare("SELECT ruolo FROM utenti WHERE id = 'race-u'").get() as { ruolo: string }
  expect(user.ruolo).toBe('contributor')

  sql.close()
})
