import {
  DEFAULT_ELO,
  PROGRESS_CATALOG_V1,
  clampCredibility,
  computeChainedTrustUpdates,
  computeDerivedStudyXp,
  computeLevel,
  extractCompletedProgressCounts,
  isXpRecomputeDue,
  unpackCloudProgress,
  type CompletedProgressCounts,
  type LevelInfo,
  type PeerAgreementEdge,
  type TrustAnchor,
} from '@poliglotta/core'

export { clampCredibility, computeLevel }
export type { LevelInfo }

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
