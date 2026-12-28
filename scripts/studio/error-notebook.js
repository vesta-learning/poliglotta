// Pure, local-first error notebook and weak-topics aggregation module.
// Zero innerHTML, zero network calls, zero DOM dependency.

export const ERROR_NOTEBOOK_KEY = 'polyglotta.errorNotebook.v1'
const MAX_RECENT_PER_TOPIC = 10

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isSafeKey = key =>
  typeof key === 'string' &&
  key.length > 0 &&
  key !== '__proto__' &&
  key !== 'constructor' &&
  key !== 'prototype'

const toPositiveTimestamp = (value, fallback) => {
  const num = Number(value)
  if (Number.isFinite(num) && num > 0 && num <= 8640000000000000) return Math.floor(num)
  return fallback
}

const parseScore = value => {
  if (typeof value !== 'string') return null
  const match = /^(0|[1-9][0-9]*)\s*\/\s*([1-9][0-9]*)$/.exec(value.trim())
  if (!match) return null
  const ok = Number(match[1])
  const total = Number(match[2])
  if (!Number.isSafeInteger(ok) || !Number.isSafeInteger(total) || total <= 0 || ok > total) return null
  return { ok, total }
}

function cloneTopic(record) {
  return {
    slug: record.slug,
    errorCount: Number.isSafeInteger(record.errorCount) && record.errorCount >= 0 ? record.errorCount : 0,
    resolved: Boolean(record.resolved),
    ...(record.resolvedAt ? { resolvedAt: record.resolvedAt } : {}),
    firstErrorAt: toPositiveTimestamp(record.firstErrorAt, 0),
    lastErrorAt: toPositiveTimestamp(record.lastErrorAt, 0),
    questionCounts: isPlainObject(record.questionCounts) ? { ...record.questionCounts } : {},
    errorTypes: isPlainObject(record.errorTypes) ? { ...record.errorTypes } : {},
    recent: Array.isArray(record.recent) ? record.recent.map(item => ({ ...item })) : [],
  }
}

function cloneNotebook(notebook) {
  const out = {}
  if (!isPlainObject(notebook)) return out
  for (const [slug, record] of Object.entries(notebook)) {
    if (!isSafeKey(slug) || !isPlainObject(record)) continue
    out[slug] = cloneTopic({ ...record, slug })
  }
  return out
}

/**
 * Records a single quiz error attempt into a notebook without mutating input.
 * Reopens the topic if it was previously marked resolved.
 */
export function recordErrorAttempt(notebook, entry = {}) {
  const next = cloneNotebook(notebook)
  const slug = typeof entry.slug === 'string' ? entry.slug.trim() : ''
  if (!isSafeKey(slug)) return next

  const at = toPositiveTimestamp(entry.at, Date.now())
  const existing = next[slug] || {
    slug,
    errorCount: 0,
    resolved: false,
    firstErrorAt: at,
    lastErrorAt: at,
    questionCounts: {},
    errorTypes: {},
    recent: [],
  }

  const questionCounts = { ...existing.questionCounts }
  const questionId = typeof entry.questionId === 'string' ? entry.questionId.trim() : ''
  if (isSafeKey(questionId)) {
    questionCounts[questionId] = (questionCounts[questionId] || 0) + 1
  }

  const errorTypes = { ...existing.errorTypes }
  const errorType = typeof entry.errorType === 'string' ? entry.errorType.trim() : ''
  if (isSafeKey(errorType)) {
    errorTypes[errorType] = (errorTypes[errorType] || 0) + 1
  }

  const recentItem = { at }
  if (isSafeKey(questionId)) recentItem.questionId = questionId
  if (typeof entry.prompt === 'string' && entry.prompt.trim()) recentItem.prompt = entry.prompt.trim()
  if (typeof entry.userAnswer === 'string') recentItem.userAnswer = entry.userAnswer
  if (typeof entry.expected === 'string') recentItem.expected = entry.expected
  if (isSafeKey(errorType)) recentItem.errorType = errorType

  const recent = [...existing.recent, recentItem].slice(-MAX_RECENT_PER_TOPIC)

  next[slug] = {
    slug,
    errorCount: existing.errorCount + 1,
    resolved: false,
    firstErrorAt: existing.firstErrorAt > 0 ? Math.min(existing.firstErrorAt, at) : at,
    lastErrorAt: Math.max(existing.lastErrorAt || 0, at),
    questionCounts,
    errorTypes,
    recent,
  }
  return next
}

/**
 * Marks a topic as resolved in the notebook without mutating input.
 */
export function resolveErrorTopic(notebook, slug, resolvedAt = Date.now()) {
  const next = cloneNotebook(notebook)
  const key = typeof slug === 'string' ? slug.trim() : ''
  if (!isSafeKey(key) || !Object.hasOwn(next, key)) return next
  next[key] = {
    ...next[key],
    resolved: true,
    resolvedAt: toPositiveTimestamp(resolvedAt, Date.now()),
  }
  return next
}

/**
 * Clears the entire error notebook or only resolved topics without mutating input.
 */
export function clearErrorNotebook(notebook = {}, options = {}) {
  if (!options || !options.onlyResolved) return {}
  const next = {}
  for (const [slug, record] of Object.entries(cloneNotebook(notebook))) {
    if (!record.resolved) next[slug] = record
  }
  return next
}

function isCombinedContext(input) {
  if (!isPlainObject(input)) return false
  return (
    Object.hasOwn(input, 'notebook') ||
    Object.hasOwn(input, 'pending') ||
    Object.hasOwn(input, 'scores') ||
    Object.hasOwn(input, 'first') ||
    Object.hasOwn(input, 'questionToSlug')
  )
}

/**
 * Aggregates recurring quiz errors from a notebook and/or local studio progress
 * maps into weak topics sorted by error count (desc), recency (desc), then slug.
 */
export function buildWeakTopicsReport(input = {}, options = {}) {
  const includeResolved = Boolean(options && options.includeResolved)
  const limit = Number.isSafeInteger(options && options.limit) && options.limit > 0 ? options.limit : 0

  const combined = isCombinedContext(input)
  const notebook = cloneNotebook(combined ? input.notebook : input)
  const pendingSet = new Set(
    combined && Array.isArray(input.pending)
      ? input.pending.filter(s => isSafeKey(s))
      : [],
  )
  const scores = combined && isPlainObject(input.scores) ? input.scores : {}
  const first = combined && isPlainObject(input.first) ? input.first : {}
  const questionToSlug = combined && isPlainObject(input.questionToSlug) ? input.questionToSlug : {}

  const aggregated = new Map()
  const ensureTopic = slug => {
    let entry = aggregated.get(slug)
    if (!entry) {
      entry = {
        slug,
        errorCount: 0,
        lastErrorAt: 0,
        firstErrorAt: 0,
        pending: pendingSet.has(slug),
        resolved: false,
        scoreOk: null,
        scoreTotal: null,
        accuracyPct: null,
        questionCounts: {},
        errorTypes: {},
        recent: [],
      }
      aggregated.set(slug, entry)
    }
    return entry
  }

  let resolvedTopics = 0
  for (const [slug, record] of Object.entries(notebook)) {
    if (record.resolved) resolvedTopics++
    const entry = ensureTopic(slug)
    entry.errorCount += record.errorCount
    entry.resolved = record.resolved
    entry.firstErrorAt = record.firstErrorAt
    entry.lastErrorAt = record.lastErrorAt
    entry.questionCounts = { ...record.questionCounts }
    entry.errorTypes = { ...record.errorTypes }
    entry.recent = record.recent.map(item => ({ ...item }))
  }

  for (const [questionId, meta] of Object.entries(first)) {
    if (!isSafeKey(questionId) || !isPlainObject(meta) || meta.ok !== false) continue
    const slug = questionToSlug[questionId]
    if (!isSafeKey(slug)) continue
    const entry = ensureTopic(slug)
    const at = toPositiveTimestamp(meta.at, 0)
    if (!Object.hasOwn(entry.questionCounts, questionId)) {
      entry.questionCounts[questionId] = 1
      entry.errorCount += 1
    }
    if (at > 0) {
      entry.lastErrorAt = Math.max(entry.lastErrorAt, at)
      entry.firstErrorAt = entry.firstErrorAt > 0 ? Math.min(entry.firstErrorAt, at) : at
    }
  }

  for (const slug of pendingSet) {
    const entry = ensureTopic(slug)
    entry.pending = true
  }

  for (const [slug, rawScore] of Object.entries(scores)) {
    if (!isSafeKey(slug)) continue
    const parsed = parseScore(rawScore)
    if (!parsed) continue
    const missed = parsed.total - parsed.ok
    if (!aggregated.has(slug) && missed <= 0) continue
    const entry = ensureTopic(slug)
    entry.scoreOk = parsed.ok
    entry.scoreTotal = parsed.total
    entry.accuracyPct = Math.round((parsed.ok / parsed.total) * 100)
    if (missed > 0 && entry.errorCount === 0) {
      entry.errorCount = missed
    }
  }

  const allTopics = []
  let totalErrors = 0
  let unresolvedTopics = 0

  for (const entry of aggregated.values()) {
    const hasSignal = entry.errorCount > 0 || entry.pending
    if (!hasSignal) continue
    if (entry.resolved && !includeResolved) continue
    if (!entry.resolved) unresolvedTopics++
    totalErrors += entry.errorCount

    const topQuestions = Object.entries(entry.questionCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([questionId, count]) => ({ questionId, count }))

    allTopics.push({
      slug: entry.slug,
      errorCount: entry.errorCount,
      lastErrorAt: entry.lastErrorAt,
      firstErrorAt: entry.firstErrorAt,
      pending: entry.pending,
      resolved: entry.resolved,
      scoreOk: entry.scoreOk,
      scoreTotal: entry.scoreTotal,
      accuracyPct: entry.accuracyPct,
      topQuestions,
      errorTypes: entry.errorTypes,
      recent: entry.recent,
    })
  }

  allTopics.sort((a, b) => {
    if (b.errorCount !== a.errorCount) return b.errorCount - a.errorCount
    if (b.lastErrorAt !== a.lastErrorAt) return b.lastErrorAt - a.lastErrorAt
    if (a.pending !== b.pending) return a.pending ? -1 : 1
    return a.slug.localeCompare(b.slug)
  })

  return {
    topics: limit > 0 ? allTopics.slice(0, limit) : allTopics,
    totalErrors,
    unresolvedTopics,
    resolvedTopics,
  }
}
