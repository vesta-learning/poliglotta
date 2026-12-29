import {groupBy, sortedCopy} from '../ui/compat.js'
import {finalSize} from './assessment.js'
import {validTiming} from './rotation.js'

export const chapterSize = lessons => lessons * 4

function uniqueById(questions) {
  const seen = new Set()
  return questions.filter(q => {
    if (!q || seen.has(q.id)) return false
    seen.add(q.id)
    return true
  })
}

function rotateByFamilyExposure(questions, attempts, size) {
  const count = q => attempts[q.id] || 0
  const familyKey = q => q.family || q.task || q.type || q.id
  const familyAttempts = new Map()
  for (const q of questions) {
    const k = familyKey(q)
    familyAttempts.set(k, (familyAttempts.get(k) || 0) + count(q))
  }
  const ranked = sortedCopy(questions, (a, b) => {
    const diff = count(a) - count(b)
    if (diff !== 0) return diff
    return (familyAttempts.get(familyKey(a)) || 0) - (familyAttempts.get(familyKey(b)) || 0)
  })
  const selected = []
  const usedFamilies = new Set()
  for (const q of ranked) {
    if (selected.length === size) return selected
    const k = familyKey(q)
    if (!usedFamilies.has(k)) {
      selected.push(q)
      usedFamilies.add(k)
    }
  }
  const selectedIds = new Set(selected.map(q => q.id))
  for (const q of ranked) {
    if (selected.length === size) return selected
    if (!selectedIds.has(q.id)) {
      selected.push(q)
      selectedIds.add(q.id)
    }
  }
  return selected
}

// Exam indices 2 and 3 belong exclusively to the level final.
export function chapterQueue(items, exam, lessons, attempts, shuffle, preferRotate = false) {
  return items.flatMap(({slug}) => {
    const core = (exam[slug] || []).slice(0,2).map((_,index)=>({slug,index,flip:Math.random()<0.5}))
    if (core.length < 2) return core
    const unique = uniqueById(shuffle(lessons[slug].questions || []))
    const extraSize = chapterSize(1)-core.length
    const extra = preferRotate
      ? rotateByFamilyExposure(unique, attempts, extraSize)
      : practice(unique, attempts, extraSize)
    return [...core,...extra.map(({id})=>({slug,id}))]
  })
}
/** Prefer unseen items, then rotate formats rather than exhausting a single one. */
export function practice(questions, attempts, size=10) {
  const count = q => attempts[q.id] || 0
  const byExposure = groupBy(sortedCopy(questions, (a,b)=>count(a)-count(b)),count)
  const selected = []
  for (const pool of byExposure.values()) {
    if (pool[0].family) {
      // Spread variants across frames, preferring formats not yet practised.
      const remaining=pool.slice()
      const formats=new Map()
      const rounds=new Map()
      const format=q=>q.task||q.type
      const rank=q=>(rounds.get(q.family)||0)*(size+1)+(formats.get(format(q))||0)
      while(remaining.length){
        // Keep the caller's shuffled order for ties.
        const best=remaining.reduce((best,q,i)=>rank(q)<rank(remaining[best])?i:best,0)
        const [item]=remaining.splice(best,1)
        selected.push(item)
        rounds.set(item.family,(rounds.get(item.family)||0)+1)
        formats.set(format(item),(formats.get(format(item))||0)+1)
        if(selected.length===size)return selected
      }
      continue
    }
    const groups = groupBy(pool, q=>q.task || q.type)
    while (groups.size) {
      for (const [format, family] of groups) {
        selected.push(family.pop())
        if (!family.length) groups.delete(format)
        if (selected.length===size) return selected
      }
    }
  }
  return selected
}

export function chunks(prompt) {
  return prompt.split(' → ')[0].split(' / ')
}

const isPlainObject = obj => Boolean(obj) && typeof obj === 'object' && !Array.isArray(obj)
const isScalar = v => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
const isSafeKey = k => k !== '__proto__' && k !== 'constructor' && k !== 'prototype'

const isVocabEntry = v =>
  isScalar(v) ||
  (isPlainObject(v) &&
    typeof v.known === 'boolean' &&
    typeof v.dueAt === 'number' &&
    Number.isFinite(v.dueAt) &&
    typeof v.intervalDays === 'number' &&
    Number.isFinite(v.intervalDays) &&
    v.intervalDays >= 0)

function cleanVocab(raw) {
  if (!isPlainObject(raw)) return undefined
  const out = {}
  let count = 0
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeKey(k) || !isVocabEntry(v)) continue
    out[k] = isPlainObject(v) ? { known: v.known, dueAt: v.dueAt, intervalDays: v.intervalDays } : v
    count++
  }
  return count > 0 ? out : undefined
}

const MAX_TEST_HISTORY = 20
const MAX_READINESS_HISTORY = 30
const ANCHOR_RE = /^b-\d{1,4}$/
const READINESS_MODES = new Set(['quick', 'standard', 'final'])
const READINESS_FORMS = new Set(['fresh', 'set-a', 'set-b', 'set-c'])
const READINESS_STATUSES = new Set(['ready', 'borderline', 'needs-work'])

function isValidReadinessEntry(e) {
  return (
    isPlainObject(e) &&
    READINESS_MODES.has(e.mode) &&
    READINESS_FORMS.has(e.form) &&
    READINESS_STATUSES.has(e.status) &&
    Number.isSafeInteger(e.ok) &&
    Number.isSafeInteger(e.total) &&
    e.total > 0 &&
    e.ok >= 0 &&
    e.ok <= e.total &&
    e.score === `${e.ok} / ${e.total}` &&
    Number.isSafeInteger(e.pct) &&
    e.pct >= 0 &&
    e.pct <= 100 &&
    Number.isSafeInteger(e.at) &&
    e.at > 0 &&
    e.at <= 8640000000000000
  )
}

function cleanReadiness(raw) {
  if (!Array.isArray(raw)) return undefined
  const clean = raw
    .filter(isValidReadinessEntry)
    .slice(-MAX_READINESS_HISTORY)
    .map(({ mode, form, score, ok, total, pct, status, at }) => ({
      mode, form, score, ok, total, pct, status, at,
    }))
  return clean.length > 0 ? clean : undefined
}

function cleanTestHistory(raw) {
  if (!isPlainObject(raw)) return undefined
  const out = {}
  let count = 0
  for (const [scope, list] of Object.entries(raw)) {
    if (!isSafeKey(scope) || !Array.isArray(list)) continue
    const clean = list
      .filter(
        (e) =>
          isPlainObject(e) &&
          typeof e.score === 'string' &&
          Number.isSafeInteger(e.ok) &&
          Number.isSafeInteger(e.total) &&
          e.total > 0 &&
          e.ok >= 0 &&
          e.ok <= e.total &&
          e.score === `${e.ok} / ${e.total}` &&
          Number.isSafeInteger(e.at) &&
          e.at > 0 &&
          e.at <= 8640000000000000,
      )
      .slice(-MAX_TEST_HISTORY)
      .map(({ score, ok, total, at }) => ({ score, ok, total, at }))
    if (clean.length) {
      out[scope] = clean
      count++
    }
  }
  return count > 0 ? out : undefined
}

function cleanBookmarks(raw) {
  if (!isPlainObject(raw)) return undefined
  const out = {}
  let count = 0
  for (const [slug, anchor] of Object.entries(raw)) {
    if (!isSafeKey(slug) || typeof anchor !== 'string' || !ANCHOR_RE.test(anchor)) continue
    out[slug] = anchor
    count++
  }
  return count > 0 ? out : undefined
}

export const BACKUP_SCHEMA_VERSION = 1
export const COLLECTION_SCHEMA_VERSION = 1
const BACKUP_MIGRATORS = Object.freeze({})
const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Validates, unwraps (from a multi-course collection if present), and migrates
 * a parsed backup JSON payload to BACKUP_SCHEMA_VERSION.
 */
export function migrateProgressBackup(raw, code = 'a1', course = 'en') {
  if (!isPlainObject(raw)) throw Error('Invalid progress')
  let file = raw
  if (typeof raw.format === 'string') {
    const colMatch = /^polyglotta-progress-collection-(\d+)$/.exec(raw.format)
    if (colMatch) {
      const colVersion = raw.schemaVersion ?? Number(colMatch[1])
      if (!Number.isSafeInteger(colVersion) || colVersion < 1 || colVersion > COLLECTION_SCHEMA_VERSION) {
        throw Error('Invalid progress')
      }
      if (!isPlainObject(raw.courses)) throw Error('Invalid progress')
      const primaryKey = course === 'en' ? code : `${course}-${code}`
      const altKey = `${course}-${code}`
      const picked = Object.hasOwn(raw.courses, primaryKey)
        ? raw.courses[primaryKey]
        : Object.hasOwn(raw.courses, altKey)
          ? raw.courses[altKey]
          : undefined
      if (!isPlainObject(picked)) throw Error('Invalid progress')
      file = picked
    }
  }
  if (typeof file.format !== 'string') throw Error('Invalid progress')
  const fmtRe = new RegExp(`^polyglotta-${escapeRe(course)}-${escapeRe(code)}-(\\d+)$`)
  const fmtMatch = fmtRe.exec(file.format)
  if (!fmtMatch) throw Error('Invalid progress')
  let version = file.schemaVersion ?? Number(fmtMatch[1])
  if (!Number.isSafeInteger(version) || version < 1 || version > BACKUP_SCHEMA_VERSION) {
    throw Error('Invalid progress')
  }
  let current = file
  while (version < BACKUP_SCHEMA_VERSION) {
    const migrate = BACKUP_MIGRATORS[version]
    if (typeof migrate !== 'function') throw Error('Invalid progress')
    current = migrate(current, code, course)
    if (!isPlainObject(current)) throw Error('Invalid progress')
    version++
  }
  return {
    ...current,
    format: `polyglotta-${course}-${code}-${BACKUP_SCHEMA_VERSION}`,
    schemaVersion: BACKUP_SCHEMA_VERSION,
  }
}

export function backup(state, code='a1', course='en', vocab, listening) {
  const {scores, tests, attempts, pending, first, applications, schedule, testHistory, bookmarks, readiness}=state
  const safeVocab = cleanVocab(vocab)
  const safeHistory = cleanTestHistory(testHistory)
  const safeBookmarks = cleanBookmarks(bookmarks)
  const safeReadiness = cleanReadiness(readiness)
  return JSON.stringify({
    format:'polyglotta-'+course+'-'+code+'-'+BACKUP_SCHEMA_VERSION,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    scores, tests, attempts, pending, first, applications, schedule,
    ...(listening && Object.keys(listening).length ? {listening} : {}),
    ...(safeVocab ? {vocab: safeVocab} : {}),
    ...(safeHistory ? {testHistory: safeHistory} : {}),
    ...(safeBookmarks ? {bookmarks: safeBookmarks} : {}),
    ...(safeReadiness ? {readiness: safeReadiness} : {}),
  })
}

function validateProgressFile(text, path, lessons, code='a1', course='en', extraQuestionIds=[]) {
  const payload = JSON.parse(text)
  const file = migrateProgressBackup(payload, code, course)
  const chapters = groupBy(path,x=>x.chapter)
  const ids = new Set(path.flatMap(({slug})=>lessons[slug].questions.map(q=>q.id)))
  if (extraQuestionIds && typeof extraQuestionIds[Symbol.iterator] === 'function') {
    for (const entry of extraQuestionIds) {
      const id = typeof entry === 'string' ? entry : entry?.id
      if (typeof id === 'string' && id.length > 0) ids.add(id)
    }
  }
  const hasLesson = slug => Object.hasOwn(lessons,slug)
  const score = (value,total) => typeof value==='string' &&
    new RegExp('^(0|[1-9][0-9]*) / '+total+'$').test(value) && parseInt(value,10)<=total
  function valid(obj,test) {
    return isPlainObject(obj) &&
      Object.entries(obj).every(([key,v])=>test(key,v))
  }
  if (!valid(file.scores,(key,v)=>hasLesson(key)&&score(v,course==='en'?10:Math.min(10,lessons[key].questions.length))) ||
    !valid(file.tests,(key,v)=>key==='final'?(score(v,path.length*2)||score(v,finalSize(path.length))||score(v,path.length)):
      chapters.has(key)&&((course==='en'&&score(v,chapterSize(chapters.get(key).length)))||score(v,chapters.get(key).length*2)||score(v,chapters.get(key).length))) ||
    !valid(file.attempts,(key,v)=>ids.has(key)&&Number.isSafeInteger(v)&&v>=0&&v<1000000) ||
    (file.schedule!==undefined&&!valid(file.schedule,(slug,v)=>hasLesson(slug)&&validTiming(v))) ||
    (file.applications!==undefined&&!valid(file.applications,(slug,e)=>hasLesson(slug)&&e&&
      typeof e.revision==='string'&&/^[0-9a-f]{16}$/.test(e.revision)&&typeof e.ok==='boolean')) ||
    (file.first!==undefined&&!valid(file.first,(key,e)=>ids.has(key)&&file.attempts[key]>0&&
      e&&Number.isSafeInteger(e.at)&&e.at>0&&e.at<=8640000000000000&&typeof e.ok==='boolean')) ||
    (file.listening!==undefined&&!valid(file.listening,(key,v)=>isSafeKey(key)&&v===true)) ||
    (file.vocab!==undefined&&!valid(file.vocab,(key,v)=>isSafeKey(key)&&isVocabEntry(v))) ||
    (file.testHistory!==undefined&&!valid(file.testHistory,(key,list)=>
      (key==='final'||chapters.has(key)) && Array.isArray(list) && list.every(e=>
        isPlainObject(e) &&
        Number.isSafeInteger(e.ok) && Number.isSafeInteger(e.total) &&
        e.total>0 && e.ok>=0 && e.ok<=e.total &&
        e.score===e.ok+' / '+e.total &&
        (key==='final'
          ? (score(e.score,path.length*2)||score(e.score,finalSize(path.length))||score(e.score,path.length))
          : ((course==='en'&&score(e.score,chapterSize(chapters.get(key).length)))||score(e.score,chapters.get(key).length*2)||score(e.score,chapters.get(key).length))) &&
        Number.isSafeInteger(e.at) && e.at>0 && e.at<=8640000000000000))) ||
    (file.bookmarks!==undefined&&!valid(file.bookmarks,(slug,v)=>hasLesson(slug)&&typeof v==='string'&&ANCHOR_RE.test(v))) ||
    (file.readiness!==undefined&&(!Array.isArray(file.readiness)||!file.readiness.every(isValidReadinessEntry))) ||
    !Array.isArray(file.pending) || !file.pending.every(s=>typeof s==='string'&&hasLesson(s))) {
    throw Error('Invalid progress')
  }
  return file
}

export function previewProgressImport(state, text, path, lessons, code='a1', course='en', extraQuestionIds=[]) {
  const file = validateProgressFile(text, path, lessons, code, course, extraQuestionIds)
  const localScores = state.scores || {}
  const localTests = state.tests || {}
  const localAttempts = state.attempts || {}
  const localPending = new Set(state.pending || [])
  const localVocab = isPlainObject(state.vocab) ? state.vocab : {}

  let newScores = 0, keptScores = 0
  for (const key of Object.keys(file.scores)) {
    if (Object.hasOwn(localScores, key)) keptScores++
    else newScores++
  }
  let newTests = 0, keptTests = 0
  for (const key of Object.keys(file.tests)) {
    if (Object.hasOwn(localTests, key)) keptTests++
    else newTests++
  }
  let newAttempts = 0
  for (const [id, n] of Object.entries(file.attempts)) {
    if (n > (localAttempts[id] || 0)) newAttempts++
  }
  const newPendingSet = new Set()
  for (const slug of file.pending) {
    if (!localPending.has(slug)) newPendingSet.add(slug)
  }
  const newPending = newPendingSet.size
  let newVocab = 0, keptVocab = 0
  for (const key of Object.keys(file.vocab || {})) {
    if (Object.hasOwn(localVocab, key)) keptVocab++
    else newVocab++
  }
  const newListening = Object.keys(file.listening || {}).filter(id=>!state.listening?.[id]).length
  const hasChanges = newListening > 0 || newScores > 0 || newTests > 0 || newAttempts > 0 || newPending > 0 || newVocab > 0
  return { format: file.format, newScores, keptScores, newTests, keptTests, newAttempts, newPending, newVocab, keptVocab, newListening, hasChanges }
}

// Only merge recognised aggregate fields. A file cannot change the active quiz,
// user answers, preferences or course material. Local scores win conflicts.
/**
 * Safely migrates a saved browser studio state when the level's curriculum path
 * changes (e.g. German A1 expanding from 5 to 10 lessons), preserving all learner
 * progress without triggering a storage collision warning.
 * Returns null if the parsed payload does not look like a valid studio state.
 */
export function migrateCurriculumState(saved, currentPath) {
  if (!isPlainObject(saved)) return null
  if (!isPlainObject(saved.scores) && !isPlainObject(saved.attempts) && !isPlainObject(saved.tests)) {
    return null
  }
  const validSlugs = new Set((Array.isArray(currentPath) ? currentPath : []).map(x => x?.slug).filter(Boolean))
  const pending = Array.isArray(saved.pending)
    ? saved.pending.filter(s => typeof s === 'string' && validSlugs.has(s))
    : []
  const nextSlug = typeof saved.slug === 'string' && validSlugs.has(saved.slug) ? saved.slug : undefined
  const nextPage = saved.page === 'lesson' && !nextSlug ? 'hub' : (saved.page || 'hub')
  const migrated = {
    lang: saved.lang,
    page: nextPage,
    ...(nextSlug ? { slug: nextSlug } : {}),
    scores: isPlainObject(saved.scores) ? { ...saved.scores } : {},
    tests: isPlainObject(saved.tests) ? { ...saved.tests } : {},
    attempts: isPlainObject(saved.attempts) ? { ...saved.attempts } : {},
    pending,
    ...(isPlainObject(saved.first) ? { first: { ...saved.first } } : {}),
    ...(isPlainObject(saved.applications) ? { applications: { ...saved.applications } } : {}),
    ...(isPlainObject(saved.schedule) ? { schedule: { ...saved.schedule } } : {}),
    ...(isPlainObject(saved.testHistory) ? { testHistory: { ...saved.testHistory } } : {}),
    ...(isPlainObject(saved.bookmarks) ? { bookmarks: { ...saved.bookmarks } } : {}),
    ...(Array.isArray(saved.readiness) ? { readiness: saved.readiness.slice() } : {}),
    version: JSON.stringify(currentPath),
  }
  return { state: migrated, migrated: true }
}

export function mergeProgress(state, text, path, lessons, code='a1', course='en', extraQuestionIds=[]) {
  const file = validateProgressFile(text, path, lessons, code, course, extraQuestionIds)
  const attempts = {...state.attempts}
  for (const [id,n] of Object.entries(file.attempts)) attempts[id]=Math.max(attempts[id]||0,n)
  const first={...state.first}
  for(const [id,{at,ok}] of Object.entries(file.first||{})){
    if(!state.attempts[id] || (first[id] && at<first[id].at)) first[id]={at,ok}
  }
  const applications={...state.applications}
  for(const [slug,{revision,ok}] of Object.entries(file.applications||{})){
    applications[slug] ??= {revision,ok}
  }
  const schedule={...state.schedule}
  for(const [slug,{step,at}] of Object.entries(file.schedule||{})){
    if(!schedule[slug]||at>schedule[slug].at)schedule[slug]={step,at}
  }
  const hasVocab = file.vocab !== undefined || state.vocab !== undefined
  const vocab = hasVocab ? {...(file.vocab || {}), ...(isPlainObject(state.vocab) ? state.vocab : {})} : undefined
  const hasHistory = file.testHistory !== undefined || state.testHistory !== undefined
  let testHistory
  if (hasHistory) {
    testHistory = {}
    const localH = isPlainObject(state.testHistory) ? state.testHistory : {}
    const fileH = isPlainObject(file.testHistory) ? file.testHistory : {}
    for (const scope of new Set([...Object.keys(localH), ...Object.keys(fileH)])) {
      if (!isSafeKey(scope)) continue
      const seen = new Set()
      const merged = []
      for (const e of [...(Array.isArray(fileH[scope]) ? fileH[scope] : []), ...(Array.isArray(localH[scope]) ? localH[scope] : [])]) {
        if (!e) continue
        const dedupKey = `${e.at}|${e.score}`
        if (seen.has(dedupKey)) continue
        seen.add(dedupKey)
        merged.push({ score: e.score, ok: e.ok, total: e.total, at: e.at })
      }
      merged.sort((a, b) => a.at - b.at)
      if (merged.length) testHistory[scope] = merged.slice(-MAX_TEST_HISTORY)
    }
  }
  const hasBookmarks = file.bookmarks !== undefined || state.bookmarks !== undefined
  const bookmarks = hasBookmarks ? {...(file.bookmarks || {}), ...(isPlainObject(state.bookmarks) ? state.bookmarks : {})} : undefined
  const hasReadiness = file.readiness !== undefined || state.readiness !== undefined
  let readiness
  if (hasReadiness) {
    const seen = new Set()
    const merged = []
    for (const e of [...(Array.isArray(file.readiness) ? file.readiness : []), ...(Array.isArray(state.readiness) ? state.readiness : [])]) {
      if (!isValidReadinessEntry(e)) continue
      const k = `${e.at}|${e.mode}|${e.form}`
      if (seen.has(k)) continue
      seen.add(k)
      merged.push({ mode: e.mode, form: e.form, score: e.score, ok: e.ok, total: e.total, pct: e.pct, status: e.status, at: e.at })
    }
    merged.sort((a, b) => a.at - b.at)
    if (merged.length) readiness = merged.slice(-MAX_READINESS_HISTORY)
  }
  return {...state, ...(file.listening?{listening:{...file.listening,...state.listening}}:{}), ...(file.schedule?{schedule}:{}), ...(file.applications?{applications}:{}), ...(file.first||state.first?{first}:{}), ...(hasVocab?{vocab}:{}), ...(hasHistory?{testHistory}:{}), ...(hasBookmarks?{bookmarks}:{}), ...(readiness?{readiness}:{}), attempts, scores:{...file.scores,...state.scores},tests:{...file.tests,...state.tests},
    pending:[...new Set([...state.pending,...file.pending])]}
}

const EXCLUDED_CLOUD_SYNC_KEYS = new Set([
  'polyglotta.session.v1',
  'polyglotta.apiOrigin',
  'polyglotta.lastSyncAt',
  'polyglotta.cloudRevision',
])

const parseScoreRatio = value => {
  if (typeof value !== 'string') return null
  const match = /^(0|[1-9][0-9]*)\s*\/\s*([1-9][0-9]*)$/.exec(value.trim())
  if (!match) return null
  const ok = Number(match[1])
  const total = Number(match[2])
  if (!Number.isSafeInteger(ok) || !Number.isSafeInteger(total) || total <= 0 || ok > total) return null
  return ok / total
}

const pickBetterScore = (localScore, remoteScore) => {
  if (localScore === undefined) return remoteScore
  if (remoteScore === undefined) return localScore
  const localRatio = parseScoreRatio(localScore)
  const remoteRatio = parseScoreRatio(remoteScore)
  if (localRatio === null) return remoteScore
  if (remoteRatio === null) return localScore
  return remoteRatio > localRatio ? remoteScore : localScore
}

const mergeVocabEntry = (localVal, remoteVal) => {
  if (localVal === undefined) return remoteVal
  if (remoteVal === undefined) return localVal
  if (isPlainObject(localVal) && isPlainObject(remoteVal)) {
    const localDue = Number.isFinite(localVal.dueAt) ? localVal.dueAt : -1
    const remoteDue = Number.isFinite(remoteVal.dueAt) ? remoteVal.dueAt : -1
    if (remoteDue > localDue) return { ...remoteVal }
    if (remoteDue < localDue) return { ...localVal }
    const localInt = Number.isFinite(localVal.intervalDays) ? localVal.intervalDays : 0
    const remoteInt = Number.isFinite(remoteVal.intervalDays) ? remoteVal.intervalDays : 0
    return {
      known: Boolean(localVal.known || remoteVal.known),
      dueAt: Math.max(localDue, remoteDue, 0),
      intervalDays: Math.max(localInt, remoteInt),
    }
  }
  return localVal
}

const parseJsonObject = value => {
  if (isPlainObject(value)) return value
  if (typeof value !== 'string') return null
  try {
    const parsed = JSON.parse(value)
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

const parseJsonArray = value => {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return null
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

const mergeTimestampedHistory = (localList, remoteList, keyFn, maxItems) => {
  const seen = new Set()
  const merged = []
  for (const item of [...(Array.isArray(remoteList) ? remoteList : []), ...(Array.isArray(localList) ? localList : [])]) {
    if (!isPlainObject(item)) continue
    const k = keyFn(item)
    if (!k || seen.has(k)) continue
    seen.add(k)
    merged.push({ ...item })
  }
  merged.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0))
  return merged.slice(-maxItems)
}

/**
 * Non-destructively merges a remote studio state snapshot into a local studio
 * state snapshot without downgrading scores, discarding newer schedules, or
 * losing completed local entries.
 */
export function mergeStudySnapshot(localState, remoteState) {
  const local = isPlainObject(localState) ? localState : {}
  const remote = isPlainObject(remoteState) ? remoteState : {}
  const out = { ...local }

  if (isPlainObject(local.scores) || isPlainObject(remote.scores)) {
    const scores = isPlainObject(local.scores) ? { ...local.scores } : {}
    if (isPlainObject(remote.scores)) {
      for (const [slug, val] of Object.entries(remote.scores)) {
        if (!isSafeKey(slug)) continue
        scores[slug] = pickBetterScore(scores[slug], val)
      }
    }
    out.scores = scores
  }

  if (isPlainObject(local.tests) || isPlainObject(remote.tests)) {
    const tests = isPlainObject(local.tests) ? { ...local.tests } : {}
    if (isPlainObject(remote.tests)) {
      for (const [scope, val] of Object.entries(remote.tests)) {
        if (!isSafeKey(scope)) continue
        tests[scope] = pickBetterScore(tests[scope], val)
      }
    }
    out.tests = tests
  }

  if (isPlainObject(local.attempts) || isPlainObject(remote.attempts)) {
    const attempts = isPlainObject(local.attempts) ? { ...local.attempts } : {}
    if (isPlainObject(remote.attempts)) {
      for (const [id, n] of Object.entries(remote.attempts)) {
        if (!isSafeKey(id) || !Number.isSafeInteger(n) || n < 0) continue
        attempts[id] = Math.max(Number.isSafeInteger(attempts[id]) ? attempts[id] : 0, n)
      }
    }
    out.attempts = attempts
  }

  if (isPlainObject(local.first) || isPlainObject(remote.first)) {
    const first = isPlainObject(local.first) ? { ...local.first } : {}
    if (isPlainObject(remote.first)) {
      for (const [id, entry] of Object.entries(remote.first)) {
        if (!isSafeKey(id) || !isPlainObject(entry) || !Number.isFinite(entry.at)) continue
        if (!first[id] || !Number.isFinite(first[id].at) || entry.at < first[id].at) {
          first[id] = { at: entry.at, ok: Boolean(entry.ok) }
        }
      }
    }
    out.first = first
  }

  if (isPlainObject(local.applications) || isPlainObject(remote.applications)) {
    const applications = isPlainObject(local.applications) ? { ...local.applications } : {}
    if (isPlainObject(remote.applications)) {
      for (const [slug, entry] of Object.entries(remote.applications)) {
        if (!isSafeKey(slug) || !isPlainObject(entry)) continue
        if (!Object.hasOwn(applications, slug)) applications[slug] = { ...entry }
      }
    }
    out.applications = applications
  }

  if (isPlainObject(local.schedule) || isPlainObject(remote.schedule)) {
    const schedule = isPlainObject(local.schedule) ? { ...local.schedule } : {}
    if (isPlainObject(remote.schedule)) {
      for (const [slug, entry] of Object.entries(remote.schedule)) {
        if (!isSafeKey(slug) || !isPlainObject(entry) || !Number.isFinite(entry.at)) continue
        if (!schedule[slug] || !Number.isFinite(schedule[slug].at) || entry.at > schedule[slug].at) {
          schedule[slug] = { ...entry }
        }
      }
    }
    out.schedule = schedule
  }

  if (isPlainObject(local.vocab) || isPlainObject(remote.vocab)) {
    const vocab = isPlainObject(local.vocab) ? { ...local.vocab } : {}
    if (isPlainObject(remote.vocab)) {
      for (const [k, val] of Object.entries(remote.vocab)) {
        if (!isSafeKey(k)) continue
        vocab[k] = mergeVocabEntry(vocab[k], val)
      }
    }
    out.vocab = vocab
  }

  if (isPlainObject(local.bookmarks) || isPlainObject(remote.bookmarks)) {
    const bookmarks = isPlainObject(local.bookmarks) ? { ...local.bookmarks } : {}
    if (isPlainObject(remote.bookmarks)) {
      for (const [slug, anchor] of Object.entries(remote.bookmarks)) {
        if (!isSafeKey(slug) || typeof anchor !== 'string') continue
        if (!Object.hasOwn(bookmarks, slug)) bookmarks[slug] = anchor
      }
    }
    out.bookmarks = bookmarks
  }

  if (isPlainObject(local.testHistory) || isPlainObject(remote.testHistory)) {
    const testHistory = {}
    const localH = isPlainObject(local.testHistory) ? local.testHistory : {}
    const remoteH = isPlainObject(remote.testHistory) ? remote.testHistory : {}
    for (const scope of new Set([...Object.keys(localH), ...Object.keys(remoteH)])) {
      if (!isSafeKey(scope)) continue
      const merged = mergeTimestampedHistory(
        localH[scope],
        remoteH[scope],
        e => `${e.at}|${e.score}`,
        MAX_TEST_HISTORY,
      )
      if (merged.length) testHistory[scope] = merged
    }
    out.testHistory = testHistory
  }

  if (Array.isArray(local.readiness) || Array.isArray(remote.readiness)) {
    const merged = mergeTimestampedHistory(
      local.readiness,
      remote.readiness,
      e => `${e.at}|${e.mode}|${e.form}`,
      MAX_READINESS_HISTORY,
    )
    if (merged.length) out.readiness = merged
  }

  if (Array.isArray(local.pending) || Array.isArray(remote.pending)) {
    out.pending = [...new Set([
      ...(Array.isArray(local.pending) ? local.pending : []),
      ...(Array.isArray(remote.pending) ? remote.pending : []),
    ])]
  }

  return out
}

const mergeGenericMap = (localObj, remoteObj) => {
  const out = { ...localObj }
  for (const [k, rVal] of Object.entries(remoteObj)) {
    if (!isSafeKey(k)) continue
    if (!Object.hasOwn(out, k)) {
      out[k] = rVal
      continue
    }
    const lVal = out[k]
    if (typeof lVal === 'boolean' && typeof rVal === 'boolean') {
      out[k] = lVal || rVal
    } else if (typeof lVal === 'number' && typeof rVal === 'number' && Number.isFinite(lVal) && Number.isFinite(rVal)) {
      out[k] = Math.max(lVal, rVal)
    } else if (Array.isArray(lVal) && Array.isArray(rVal)) {
      out[k] = [...new Set([...lVal, ...rVal])]
    } else if (isPlainObject(lVal) && isPlainObject(rVal)) {
      const lAt = Number.isFinite(lVal.updatedAt) ? lVal.updatedAt : (Number.isFinite(lVal.at) ? lVal.at : -1)
      const rAt = Number.isFinite(rVal.updatedAt) ? rVal.updatedAt : (Number.isFinite(rVal.at) ? rVal.at : -1)
      out[k] = rAt > lAt ? { ...lVal, ...rVal } : { ...rVal, ...lVal }
    }
  }
  return out
}

/**
 * Non-destructively merges a remote cloud progress map into a local progress map
 * keyed by `polyglotta.*` storage keys. Never mutates inputs, never touches
 * excluded session/config keys, and never blindly overwrites newer or completed
 * local entries.
 */
export function mergeCloudProgressMap(localMap, remoteMap) {
  const out = isPlainObject(localMap) ? { ...localMap } : {}
  if (!isPlainObject(remoteMap)) return out

  for (const [key, remoteVal] of Object.entries(remoteMap)) {
    if (!isSafeKey(key) || !key.startsWith('polyglotta.') || EXCLUDED_CLOUD_SYNC_KEYS.has(key)) continue
    if (!Object.hasOwn(out, key) || out[key] === undefined || out[key] === null) {
      out[key] = remoteVal
      continue
    }
    const localVal = out[key]
    if (key.startsWith('polyglotta.studio.')) {
      const lObj = parseJsonObject(localVal)
      const rObj = parseJsonObject(remoteVal)
      if (lObj && rObj) {
        const merged = mergeStudySnapshot(lObj, rObj)
        out[key] = typeof localVal === 'string' ? JSON.stringify(merged) : merged
      }
      continue
    }
    if (key.startsWith('polyglotta.vocab.')) {
      const lObj = parseJsonObject(localVal)
      const rObj = parseJsonObject(remoteVal)
      if (lObj && rObj) {
        const merged = { ...lObj }
        for (const [k, v] of Object.entries(rObj)) {
          if (!isSafeKey(k)) continue
          merged[k] = mergeVocabEntry(merged[k], v)
        }
        out[key] = typeof localVal === 'string' ? JSON.stringify(merged) : merged
      }
      continue
    }
    if (key.startsWith('polyglotta.listening.')) {
      const lObj = parseJsonObject(localVal)
      const rObj = parseJsonObject(remoteVal)
      if (lObj && rObj) {
        const merged = mergeGenericMap(lObj, rObj)
        out[key] = typeof localVal === 'string' ? JSON.stringify(merged) : merged
      }
      continue
    }
    const lArr = parseJsonArray(localVal)
    const rArr = parseJsonArray(remoteVal)
    if (lArr && rArr) {
      const merged = [...new Set([...lArr, ...rArr])]
      out[key] = typeof localVal === 'string' ? JSON.stringify(merged) : merged
      continue
    }
    // Preserve existing local value for unknown or scalar keys (e.g. UI prefs, placement).
  }
  return out
}

export function reviewQueue(pending, run) {
  const todo=new Set(pending)
  const failed=new Set()
  run.answers.forEach((a,i)=>{
    if (!a.ok) failed.add(run.queue[i].slug)
  })
  if (run.mode==='review') for (const ref of run.queue) todo.delete(ref.slug)
  return [...new Set([...todo,...failed])]
}

export function analyzeChapterMistakes(run) {
  if (!run || !Array.isArray(run.queue) || !Array.isArray(run.answers)) return []
  const bySlug = new Map()
  const len = Math.min(run.queue.length, run.answers.length)
  for (let i = 0; i < len; i++) {
    const ref = run.queue[i]
    const answer = run.answers[i]
    if (!ref?.slug || !answer) continue
    const entry = bySlug.get(ref.slug) || { slug: ref.slug, count: 0, total: 0 }
    entry.total++
    if (!answer.ok) entry.count++
    bySlug.set(ref.slug, entry)
  }
  return [...bySlug.values()]
    .filter(entry => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
}
