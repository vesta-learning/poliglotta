import { groupBy, sortedCopy } from '../ui/compat.js'
import { isRenderableAssessmentItem } from './assessment-rules.mjs'

export const finalSize = (lessons) => Math.max(100, lessons * 2)

// Preserve both dedicated exam items for every objective. Rotate the extra
// questions across objectives and families, without padding with duplicates.
export function finalQueue(path, lessons, shuffle) {
  const queue = []
  const pools = []
  for (const { slug } of shuffle(path)) {
    for (const index of [2, 3]) queue.push({ slug, index, flip: Math.random() < 0.5 })
    const groups = groupBy(shuffle(lessons[slug].questions), (q) => q.family || q.id)
    pools.push({ slug, groups: [...groups.values()] })
  }
  const size = finalSize(path.length)
  while (queue.length < size) {
    const before = queue.length
    for (const { slug, groups } of pools) {
      if (!groups.length) continue
      const group = groups.shift()
      const { id } = group.pop()
      if (group.length) groups.push(group)
      queue.push({ slug, id })
      if (queue.length === size) break
    }
    if (before === queue.length) throw Error('Insufficient questions for final')
  }
  return queue
}

export function sample(bank, size, shuffle, written = 0) {
  const selected = []
  for (const [level, items] of Object.entries(bank)) {
    const seen = new Set()
    const counts = new Map()
    for (const [typed, count] of [
      [true, written],
      [false, size - written],
    ]) {
      const pool = shuffle(items.filter((q) => Boolean(q.accept) === typed))
      const topics = shuffle([...groupBy(pool, (q) => q.slug).values()])
      for (let n = 0; n < count; n++) {
        // Stable ties retain the random order. Cover smaller chapters too.
        topics.sort(([a],[b]) => Number(seen.has(a.slug))-Number(seen.has(b.slug)) ||
          (counts.get(a.chapter)||0)-(counts.get(b.chapter)||0))
        const group = topics.shift()
        if (!group) throw Error('Insufficient placement questions for ' + level)
        const q = group.pop()
        counts.set(q.chapter,(counts.get(q.chapter)||0)+1)
        seen.add(q.slug)
        selected.push({ ...q, level, options: shuffle((q.options || []).map((_, i) => i)) })
        if (group.length) topics.push(group)
      }
    }
  }
  return shuffle(selected)
}

export function assess(levels, questions, answers) {
  if (questions.length !== answers.length) throw Error('Incomplete assessment')
  const results = levels.map((level) => {
    const rows = questions.flatMap((q, i) =>
      q.level === level ? [{ slug: q.slug, chapter:q.chapter, typed:!!q.accept, ok: q.answer === answers[i] }] : [],
    )
    if (!rows.length) throw Error('Missing level')
    const correct = rows.filter((q) => q.ok).length
    const breakdown = [false,true].map(typed=>{
      const part=rows.filter(q=>q.typed===typed)
      return {total:part.length,correct:part.filter(q=>q.ok).length}
    })
    const credited=[]
    for(const [chapter,group] of groupBy(rows,q=>q.chapter)){
      if(chapter && group.length>=3 && group.every(q=>q.ok) && group.some(q=>q.typed))
        credited.push(...new Set(group.map(q=>q.slug)))
    }
    return {
      breakdown, credited,
      level,
      correct,
      total: rows.length,
      passed: correct >= Math.ceil(rows.length * (breakdown[1].total ? 0.85 : 0.8)) && breakdown.every(r=>r.correct>=Math.ceil(r.total*0.8)),
      review: [...new Set(rows.filter((q) => !q.ok).map((q) => q.slug))],
    }
  })
  return { results, next: results.find((row) => !row.passed)?.level ?? null }
}

const POLIGLOTTA_EXAM_PROV = Object.freeze({
  source: 'poliglotta',
  license: 'CC-BY-4.0',
  bank: 'curriculum-exam-v1',
})

const POLIGLOTTA_PRACTICE_PROV = Object.freeze({
  source: 'poliglotta',
  license: 'CC-BY-4.0',
  bank: 'curriculum-practice-v1',
})

function normalizeStemKey(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function completedStemOf(item) {
  if (!item || typeof item.prompt !== 'string') return ''
  if (item.type === 'mcq' && Array.isArray(item.options) && Number.isInteger(item.answer)) {
    return item.prompt.replace('___', item.options[item.answer] || '')
  }
  if (item.type === 'multi-gap' && Array.isArray(item.blanks)) {
    let i = 0
    return item.prompt.replace(/___/g, () => item.blanks[i++]?.accept?.[0] || '')
  }
  if (item.type === 'gap' && Array.isArray(item.accept)) {
    if (item.task === 'order') return item.accept[0] || item.prompt
    return item.prompt.replace('___', item.accept[0] || '')
  }
  if (item.type === 'error-id' && Array.isArray(item.accept) && Number.isInteger(item.wrong_token)) {
    const words = item.prompt.trim().split(/\s+/)
    words[item.wrong_token] = item.accept[0] || words[item.wrong_token]
    return words.join(' ')
  }
  return item.prompt
}

export function filterSupportedItems(items) {
  if (!Array.isArray(items)) return []
  return items.filter(isRenderableAssessmentItem)
}

function itemFormatKey(item) {
  if (item.type === 'multi-gap') return 'multi-gap-' + (item.mode || 'type')
  if (item.type === 'gap' && item.task) return item.task
  return item.type || 'unknown'
}

function itemSource(item) {
  return item?.provenance?.source === 'universalcefr' ? 'universalcefr' : 'poliglotta'
}

/**
 * Unifies the structured assessment bank, dedicated exam items, and practice bank
 * for a single CEFR level, deduplicating by completed stem while keeping provenance.
 */
export function buildLevelAssessmentPool(data) {
  const path = Array.isArray(data?.path) ? data.path : []
  const chapterBySlug = new Map(path.map((r) => [r.slug, r.chapter]))
  const pool = []
  const seenStems = new Set()

  const pushUnique = (entry) => {
    if (!isRenderableAssessmentItem(entry.item)) return
    const key = normalizeStemKey(completedStemOf(entry.item))
    if (key && seenStems.has(key)) return
    if (key) seenStems.add(key)
    pool.push(entry)
  }

  // 1. Priority tier 0: rich multi-format Poliglotta / UniversalCEFR assessment bank
  for (const raw of data?.assessmentBank || []) {
    pushUnique({
      ref: { slug: raw.slug, bankId: raw.id, flip: raw.type === 'mcq' ? false : undefined },
      id: raw.id,
      slug: raw.slug,
      chapter: chapterBySlug.get(raw.slug) || '',
      priority: 0,
      format: itemFormatKey(raw),
      source: itemSource(raw),
      item: raw,
    })
  }

  // 2. Priority tier 1: dedicated curriculum exam items (final-only indices 2-3 first, then 0-1)
  for (const { slug, chapter } of path) {
    const rows = data?.exam?.[slug] || []
    for (const index of [2, 3, 0, 1]) {
      const tuple = rows[index]
      if (!tuple) continue
      const [prompt, correct, wrong] = tuple
      const item = {
        id: slug + '-exam-' + index,
        type: 'mcq',
        prompt,
        options: [correct, wrong],
        answer: 0,
        provenance: POLIGLOTTA_EXAM_PROV,
      }
      pushUnique({
        ref: { slug, index, flip: Math.random() < 0.5 },
        id: item.id,
        slug,
        chapter,
        priority: index >= 2 ? 1 : 2,
        format: 'mcq',
        source: 'poliglotta',
        item,
      })
    }
  }

  // 3. Priority tier 3: practice bank questions
  for (const { slug, chapter } of path) {
    for (const q of data?.en?.[slug]?.questions || []) {
      const item = q.provenance ? q : { ...q, provenance: POLIGLOTTA_PRACTICE_PROV }
      pushUnique({
        ref: { slug, id: q.id },
        id: q.id,
        slug,
        chapter,
        priority: 3,
        format: itemFormatKey(item),
        source: itemSource(item),
        item,
      })
    }
  }

  return pool
}

function defaultShuffle(list) {
  const copy = list.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Selects a balanced, stratified assessment queue supporting:
 * - form: 'fresh' (unseen-first, priority bank first), 'set-a', 'set-b', 'set-c' (disjoint partitions)
 * - sourceFilter: 'all' | 'poliglotta' | 'universalcefr'
 */
export function pickLevelAssessment({
  pool,
  path = [],
  attempts = {},
  size = 50,
  form = 'fresh',
  sourceFilter = 'all',
  shuffle = defaultShuffle,
}) {
  const eligible = (Array.isArray(pool) ? pool : []).filter((entry) => {
    if (!entry || !isRenderableAssessmentItem(entry.item)) return false
    if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false
    return true
  })

  const bySource = { poliglotta: 0, universalcefr: 0 }
  const byFormat = {}
  let unseenRemaining = 0
  for (const e of eligible) {
    bySource[e.source] = (bySource[e.source] || 0) + 1
    byFormat[e.format] = (byFormat[e.format] || 0) + 1
    if (!attempts[e.id]) unseenRemaining++
  }

  const targetSize = Math.min(Math.max(1, size), eligible.length)
  if (targetSize === 0 || eligible.length === 0) {
    return {
      queue: [],
      stats: { totalAvailable: 0, unseenRemaining: 0, bySource, byFormat },
    }
  }

  const isDeterministicSet = form === 'set-a' || form === 'set-b' || form === 'set-c'
  const setIndex = form === 'set-a' ? 0 : form === 'set-b' ? 1 : form === 'set-c' ? 2 : -1
  const setStride = eligible.length >= targetSize * 3 ? 3 : 2

  // Partition deterministically for Set A/B/C so subsets stay maximally disjoint.
  let primaryCandidates = eligible
  let fallbackCandidates = []
  if (isDeterministicSet) {
    const sorted = sortedCopy(eligible, (a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
    const buckets = new Map()
    for (const e of sorted) {
      const k = `${e.priority}|${e.format}`
      if (!buckets.has(k)) buckets.set(k, [])
      buckets.get(k).push(e)
    }
    primaryCandidates = []
    for (const list of buckets.values()) {
      list.forEach((e, idx) => {
        const picked =
          setStride === 2 && form === 'set-c'
            ? Math.floor(idx / 2) % 2 === 1
            : idx % setStride === setIndex % setStride
        if (picked) primaryCandidates.push(e)
        else fallbackCandidates.push(e)
      })
    }
  }

  const orderPool = (list) => {
    const work = isDeterministicSet ? list.slice() : shuffle(list)
    return work.sort((a, b) => {
      if (form === 'fresh') {
        const ua = attempts[a.id] ? 1 : 0
        const ub = attempts[b.id] ? 1 : 0
        if (ua !== ub) return ua - ub
      }
      if (a.priority !== b.priority) return a.priority - b.priority
      return 0
    })
  }

  const chapterOrder = [...new Set(path.map((r) => r.chapter))]
  const selectBalanced = (candidates, limit, pickedSet, chapterCounts, formatCounts) => {
    const ordered = orderPool(candidates)
    const remaining = ordered.filter((e) => !pickedSet.has(e.id))
    const out = []

    // Round-robin across format + unseen chapter preference while honoring priority
    while (out.length < limit && remaining.length > 0) {
      let bestIdx = 0
      let bestScore = Number.POSITIVE_INFINITY
      for (let i = 0; i < remaining.length; i++) {
        const e = remaining[i]
        const prioWeight = form === 'fresh' ? (attempts[e.id] ? 1000 : 0) + e.priority * 100 : e.priority * 100
        const chLoad = chapterCounts.get(e.chapter) || 0
        const fmtLoad = formatCounts.get(e.format) || 0
        const score = prioWeight + fmtLoad * 4 + chLoad * 2
        if (score < bestScore) {
          bestScore = score
          bestIdx = i
        }
      }
      const [chosen] = remaining.splice(bestIdx, 1)
      pickedSet.add(chosen.id)
      chapterCounts.set(chosen.chapter, (chapterCounts.get(chosen.chapter) || 0) + 1)
      formatCounts.set(chosen.format, (formatCounts.get(chosen.format) || 0) + 1)
      out.push(chosen)
    }
    return out
  }

  const pickedSet = new Set()
  const chapterCounts = new Map(chapterOrder.map((c) => [c, 0]))
  const formatCounts = new Map()
  let chosen = selectBalanced(primaryCandidates, targetSize, pickedSet, chapterCounts, formatCounts)
  if (chosen.length < targetSize && fallbackCandidates.length > 0) {
    chosen = chosen.concat(
      selectBalanced(fallbackCandidates, targetSize - chosen.length, pickedSet, chapterCounts, formatCounts),
    )
  }

  const finalList = isDeterministicSet
    ? sortedCopy(chosen, (a, b) => a.chapter.localeCompare(b.chapter) || a.id.localeCompare(b.id))
    : shuffle(chosen)

  return {
    queue: finalList.map((e) => ({ ...e.ref })),
    stats: {
      totalAvailable: eligible.length,
      unseenRemaining,
      bySource,
      byFormat,
    },
  }
}

function classifySkillBucket(item) {
  if (!item) return 'recognition'
  if (item.type === 'mcq') return 'recognition'
  if (item.type === 'multi-gap') {
    const mode = item.mode || (item.blanks?.every((b) => Array.isArray(b.options)) ? 'select' : 'type')
    if (mode === 'select') return 'recognition'
    if (mode === 'bank') return 'controlled'
    return 'production'
  }
  if (item.type === 'order' || item.task === 'order') return 'controlled'
  return 'production'
}

/**
 * Evaluates whether a learner is ready to pass a CEFR level based on overall
 * accuracy, active production performance, provenance counts, and chapter gaps.
 */
export function evaluateLevelReadiness(items, answers, path = []) {
  const len = Math.min(items.length, answers.length)
  const chapterBySlug = new Map(path.map((r) => [r.slug, r.chapter]))
  const chapterOrder = [...new Set(path.map((r) => r.chapter))]

  const categories = {
    recognition: { correct: 0, total: 0, pct: 0 },
    controlled: { correct: 0, total: 0, pct: 0 },
    production: { correct: 0, total: 0, pct: 0 },
  }
  const bySource = {
    poliglotta: { correct: 0, total: 0 },
    universalcefr: { correct: 0, total: 0 },
  }
  const chapterStats = new Map()
  const missedBySlug = new Map()

  let correct = 0
  for (let i = 0; i < len; i++) {
    const item = items[i]
    const ans = answers[i]
    const ok = Boolean(ans?.ok)
    if (ok) correct++

    const bucket = classifySkillBucket(item)
    categories[bucket].total++
    if (ok) categories[bucket].correct++

    const src = itemSource(item)
    bySource[src].total++
    if (ok) bySource[src].correct++

    const slug = item?.slug || ''
    const ch = item?.chapter || chapterBySlug.get(slug) || ''
    if (ch) {
      const entry = chapterStats.get(ch) || { chapter: ch, correct: 0, total: 0, pct: 0, missedSlugs: new Set() }
      entry.total++
      if (ok) entry.correct++
      else if (slug) entry.missedSlugs.add(slug)
      chapterStats.set(ch, entry)
    }
    if (!ok && slug) {
      missedBySlug.set(slug, (missedBySlug.get(slug) || 0) + 1)
    }
  }

  const pct = len ? Math.round((correct / len) * 100) : 0
  for (const key of Object.keys(categories)) {
    const c = categories[key]
    c.pct = c.total ? Math.round((c.correct / c.total) * 100) : 0
  }

  const activeTotal = categories.controlled.total + categories.production.total
  const activeCorrect = categories.controlled.correct + categories.production.correct
  const activePct = activeTotal ? Math.round((activeCorrect / activeTotal) * 100) : 100

  let status = 'needs-work'
  if (len > 0 && pct >= 85 && activePct >= 80) status = 'ready'
  else if (len > 0 && pct >= 70) status = 'borderline'

  const chapters = []
  for (const ch of chapterOrder) {
    if (!chapterStats.has(ch)) continue
    const e = chapterStats.get(ch)
    chapters.push({
      chapter: e.chapter,
      correct: e.correct,
      total: e.total,
      pct: e.total ? Math.round((e.correct / e.total) * 100) : 0,
      missedSlugs: [...e.missedSlugs],
    })
  }
  for (const [ch, e] of chapterStats) {
    if (chapterOrder.includes(ch)) continue
    chapters.push({
      chapter: e.chapter,
      correct: e.correct,
      total: e.total,
      pct: e.total ? Math.round((e.correct / e.total) * 100) : 0,
      missedSlugs: [...e.missedSlugs],
    })
  }

  const weakSlugs = [...missedBySlug.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([slug]) => slug)

  return {
    correct,
    total: len,
    pct,
    activePct,
    categories,
    bySource,
    chapters,
    status,
    weakSlugs,
  }
}
