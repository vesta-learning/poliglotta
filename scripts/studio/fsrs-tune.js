// Pure, deterministic FSRS-inspired spaced-repetition scheduler and tuning benchmark.
// Zero DOM, zero innerHTML, zero network calls.

const MS_PER_MINUTE = 60 * 1000
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE

export const RATINGS = Object.freeze({
  AGAIN: 1,
  HARD: 2,
  GOOD: 3,
  EASY: 4,
})

const RATING_NAMES = Object.freeze({
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
})

export const DEFAULT_WEIGHTS = Object.freeze({
  initialStability: Object.freeze({
    1: 0.4,
    2: 1.2,
    3: 3.1,
    4: 7.2,
  }),
  initialDifficulty: Object.freeze({
    1: 7.2,
    2: 6.1,
    3: 5.0,
    4: 3.4,
  }),
  difficultyDecay: 0.65,
  meanReversion: 0.12,
  targetDifficulty: 5.0,
  stabilityGrowth: 0.9,
  hardFactor: 0.8,
  easyBonus: 1.32,
  lapseFactor: 0.25,
  relearnMinutes: 10,
  minStability: 0.2,
  maxStability: 3650,
  minIntervalDays: 1,
  maxIntervalDays: 365,
  requestRetention: 0.9,
  decay: -0.5,
  factor: 19 / 81,
})

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min
  if (value < min) return min
  if (value > max) return max
  return value
}

function mergeWeights(weights) {
  if (!weights || typeof weights !== 'object') return DEFAULT_WEIGHTS
  return {
    ...DEFAULT_WEIGHTS,
    ...weights,
    initialStability: {
      ...DEFAULT_WEIGHTS.initialStability,
      ...(weights.initialStability && typeof weights.initialStability === 'object' ? weights.initialStability : {}),
    },
    initialDifficulty: {
      ...DEFAULT_WEIGHTS.initialDifficulty,
      ...(weights.initialDifficulty && typeof weights.initialDifficulty === 'object' ? weights.initialDifficulty : {}),
    },
  }
}

function normalizeRating(rating) {
  if (typeof rating === 'string') {
    const key = rating.trim().toLowerCase()
    if (key in RATING_NAMES) return RATING_NAMES[key]
  }
  const num = Number(rating)
  if (num === 1 || num === 2 || num === 3 || num === 4) return num
  throw new RangeError(`Invalid FSRS rating "${String(rating)}". Expected 1..4 or again/hard/good/easy.`)
}

function toTimestamp(value, fallback = Date.now()) {
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isFinite(ms) ? ms : fallback
  }
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

/**
 * Create a fresh card record ready for `scheduleCard`.
 * @param {string} id
 * @param {number | Date} [now]
 */
export function createNewCard(id, now = 0) {
  const ts = toTimestamp(now, 0)
  return {
    id: String(id),
    stability: 0,
    difficulty: DEFAULT_WEIGHTS.targetDifficulty,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    lastReviewAt: 0,
    dueAt: ts,
  }
}

/**
 * Power-law forgetting curve retrievability R(t, S).
 * @param {number} elapsedDays
 * @param {number} stability
 * @param {Partial<typeof DEFAULT_WEIGHTS>} [weights]
 * @returns {number}
 */
export function computeRetrievability(elapsedDays, stability, weights) {
  const w = mergeWeights(weights)
  const s = Math.max(w.minStability, Number(stability) || w.minStability)
  const t = Math.max(0, Number(elapsedDays) || 0)
  const r = Math.pow(1 + (w.factor * t) / s, w.decay)
  return clamp(r, 0, 1)
}

function intervalFromStability(stability, w) {
  const retention = clamp(w.requestRetention, 0.5, 0.99)
  const rawDays = (stability / w.factor) * (Math.pow(retention, 1 / w.decay) - 1)
  return Math.round(clamp(rawDays, w.minIntervalDays, w.maxIntervalDays))
}

/**
 * Purely schedule the next review state for a card given a rating and timestamp.
 * Does not mutate `card`.
 *
 * @param {Record<string, any>} card
 * @param {1 | 2 | 3 | 4 | 'again' | 'hard' | 'good' | 'easy'} rating
 * @param {number | Date} [now]
 * @param {Partial<typeof DEFAULT_WEIGHTS>} [weights]
 */
export function scheduleCard(card, rating, now = Date.now(), weights) {
  const w = mergeWeights(weights)
  const grade = normalizeRating(rating)
  const ts = toTimestamp(now)

  const prevReps = Number.isFinite(card?.reps) && card.reps > 0 ? Math.floor(card.reps) : 0
  const prevLapses = Number.isFinite(card?.lapses) && card.lapses > 0 ? Math.floor(card.lapses) : 0
  const prevStability = Number.isFinite(card?.stability) && card.stability > 0 ? card.stability : 0
  const prevDifficulty = Number.isFinite(card?.difficulty) && card.difficulty > 0 ? card.difficulty : w.targetDifficulty
  const prevLastReview = Number.isFinite(card?.lastReviewAt) && card.lastReviewAt > 0 ? card.lastReviewAt : 0

  const isNew = prevReps === 0 || prevStability === 0

  let stability
  let difficulty
  let intervalDays
  let dueAt
  let state
  let lapses = prevLapses

  if (isNew) {
    stability = clamp(w.initialStability[grade], w.minStability, w.maxStability)
    difficulty = clamp(w.initialDifficulty[grade], 1, 10)
    if (grade === RATINGS.AGAIN) {
      lapses += 1
      intervalDays = 0
      dueAt = ts + w.relearnMinutes * MS_PER_MINUTE
      state = 'learning'
    } else {
      intervalDays = intervalFromStability(stability, w)
      dueAt = ts + intervalDays * MS_PER_DAY
      state = 'review'
    }
  } else {
    const elapsedDays = prevLastReview > 0 ? Math.max(0, (ts - prevLastReview) / MS_PER_DAY) : Math.max(0, Number(card?.intervalDays) || 0)
    const retrievability = computeRetrievability(elapsedDays, prevStability, w)

    // Update difficulty with gentle mean reversion toward targetDifficulty.
    const nextRawDifficulty = prevDifficulty - w.difficultyDecay * (grade - 3)
    difficulty = clamp(
      w.meanReversion * w.targetDifficulty + (1 - w.meanReversion) * nextRawDifficulty,
      1,
      10
    )

    if (grade === RATINGS.AGAIN) {
      lapses += 1
      const lapseStability = prevStability * w.lapseFactor * Math.pow(difficulty / 5, -0.2)
      stability = clamp(lapseStability, w.minStability, w.maxStability)
      intervalDays = 0
      dueAt = ts + w.relearnMinutes * MS_PER_MINUTE
      state = 'relearning'
    } else {
      const difficultyFactor = Math.max(0.2, 11 - difficulty)
      const growthBoost =
        Math.exp(w.stabilityGrowth) *
        difficultyFactor *
        Math.pow(prevStability, -0.18) *
        (Math.exp((1 - retrievability) * 1.4) - 1)
      let multiplier = 1 + Math.max(0.15, growthBoost * 0.25)
      if (grade === RATINGS.HARD) multiplier *= w.hardFactor
      if (grade === RATINGS.EASY) multiplier *= w.easyBonus

      stability = clamp(prevStability * Math.max(1.05, multiplier), w.minStability, w.maxStability)
      intervalDays = intervalFromStability(stability, w)
      dueAt = ts + intervalDays * MS_PER_DAY
      state = 'review'
    }
  }

  return {
    ...(card && typeof card === 'object' ? card : {}),
    id: card?.id != null ? String(card.id) : '',
    stability: Number(stability.toFixed(4)),
    difficulty: Number(difficulty.toFixed(4)),
    intervalDays,
    reps: prevReps + 1,
    lapses,
    state,
    lastReviewAt: ts,
    dueAt,
  }
}

/**
 * Build a capped, priority-ordered daily review queue from a list of cards.
 *
 * @param {Array<Record<string, any>>} cards
 * @param {number | Date} [now]
 * @param {{ maxNew?: number, maxReview?: number, maxTotal?: number, includeFuture?: boolean }} [opts]
 */
export function buildDailyReviewQueue(cards, now = Date.now(), opts = {}) {
  const ts = toTimestamp(now)
  const list = Array.isArray(cards) ? cards : []
  const maxNew = Number.isFinite(opts.maxNew) ? Math.max(0, Math.floor(opts.maxNew)) : 20
  const maxReview = Number.isFinite(opts.maxReview) ? Math.max(0, Math.floor(opts.maxReview)) : 100
  const maxTotal = Number.isFinite(opts.maxTotal) ? Math.max(0, Math.floor(opts.maxTotal)) : Number.POSITIVE_INFINITY
  const includeFuture = Boolean(opts.includeFuture)

  const reviewDue = []
  const newCards = []

  for (const card of list) {
    if (!card || typeof card !== 'object') continue
    const reps = Number.isFinite(card.reps) ? card.reps : 0
    const dueAt = Number.isFinite(card.dueAt) ? card.dueAt : 0
    const isNew = reps === 0 || card.state === 'new' || !card.lastReviewAt

    if (isNew) {
      newCards.push(card)
    } else if (dueAt <= ts || includeFuture) {
      const overdueMs = Math.max(0, ts - dueAt)
      const intervalMs = Math.max(MS_PER_DAY, (Number(card.intervalDays) || 1) * MS_PER_DAY)
      const overdueRatio = overdueMs / intervalMs
      reviewDue.push({ card, dueAt, overdueRatio })
    }
  }

  // Prioritize most overdue cards first, then earliest dueAt, then stable id order.
  reviewDue.sort((a, b) => {
    if (b.overdueRatio !== a.overdueRatio) return b.overdueRatio - a.overdueRatio
    if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt
    return String(a.card.id || '').localeCompare(String(b.card.id || ''))
  })

  newCards.sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')))

  const selectedReviews = reviewDue.slice(0, maxReview).map(entry => entry.card)
  const selectedNew = newCards.slice(0, maxNew)

  const combined = [...selectedReviews, ...selectedNew]
  const queue = combined.slice(0, maxTotal)

  const deferredReviewCount = Math.max(0, reviewDue.length - Math.min(selectedReviews.length, queue.length))
  const reviewsInQueue = Math.min(selectedReviews.length, queue.length)
  const newInQueue = Math.max(0, queue.length - reviewsInQueue)
  const deferredNewCount = Math.max(0, newCards.length - newInQueue)

  return {
    queue,
    dueCount: reviewDue.length,
    newCount: newCards.length,
    selectedReviewCount: reviewsInQueue,
    selectedNewCount: newInQueue,
    deferredReviewCount,
    deferredNewCount,
    totalAvailable: reviewDue.length + newCards.length,
  }
}

/**
 * Replay a review history through `scheduleCard` and compute calibration,
 * retention, interval, and daily review-load metrics.
 *
 * @param {Array<{ cardId?: string, id?: string, rating: 1 | 2 | 3 | 4 | 'again' | 'hard' | 'good' | 'easy', reviewedAt?: number | Date }>} history
 * @param {Partial<typeof DEFAULT_WEIGHTS>} [weights]
 */
export function benchmarkScheduler(history, weights) {
  const events = Array.isArray(history) ? history : []
  const byRating = { 1: 0, 2: 0, 3: 0, 4: 0 }

  if (events.length === 0) {
    return {
      totalReviews: 0,
      retentionRate: 0,
      predictedRetention: 0,
      calibrationError: 0,
      meanIntervalDays: 0,
      maxIntervalDays: 0,
      lapseRate: 0,
      avgDailyLoad: 0,
      peakDailyLoad: 0,
      brierScore: 0,
      byRating,
    }
  }

  const sorted = [...events].sort((a, b) => toTimestamp(a?.reviewedAt, 0) - toTimestamp(b?.reviewedAt, 0))
  const cards = new Map()
  const dailyCounts = new Map()

  let passed = 0
  let lapses = 0
  let predictedSum = 0
  let predictedCount = 0
  let brierSum = 0
  let intervalSum = 0
  let maxIntervalDays = 0

  for (let i = 0; i < sorted.length; i += 1) {
    const ev = sorted[i]
    const cardId = String(ev?.cardId ?? ev?.id ?? `card-${i}`)
    const rating = normalizeRating(ev?.rating)
    const reviewedAt = toTimestamp(ev?.reviewedAt, i * MS_PER_DAY)

    byRating[rating] += 1
    const actualPass = rating >= RATINGS.HARD ? 1 : 0
    if (actualPass === 1) passed += 1
    else lapses += 1

    const dayKey = Math.floor(reviewedAt / MS_PER_DAY)
    dailyCounts.set(dayKey, (dailyCounts.get(dayKey) || 0) + 1)

    const existing = cards.get(cardId) || createNewCard(cardId, reviewedAt)
    if (existing.reps > 0 && existing.lastReviewAt > 0) {
      const elapsedDays = Math.max(0, (reviewedAt - existing.lastReviewAt) / MS_PER_DAY)
      const pred = computeRetrievability(elapsedDays, existing.stability, weights)
      predictedSum += pred
      predictedCount += 1
      brierSum += Math.pow(pred - actualPass, 2)
    }

    const updated = scheduleCard(existing, rating, reviewedAt, weights)
    cards.set(cardId, updated)

    intervalSum += updated.intervalDays
    if (updated.intervalDays > maxIntervalDays) {
      maxIntervalDays = updated.intervalDays
    }
  }

  const totalReviews = sorted.length
  const retentionRate = passed / totalReviews
  const lapseRate = lapses / totalReviews
  const predictedRetention = predictedCount > 0 ? predictedSum / predictedCount : retentionRate
  const calibrationError = Math.abs(predictedRetention - retentionRate)
  const meanIntervalDays = intervalSum / totalReviews
  const brierScore = predictedCount > 0 ? brierSum / predictedCount : 0

  const loadValues = [...dailyCounts.values()]
  const peakDailyLoad = loadValues.length > 0 ? Math.max(...loadValues) : 0
  const avgDailyLoad = loadValues.length > 0 ? totalReviews / loadValues.length : 0

  return {
    totalReviews,
    retentionRate: Number(retentionRate.toFixed(4)),
    predictedRetention: Number(predictedRetention.toFixed(4)),
    calibrationError: Number(calibrationError.toFixed(4)),
    meanIntervalDays: Number(meanIntervalDays.toFixed(4)),
    maxIntervalDays,
    lapseRate: Number(lapseRate.toFixed(4)),
    avgDailyLoad: Number(avgDailyLoad.toFixed(4)),
    peakDailyLoad,
    brierScore: Number(brierScore.toFixed(4)),
    byRating,
  }
}
