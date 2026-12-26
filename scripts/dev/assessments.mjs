#!/usr/bin/env node
// Multi-language assessment bank CLI:
//   node scripts/dev/assessments.mjs stats
//   node scripts/dev/assessments.mjs check
//   node scripts/dev/assessments.mjs init --lang <iso> [--framework cefr|jlpt|hsk|trki] [--force]

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  collectCourseQuestionStats,
  FRAMEWORK_LEVELS,
  validateAssessmentBank,
} from '../studio/assessment-banks.mjs'

const ROOT = resolve('.')
const [cmd = 'stats', ...rest] = process.argv.slice(2)

function parseFlag(args, name, fallback = null) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name && args[i + 1]) return args[i + 1]
    if (args[i].startsWith(name + '=')) return args[i].slice(name.length + 1)
  }
  return fallback
}

function loadEnSlugsByLevel() {
  const rulesPath = join(ROOT, 'sources', 'en', 'rules.csv')
  if (!existsSync(rulesPath)) return undefined
  const out = {}
  for (const line of readFileSync(rulesPath, 'utf8').trim().split(/\r?\n/).slice(1)) {
    const [lvl, slug] = line.split(',')
    if (lvl && slug) (out[lvl] ||= new Set()).add(slug)
  }
  return out
}

function formatTableRow(r) {
  return {
    course: r.language.toUpperCase(),
    level: r.level,
    'MCQ 3-4': r.mcq3Plus,
    'MCQ 2': r.mcq2,
    'MG drag': r.mgBank,
    'MG sel': r.mgSelect,
    'MG type': r.mgType,
    gap: r.gap,
    order: r.order,
    transform: r.transform,
    'error-id': r.errorId,
    bank: r.assessmentBankCount,
    total: r.total,
    gaps: r.gaps.length ? r.gaps.join(', ') : '—',
  }
}

function runStats() {
  const stats = collectCourseQuestionStats(ROOT)
  console.log('\nPoliglotta Question Bank Statistics (per course, level & format)\n')
  console.table([
    ...stats.rows.map(formatTableRow),
    ...stats.languages.map((lang) => formatTableRow(stats.byLanguage[lang])),
    formatTableRow(stats.grandTotal),
  ])
  const gapRows = stats.rows.filter((r) => r.gaps.length > 0)
  if (gapRows.length) {
    console.log('Focus / gaps detected:')
    for (const r of gapRows) {
      console.log(`  - ${r.language.toUpperCase()} ${r.level}: ${r.gaps.join(', ')}`)
    }
    console.log('')
  }
}

function runCheck() {
  const sourcesDir = join(ROOT, 'sources')
  if (!existsSync(sourcesDir)) {
    console.log('No sources/ directory found.')
    return
  }
  let checked = 0
  let itemsTotal = 0
  for (const entry of readdirSync(sourcesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || entry.name === 'common') continue
    const lang = entry.name
    const dir = join(sourcesDir, lang, 'assessments')
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith('.json')) continue
      const bank = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      const expectedSource = file.startsWith('universalcefr-')
        ? 'universalcefr'
        : file.startsWith('poliglotta-')
          ? 'poliglotta'
          : bank.source
      const fwKey = String(bank.framework || 'cefr').toLowerCase()
      const validLevels = FRAMEWORK_LEVELS[fwKey] || FRAMEWORK_LEVELS.cefr
      const validSlugsByLevel = lang === 'en' ? loadEnSlugsByLevel() : undefined
      validateAssessmentBank(bank, { validLevels, validSlugsByLevel, expectedSource })
      checked++
      itemsTotal += (bank.items || []).length
      console.log(`OK  sources/${lang}/assessments/${file} (${(bank.items || []).length} items, source=${expectedSource})`)
    }
  }
  console.log(`\nChecked ${checked} assessment bank file(s), ${itemsTotal} total item(s).`)
}

function runInit() {
  const lang = String(parseFlag(rest, '--lang') || '').trim().toLowerCase()
  const framework = String(parseFlag(rest, '--framework', 'cefr')).trim().toLowerCase()
  const force = rest.includes('--force')
  if (!/^[a-z]{2,3}$/.test(lang)) {
    console.error('Usage: node scripts/dev/assessments.mjs init --lang <iso> [--framework cefr|jlpt|hsk|trki] [--force]')
    process.exit(1)
  }
  if (!FRAMEWORK_LEVELS[framework]) {
    console.error(`Unknown --framework "${framework}". Valid options: ${Object.keys(FRAMEWORK_LEVELS).join(', ')}`)
    process.exit(1)
  }

  const dir = join(ROOT, 'sources', lang, 'assessments')
  mkdirSync(dir, { recursive: true })
  const today = new Date().toISOString().slice(0, 10)
  const files = [
    {
      name: `poliglotta-${lang}.json`,
      data: {
        schema_version: 1,
        language: lang,
        framework,
        source: 'poliglotta',
        license: 'CC-BY-4.0',
        bank: `poliglotta-${lang}-v1`,
        created: today,
        description: `Original Poliglotta multi-format ${lang.toUpperCase()} assessment bank (${framework.toUpperCase()}).`,
        items: [],
      },
    },
    {
      name: `universalcefr-${lang}.json`,
      data: {
        schema_version: 1,
        language: lang,
        framework,
        source: 'universalcefr',
        license: 'Upstream per-dataset (see docs/universalcefr-rights.json)',
        paper: 'Imperial et al. (EMNLP 2025) — UniversalCEFR: Enabling Open Multilingual Research on Language Proficiency Assessment',
        catalog_ref: 'docs/universalcefr-catalog.json',
        rights_ref: 'docs/universalcefr-rights.json',
        status: 'awaiting_author_permission',
        learner_display_allowed: false,
        notes: 'Physically separated slot reserved for future UniversalCEFR-derived items under rights gating.',
        items: [],
      },
    },
  ]

  for (const f of files) {
    const target = join(dir, f.name)
    if (existsSync(target) && !force) {
      console.log(`SKIP sources/${lang}/assessments/${f.name} (already exists; pass --force to overwrite)`)
      continue
    }
    writeFileSync(target, JSON.stringify(f.data, null, 2) + '\n', 'utf8')
    console.log(`CREATED sources/${lang}/assessments/${f.name}`)
  }
}

if (cmd === 'stats') runStats()
else if (cmd === 'check') runCheck()
else if (cmd === 'init') runInit()
else {
  console.error(`Unknown command "${cmd}". Use: stats | check | init`)
  process.exit(1)
}
