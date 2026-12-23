import type { AuthUser } from './users.ts'

const REVIEWER_ROLES = new Set<string>(['teacher', 'moderator', 'admin'])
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

export interface LevelInfo {
  level: number
  badge: string
  ring: string
  icon: string
  next_level_xp: number | null
}

export interface FormattedReputation extends LevelInfo {
  credibility: number
  xp: number
  votes_aligned: number
  votes_misaligned: number
  teacher_agreements: number
}

export function clampCredibility(val: number): number {
  if (!Number.isFinite(val)) return 1.0
  const rounded = Math.round(val * 100) / 100
  if (rounded < 0.4) return 0.4
  if (rounded > 3.0) return 3.0
  return rounded
}

export function computeLevel(xp: number, credibility: number): LevelInfo {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0
  const safeCred = clampCredibility(credibility)

  if (safeXp >= 1500 && safeCred >= 2.0) {
    return { level: 5, badge: 'Maestro', ring: 'royal', icon: 'crown', next_level_xp: null }
  }
  if (safeXp >= 700 && safeCred >= 1.5) {
    return { level: 4, badge: 'Mentore', ring: 'gold', icon: 'star', next_level_xp: 1500 }
  }
  if (safeXp >= 300 && safeCred >= 1.2) {
    return { level: 3, badge: 'Revisore', ring: 'emerald', icon: 'check', next_level_xp: 700 }
  }
  if (safeXp >= 100) {
    return { level: 2, badge: 'Esploratore', ring: 'copper', icon: 'compass', next_level_xp: 300 }
  }
  return { level: 1, badge: 'Apprendista', ring: 'slate', icon: 'seed', next_level_xp: 100 }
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

async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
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
  const rating = body.rating ?? (vote === 'good' ? 4 : vote === 'bad' ? 2 : 3)
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      vote !== (rating > 3 ? 'good' : rating < 3 ? 'bad' : 'neutral')) {
    return Response.json({ error: 'Valutazione incoerente' }, { status: 400 })
  }
  if (vote === 'neutral') {
    await db.prepare('DELETE FROM question_votes WHERE record_id = ? AND user_id = ?')
      .bind(recordId, utente.id).run()
    return Response.json({ record_id: recordId, vote, weight: 0 })
  }
  if (!VOTE_SET.has(vote)) {
    return Response.json({ error: "vote deve essere 'good' o 'bad'" }, { status: 400 })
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
  const weight = clampCredibility(rep.credibility)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  const ballot = db
    .prepare(
      `INSERT INTO question_votes (id, record_id, user_id, vote, weight, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(record_id, user_id) DO UPDATE SET
         vote = excluded.vote,
         weight = excluded.weight,
         reason = excluded.reason,
         created_at = excluded.created_at`,
    )
    .bind(id, recordId, utente.id, vote, weight, reason, now)
  await db.batch([ballot, db.prepare(
    'INSERT OR REPLACE INTO vote_ratings (record_id,user_id,rating) VALUES (?,?,?)',
  ).bind(recordId, utente.id, rating)])

  return Response.json({ record_id: recordId, vote, weight }, { status: 200 })
}

export async function handlePriorityQueue(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!REVIEWER_ROLES.has(utente.ruolo)) {
    return Response.json({ error: 'Permessi docente/moderatore/admin richiesti' }, { status: 403 })
  }

  const course = new URL(req.url).searchParams.get('course')
  const where = course === 'de' ? "WHERE qv.record_id LIKE 'de-%'" :
    course === 'en' ? "WHERE qv.record_id NOT LIKE 'de-%'" : ''
  const { results } = await db
    .prepare(
      `SELECT
         qv.record_id,
         SUM(CASE WHEN qv.vote = 'bad' THEN 1 ELSE 0 END) AS bad_votes,
         SUM(CASE WHEN qv.vote = 'good' THEN 1 ELSE 0 END) AS good_votes,
         ROUND(
           SUM(qv.weight * CASE WHEN vr.rating = 1 THEN 3.0 WHEN vr.rating = 5 THEN -0.6
             WHEN qv.vote = 'bad' THEN 2.0 ELSE -0.4 END)
           + SUM(CASE WHEN qv.vote = 'bad' THEN 1 ELSE 0 END),
           4
         ) AS priority_score,
         MAX(qv.created_at) AS latest_vote_at,
         (SELECT COUNT(*) FROM teacher_verdicts tv WHERE tv.record_id = qv.record_id) AS verdicts_count,
         (SELECT COUNT(*) FROM teacher_verdicts tv WHERE tv.record_id = qv.record_id AND tv.verdict = 'correct') AS correct_verdicts,
         (SELECT COUNT(*) FROM teacher_verdicts tv WHERE tv.record_id = qv.record_id AND tv.verdict IN ('wrong', 'edited')) AS wrong_verdicts,
         COALESCE(SUM(CASE WHEN qv.vote = 'good' THEN qv.weight ELSE 0 END), 0) AS good_weight,
         COALESCE(SUM(CASE WHEN qv.vote = 'bad' THEN qv.weight ELSE 0 END), 0) AS bad_weight
       FROM question_votes qv
       LEFT JOIN vote_ratings vr USING(record_id,user_id)
       ${where}
       GROUP BY qv.record_id
       ORDER BY priority_score DESC, latest_vote_at DESC
       LIMIT 50`,
    )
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
      // Bayesian reliability score (0–100): prior 2/4 (50%), teacher verdicts weigh 3× each.
      const positive = 2 + goodWeight + correctVerdicts * 3
      const negative = 2 + badWeight + wrongVerdicts * 3
      const reliabilityScore = Math.max(0, Math.min(100, Math.round((positive / (positive + negative)) * 100)))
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
      }
    }),
  })
}

export async function handleTeacherVerdict(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!REVIEWER_ROLES.has(utente.ruolo)) {
    return Response.json({ error: 'Permessi docente/moderatore/admin richiesti' }, { status: 403 })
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

  // Load distinct other teachers who previously submitted the same verdict on this record
  const { results: matchingTeachers } = await db
    .prepare(
      `SELECT DISTINCT teacher_id
       FROM teacher_verdicts
       WHERE record_id = ? AND verdict = ? AND teacher_id != ?`,
    )
    .bind(recordId, verdict, utente.id)
    .all<{ teacher_id: string }>()

  const otherTeacherIds = (matchingTeachers ?? []).map((r) => r.teacher_id)
  const previous = await db.prepare(
    'SELECT 1 FROM teacher_verdicts WHERE record_id = ? AND teacher_id = ? AND verdict = ? LIMIT 1',
  ).bind(recordId, utente.id, verdict).first()
  // Each teacher earns the agreement bonus once per matching group.
  const consensusTeacherIds = previous || !otherTeacherIds.length ? [] :
    otherTeacherIds.length === 1 ? [utente.id, ...otherTeacherIds] : [utente.id]

  // Load all voters on this record
  const { results: votes } = await db
    .prepare(`SELECT user_id, vote FROM question_votes q WHERE record_id = ?
      AND NOT EXISTS (SELECT 1 FROM teacher_verdicts v
        WHERE v.record_id = q.record_id AND v.created_at >= q.created_at)`)
    .bind(recordId)
    .all<{ user_id: string; vote: 'good' | 'bad' }>()

  const voterList = votes ?? []
  const affectedIds = new Set<string>()
  for (const v of voterList) affectedIds.add(v.user_id)
  for (const tid of consensusTeacherIds) affectedIds.add(tid)

  // Ensure and snapshot reputation rows in memory so overlapping voter/teacher updates accumulate cleanly
  const repMap = new Map<string, ReputationRow>()
  for (const uid of affectedIds) {
    const rep = await ensureReputation(db, uid)
    repMap.set(uid, { ...rep })
  }

  // Ground-truth voter settlement
  for (const v of voterList) {
    const rep = repMap.get(v.user_id)!
    if (verdict === 'correct') {
      if (v.vote === 'good') {
        rep.credibility = clampCredibility(rep.credibility + 0.12)
        rep.xp += 25
        rep.votes_aligned += 1
      } else {
        rep.credibility = clampCredibility(rep.credibility - 0.10)
        rep.votes_misaligned += 1
      }
    } else {
      // 'wrong' or 'edited'
      if (v.vote === 'bad') {
        rep.credibility = clampCredibility(rep.credibility + 0.15)
        rep.xp += 30
        rep.votes_aligned += 1
      } else {
        rep.credibility = clampCredibility(rep.credibility - 0.08)
        rep.votes_misaligned += 1
      }
    }
    rep.level = computeLevel(rep.xp, rep.credibility).level
    rep.updated_at = now
  }

  // Teacher consensus bonus
  for (const tid of consensusTeacherIds) {
    const rep = repMap.get(tid)!
    rep.credibility = clampCredibility(rep.credibility + 0.10)
    rep.xp += 40
    rep.teacher_agreements += 1
    rep.level = computeLevel(rep.xp, rep.credibility).level
    rep.updated_at = now
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO teacher_verdicts (id, record_id, teacher_id, verdict, edited_payload, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(verdictId, recordId, utente.id, verdict, editedPayload, note, now),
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

  await db.batch(statements)

  return Response.json(
    {
      verdict_id: verdictId,
      record_id: recordId,
      verdict,
      settled_voters: voterList.length,
      consensus_teachers: consensusTeacherIds.length,
    },
    { status: 201 },
  )
}

export async function handleGetMyReputation(
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const row = await ensureReputation(db, utente.id)
  return Response.json({ reputation: formatReputation(row) })
}
