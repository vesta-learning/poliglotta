import { hasRole, roleVoteWeight, AUTHORITATIVE_VERDICT_ROLES } from '../lib/http.ts'
import {
  DEFAULT_ELO,
  PROGRESS_CATALOG_V1,
  XP_RECOMPUTE_INTERVAL_MS,
  clampCredibility,
  clampElo,
  computeChainedTrustUpdates,
  computeCrowdConsensus,
  computeDerivedStudyXp,
  computeEloDelta,
  computeLevel,
  eloVoteWeight,
  extractCompletedProgressCounts,
  isXpRecomputeDue,
  unpackCloudProgress,
  type CompletedProgressCounts,
  type LevelInfo,
  type PeerAgreementEdge,
  type TrustAnchor,
} from '@poliglotta/core'
import { readJsonObject, REVIEWER_ROLES, type AuthUser } from '../lib/http.ts'

export { clampCredibility, computeLevel }
export type { LevelInfo }

const VOTE_SET = new Set<string>(['good', 'bad'])
const VERDICT_SET = new Set<string>(['correct', 'wrong', 'edited'])

export interface ReputationRow {
  user_id: string
  credibility: number
  xp: number
  level: number
  votes_aligned: number
  votes_misaligned: number
  teacher_agreements: number
  updated_at: string
}

export interface UserEloRow {
  user_id: string
  rating: number
  matches: number
  wins: number
  losses: number
  chain_bonus: number
  updated_at: string
}

export interface FormattedReputation extends LevelInfo {
  credibility: number
  xp: number
  votes_aligned: number
  votes_misaligned: number
  teacher_agreements: number
}

export function formatReputation(row: {
  credibility: number
  xp: number
  votes_aligned: number
  votes_misaligned: number
  teacher_agreements: number
}): FormattedReputation {
  const credibility = clampCredibility(Number(row.credibility))
  const xp = Math.max(0, Math.floor(Number(row.xp) || 0))
  const tier = computeLevel(xp, credibility)
  return {
    level: tier.level,
    badge: tier.badge,
    ring: tier.ring,
    icon: tier.icon,
    credibility,
    xp,
    votes_aligned: Number(row.votes_aligned) || 0,
    votes_misaligned: Number(row.votes_misaligned) || 0,
    teacher_agreements: Number(row.teacher_agreements) || 0,
    next_level_xp: tier.next_level_xp,
  }
}

export async function ensureReputation(db: D1Database, userId: string): Promise<ReputationRow> {
  const existing = await db
    .prepare(
      `SELECT user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at
       FROM user_reputation
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<ReputationRow>()

  if (existing) return existing

  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT OR IGNORE INTO user_reputation
         (user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at)
       VALUES (?, 1.0, 0, 1, 0, 0, 0, ?)`,
    )
    .bind(userId, now)
    .run()

  const created = await db
    .prepare(
      `SELECT user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at
       FROM user_reputation
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<ReputationRow>()

  return (
    created ?? {
      user_id: userId,
      credibility: 1.0,
      xp: 0,
      level: 1,
      votes_aligned: 0,
      votes_misaligned: 0,
      teacher_agreements: 0,
      updated_at: now,
    }
  )
}

export async function ensureUserElo(db: D1Database, userId: string): Promise<UserEloRow> {
  const existing = await db
    .prepare(
      `SELECT user_id, rating, matches, wins, losses, chain_bonus, updated_at
       FROM user_elo
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<UserEloRow>()

  if (existing) return existing

  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT OR IGNORE INTO user_elo (user_id, rating, matches, wins, losses, chain_bonus, updated_at)
       VALUES (?, ?, 0, 0, 0, 0.0, ?)`,
    )
    .bind(userId, DEFAULT_ELO, now)
    .run()

  const created = await db
    .prepare(
      `SELECT user_id, rating, matches, wins, losses, chain_bonus, updated_at
       FROM user_elo
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<UserEloRow>()

  return (
    created ?? {
      user_id: userId,
      rating: DEFAULT_ELO,
      matches: 0,
      wins: 0,
      losses: 0,
      chain_bonus: 0,
      updated_at: now,
    }
  )
}

export interface ReputationEventInput {
  userId: string
  kind: string
  sourceId: string
  recordId?: string | null
  xpDelta?: number
  credibilityDelta?: number
  eloDelta?: number
  depth?: number
  note?: string | null
  applyDeltas?: boolean
  matchOutcome?: 'win' | 'loss' | null
  votesAlignedDelta?: number
  votesMisalignedDelta?: number
  teacherAgreementsDelta?: number
  createdAt?: string
}

/**
 * Records an idempotent event in reputation_events (deduplicated by UNIQUE(user_id, kind, source_id)).
 * When applyDeltas is true (default), atomically updates user_reputation and user_elo if newly inserted.
 */
export async function applyReputationEvent(
  db: D1Database,
  ev: ReputationEventInput,
): Promise<{ applied: boolean }> {
  const now = ev.createdAt ?? new Date().toISOString()
  const xpDelta = Math.round(ev.xpDelta ?? 0)
  const credDelta = Math.round((ev.credibilityDelta ?? 0) * 100) / 100
  const eloDelta = Math.round(ev.eloDelta ?? 0)
  const depth = Math.max(0, Math.floor(ev.depth ?? 0))
  const note = ev.note ? ev.note.slice(0, 300) : null

  const insertRes = await db
    .prepare(
      `INSERT OR IGNORE INTO reputation_events
         (id, user_id, kind, source_id, record_id, xp_delta, credibility_delta, elo_delta, depth, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), ev.userId, ev.kind, ev.sourceId, ev.recordId ?? null, xpDelta, credDelta, eloDelta, depth, note, now)
    .run()

  if (!insertRes.meta?.changes) return { applied: false }
  if (ev.applyDeltas === false) return { applied: true }

  const alignedDelta = ev.votesAlignedDelta ?? 0
  const misalignedDelta = ev.votesMisalignedDelta ?? 0
  const agreementsDelta = ev.teacherAgreementsDelta ?? 0
  const isMatch = ev.matchOutcome === 'win' || ev.matchOutcome === 'loss'
  const matchesDelta = isMatch ? 1 : 0
  const winsDelta = ev.matchOutcome === 'win' ? 1 : 0
  const lossesDelta = ev.matchOutcome === 'loss' ? 1 : 0
  const chainDelta = depth > 0 ? credDelta : 0

  const batch: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT OR IGNORE INTO user_reputation
           (user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at)
         VALUES (?, 1.0, 0, 1, 0, 0, 0, ?)`,
      )
      .bind(ev.userId, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO user_elo (user_id, rating, matches, wins, losses, chain_bonus, updated_at)
         VALUES (?, ?, 0, 0, 0, 0.0, ?)`,
      )
      .bind(ev.userId, DEFAULT_ELO, now),
    db
      .prepare(
        `UPDATE user_reputation
         SET credibility = MIN(3.0, MAX(0.4, ROUND(credibility + ?, 2))),
             xp = MAX(0, xp + ?),
             votes_aligned = MAX(0, votes_aligned + ?),
             votes_misaligned = MAX(0, votes_misaligned + ?),
             teacher_agreements = MAX(0, teacher_agreements + ?),
             level = CASE
               WHEN MAX(0, xp + ?) >= 1500 AND MIN(3.0, MAX(0.4, ROUND(credibility + ?, 2))) >= 2.0 THEN 5
               WHEN MAX(0, xp + ?) >= 700 AND MIN(3.0, MAX(0.4, ROUND(credibility + ?, 2))) >= 1.5 THEN 4
               WHEN MAX(0, xp + ?) >= 300 AND MIN(3.0, MAX(0.4, ROUND(credibility + ?, 2))) >= 1.2 THEN 3
               WHEN MAX(0, xp + ?) >= 100 THEN 2
               ELSE 1
             END,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .bind(
        credDelta,
        xpDelta,
        alignedDelta,
        misalignedDelta,
        agreementsDelta,
        xpDelta,
        credDelta,
        xpDelta,
        credDelta,
        xpDelta,
        credDelta,
        xpDelta,
        now,
        ev.userId,
      ),
    db
      .prepare(
        `UPDATE user_elo
         SET rating = MIN(2400, MAX(400, rating + ?)),
             matches = matches + ?,
             wins = wins + ?,
             losses = losses + ?,
             chain_bonus = ROUND(chain_bonus + ?, 2),
             updated_at = ?
         WHERE user_id = ?`,
      )
      .bind(eloDelta, matchesDelta, winsDelta, lossesDelta, chainDelta, now, ev.userId),
  ]

  if (alignedDelta > 0) {
    batch.push(
      db
        .prepare(
          "UPDATE utenti SET ruolo = 'contributor' WHERE id = ? AND ruolo = 'student' AND (SELECT votes_aligned FROM user_reputation WHERE user_id = ?) >= 5",
        )
        .bind(ev.userId, ev.userId),
    )
  }

  await db.batch(batch)
  return { applied: true }
}

/**
 * Loads historical peer co-vote agreement edges across question_votes and contribution_votes
 * (excluding the currently settled record/contribution), then propagates bounded 2-hop trust updates.
 */
export async function propagateTrustChain(
  db: D1Database,
  opts: {
    sourceId: string
    recordId: string
    anchors: TrustAnchor[]
    excludeRecordId?: string
    excludeContributionId?: string
    excludeUserId?: string
  },
): Promise<number> {
  if (!opts.anchors.length) return 0

  const qExclude = opts.excludeRecordId ?? ''
  const cExclude = opts.excludeContributionId ?? ''

  const [qEdges, cEdges] = await Promise.all([
    db
      .prepare(
        `SELECT a.user_id AS user_a, b.user_id AS user_b, COUNT(DISTINCT a.record_id) AS shared
         FROM question_votes a
         JOIN question_votes b
           ON a.record_id = b.record_id AND a.vote = b.vote AND a.user_id < b.user_id
         WHERE a.record_id != ?
           AND a.vote IN ('good', 'bad')
           AND b.vote IN ('good', 'bad')
         GROUP BY a.user_id, b.user_id
         LIMIT 250`,
      )
      .bind(qExclude)
      .all<{ user_a: string; user_b: string; shared: number }>(),
    db
      .prepare(
        `SELECT a.user_id AS user_a, b.user_id AS user_b, COUNT(DISTINCT a.contribution_id) AS shared
         FROM contribution_votes a
         JOIN contribution_votes b
           ON a.contribution_id = b.contribution_id AND a.vote = b.vote AND a.user_id < b.user_id
         WHERE a.contribution_id != ?
         GROUP BY a.user_id, b.user_id
         LIMIT 250`,
      )
      .bind(cExclude)
      .all<{ user_a: string; user_b: string; shared: number }>(),
  ])

  const merged = new Map<string, PeerAgreementEdge>()
  for (const row of [...(qEdges.results ?? []), ...(cEdges.results ?? [])]) {
    const key = `${row.user_a}|${row.user_b}`
    const prev = merged.get(key)
    const count = Number(row.shared) || 0
    if (prev) {
      prev.sharedAgreements += count
    } else {
      merged.set(key, { userA: row.user_a, userB: row.user_b, sharedAgreements: count })
    }
  }

  const updates = computeChainedTrustUpdates({
    anchors: opts.anchors,
    peerAgreements: Array.from(merged.values()),
    maxDepth: 2,
    maxRecipients: 25,
  })

  let appliedCount = 0
  for (const u of updates) {
    if (u.userId === opts.excludeUserId) continue
    if (u.credibilityDelta === 0 && u.eloDelta === 0 && u.xpDelta === 0) continue
    const res = await applyReputationEvent(db, {
      userId: u.userId,
      kind: u.depth === 1 ? 'chain_hop_1' : 'chain_hop_2',
      sourceId: `${opts.sourceId}:chain`,
      recordId: opts.recordId,
      xpDelta: u.xpDelta,
      credibilityDelta: u.credibilityDelta,
      eloDelta: u.eloDelta,
      depth: u.depth,
      note: `Allineamento storico con revisore verificato (hop ${u.depth})`,
    })
    if (res.applied) appliedCount++
  }
  return appliedCount
}

function clearBallot(db: D1Database, record: string, user: string) {
  return ['vote_ratings','question_votes','neutral_votes'].map(table =>
    db.prepare('DELETE FROM ' + table + ' WHERE record_id = ? AND user_id = ?').bind(record, user))
}

export async function handleCastVote(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = await readJsonObject(req)
  if (!body) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  const recordId = typeof body.record_id === 'string' ? body.record_id.trim() : ''
  const vote = typeof body.vote === 'string' ? body.vote.trim() : ''
  if (!recordId || recordId.length > 200) {
    return Response.json({ error: 'record_id non valido' }, { status: 400 })
  }
  if (vote === 'clear' || body.rating === 0) {
    await db.batch(clearBallot(db, recordId, utente.id))
    return Response.json({ record_id: recordId, vote: 'clear', rating: 0, deleted: true })
  }
  const rating = body.rating ?? (vote === 'good' ? 4 : vote === 'bad' ? 2 : 3)
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      vote !== (rating > 3 ? 'good' : rating < 3 ? 'bad' : 'neutral')) {
    return Response.json({ error: 'Valutazione incoerente' }, { status: 400 })
  }
  if (vote !== 'neutral' && !VOTE_SET.has(vote)) {
    return Response.json({ error: "vote deve essere 'good', 'neutral', 'bad' o 'clear'" }, { status: 400 })
  }

  let reason: string | null = null
  if (body.reason !== undefined && body.reason !== null) {
    if (typeof body.reason !== 'string') {
      return Response.json({ error: 'reason deve essere una stringa' }, { status: 400 })
    }
    const trimmed = body.reason.trim()
    if (trimmed.length > 500) {
      return Response.json({ error: 'reason non può superare 500 caratteri' }, { status: 400 })
    }
    reason = trimmed || null
  }

  const rep = await ensureReputation(db, utente.id)
  const weight = vote === 'neutral' ? 0 : Math.max(clampCredibility(rep.credibility), roleVoteWeight(utente))
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  const clear = clearBallot(db, recordId, utente.id)
  if (vote === 'neutral') {
    await db.batch([...clear, db.prepare(
      'INSERT INTO neutral_votes (id,record_id,user_id,reason,created_at) VALUES (?,?,?,?,?)'
    ).bind(id, recordId, utente.id, reason, now)])
  } else {
    await db.batch([...clear, db.prepare(
      'INSERT INTO question_votes (id,record_id,user_id,vote,weight,reason,created_at) VALUES (?,?,?,?,?,?,?)'
    ).bind(id, recordId, utente.id, vote, weight, reason, now),
    db.prepare('INSERT INTO vote_ratings (record_id,user_id,rating) VALUES (?,?,?)').bind(recordId, utente.id, rating)])
  }

  return Response.json({ record_id: recordId, vote, rating, weight }, { status: 200 })
}

export async function handleDeleteVote(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const url = new URL(req.url)
  let recordId = (url.searchParams.get('record_id') || '').trim()
  if (!recordId) {
    const body = await readJsonObject(req).catch(() => null)
    recordId = typeof body?.record_id === 'string' ? body.record_id.trim() : ''
  }
  if (!recordId || recordId.length > 200) {
    return Response.json({ error: 'record_id non valido' }, { status: 400 })
  }
  await db.batch(clearBallot(db, recordId, utente.id))
  return Response.json({ record_id: recordId, deleted: true }, { status: 200 })
}

export async function handleGetMyVotes(
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT record_id, vote, rating, updated_at
       FROM question_ballots
       WHERE user_id = ?
       ORDER BY updated_at DESC
       LIMIT 500`,
    )
    .bind(utente.id)
    .all<{ record_id: string; vote: string; rating: number; updated_at: string }>()
  const votes: Record<string, { vote: string; rating: number }> = {}
  for (const row of results ?? []) {
    votes[row.record_id] = { vote: row.vote, rating: Number(row.rating) }
  }
  return Response.json({ votes }, { status: 200 })
}

// A reviewer verdict supersedes that reviewer's crowd vote on the same record.
function evidenceQuery(recordsSql: string, suffix: string): string {
  return `WITH records AS (${recordsSql}),
    latest AS (
      SELECT t.record_id, t.teacher_id, t.verdict
      FROM teacher_verdicts t
      JOIN (SELECT tv.record_id, tv.teacher_id, MAX(tv.rowid) AS latest_id
        FROM teacher_verdicts tv JOIN records r ON r.record_id = tv.record_id
        GROUP BY tv.record_id, tv.teacher_id) l ON t.rowid = l.latest_id
    ),
    verdict_totals AS (
      SELECT record_id, COUNT(*) AS verdicts_count,
        SUM(verdict = 'correct') AS correct_verdicts,
        SUM(verdict IN ('wrong', 'edited')) AS wrong_verdicts
      FROM latest GROUP BY record_id
    ),
    votes AS (
      SELECT qv.record_id,
        SUM(qv.vote = 'bad') AS bad_votes, SUM(qv.vote = 'good') AS good_votes,
        ROUND(SUM(qv.weight * CASE WHEN qv.rating = 1 THEN 3.0 WHEN qv.rating = 5 THEN -0.6
          WHEN qv.vote = 'bad' THEN 2.0 WHEN qv.vote = 'good' THEN -0.4 ELSE 0 END) + SUM(qv.vote = 'bad'), 4) AS priority_score,
        MAX(qv.updated_at) AS latest_vote_at,
        SUM(CASE WHEN qv.vote = 'good' THEN qv.weight ELSE 0 END) AS good_weight,
        SUM(CASE WHEN qv.vote = 'bad' THEN qv.weight ELSE 0 END) AS bad_weight
      FROM question_ballots qv JOIN records r ON r.record_id = qv.record_id
      LEFT JOIN latest l ON l.record_id = qv.record_id AND l.teacher_id = qv.user_id
      WHERE l.teacher_id IS NULL AND qv.vote IN ('good', 'bad')
      GROUP BY qv.record_id
    )
    SELECT r.record_id, COALESCE(v.bad_votes,0) AS bad_votes, COALESCE(v.good_votes,0) AS good_votes,
      COALESCE(v.priority_score,0) AS priority_score, v.latest_vote_at,
      COALESCE(t.verdicts_count,0) AS verdicts_count, COALESCE(t.correct_verdicts,0) AS correct_verdicts,
      COALESCE(t.wrong_verdicts,0) AS wrong_verdicts, COALESCE(v.good_weight,0) AS good_weight,
      COALESCE(v.bad_weight,0) AS bad_weight
    FROM records r LEFT JOIN votes v ON v.record_id = r.record_id
    LEFT JOIN verdict_totals t ON t.record_id = r.record_id ${suffix}`
}

export async function handlePriorityQueue(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, REVIEWER_ROLES)) {
    return Response.json({ error: 'Permessi docente/redattore/admin richiesti' }, { status: 403 })
  }

  const course = new URL(req.url).searchParams.get('course')
  const where = course === 'de' ? "WHERE record_id LIKE 'de-%'" :
    course === 'en' ? "WHERE record_id NOT LIKE 'de-%'" : ''
  const { results } = await db
    .prepare(evidenceQuery(
      `SELECT record_id FROM (SELECT record_id FROM question_votes WHERE vote IN ('good', 'bad') UNION SELECT record_id FROM teacher_verdicts) ${where}`,
      'ORDER BY priority_score DESC, latest_vote_at DESC LIMIT 50',
    ))
    .all<{
      record_id: string
      bad_votes: number
      good_votes: number
      priority_score: number
      latest_vote_at: string
      verdicts_count: number
      correct_verdicts: number
      wrong_verdicts: number
      good_weight: number
      bad_weight: number
    }>()

  return Response.json({
    queue: (results ?? []).map((row) => {
      const correctVerdicts = Number(row.correct_verdicts) || 0
      const wrongVerdicts = Number(row.wrong_verdicts) || 0
      const goodWeight = Number(row.good_weight) || 0
      const badWeight = Number(row.bad_weight) || 0
      // Bayesian reliability score (0–100) using shared core consensus model.
      const positive = 2 + goodWeight + correctVerdicts * 3
      const negative = 2 + badWeight + wrongVerdicts * 3
      const reliabilityScore = Math.max(0, Math.min(100, Math.round((positive / (positive + negative)) * 100)))
      const crowd = computeCrowdConsensus({
        goodWeight,
        badWeight,
        goodVotes: Number(row.good_votes) || 0,
        badVotes: Number(row.bad_votes) || 0,
        teacherApprove: correctVerdicts,
        teacherReject: wrongVerdicts,
      })
      return {
        record_id: row.record_id,
        bad_votes: Number(row.bad_votes) || 0,
        good_votes: Number(row.good_votes) || 0,
        priority_score: Number(row.priority_score) || 0,
        latest_vote_at: row.latest_vote_at,
        verdicts_count: Number(row.verdicts_count) || 0,
        correct_verdicts: correctVerdicts,
        wrong_verdicts: wrongVerdicts,
        reliability_score: reliabilityScore,
        good_weight: goodWeight,
        bad_weight: badWeight,
        crowd_status: crowd.status,
      }
    }),
  })
}

export async function handleTeacherVerdict(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, AUTHORITATIVE_VERDICT_ROLES)) {
    return Response.json(
      { error: 'Solo docenti verificati e amministratori possono emettere verdetti vincolanti' },
      { status: 403 },
    )
  }

  const body = await readJsonObject(req)
  if (!body) {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }

  const recordId = typeof body.record_id === 'string' ? body.record_id.trim() : ''
  const verdict = typeof body.verdict === 'string' ? body.verdict.trim() : ''
  if (!recordId || recordId.length > 200) {
    return Response.json({ error: 'record_id non valido' }, { status: 400 })
  }
  if (!VERDICT_SET.has(verdict)) {
    return Response.json({ error: "verdict deve essere 'correct', 'wrong' o 'edited'" }, { status: 400 })
  }

  let editedPayload: string | null = null
  if (body.edited_payload !== undefined && body.edited_payload !== null) {
    if (typeof body.edited_payload === 'string') {
      const trimmed = body.edited_payload.trim()
      if (trimmed.length > 20_000) {
        return Response.json({ error: 'edited_payload supera il limite di 20000 caratteri' }, { status: 400 })
      }
      editedPayload = trimmed || null
    } else {
      const serialized = JSON.stringify(body.edited_payload)
      if (serialized.length > 20_000) {
        return Response.json({ error: 'edited_payload supera il limite di 20000 caratteri' }, { status: 400 })
      }
      editedPayload = serialized
    }
  }

  let note: string | null = null
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== 'string') {
      return Response.json({ error: 'note deve essere una stringa' }, { status: 400 })
    }
    const trimmed = body.note.trim()
    if (trimmed.length > 2000) {
      return Response.json({ error: 'note non può superare 2000 caratteri' }, { status: 400 })
    }
    note = trimmed || null
  }

  const now = new Date().toISOString()
  const verdictId = crypto.randomUUID()

  // Consensus reflects each reviewer's latest verdict, including the incoming verdict.
  const { results: matchingTeachers } = await db
    .prepare(
      `SELECT t.teacher_id
       FROM teacher_verdicts t
       WHERE t.record_id = ? AND t.verdict = ? AND t.teacher_id != ?
         AND t.rowid = (SELECT MAX(v.rowid) FROM teacher_verdicts v
           WHERE v.record_id = t.record_id AND v.teacher_id = t.teacher_id)`,
    )
    .bind(recordId, verdict, utente.id)
    .all<{ teacher_id: string }>()

  const otherTeacherIds = (matchingTeachers ?? []).map(r => r.teacher_id)
  const { results: settled } = await db.prepare(
    `SELECT DISTINCT user_id FROM reputation_events
     WHERE record_id = ? AND kind IN ('teacher_direct', 'teacher_consensus')`,
  ).bind(recordId).all<{ user_id: string }>()
  const settledIds = new Set((settled ?? []).map(r => r.user_id))
  const consensusTeacherIds = otherTeacherIds.length
    ? [utente.id, ...otherTeacherIds].filter(id => !settledIds.has(id))
    : []

  // Load all unsettled votes on this record
  const { results: votes } = await db
    .prepare(`SELECT user_id, vote FROM question_votes q WHERE record_id = ?
      AND q.vote IN ('good', 'bad')
      AND NOT EXISTS (SELECT 1 FROM teacher_verdicts v
        WHERE v.record_id = q.record_id AND (v.teacher_id = q.user_id OR v.created_at >= q.created_at))
      AND NOT EXISTS (SELECT 1 FROM reputation_events e
        WHERE e.kind IN ('teacher_direct', 'teacher_consensus') AND e.record_id = q.record_id AND e.user_id = q.user_id)`)
    .bind(recordId)
    .all<{ user_id: string; vote: 'good' | 'bad' }>()

  const voterList = (votes ?? []).filter(v => v.user_id !== utente.id)
  const affectedIds = new Set<string>()
  for (const v of voterList) affectedIds.add(v.user_id)
  for (const tid of consensusTeacherIds) affectedIds.add(tid)

  // Ensure and snapshot reputation + Elo rows in memory
  const repMap = new Map<string, ReputationRow>()
  const eloMap = new Map<string, UserEloRow>()
  for (const uid of affectedIds) {
    const [rep, elo] = await Promise.all([ensureReputation(db, uid), ensureUserElo(db, uid)])
    repMap.set(uid, { ...rep })
    eloMap.set(uid, { ...elo })
  }

  const anchors: TrustAnchor[] = []
  const ledgerStatements: D1PreparedStatement[] = []

  // Ground-truth voter settlement (direct deltas preserved for backwards compatibility + Elo update)
  for (const v of voterList) {
    const rep = repMap.get(v.user_id)!
    const elo = eloMap.get(v.user_id)!
    let credDelta = 0
    let xpDelta = 0
    let aligned = false

    if (verdict === 'correct') {
      if (v.vote === 'good') {
        credDelta = 0.12
        xpDelta = 25
        aligned = true
        rep.votes_aligned += 1
      } else {
        credDelta = -0.10
        rep.votes_misaligned += 1
      }
    } else {
      if (v.vote === 'bad') {
        credDelta = 0.15
        xpDelta = 30
        aligned = true
        rep.votes_aligned += 1
      } else {
        credDelta = -0.08
        rep.votes_misaligned += 1
      }
    }

    rep.credibility = clampCredibility(rep.credibility + credDelta)
    rep.xp += xpDelta
    rep.level = computeLevel(rep.xp, rep.credibility).level
    rep.updated_at = now

    const eloDelta = computeEloDelta(elo.rating, DEFAULT_ELO, aligned ? 1 : 0, elo.matches)
    elo.rating = clampElo(elo.rating + eloDelta)
    elo.matches += 1
    if (aligned) elo.wins += 1
    else elo.losses += 1
    elo.updated_at = now

    anchors.push({ userId: v.user_id, direction: aligned ? 1 : -1 })
    ledgerStatements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO reputation_events
             (id, user_id, kind, source_id, record_id, xp_delta, credibility_delta, elo_delta, depth, note, created_at)
           VALUES (?, ?, 'teacher_direct', ?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          v.user_id,
          verdictId,
          recordId,
          xpDelta,
          credDelta,
          eloDelta,
          aligned ? 'Voto allineato al verdetto docente' : 'Voto discordante dal verdetto docente',
          now,
        ),
    )
  }

  // Teacher consensus bonus
  for (const tid of consensusTeacherIds) {
    const rep = repMap.get(tid)!
    const elo = eloMap.get(tid)!
    rep.credibility = clampCredibility(rep.credibility + 0.10)
    rep.xp += 40
    rep.teacher_agreements += 1
    rep.level = computeLevel(rep.xp, rep.credibility).level
    rep.updated_at = now

    const eloDelta = computeEloDelta(elo.rating, DEFAULT_ELO + 100, 1, elo.matches)
    elo.rating = clampElo(elo.rating + eloDelta)
    elo.matches += 1
    elo.wins += 1
    elo.updated_at = now

    ledgerStatements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO reputation_events
             (id, user_id, kind, source_id, record_id, xp_delta, credibility_delta, elo_delta, depth, note, created_at)
           VALUES (?, ?, 'teacher_consensus', ?, ?, 40, 0.10, ?, 0, 'Consenso tra revisori linguistici', ?)`,
        )
        .bind(crypto.randomUUID(), tid, verdictId, recordId, eloDelta, now),
    )
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO teacher_verdicts (id, record_id, teacher_id, verdict, edited_payload, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(verdictId, recordId, utente.id, verdict, editedPayload, note, now),
    ...ledgerStatements,

  ]

  for (const rep of repMap.values()) {
    statements.push(
      db
        .prepare(
          `UPDATE user_reputation
           SET credibility = ?, xp = ?, level = ?, votes_aligned = ?, votes_misaligned = ?, teacher_agreements = ?, updated_at = ?
           WHERE user_id = ?`,
        )
        .bind(
          rep.credibility,
          rep.xp,
          rep.level,
          rep.votes_aligned,
          rep.votes_misaligned,
          rep.teacher_agreements,
          rep.updated_at,
          rep.user_id,
        ),
    )
  }

  for (const elo of eloMap.values()) {
    statements.push(
      db
        .prepare(
          `UPDATE user_elo
           SET rating = ?, matches = ?, wins = ?, losses = ?, chain_bonus = ?, updated_at = ?
           WHERE user_id = ?`,
        )
        .bind(elo.rating, elo.matches, elo.wins, elo.losses, elo.chain_bonus, elo.updated_at, elo.user_id),
    )
  }

  statements.push(...voterList.map(v => db.prepare("UPDATE utenti SET ruolo = 'contributor' WHERE id = ? AND ruolo = 'student' AND (SELECT votes_aligned FROM user_reputation WHERE user_id = ?) >= 5").bind(v.user_id, v.user_id)))
  await db.batch(statements)

  // Teacher-anchored chained trust propagation (depth 1 & 2) to historically aligned peers
  const chainedUpdates = await propagateTrustChain(db, {
    sourceId: verdictId,
    recordId,
    anchors,
    excludeRecordId: recordId,
    excludeUserId: utente.id,
  })

  return Response.json(
    {
      verdict_id: verdictId,
      record_id: recordId,
      verdict,
      settled_voters: voterList.length,
      consensus_teachers: consensusTeacherIds.length,
      chained_updates: chainedUpdates,
    },
    { status: 201 },
  )
}

export interface RecomputedXpResult {
  xp: number
  study_xp: number
  editorial_xp: number
  level: number
  completed: CompletedProgressCounts
  xp_recomputed_at: string | null
  failed?: boolean
  recomputed: boolean
}

export async function recomputeUserXp(
  db: D1Database,
  userId: string,
  opts: { force?: boolean; nowMs?: number } = {},
): Promise<RecomputedXpResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const rep = await ensureReputation(db, userId)

  const snap = await db.prepare('SELECT study_xp, completed_json, xp_recomputed_at FROM user_xp_snapshots WHERE user_id = ?')
    .bind(userId).first<{ study_xp:number; completed_json:string; xp_recomputed_at:string }>()
  const fresh = !opts.force && snap && !isXpRecomputeDue(snap.xp_recomputed_at, nowMs)
  const progressRow = fresh ? null : await db.prepare('SELECT payload,updated_at FROM user_progress WHERE user_id = ?')
    .bind(userId).first<{payload:string; updated_at:string}>()
  if (fresh || (!opts.force && !snap && !progressRow)) {
    let completed: CompletedProgressCounts = { lessons: 0, tests: 0, vocab: 0, listening: 0 }
    if (snap?.completed_json) {
      try {
        completed = JSON.parse(snap.completed_json) as CompletedProgressCounts
      } catch {}
    }
    const studyXp = Number(snap?.study_xp) || 0
    const editorialXp = Math.max(0, (Number(rep.xp) || 0) - studyXp)
    return {
      xp: Math.max(0, Math.floor(Number(rep.xp) || 0)),
      study_xp: studyXp,
      editorial_xp: editorialXp,
      level: Number(rep.level) || 1,
      completed,
      xp_recomputed_at: snap?.xp_recomputed_at ?? null,
      recomputed: false,
    }
  }

  let unpacked: unknown = null
  if (progressRow?.payload) {
    try {
      unpacked = await unpackCloudProgress(progressRow.payload, [PROGRESS_CATALOG_V1])
    } catch {
      try {
        unpacked = JSON.parse(progressRow.payload)
      } catch {
        throw Error('Invalid progress snapshot')
      }
    }
  }

  const completed = extractCompletedProgressCounts(unpacked)
  const nextStudyXp = computeDerivedStudyXp(completed)
  const prevStudyXp = snap ? Number(snap.study_xp) || 0 : 0
  const editorialXp = Math.max(0, Math.floor((Number(rep.xp) || 0) - prevStudyXp))
  const totalXp = editorialXp + nextStudyXp
  const level = computeLevel(totalXp, rep.credibility).level

  try {
    const [changed] = await db.batch([
      db.prepare(`UPDATE user_reputation SET xp=?, level=?, updated_at=?
        WHERE user_id=? AND xp=? AND updated_at=?
          AND (SELECT updated_at FROM user_progress WHERE user_id=?) IS ?
          AND (SELECT xp_recomputed_at FROM user_xp_snapshots WHERE user_id=?) IS ?`)
        .bind(totalXp, level, nowIso, userId, rep.xp, rep.updated_at, userId, progressRow?.updated_at ?? null, userId, snap?.xp_recomputed_at ?? null),
      db.prepare(`INSERT INTO user_xp_snapshots (user_id, study_xp, editorial_xp, completed_json, xp_recomputed_at)
        SELECT ?,?,?,?,? WHERE changes()=1
        ON CONFLICT(user_id) DO UPDATE SET study_xp=excluded.study_xp, editorial_xp=excluded.editorial_xp,
          completed_json=excluded.completed_json, xp_recomputed_at=excluded.xp_recomputed_at`)
        .bind(userId, nextStudyXp, editorialXp, JSON.stringify(completed), nowIso),
    ])
    if (!changed?.meta.changes) throw Error('Concurrent XP update')
  } catch {
    return { xp: rep.xp, level: rep.level, completed, study_xp: Number(snap?.study_xp ?? 0), editorial_xp: editorialXp, xp_recomputed_at: snap?.xp_recomputed_at ?? null, recomputed: false, failed: true }
  }

  return {
    xp: totalXp,
    study_xp: nextStudyXp,
    editorial_xp: editorialXp,
    level,
    completed,
    xp_recomputed_at: nowIso,
    recomputed: true,
  }
}

export async function handleAdminRecomputeXp(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  const body = (await readJsonObject(req)) ?? {}
  const force = Boolean(body.force)
  const targetUserId = typeof body.user_id === 'string' && body.user_id.trim() ? body.user_id.trim() : ''
  if (targetUserId) {
    const res = await recomputeUserXp(db, targetUserId, { force })
    return Response.json({ user_id: targetUserId, ...res },{status:res.failed?503:200})
  }
  const cursor = typeof body.cursor === 'string' ? body.cursor : ''
  const { results } = await db
    .prepare('SELECT user_id FROM user_progress WHERE user_id > ? ORDER BY user_id LIMIT 6')
    .bind(cursor)
    .all<{ user_id: string }>()
  const batch = (results ?? []).slice(0, 5)
  let recomputedCount = 0
  const failed: string[] = []
  for (const row of batch) {
    const r = await recomputeUserXp(db, row.user_id, { force })
    if (r.failed) failed.push(row.user_id)
    if (r.recomputed) recomputedCount++
  }
  return Response.json({
    scanned: batch.length,
    failed,
    next_cursor: (results?.length ?? 0) > batch.length ? batch.at(-1)?.user_id ?? null : null,
    recomputed: recomputedCount,
    interval_hours: Math.round(XP_RECOMPUTE_INTERVAL_MS / 3_600_000),
  })
}

export async function handleGetMyReputation(
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const xpState = await recomputeUserXp(db, utente.id)
  if (xpState.failed) return Response.json({error:'Ricalcolo da riprovare'}, {status:503})
  const [row, elo, events] = await Promise.all([
    ensureReputation(db, utente.id),
    ensureUserElo(db, utente.id),
    db
      .prepare(
        `SELECT id, kind, source_id, record_id, xp_delta, credibility_delta, elo_delta, depth, note, created_at
         FROM reputation_events
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 15`,
      )
      .bind(utente.id)
      .all(),
  ])
  const voteWeight = Math.max(eloVoteWeight(elo.rating, row.credibility), roleVoteWeight(utente))
  return Response.json({
    reputation: formatReputation(row),
    xp_breakdown: {
      study_xp: xpState.study_xp,
      editorial_xp: xpState.editorial_xp,
      completed: xpState.completed,
      xp_recomputed_at: xpState.xp_recomputed_at,
      recompute_interval_hours: Math.round(XP_RECOMPUTE_INTERVAL_MS / 3_600_000),
    },
    elo: {
      rating: Math.round(Number(elo.rating) || DEFAULT_ELO),
      matches: Number(elo.matches) || 0,
      wins: Number(elo.wins) || 0,
      losses: Number(elo.losses) || 0,
      chain_bonus: Number(elo.chain_bonus) || 0,
      vote_weight: voteWeight,
    },
    recent_events: events.results ?? [],
  })
}

export async function handleGetMyLedger(
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT id, kind, source_id, record_id, xp_delta, credibility_delta, elo_delta, depth, note, created_at
       FROM reputation_events
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .bind(utente.id)
    .all()
  return Response.json({ events: results ?? [] })
}

export async function handleReviewConfidence(req: Request, db: D1Database, user: AuthUser): Promise<Response> {
  if (!hasRole(user, REVIEWER_ROLES)) return Response.json({ error: 'Permessi insufficienti' }, { status: 403 })
  const ids = [...new Set(new URL(req.url).searchParams.getAll('record_id'))]
  if (!ids.length || ids.length > 100 || ids.some(id => !id || id.length > 200)) return Response.json({ error: 'record_id non valido' }, { status: 400 })
  const { results } = await db.prepare(evidenceQuery(
    'SELECT value AS record_id FROM json_each(?)',
    'ORDER BY (SELECT key FROM json_each(?) WHERE value = r.record_id)',
  )).bind(JSON.stringify(ids), JSON.stringify(ids)).all<Record<string, number | string>>()
  return Response.json({ items: (results ?? []).map(row => {
    const positive = 2 + Number(row.good_weight) + 3 * Number(row.correct_verdicts)
    const negative = 2 + Number(row.bad_weight) + 3 * Number(row.wrong_verdicts)
    return { ...row, reliability_score: Math.round(100 * positive / (positive + negative)) }
  }) })
}
