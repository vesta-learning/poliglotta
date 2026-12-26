// Shared browser storage keys, API origin resolution, cloud session helper, and file: fallback bridge.

export const DEFAULT_API_ORIGIN = 'https://staff.poliglotta.org'

export const STORAGE_KEYS = {
  ui: 'polyglotta.ui',
  reading: 'polyglotta.reading.v1',
  session: 'polyglotta.session.v1',
  apiOrigin: 'polyglotta.apiOrigin',
  votes: 'polyglotta.votes.v1',
  explainEn: 'polyglotta.explain.en.v1',
  reviewCourse: 'polyglotta.review.course',
  reviewUi: 'polyglotta.review.ui',
}

export function getApiOrigin() {
  try {
    const custom = (localStorage.getItem(STORAGE_KEYS.apiOrigin) || '').trim()
    if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, '')
  } catch {}
  if (typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    return 'http://127.0.0.1:8791'
  }
  return DEFAULT_API_ORIGIN
}

export function readCloudSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.session)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null
    const exp = parsed.expiresAt || parsed.expires_at
    if (exp && Number.isFinite(Date.parse(exp)) && Date.parse(exp) <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

export function readSessionToken() {
  return readCloudSession()?.token || ''
}

export function readWindowFallback() {
  if (typeof location === 'undefined' || location.protocol !== 'file:' || !window.name.startsWith('poliglotta:')) {
    return {}
  }
  try {
    return JSON.parse(window.name.slice(11)) || {}
  } catch {
    return {}
  }
}

export function writeWindowFallback(patch) {
  if (typeof location === 'undefined' || location.protocol !== 'file:') return
  try {
    window.name = 'poliglotta:' + JSON.stringify({ ...readWindowFallback(), ...patch })
  } catch {}
}

export function readReadingSettings() {
  let s = {}
  try {
    s = JSON.parse(localStorage.getItem(STORAGE_KEYS.reading) || 'null') || {}
  } catch {}
  if (typeof location !== 'undefined' && location.protocol === 'file:') {
    const w = readWindowFallback()
    if (w.theme) s.theme = w.theme
    if (w.size) s.size = w.size
  }
  return s
}

export function writeReadingSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.reading, JSON.stringify(settings))
  } catch {}
  writeWindowFallback({ theme: settings.theme, size: settings.size })
}

export function readUiLang() {
  let u = ''
  try {
    u = localStorage.getItem(STORAGE_KEYS.ui) || ''
  } catch {}
  if (!u) u = readWindowFallback().ui || ''
  return u
}

export function writeUiLang(code) {
  try {
    localStorage.setItem(STORAGE_KEYS.ui, code)
  } catch {}
  writeWindowFallback({ ui: code })
}

const STUDY_PROGRESS_PREFIX_RE = /^polyglotta\.(studio|vocab|listening|placement|last)\./
const STUDY_PROGRESS_EXACT_KEYS = new Set([
  'polyglotta.placement',
  'polyglotta.de.done.v1',
  STORAGE_KEYS.votes,
  'polyglotta.lastSyncAt',
  'polyglotta.cloudRevision',
])

export function isStudyProgressKey(key) {
  return typeof key === 'string' && (STUDY_PROGRESS_PREFIX_RE.test(key) || STUDY_PROGRESS_EXACT_KEYS.has(key))
}

/**
 * @param {Pick<Storage, 'length' | 'key' | 'removeItem'> | null} [storageObj]
 * @returns {string[]}
 */
export function clearLocalStudyProgressStorage(storageObj = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storageObj) return []
  const removed = []
  try {
    for (let i = 0; i < storageObj.length; i++) {
      const key = storageObj.key(i)
      if (isStudyProgressKey(key)) removed.push(key)
    }
    for (const key of removed) storageObj.removeItem(key)
  } catch {}
  return removed
}
