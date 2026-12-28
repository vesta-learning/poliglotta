// Pure, local-first guest continuity, quota-recovery persistence, and
// assessment-bank progress migration helpers.
// Zero HTML-sink usage, zero network calls, zero DOM dependency.

export const ERROR_NOTEBOOK_KEY = 'polyglotta.errorNotebook.v1'
export const GUEST_RECOVERY_SCHEMA = 'poliglotta.guest-recovery.v1'

const TEMP_KEY_PREFIX_RE = /^polyglotta\.(tmp|temp|cache)\./

const PROTECTED_LEARNER_PREFIX_RE =
  /^polyglotta\.(studio|vocab|listening|placement|last|assessment|progress|schedule|scores)\./

const PROTECTED_LEARNER_EXACT_KEYS = new Set([
  'polyglotta.placement',
  'polyglotta.de.done.v1',
  'polyglotta.votes.v1',
  'polyglotta.reading.v1',
  'polyglotta.ui',
  'polyglotta.explain.en.v1',
])

const EXCLUDED_SNAPSHOT_EXACT_KEYS = new Set([
  'polyglotta.session.v1',
  'polyglotta.savedContribTokens.v1',
  'polyglotta.apiOrigin',
  'polyglotta.lastSyncAt',
  'polyglotta.cloudRevision',
])

const EXCLUDED_SNAPSHOT_PREFIX_RE =
  /^polyglotta\.(admin|auth|secret|token|editor|custom_items|review|inbox)\./

const EXCLUDED_SNAPSHOT_NAME_RE = /(session|token|secret|password|credential|auth)/i

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isSafeKey = key =>
  typeof key === 'string' &&
  key.length > 0 &&
  key !== '__proto__' &&
  key !== 'constructor' &&
  key !== 'prototype'

const isProtectedLearnerKey = key =>
  typeof key === 'string' &&
  (PROTECTED_LEARNER_PREFIX_RE.test(key) ||
    PROTECTED_LEARNER_EXACT_KEYS.has(key) ||
    EXCLUDED_SNAPSHOT_EXACT_KEYS.has(key))

const isQuotaError = err => {
  if (!err) return false
  const name = typeof err.name === 'string' ? err.name : ''
  const message = typeof err.message === 'string' ? err.message : ''
  const code = typeof err.code === 'number' ? err.code : -1
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    /quota/i.test(message)
  )
}

const listStorageKeys = storage => {
  const keys = []
  if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') {
    return keys
  }
  const len = storage.length
  for (let i = 0; i < len; i++) {
    const k = storage.key(i)
    if (isSafeKey(k)) keys.push(k)
  }
  return keys
}

const parseJsonSafe = raw => {
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const getExpiryTimestamp = raw => {
  const parsed = parseJsonSafe(raw)
  if (!isPlainObject(parsed)) return null
  const candidate = parsed.expiresAt ?? parsed.expires_at ?? parsed.exp
  if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate
  if (typeof candidate === 'string') {
    const ts = Date.parse(candidate)
    if (Number.isFinite(ts)) return ts
  }
  return null
}

const trySetItem = (storage, key, payload) => {
  try {
    storage.setItem(key, payload)
    return { ok: true }
  } catch (err) {
    return { ok: false, err }
  }
}

const trimNotebookRecent = (notebook, keepRecent) => {
  let pruned = 0
  const next = {}
  for (const [slug, record] of Object.entries(notebook)) {
    if (!isSafeKey(slug) || !isPlainObject(record)) continue
    if (Array.isArray(record.recent) && record.recent.length > keepRecent) {
      const dropCount = record.recent.length - keepRecent
      pruned += dropCount
      next[slug] = {
        ...record,
        recent: keepRecent > 0 ? record.recent.slice(-keepRecent) : [],
      }
    } else {
      next[slug] = { ...record }
    }
  }
  return { next, pruned }
}

const sortedTopicSlugsForEviction = notebook => {
  const entries = []
  for (const [slug, record] of Object.entries(notebook)) {
    if (!isSafeKey(slug) || !isPlainObject(record)) continue
    const lastErrorAt = Number.isFinite(record.lastErrorAt) ? record.lastErrorAt : 0
    entries.push({ slug, resolved: Boolean(record.resolved), lastErrorAt })
  }
  // Evict resolved topics first (oldest lastErrorAt first), then oldest unresolved topics.
  entries.sort((a, b) => {
    if (a.resolved !== b.resolved) return a.resolved ? -1 : 1
    return a.lastErrorAt - b.lastErrorAt
  })
  return entries.map(e => e.slug)
}

/**
 * Safely persists JSON (or string) to a Storage-like object under quota pressure.
 * Prunes expired temp keys, non-essential caches, and oldest error-notebook history
 * before retrying — never dropping learner scores, vocab, listening, or schedule keys.
 *
 * @param {Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>} storage
 * @param {string} key
 * @param {unknown} value
 * @param {{ now?: number, keepRecent?: number, extraPrunableKeys?: string[] }} [options]
 */
export function safePersistWithRecovery(storage, key, value, options = {}) {
  if (
    !storage ||
    typeof storage.setItem !== 'function' ||
    typeof storage.getItem !== 'function' ||
    typeof storage.removeItem !== 'function' ||
    !isSafeKey(key)
  ) {
    return {
      ok: false,
      key: typeof key === 'string' ? key : '',
      bytes: 0,
      attempts: 0,
      prunedKeys: [],
      prunedNotebookEntries: 0,
      error: 'invalid_storage_or_key',
    }
  }

  let payload
  try {
    payload = typeof value === 'string' ? value : JSON.stringify(value)
  } catch (err) {
    return {
      ok: false,
      key,
      bytes: 0,
      attempts: 0,
      prunedKeys: [],
      prunedNotebookEntries: 0,
      error: String(err?.name || err?.message || 'serialization_error'),
    }
  }

  if (typeof payload !== 'string') {
    return {
      ok: false,
      key,
      bytes: 0,
      attempts: 0,
      prunedKeys: [],
      prunedNotebookEntries: 0,
      error: 'unserializable_value',
    }
  }

  const now = Number.isFinite(options.now) ? options.now : Date.now()
  const keepRecent = Number.isInteger(options.keepRecent) && options.keepRecent >= 0 ? options.keepRecent : 2
  const prunedKeys = []
  let prunedNotebookEntries = 0
  let attempts = 1

  const firstTry = trySetItem(storage, key, payload)
  if (firstTry.ok) {
    return { ok: true, key, bytes: payload.length, attempts, prunedKeys, prunedNotebookEntries }
  }
  if (!isQuotaError(firstTry.err)) {
    return {
      ok: false,
      key,
      bytes: payload.length,
      attempts,
      prunedKeys,
      prunedNotebookEntries,
      error: String(firstTry.err?.name || firstTry.err?.message || 'storage_error'),
    }
  }

  const allKeys = listStorageKeys(storage)
  const tempCandidates = allKeys.filter(
    k => k !== key && TEMP_KEY_PREFIX_RE.test(k) && !isProtectedLearnerKey(k),
  )

  // Phase 1: remove expired temp/cache keys.
  const remainingTemp = []
  for (const k of tempCandidates) {
    const exp = getExpiryTimestamp(storage.getItem(k))
    if (exp !== null && exp <= now) {
      storage.removeItem(k)
      prunedKeys.push(k)
    } else {
      remainingTemp.push(k)
    }
  }
  if (prunedKeys.length > 0) {
    attempts += 1
    const retry = trySetItem(storage, key, payload)
    if (retry.ok) {
      return { ok: true, key, bytes: payload.length, attempts, prunedKeys, prunedNotebookEntries }
    }
    if (!isQuotaError(retry.err)) {
      return {
        ok: false,
        key,
        bytes: payload.length,
        attempts,
        prunedKeys,
        prunedNotebookEntries,
        error: String(retry.err?.name || retry.err?.message || 'storage_error'),
      }
    }
  }

  // Phase 2: remove caller-specified non-essential cache keys (still guarded against protected keys).
  const extraKeys = Array.isArray(options.extraPrunableKeys)
    ? options.extraPrunableKeys.filter(k => isSafeKey(k) && k !== key && !isProtectedLearnerKey(k))
    : []
  for (const k of [...remainingTemp, ...extraKeys]) {
    if (storage.getItem(k) === null) continue
    storage.removeItem(k)
    prunedKeys.push(k)
    attempts += 1
    const retry = trySetItem(storage, key, payload)
    if (retry.ok) {
      return { ok: true, key, bytes: payload.length, attempts, prunedKeys, prunedNotebookEntries }
    }
    if (!isQuotaError(retry.err)) {
      return {
        ok: false,
        key,
        bytes: payload.length,
        attempts,
        prunedKeys,
        prunedNotebookEntries,
        error: String(retry.err?.name || retry.err?.message || 'storage_error'),
      }
    }
  }

  // Phase 3: prune oldest history from polyglotta.errorNotebook.v1 (never deleting target key if it IS the notebook).
  if (key !== ERROR_NOTEBOOK_KEY) {
    const rawNotebook = storage.getItem(ERROR_NOTEBOOK_KEY)
    const notebook = parseJsonSafe(rawNotebook)
    if (isPlainObject(notebook)) {
      // 3a: trim recent arrays to keepRecent, then to 0.
      for (const limit of [keepRecent, 0]) {
        const { next, pruned } = trimNotebookRecent(notebook, limit)
        if (pruned > 0) {
          prunedNotebookEntries += pruned
          Object.assign(notebook, next)
          try {
            storage.setItem(ERROR_NOTEBOOK_KEY, JSON.stringify(notebook))
          } catch {
            // If rewriting smaller notebook still fails quota, fall through to topic eviction.
          }
          attempts += 1
          const retry = trySetItem(storage, key, payload)
          if (retry.ok) {
            return { ok: true, key, bytes: payload.length, attempts, prunedKeys, prunedNotebookEntries }
          }
          if (!isQuotaError(retry.err)) {
            return {
              ok: false,
              key,
              bytes: payload.length,
              attempts,
              prunedKeys,
              prunedNotebookEntries,
              error: String(retry.err?.name || retry.err?.message || 'storage_error'),
            }
          }
        }
      }

      // 3b: evict resolved topics first, then oldest unresolved topics.
      const evictionOrder = sortedTopicSlugsForEviction(notebook)
      for (const slug of evictionOrder) {
        delete notebook[slug]
        prunedNotebookEntries += 1
        if (Object.keys(notebook).length === 0) {
          storage.removeItem(ERROR_NOTEBOOK_KEY)
          prunedKeys.push(ERROR_NOTEBOOK_KEY)
        } else {
          try {
            storage.setItem(ERROR_NOTEBOOK_KEY, JSON.stringify(notebook))
          } catch {
            storage.removeItem(ERROR_NOTEBOOK_KEY)
            if (!prunedKeys.includes(ERROR_NOTEBOOK_KEY)) prunedKeys.push(ERROR_NOTEBOOK_KEY)
          }
        }
        attempts += 1
        const retry = trySetItem(storage, key, payload)
        if (retry.ok) {
          return { ok: true, key, bytes: payload.length, attempts, prunedKeys, prunedNotebookEntries }
        }
        if (!isQuotaError(retry.err)) {
          return {
            ok: false,
            key,
            bytes: payload.length,
            attempts,
            prunedKeys,
            prunedNotebookEntries,
            error: String(retry.err?.name || retry.err?.message || 'storage_error'),
          }
        }
        if (Object.keys(notebook).length === 0) break
      }
    }
  }

  return {
    ok: false,
    key,
    bytes: payload.length,
    attempts,
    prunedKeys,
    prunedNotebookEntries,
    error: 'quota_exceeded',
  }
}

const isExcludedFromGuestSnapshot = key => {
  if (!isSafeKey(key) || !key.startsWith('polyglotta.')) return true
  if (EXCLUDED_SNAPSHOT_EXACT_KEYS.has(key)) return true
  if (EXCLUDED_SNAPSHOT_PREFIX_RE.test(key)) return true
  if (TEMP_KEY_PREFIX_RE.test(key)) return true
  const suffix = key.slice('polyglotta.'.length)
  if (EXCLUDED_SNAPSHOT_NAME_RE.test(suffix)) return true
  return false
}

/**
 * Collects all learner `polyglotta.*` keys from storage for guest continuity/recovery,
 * strictly excluding session, auth, admin, editor, token, and secret keys.
 *
 * @param {Pick<Storage, 'length' | 'key' | 'getItem'> | null} storage
 * @param {{ now?: number }} [options]
 */
export function exportGuestRecoverySnapshot(storage, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now()
  const keys = {}
  const excludedKeys = []

  if (storage && typeof storage.length === 'number' && typeof storage.key === 'function' && typeof storage.getItem === 'function') {
    const allKeys = listStorageKeys(storage).sort()
    for (const k of allKeys) {
      if (!k.startsWith('polyglotta.')) continue
      if (isExcludedFromGuestSnapshot(k)) {
        excludedKeys.push(k)
        continue
      }
      const val = storage.getItem(k)
      if (typeof val === 'string') {
        keys[k] = val
      }
    }
  }

  return {
    schema: GUEST_RECOVERY_SCHEMA,
    exportedAt: new Date(now).toISOString(),
    count: Object.keys(keys).length,
    keys,
    excludedKeys,
  }
}

const cloneValue = value => {
  if (Array.isArray(value)) return value.map(cloneValue)
  if (isPlainObject(value)) {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (!isSafeKey(k)) continue
      out[k] = cloneValue(v)
    }
    return out
  }
  return value
}

const parseScoreRatio = value => {
  if (typeof value !== 'string') return null
  const match = /^(0|[1-9][0-9]*)\s*\/\s*([1-9][0-9]*)$/.exec(value.trim())
  if (!match) return null
  const ok = Number(match[1])
  const total = Number(match[2])
  if (!Number.isSafeInteger(ok) || !Number.isSafeInteger(total) || total <= 0 || ok > total) return null
  return ok / total
}

const mergeScoreValue = (existing, incoming) => {
  if (existing === undefined) return cloneValue(incoming)
  if (incoming === undefined) return cloneValue(existing)
  const existingRatio = parseScoreRatio(existing)
  const incomingRatio = parseScoreRatio(incoming)
  if (existingRatio !== null && incomingRatio !== null) {
    return incomingRatio > existingRatio ? incoming : existing
  }
  if (typeof existing === 'number' && typeof incoming === 'number' && Number.isFinite(existing) && Number.isFinite(incoming)) {
    return Math.max(existing, incoming)
  }
  if (isPlainObject(existing) && isPlainObject(incoming)) {
    const ePct = Number.isFinite(existing.pct) ? existing.pct : Number.isFinite(existing.score) ? existing.score : null
    const iPct = Number.isFinite(incoming.pct) ? incoming.pct : Number.isFinite(incoming.score) ? incoming.score : null
    if (ePct !== null && iPct !== null) {
      return iPct > ePct ? cloneValue(incoming) : cloneValue(existing)
    }
  }
  return cloneValue(existing)
}

const mergeAttemptCount = (existing, incoming) => {
  if (typeof existing === 'number' && Number.isFinite(existing) && typeof incoming === 'number' && Number.isFinite(incoming)) {
    return Math.max(existing, incoming)
  }
  return existing !== undefined ? cloneValue(existing) : cloneValue(incoming)
}

const mergeFirstRecord = (existing, incoming) => {
  if (existing === undefined) return cloneValue(incoming)
  if (incoming === undefined) return cloneValue(existing)
  if (isPlainObject(existing) && isPlainObject(incoming)) {
    const eAt = Number.isFinite(existing.at) ? existing.at : Infinity
    const iAt = Number.isFinite(incoming.at) ? incoming.at : Infinity
    return iAt < eAt ? cloneValue(incoming) : cloneValue(existing)
  }
  return cloneValue(existing)
}

const mergeHistoryArrays = (existingArr, incomingArr) => {
  const seen = new Set()
  const merged = []
  for (const entry of [...(Array.isArray(existingArr) ? existingArr : []), ...(Array.isArray(incomingArr) ? incomingArr : [])]) {
    const cloned = cloneValue(entry)
    let sig
    try {
      sig = JSON.stringify(cloned)
    } catch {
      sig = String(cloned)
    }
    if (!seen.has(sig)) {
      seen.add(sig)
      merged.push(cloned)
    }
  }
  const allHaveTimestamp = merged.length > 0 && merged.every(e => isPlainObject(e) && Number.isFinite(e.at))
  if (allHaveTimestamp) {
    merged.sort((a, b) => a.at - b.at)
  }
  return merged
}

/**
 * Safely migrates learner assessment progress when switching assessment banks.
 * Preserves completed scores, history, attempts, first-attempt timestamps, and answers
 * under migrated IDs, records `migratedFrom` metadata, and never mutates the input state.
 *
 * @param {Record<string, any> | null | undefined} state
 * @param {Record<string, string> | null | undefined} bankIdMap
 * @param {string | number} targetBankVersion
 * @param {{ now?: number }} [options]
 */
export function migrateAssessmentBankProgress(state, bankIdMap, targetBankVersion, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now()
  const base = isPlainObject(state) ? cloneValue(state) : {}
  const rawMap = isPlainObject(bankIdMap) ? bankIdMap : {}

  const safeMap = {}
  for (const [oldId, newId] of Object.entries(rawMap)) {
    if (!isSafeKey(oldId) || !isSafeKey(newId) || oldId === newId) continue
    safeMap[oldId] = newId
  }

  const prevVersion =
    base.bankVersion !== undefined
      ? base.bankVersion
      : base.assessmentBankVersion !== undefined
        ? base.assessmentBankVersion
        : null

  const appliedMap = {}
  const preservedUnmappedIds = new Set()

  const migrateKeyedSection = (section, mergeFn, onCollision) => {
    if (!isPlainObject(section)) return section
    const out = {}
    // First pass: copy entries that are NOT being renamed so targets exist before merges.
    for (const [id, val] of Object.entries(section)) {
      if (!isSafeKey(id)) continue
      if (!Object.prototype.hasOwnProperty.call(safeMap, id)) {
        out[id] = cloneValue(val)
        preservedUnmappedIds.add(id)
      }
    }
    // Second pass: migrate mapped IDs without overwriting/losing existing target data.
    for (const [oldId, val] of Object.entries(section)) {
      if (!isSafeKey(oldId)) continue
      if (!Object.prototype.hasOwnProperty.call(safeMap, oldId)) continue
      const newId = safeMap[oldId]
      appliedMap[oldId] = newId
      preservedUnmappedIds.delete(newId)
      if (Object.prototype.hasOwnProperty.call(out, newId)) {
        if (onCollision) onCollision(oldId, newId, out[newId], val)
        out[newId] = mergeFn(out[newId], val)
      } else {
        out[newId] = cloneValue(val)
      }
    }
    return out
  }

  const archivedAnswers = isPlainObject(base.archivedAnswers) ? cloneValue(base.archivedAnswers) : {}

  if (isPlainObject(base.scores)) {
    base.scores = migrateKeyedSection(base.scores, mergeScoreValue)
  }
  if (isPlainObject(base.tests)) {
    base.tests = migrateKeyedSection(base.tests, mergeScoreValue)
  }
  if (isPlainObject(base.attempts)) {
    base.attempts = migrateKeyedSection(base.attempts, mergeAttemptCount)
  }
  if (isPlainObject(base.first)) {
    base.first = migrateKeyedSection(base.first, mergeFirstRecord)
  }
  if (isPlainObject(base.answers)) {
    base.answers = migrateKeyedSection(
      base.answers,
      existing => cloneValue(existing),
      (oldId, _newId, existing, incoming) => {
        if (JSON.stringify(existing) !== JSON.stringify(incoming)) {
          archivedAnswers[oldId] = {
            value: cloneValue(incoming),
            migratedFromBankVersion: prevVersion,
            archivedAt: now,
          }
        }
      },
    )
    if (Object.keys(archivedAnswers).length > 0) {
      base.archivedAnswers = archivedAnswers
    }
  }
  if (isPlainObject(base.testHistory)) {
    base.testHistory = migrateKeyedSection(base.testHistory, mergeHistoryArrays)
  }
  if (isPlainObject(base.history)) {
    base.history = migrateKeyedSection(base.history, mergeHistoryArrays)
  } else if (Array.isArray(base.history)) {
    base.history = base.history.map(entry => {
      if (!isPlainObject(entry)) return cloneValue(entry)
      const next = cloneValue(entry)
      for (const idField of ['id', 'itemId', 'questionId', 'bankItemId']) {
        const cur = next[idField]
        if (typeof cur === 'string' && Object.prototype.hasOwnProperty.call(safeMap, cur)) {
          appliedMap[cur] = safeMap[cur]
          next.migratedFromId = next.migratedFromId || cur
          next[idField] = safeMap[cur]
        }
      }
      return next
    })
  }
  if (Array.isArray(base.pending)) {
    const mappedPending = base.pending.map(id => {
      if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(safeMap, id)) {
        appliedMap[id] = safeMap[id]
        return safeMap[id]
      }
      return id
    })
    base.pending = [...new Set(mappedPending)]
  }

  const previousMigrations = []
  if (isPlainObject(base.migratedFrom)) {
    const prevMeta = cloneValue(base.migratedFrom)
    const nested = Array.isArray(prevMeta.previousMigrations) ? prevMeta.previousMigrations : []
    delete prevMeta.previousMigrations
    previousMigrations.push(...nested, prevMeta)
  }

  base.bankVersion = targetBankVersion
  base.migratedFrom = {
    bankVersion: prevVersion,
    targetBankVersion,
    at: now,
    mappedCount: Object.keys(appliedMap).length,
    mappedIds: appliedMap,
    preservedUnmappedIds: [...preservedUnmappedIds].sort(),
    ...(previousMigrations.length > 0 ? { previousMigrations } : {}),
  }

  return base
}
