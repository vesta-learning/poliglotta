/**
 * Pure reputation, Elo, wisdom-of-the-crowds, and chained trust propagation engine.
 * Zero DOM, Node, or Cloudflare dependencies — shared across apps/admin, Studio, and tests.
 */

export const DEFAULT_ELO = 1000
export const MIN_ELO = 400
export const MAX_ELO = 2400
export const MIN_CREDIBILITY = 0.4
export const MAX_CREDIBILITY = 3.0

export interface LevelInfo {
  level: number
  badge: string
  ring: string
  icon: string
  next_level_xp: number | null
}

export interface CrowdConsensusInput {
  goodWeight: number
  badWeight: number
  goodVotes: number
  badVotes: number
  teacherApprove?: number
  teacherReject?: number
}

export type CrowdStatus =
  | 'teacher_verified'
  | 'teacher_rejected'
  | 'crowd_likely_good'
  | 'crowd_likely_bad'
  | 'pending'

export interface CrowdConsensusResult {
  reliabilityScore: number
  quorumMet: boolean
  status: CrowdStatus
}

export interface TrustAnchor {
  userId: string
  direction: 1 | -1
  strength?: number
}

export interface PeerAgreementEdge {
  userA: string
  userB: string
  sharedAgreements: number
}

export interface ChainedTrustUpdate {
  userId: string
  depth: number
  credibilityDelta: number
  eloDelta: number
  xpDelta: number
  viaUserId: string
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min
  return Math.max(min, Math.min(max, val))
}

function round2(val: number): number {
  return Math.round(val * 100) / 100
}

export function clampCredibility(val: number): number {
  if (!Number.isFinite(val)) return 1.0
  const rounded = round2(val)
  if (rounded < MIN_CREDIBILITY) return MIN_CREDIBILITY
  if (rounded > MAX_CREDIBILITY) return MAX_CREDIBILITY
  return rounded
}

export function clampElo(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_ELO
  return Math.round(clamp(val, MIN_ELO, MAX_ELO))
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

/**
 * Combines explicit credibility multiplier [0.4..3.0] with a bounded Elo modifier [0.5..1.8]
 * to produce the effective ballot weight [0.3..4.5].
 */
export function eloVoteWeight(elo: number, credibility: number): number {
  const safeElo = clampElo(elo)
  const safeCred = clampCredibility(credibility)
  const eloMultiplier = clamp(0.65 + (safeElo - 800) / 1000, 0.5, 1.8)
  return round2(clamp(safeCred * eloMultiplier, 0.3, 4.5))
}

export function kFactor(matches: number): number {
  const safeMatches = Number.isFinite(matches) ? Math.max(0, Math.floor(matches)) : 0
  if (safeMatches < 15) return 32
  if (safeMatches < 50) return 24
  return 16
}

export function expectedScore(userElo: number, opponentElo: number): number {
  const diff = clampElo(opponentElo) - clampElo(userElo)
  return 1 / (1 + 10 ** (diff / 400))
}

export function computeEloDelta(
  userElo: number,
  opponentElo: number,
  outcome: 0 | 0.5 | 1,
  matches: number,
): number {
  return Math.round(kFactor(matches) * (outcome - expectedScore(userElo, opponentElo)))
}

/**
 * Bayesian reliability score (0..100) + wisdom-of-the-crowds quorum evaluation.
 * Prior is 2 positive / 2 negative (50%); each teacher verdict weighs 5.0×.
 */
export function computeCrowdConsensus(input: CrowdConsensusInput): CrowdConsensusResult {
  const goodWeight = Math.max(0, Number(input.goodWeight) || 0)
  const badWeight = Math.max(0, Number(input.badWeight) || 0)
  const goodVotes = Math.max(0, Math.floor(Number(input.goodVotes) || 0))
  const badVotes = Math.max(0, Math.floor(Number(input.badVotes) || 0))
  const teacherApprove = Math.max(0, Math.floor(Number(input.teacherApprove) || 0))
  const teacherReject = Math.max(0, Math.floor(Number(input.teacherReject) || 0))

  const positive = 2 + goodWeight + teacherApprove * 5
  const negative = 2 + badWeight + teacherReject * 5
  const reliabilityScore = Math.max(0, Math.min(100, Math.round((positive / (positive + negative)) * 100)))
  const quorumMet = goodWeight + badWeight >= 4.0 && goodVotes + badVotes >= 3

  let status: CrowdStatus = 'pending'
  if (teacherApprove > teacherReject) {
    status = 'teacher_verified'
  } else if (teacherReject > teacherApprove) {
    status = 'teacher_rejected'
  } else if (quorumMet && goodWeight >= badWeight * 1.5) {
    status = 'crowd_likely_good'
  } else if (quorumMet && badWeight >= goodWeight * 1.5) {
    status = 'crowd_likely_bad'
  }

  return { reliabilityScore, quorumMet, status }
}

interface NeighborEdge {
  peer: string
  sharedAgreements: number
}

/**
 * Bounded BFS propagation of teacher-anchored trust adjustments to peers who historically
 * co-voted on the same side as an anchor user on other records.
 * Never revisits anchors or already-scored recipients to prevent cycles and inflation.
 */
export function computeChainedTrustUpdates(opts: {
  anchors: readonly TrustAnchor[]
  peerAgreements: readonly PeerAgreementEdge[]
  maxDepth?: number
  maxRecipients?: number
}): ChainedTrustUpdate[] {
  const maxDepth = Math.max(1, Math.min(3, Math.floor(opts.maxDepth ?? 2)))
  const maxRecipients = Math.max(1, Math.min(100, Math.floor(opts.maxRecipients ?? 25)))

  const adjacency = new Map<string, NeighborEdge[]>()
  const pushEdge = (from: string, to: string, shared: number) => {
    if (!from || !to || from === to || shared <= 0) return
    const list = adjacency.get(from) ?? []
    const existing = list.find((e) => e.peer === to)
    if (existing) {
      existing.sharedAgreements = Math.max(existing.sharedAgreements, shared)
    } else {
      list.push({ peer: to, sharedAgreements: shared })
    }
    adjacency.set(from, list)
  }

  for (const edge of opts.peerAgreements) {
    const shared = Math.max(0, Math.floor(Number(edge.sharedAgreements) || 0))
    pushEdge(edge.userA, edge.userB, shared)
    pushEdge(edge.userB, edge.userA, shared)
  }
  for (const list of adjacency.values()) {
    list.sort((a, b) => b.sharedAgreements - a.sharedAgreements || a.peer.localeCompare(b.peer))
  }

  const visited = new Set<string>()
  interface QueueItem {
    userId: string
    depth: number
    direction: 1 | -1
    strength: number
  }
  const queue: QueueItem[] = []
  for (const anchor of opts.anchors) {
    if (!anchor.userId || visited.has(anchor.userId)) continue
    visited.add(anchor.userId)
    queue.push({
      userId: anchor.userId,
      depth: 0,
      direction: anchor.direction,
      strength: clamp(anchor.strength ?? 1, 0.25, 1.5),
    })
  }

  const updates: ChainedTrustUpdate[] = []
  let idx = 0
  while (idx < queue.length && updates.length < maxRecipients) {
    const current = queue[idx++]!
    if (current.depth >= maxDepth) continue
    const neighbors = adjacency.get(current.userId) ?? []
    const nextDepth = current.depth + 1

    for (const neighbor of neighbors) {
      if (updates.length >= maxRecipients) break
      if (visited.has(neighbor.peer)) continue
      visited.add(neighbor.peer)

      const scale = Math.min(1.5, 0.75 + 0.25 * neighbor.sharedAgreements) * current.strength
      let credibilityDelta: number
      let eloDelta: number
      let xpDelta: number
      if (nextDepth === 1) {
        credibilityDelta = round2(clamp(current.direction * 0.03 * scale, -0.05, 0.05))
        eloDelta = Math.round(clamp(current.direction * 6 * scale, -10, 10))
        xpDelta = current.direction > 0 ? Math.min(8, Math.round(5 * scale)) : 0
      } else {
        credibilityDelta = round2(clamp(current.direction * 0.01 * scale, -0.02, 0.02))
        eloDelta = Math.round(clamp(current.direction * 2 * scale, -4, 4))
        xpDelta = current.direction > 0 ? 2 : 0
      }

      updates.push({
        userId: neighbor.peer,
        depth: nextDepth,
        credibilityDelta,
        eloDelta,
        xpDelta,
        viaUserId: current.userId,
      })

      if (nextDepth < maxDepth) {
        queue.push({
          userId: neighbor.peer,
          depth: nextDepth,
          direction: current.direction,
          strength: current.strength,
        })
      }
    }
  }

  return updates
}

// --- Derived Daily XP Engine (recomputed deterministically from completed IDs) ---

export const XP_RECOMPUTE_INTERVAL_MS = 24 * 60 * 60 * 1000

export const STUDY_XP_WEIGHTS = Object.freeze({
  lesson: 15,
  test: 25,
  vocab: 2,
  listening: 10,
})

export interface CompletedProgressCounts {
  lessons: number
  tests: number
  vocab: number
  listening: number
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return value
  try {
    return JSON.parse(trimmed)
  } catch {
    return value
  }
}

function collectFromStudioState(raw: unknown, lessons: Set<string>, tests: Set<string>, prefix: string): void {
  const obj = parseMaybeJson(raw)
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return
  const rec = obj as Record<string, unknown>
  if (rec.scores && typeof rec.scores === 'object' && !Array.isArray(rec.scores)) {
    for (const [slug, val] of Object.entries(rec.scores as Record<string, unknown>)) {
      if (val && String(val) !== '0' && String(val) !== '') lessons.add(`${prefix}:lesson:${slug}`)
    }
  }
  if (rec.tests && typeof rec.tests === 'object' && !Array.isArray(rec.tests)) {
    for (const [name, val] of Object.entries(rec.tests as Record<string, unknown>)) {
      if (val && String(val) !== '0' && String(val) !== '') tests.add(`${prefix}:test:${name}`)
    }
  }
  if (rec.readiness && typeof rec.readiness === 'object' && !Array.isArray(rec.readiness)) {
    for (const [key, entry] of Object.entries(rec.readiness as Record<string, unknown>)) {
      if (entry && typeof entry === 'object' && (entry as Record<string, unknown>).passed) {
        tests.add(`${prefix}:readiness:${key}`)
      }
    }
  }
}

/**
 * Counts unique completed lessons, tests, mastered vocab cards, and listening resources
 * from any Poliglotta `user_progress` snapshot without depending on legacy per-click deltas.
 */
export function extractCompletedProgressCounts(progressPayload: unknown): CompletedProgressCounts {
  const root = parseMaybeJson(progressPayload)
  const lessons = new Set<string>()
  const tests = new Set<string>()
  const vocab = new Set<string>()
  const listening = new Set<string>()

  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return { lessons: 0, tests: 0, vocab: 0, listening: 0 }
  }

  const map = root as Record<string, unknown>
  const hasPolyglottaKeys = Object.keys(map).some((k) => k.startsWith('polyglotta.'))

  if (!hasPolyglottaKeys) {
    collectFromStudioState(map, lessons, tests, 'default')
    return { lessons: lessons.size, tests: tests.size, vocab: vocab.size, listening: listening.size }
  }

  for (const [k, v] of Object.entries(map)) {
    if (k.startsWith('polyglotta.studio.')) {
      collectFromStudioState(v, lessons, tests, k)
    } else if (k === 'polyglotta.de.done.v1') {
      const arr = parseMaybeJson(v)
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (typeof id === 'string' && id.trim()) lessons.add(`de:done:${id.trim()}`)
        }
      }
    } else if (k.startsWith('polyglotta.vocab.')) {
      const obj = parseMaybeJson(v)
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [id, entry] of Object.entries(obj as Record<string, unknown>)) {
          if (entry === true || (entry && typeof entry === 'object' && (entry as Record<string, unknown>).known === true)) {
            vocab.add(`${k}:${id}`)
          }
        }
      }
    } else if (k.startsWith('polyglotta.listening.')) {
      const obj = parseMaybeJson(v)
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [id, entry] of Object.entries(obj as Record<string, unknown>)) {
          if (entry === true || (entry && typeof entry === 'object' && Boolean((entry as Record<string, unknown>).done))) {
            listening.add(`${k}:${id}`)
          }
        }
      }
    }
  }

  return {
    lessons: lessons.size,
    tests: tests.size,
    vocab: vocab.size,
    listening: listening.size,
  }
}

export function computeDerivedStudyXp(counts: CompletedProgressCounts): number {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  return (
    safe(counts.lessons) * STUDY_XP_WEIGHTS.lesson +
    safe(counts.tests) * STUDY_XP_WEIGHTS.test +
    safe(counts.vocab) * STUDY_XP_WEIGHTS.vocab +
    safe(counts.listening) * STUDY_XP_WEIGHTS.listening
  )
}

export function isXpRecomputeDue(lastRecomputedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lastRecomputedAt) return true
  const parsed = Date.parse(lastRecomputedAt)
  if (!Number.isFinite(parsed)) return true
  return nowMs - parsed >= XP_RECOMPUTE_INTERVAL_MS
}
