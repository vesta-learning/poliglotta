// Language-agnostic assessment bank schema, rights-gated loader, and
// single-source-of-truth question-type statistics across all courses & frameworks.
// Keeps Poliglotta original items (CC BY 4.0) physically separated from
// UniversalCEFR partner/research items for every language.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { LESSONS as DE_LESSONS } from '../landing/german-preview.mjs'
import { makeLevel, variants as EN_VARIANTS } from './practice.mjs'
import { SUPPORTED_ASSESSMENT_TYPES, isRenderableAssessmentItem } from './assessment-rules.mjs'

export { SUPPORTED_ASSESSMENT_TYPES, isRenderableAssessmentItem }

export const VALID_LEVELS = Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])

export const FRAMEWORK_LEVELS = Object.freeze({
  cefr: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']),
  jlpt: Object.freeze(['N5', 'N4', 'N3', 'N2', 'N1']),
  hsk: Object.freeze(['1', '2', '3', '4', '5', '6']),
  trki: Object.freeze(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']),
})

const VALID_SKILLS = new Set(['grammar', 'usage', 'syntax', 'discourse', 'precision'])

/**
 * Validates an entire provenance-separated assessment bank JSON object.
 * Language- and framework-agnostic: accepts any `validLevels` and `requiredExplainLocales`.
 * @param {any} bank
 * @param {{ validLevels?: readonly string[], validSlugsByLevel?: Record<string, Set<string>>, expectedSource?: string, requiredExplainLocales?: string[] }} [options]
 */
export function validateAssessmentBank(
  bank,
  {
    validLevels = VALID_LEVELS,
    validSlugsByLevel,
    expectedSource,
    requiredExplainLocales = ['it', 'en'],
  } = {},
) {
  const errors = []
  if (!bank || typeof bank !== 'object') {
    throw new Error(`Invalid assessment bank (${expectedSource || 'unknown'}): expected object`)
  }
  if (bank.schema_version !== 1) errors.push('schema_version must be 1')
  if (expectedSource && bank.source !== expectedSource) {
    errors.push(`source must be "${expectedSource}"`)
  }
  if (typeof bank.license !== 'string' || !bank.license.trim()) errors.push('missing license')
  if (!Array.isArray(bank.items)) {
    errors.push('items must be an array')
    throw new Error(`Assessment bank validation failed (${expectedSource || bank.source}): ${errors.join('; ')}`)
  }

  const source = expectedSource || bank.source
  const levelList = Array.isArray(validLevels) ? validLevels : [...VALID_LEVELS]
  const seenIds = new Set()

  for (const item of bank.items) {
    const label = item?.id || '<unknown>'
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: not an object`)
      continue
    }
    if (typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id)) {
      errors.push(`${label}: invalid id`)
    } else if (seenIds.has(item.id)) {
      errors.push(`${label}: duplicate id`)
    } else {
      seenIds.add(item.id)
    }
    if (!levelList.includes(item.level)) {
      errors.push(`${label}: invalid level "${item.level}" (expected one of ${levelList.join(', ')})`)
    } else if (validSlugsByLevel) {
      const validSet = validSlugsByLevel[item.level]
      if (!validSet || !validSet.has(item.slug)) {
        errors.push(`${label}: unknown slug "${item.slug}" for level ${item.level}`)
      }
    }
    if (!Number.isInteger(item.difficulty) || item.difficulty < 1 || item.difficulty > 5) {
      errors.push(`${label}: difficulty must be integer 1..5`)
    }
    if (!VALID_SKILLS.has(item.skill)) {
      errors.push(`${label}: invalid skill "${item.skill}"`)
    }
    const prov = item.provenance
    if (!prov || typeof prov !== 'object') {
      errors.push(`${label}: missing provenance`)
    } else {
      if (source && prov.source !== source) {
        errors.push(`${label}: provenance.source must be "${source}"`)
      }
      if (typeof prov.license !== 'string' || !prov.license.trim()) {
        errors.push(`${label}: missing provenance.license`)
      }
      if (source === 'universalcefr') {
        if (!/^UniversalCEFR\/[A-Za-z0-9._-]+$/.test(prov.datasetId || '')) {
          errors.push(`${label}: universalcefr requires valid datasetId`)
        }
        if (!/^[0-9a-f]{40}$/.test(prov.revision || '')) {
          errors.push(`${label}: universalcefr requires 40-char commit revision`)
        }
      }
    }
    if (!isRenderableAssessmentItem(item)) {
      errors.push(`${label}: item is not renderable in browser (${item.type})`)
    }
    for (const lang of requiredExplainLocales) {
      const d = item.didactic?.[lang]
      if (!d || typeof d !== 'object') {
        errors.push(`${label}: missing didactic.${lang}`)
        continue
      }
      for (const field of ['rule', 'why', 'contrast', 'tip']) {
        if (typeof d[field] !== 'string' || !d[field].trim()) {
          errors.push(`${label}: missing didactic.${lang}.${field}`)
        }
      }
    }
  }

  if (errors.length) {
    throw new Error(
      `Assessment bank validation failed (${source || 'unknown'}):\n` + errors.slice(0, 20).join('\n'),
    )
  }
  return true
}

function emptyBank(langCode, source) {
  return {
    schema_version: 1,
    language: langCode,
    source,
    license: source === 'universalcefr' ? 'Upstream per-dataset (see docs/universalcefr-rights.json)' : 'CC-BY-4.0',
    status: source === 'universalcefr' ? 'awaiting_author_permission' : 'empty',
    learner_display_allowed: source !== 'universalcefr',
    items: [],
  }
}

/**
 * Loads physically separated Poliglotta and UniversalCEFR assessment banks for any language.
 * Returns a clean empty structure when a language does not yet have `sources/<lang>/assessments/`.
 * UniversalCEFR items are strictly excluded unless `learner_display_allowed === true`.
 */
export async function loadCourseAssessmentBanks(langCode, rootDir = '.') {
  const code = String(langCode || '').trim().toLowerCase()
  const dir = join(rootDir, 'sources', code, 'assessments')
  const poliglottaPath = join(dir, `poliglotta-${code}.json`)
  const universalPath = join(dir, `universalcefr-${code}.json`)

  const poliglottaBank = existsSync(poliglottaPath)
    ? JSON.parse(await readFile(poliglottaPath, 'utf8'))
    : emptyBank(code, 'poliglotta')
  const universalBank = existsSync(universalPath)
    ? JSON.parse(await readFile(universalPath, 'utf8'))
    : emptyBank(code, 'universalcefr')

  const poliglotta = (poliglottaBank.items || []).filter(isRenderableAssessmentItem)
  const universalcefr =
    universalBank.learner_display_allowed === true
      ? (universalBank.items || []).filter(isRenderableAssessmentItem)
      : []

  return {
    language: code,
    poliglottaBank,
    universalBank,
    poliglotta,
    universalcefr,
    meta: {
      poliglottaCount: poliglotta.length,
      universalcefrCount: universalcefr.length,
      universalcefrStatus: universalBank.status || 'awaiting_author_permission',
      universalcefrLearnerDisplay: universalBank.learner_display_allowed === true,
    },
  }
}

export async function loadEnglishAssessmentBanks(rootDir = '.') {
  return loadCourseAssessmentBanks('en', rootDir)
}

function emptyStatsRow(language, level) {
  return {
    language,
    level,
    mcq3Plus: 0,
    mcq2: 0,
    mgBank: 0,
    mgSelect: 0,
    mgType: 0,
    gap: 0,
    order: 0,
    transform: 0,
    errorId: 0,
    total: 0,
    assessmentBankCount: 0,
    gaps: [],
  }
}

function addItemToRow(row, q, fromAssessmentBank = false) {
  if (!q || typeof q !== 'object') return
  row.total++
  if (fromAssessmentBank) row.assessmentBankCount++
  if (q.type === 'mcq') {
    const optCount = Array.isArray(q.options) ? q.options.length : 0
    if (optCount >= 3) row.mcq3Plus++
    else row.mcq2++
    return
  }
  if (q.type === 'multi-gap') {
    const mode = q.mode || (Array.isArray(q.blanks) && q.blanks.every((b) => Array.isArray(b.options)) ? 'select' : 'type')
    if (mode === 'bank') row.mgBank++
    else if (mode === 'select') row.mgSelect++
    else row.mgType++
    return
  }
  if (q.type === 'order' || (q.type === 'gap' && q.task === 'order')) {
    row.order++
    return
  }
  if (q.type === 'gap' && q.task === 'transform') {
    row.transform++
    return
  }
  if (q.type === 'gap') {
    row.gap++
    return
  }
  if (q.type === 'error-id') {
    row.errorId++
    return
  }
}

function computeGaps(row) {
  const gaps = []
  if (row.total === 0) return ['empty']
  if (row.mcq3Plus === 0) gaps.push('no-3-4opt-mcq')
  if (row.mgBank + row.mgSelect + row.mgType === 0) gaps.push('no-multi-gap')
  if (row.errorId === 0) gaps.push('no-error-id')
  if (row.gap === 0 && row.mgType === 0) gaps.push('no-typed-gap')
  if (row.mcq2 > 0 && row.mcq2 / row.total >= 0.35) gaps.push('heavy-2opt-mcq')
  if (row.assessmentBankCount === 0) gaps.push('no-assessment-bank')
  return gaps
}

function sumRows(language, level, list) {
  const out = emptyStatsRow(language, level)
  for (const r of list) {
    out.mcq3Plus += r.mcq3Plus
    out.mcq2 += r.mcq2
    out.mgBank += r.mgBank
    out.mgSelect += r.mgSelect
    out.mgType += r.mgType
    out.gap += r.gap
    out.order += r.order
    out.transform += r.transform
    out.errorId += r.errorId
    out.total += r.total
    out.assessmentBankCount += r.assessmentBankCount
  }
  out.gaps = computeGaps(out)
  return out
}

function loadCsvCurriculum(rulesCsvPath) {
  const lines = readFileSync(rulesCsvPath, 'utf8').trim().split(/\r?\n/).slice(1)
  return lines.map((line) => {
    const parts = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        parts.push(cur)
        cur = ''
      } else {
        cur += ch
      }
    }
    parts.push(cur)
    const [level, slug, prerequisites, objective, , , , chapter, example] = parts
    return { level, slug, prerequisites, objective, chapter, example }
  })
}

function loadAssessmentBankSync(langCode, rootDir) {
  const dir = join(rootDir, 'sources', langCode, 'assessments')
  const items = []
  const pgPath = join(dir, `poliglotta-${langCode}.json`)
  if (existsSync(pgPath)) {
    const parsed = JSON.parse(readFileSync(pgPath, 'utf8'))
    for (const item of parsed.items || []) {
      if (isRenderableAssessmentItem(item)) items.push(item)
    }
  }
  const ucPath = join(dir, `universalcefr-${langCode}.json`)
  if (existsSync(ucPath)) {
    const parsed = JSON.parse(readFileSync(ucPath, 'utf8'))
    if (parsed.learner_display_allowed === true) {
      for (const item of parsed.items || []) {
        if (isRenderableAssessmentItem(item)) items.push(item)
      }
    }
  }
  return items
}

/**
 * Single source of truth for question counts across every active course, level, and question type.
 * Combines curriculum practice banks, dedicated chapter/final exam tuples, and `sources/<iso>/assessments/`.
 */
export function collectCourseQuestionStats(rootDir = '.', onBinary = null) {
  function count(row, question, bank, slug, id, file) {
    addItemToRow(row, question, bank)
    if (question.type === 'mcq' && question.options?.length === 2) {
      onBinary?.(row.language, row.level, slug, id, file)
    }
  }
  const root = resolve(rootDir)
  const rowMap = new Map()
  const getRow = (lang, level) => {
    const key = `${lang}:${level}`
    if (!rowMap.has(key)) rowMap.set(key, emptyStatsRow(lang, level))
    return rowMap.get(key)
  }

  // 1. English (en): A1 YAML + assessment.json, A2-C2 makeLevel() + exam tuples, plus assessment bank
  const enRulesPath = join(root, 'sources', 'en', 'rules.csv')
  if (existsSync(enRulesPath)) {
    const curriculum = loadCsvCurriculum(enRulesPath)
    const a1Slugs = new Set(curriculum.filter((r) => r.level === 'A1').map((r) => r.slug))

    // A1 practice YAML
    const qDir = join(root, 'content', 'en', 'questions')
    if (existsSync(qDir)) {
      const a1Row = getRow('en', 'A1')
      for (const file of readdirSync(qDir).sort()) {
        if (!file.endsWith('.yaml')) continue
        const slug = file.slice(0, -5)
        if (!a1Slugs.has(slug)) continue
        const parsed = parseYaml(readFileSync(join(qDir, file), 'utf8'))
        for (const q of parsed?.questions || []) count(a1Row, q, false, slug, q.id, 'content/en/questions/'+file)
      }
    }

    // A1 dedicated exam items (sources/en/assessment.json -> 2-opt MCQ)
    const a1ExamPath = join(root, 'sources', 'en', 'assessment.json')
    if (existsSync(a1ExamPath)) {
      const a1Row = getRow('en', 'A1')
      const a1Exam = JSON.parse(readFileSync(a1ExamPath, 'utf8'))
      for (const [slug, tuples] of Object.entries(a1Exam.questions || {})) {
        if (!a1Slugs.has(slug)) continue
        for (const [i, tuple] of (tuples || []).entries()) {
          count(a1Row, { type: 'mcq', options: tuple.slice(1) }, false, slug, slug+'-exam-'+i, 'sources/en/assessment.json')
        }
      }
    }

    // A2-C2 generated practice & dedicated exams via the exact live makeLevel() engine
    const pilot = {}
    for (const lvl of Object.keys(EN_VARIANTS)) {
      const pPath = join(root, 'sources', 'en', 'pilot', `${lvl}.json`)
      if (existsSync(pPath)) Object.assign(pilot, JSON.parse(readFileSync(pPath, 'utf8')))
    }
    const contrastsPath = join(root, 'sources', 'en', 'practice', 'contrasts.txt')
    const contrasts = existsSync(contrastsPath)
      ? Object.fromEntries(
          readFileSync(contrastsPath, 'utf8')
            .trim()
            .split(/\r?\n/)
            .map((line) => line.split('|')),
        )
      : {}
    const notes = new Map(Object.keys(pilot).map((id) => [id, { it: '', en: '' }]))
    const cuesPath = join(root, 'sources', 'en', 'practice', 'c2-cues.txt')
    const cues = new Map()
    if (existsSync(cuesPath)) {
      let group
      for (const line of readFileSync(cuesPath, 'utf8').trim().split(/\r?\n/)) {
        if (!line.includes('|')) {
          group = []
          cues.set(line, group)
        } else if (group) {
          const [hint, it, en] = line.split('|')
          group.push({ it: `«${hint}» · ${it}`, en: `“${hint}” · ${en}` })
        }
      }
    }

    for (const lvl of Object.keys(EN_VARIANTS)) {
      const srcPath = join(root, 'sources', 'en', 'practice', `${lvl}.txt`)
      if (!existsSync(srcPath)) continue
      const sourceText = readFileSync(srcPath, 'utf8')
      const built = makeLevel(lvl, curriculum, pilot, sourceText, contrasts, notes, cues)
      const row = getRow('en', lvl)
      for (const { slug } of built.path) {
        for (const q of built.en[slug]?.questions || []) count(row, q, false, slug, q.id, 'sources/en/practice/'+lvl+'.txt')
        for (const [i, tuple] of (built.exam[slug] || []).entries()) {
          count(row, { type: 'mcq', options: tuple.slice(1) }, false, slug, slug+'-exam-'+i, 'sources/en/practice/'+lvl+'.txt')
        }
      }
    }
  }

  // 2. German (de): starter lessons from scripts/landing/german-preview.mjs
  for (const l of DE_LESSONS) {
    const row = getRow('de', l.level)
    const file = 'scripts/landing/german-preview.mjs'
    count(row, { type: 'mcq', options: l.options }, false, l.id, l.id+'-quiz', file)
    for (const [i,p] of (l.practice || []).entries()) count(row, { type: 'mcq', options: p.options }, false, l.id, l.id+'-p'+(i+1), file)
    const examItems = l.examItems?.length ? l.examItems : [{ options: l.options }]
    for (const [i,ex] of examItems.entries()) count(row, { type: 'mcq', options: ex.options }, false, l.id, l.id+'-exam-'+i, file)
  }

  // 3. Dedicated assessment banks discovered automatically across all `sources/<iso>/assessments/`
  const sourcesDir = join(root, 'sources')
  if (existsSync(sourcesDir)) {
    for (const entry of readdirSync(sourcesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory() || entry.name === 'common') continue
      const lang = entry.name
      const items = loadAssessmentBankSync(lang, root)
      for (const item of items) {
        count(getRow(lang, item.level), item, true, item.slug, item.id, 'sources/'+lang+'/assessments/')
      }
    }
  }

  const levelRank = (lvl) => {
    const idx = VALID_LEVELS.indexOf(lvl)
    return idx >= 0 ? idx : 99
  }
  const rows = [...rowMap.values()]
    .map((r) => ({ ...r, gaps: computeGaps(r) }))
    .sort((a, b) => a.language.localeCompare(b.language) || levelRank(a.level) - levelRank(b.level) || a.level.localeCompare(b.level))

  /** @type {Record<string, ReturnType<typeof emptyStatsRow>>} */
  const byLanguage = {}
  const languages = [...new Set(rows.map((r) => r.language))]
  for (const lang of languages) {
    byLanguage[lang] = sumRows(lang, 'ALL', rows.filter((r) => r.language === lang))
  }
  const grandTotal = sumRows('all', 'ALL', rows)

  return {
    languages,
    rows,
    byLanguage,
    grandTotal,
  }
}
