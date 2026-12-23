#!/usr/bin/env node
// Progress & translation tracker generator for Poliglotta.
// Zero external dependencies — uses Node's built-in node:sqlite (DatabaseSync).

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { LESSONS as DE_LESSONS } from '../landing/german-preview.mjs'
import { getLevelModules } from '../studio/level-modules.mjs'
import { COURSE_CATALOG } from '../ui/courses.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')
const DB_PATH = path.join(ROOT, 'docs', 'tracker.sqlite')
const SCORECARD_PATH = path.join(ROOT, 'docs', 'SCORECARD.md')

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const PLANNED_COURSES = [
  { language: 'it', label: 'Italian', notes: 'Planned CEFR A1-C2 course' },
  { language: 'de', label: 'German', notes: 'Active A1 preview (5 starter lessons); planned CEFR A1-C2 course' },
  { language: 'es', label: 'Spanish', notes: 'Planned CEFR A1-C2 course' },
  { language: 'ja', label: 'Japanese', notes: 'Planned JLPT N5-N1 course' },
  { language: 'zh', label: 'Chinese', notes: 'Planned HSK 1-6 course' },
]

function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function sha256Hex16(text) {
  return createHash('sha256').update(String(text).replace(/\r\n/g, '\n'), 'utf8').digest('hex').slice(0, 16)
}

function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`
}

function parseSourceHashHeader(text) {
  const m = String(text).match(/^source_hash:\s*([a-f0-9]{8,64})\s*$/im)
  return m ? m[1].toLowerCase() : null
}

function indexFilesBySlug(dir, ext) {
  const map = new Map()
  for (const f of walkFiles(dir)) {
    if (!f.endsWith(ext)) continue
    const slug = path.basename(f, ext)
    map.set(slug, f)
  }
  return map
}

function scanLessonTranslations(localeCodes, updatedAt) {
  const rulesPath = path.join(ROOT, 'sources', 'en', 'rules.csv')
  const lessons = []
  if (existsSync(rulesPath)) {
    const lines = readFileSync(rulesPath, 'utf8').trim().split(/\r?\n/)
    for (const line of lines.slice(1)) {
      const [levelRaw, slugRaw] = line.split(',')
      const level = levelRaw?.trim()
      const slug = slugRaw?.trim()
      if (level && slug && CEFR_LEVELS.includes(level)) {
        lessons.push({ language: 'en', level, slug })
      }
    }
  }

  const taxBySlug = indexFilesBySlug(path.join(ROOT, 'content', 'en', 'taxonomy'), '.yaml')
  const enExplainBySlug = indexFilesBySlug(path.join(ROOT, 'content', 'en', 'in', 'en', 'taxonomy'), '.md')
  const itExplainBySlug = indexFilesBySlug(path.join(ROOT, 'content', 'en', 'in', 'it', 'taxonomy'), '.md')

  const pilotByLevel = {}
  for (const lvl of ['A2', 'B1', 'B2', 'C1', 'C2']) {
    const p = path.join(ROOT, 'sources', 'en', 'pilot', `${lvl}.json`)
    pilotByLevel[lvl] = existsSync(p) ? readJson(p) : {}
  }

  const rows = []
  for (const lesson of lessons) {
    let canonical = ''
    if (lesson.level === 'A1') {
      const enFile = enExplainBySlug.get(lesson.slug)
      const itFile = itExplainBySlug.get(lesson.slug)
      const taxFile = taxBySlug.get(lesson.slug)
      const parts = []
      if (taxFile) parts.push(readFileSync(taxFile, 'utf8'))
      if (enFile) parts.push(readFileSync(enFile, 'utf8'))
      else if (itFile) parts.push(readFileSync(itFile, 'utf8'))
      canonical = parts.join('\n---\n')
    } else {
      const entry = pilotByLevel[lesson.level]?.[lesson.slug]
      canonical = entry ? stableJson(entry) : `${lesson.level}:${lesson.slug}`
    }
    const sourceHash = sha256Hex16(canonical)

    for (const locale of localeCodes) {
      if (locale === 'en' || locale === 'it') {
        rows.push({
          language: lesson.language,
          level: lesson.level,
          slug: lesson.slug,
          locale,
          status: 'complete',
          source_hash: sourceHash,
          translated_hash: sourceHash,
          updated_at: updatedAt,
        })
        continue
      }

      const itemPath = path.join(ROOT, 'content', 'en', 'in', locale, 'items', `${lesson.slug}.md`)
      if (!existsSync(itemPath)) {
        rows.push({
          language: lesson.language,
          level: lesson.level,
          slug: lesson.slug,
          locale,
          status: 'missing',
          source_hash: sourceHash,
          translated_hash: null,
          updated_at: updatedAt,
        })
        continue
      }

      const itemText = readFileSync(itemPath, 'utf8')
      const declaredHash = parseSourceHashHeader(itemText)
      const itemHash = sha256Hex16(itemText)
      // Items match source_hash via `source_hash: <hex>` frontmatter; mismatched or unhashed files are marked stale.
      if (declaredHash && declaredHash === sourceHash.toLowerCase()) {
        rows.push({
          language: lesson.language,
          level: lesson.level,
          slug: lesson.slug,
          locale,
          status: 'complete',
          source_hash: sourceHash,
          translated_hash: declaredHash,
          updated_at: updatedAt,
        })
      } else {
        rows.push({
          language: lesson.language,
          level: lesson.level,
          slug: lesson.slug,
          locale,
          status: 'stale',
          source_hash: sourceHash,
          translated_hash: declaredHash || itemHash,
          updated_at: updatedAt,
        })
      }
    }
  }

  return { lessonsCount: lessons.length, rows }
}

function scanContentEn() {
  const taxDir = path.join(ROOT, 'content', 'en', 'taxonomy')
  const qDir = path.join(ROOT, 'content', 'en', 'questions')
  const inDir = path.join(ROOT, 'content', 'en', 'in')

  const taxFiles = walkFiles(taxDir).filter((f) => f.endsWith('.yaml'))
  let taxReviewed = 0
  let taxDraft = 0
  for (const f of taxFiles) {
    const text = readFileSync(f, 'utf8')
    if (/^status:\s*reviewed\b/m.test(text)) taxReviewed++
    else taxDraft++
  }

  const qFiles = walkFiles(qDir).filter((f) => f.endsWith('.yaml'))
  let questionsTotal = 0
  let questionsReviewed = 0
  let questionsDraft = 0
  for (const f of qFiles) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(/^\s+status:\s*(\S+)/gm)) {
      questionsTotal++
      if (m[1] === 'reviewed') questionsReviewed++
      else questionsDraft++
    }
  }

  const explainLocales = new Set()
  if (existsSync(inDir)) {
    for (const entry of readdirSync(inDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const localeTax = path.join(inDir, entry.name, 'taxonomy')
      if (walkFiles(localeTax).length > 0) {
        explainLocales.add(entry.name)
      }
    }
  }

  return {
    taxonomyTotal: taxFiles.length,
    taxonomyReviewed: taxReviewed,
    taxonomyDraft: taxDraft,
    questionsFiles: qFiles.length,
    questionsTotal,
    questionsReviewed,
    questionsDraft,
    explainLocales,
  }
}

function scanSourcesEn() {
  const rulesPath = path.join(ROOT, 'sources', 'en', 'rules.csv')
  const levelCounts = Object.fromEntries(CEFR_LEVELS.map((lvl) => [lvl, 0]))
  if (existsSync(rulesPath)) {
    const lines = readFileSync(rulesPath, 'utf8').trim().split(/\r?\n/)
    for (const line of lines.slice(1)) {
      const level = line.split(',')[0]?.trim()
      if (level && level in levelCounts) levelCounts[level]++
    }
  }

  const pilotByLevel = {}
  let pilotCardsTotal = 0
  let pilotCardsReviewed = 0
  for (const lvl of ['A2', 'B1', 'B2', 'C1', 'C2']) {
    const p = path.join(ROOT, 'sources', 'en', 'pilot', `${lvl}.json`)
    if (!existsSync(p)) {
      pilotByLevel[lvl] = { total: 0, reviewed: 0 }
      continue
    }
    const data = readJson(p)
    const entries = Object.values(data)
    const reviewed = entries.filter((e) => e?.status === 'reviewed').length
    pilotByLevel[lvl] = { total: entries.length, reviewed }
    pilotCardsTotal += entries.length
    pilotCardsReviewed += reviewed
  }

  const practiceByLevel = {}
  let practiceItemsTotal = 0
  for (const lvl of ['A2', 'B1', 'B2', 'C1', 'C2']) {
    const p = path.join(ROOT, 'sources', 'en', 'practice', `${lvl}.txt`)
    if (!existsSync(p)) {
      practiceByLevel[lvl] = { rules: 0, items: 0 }
      continue
    }
    const lines = readFileSync(p, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
    let rules = 0
    let templates = 0
    let fixed = 0
    for (const line of lines) {
      if (line.startsWith('!')) {
        fixed += line.slice(1).split('|').filter(Boolean).length
      } else if (line.includes('|')) {
        rules++
      } else {
        templates++
      }
    }
    const items = templates + fixed
    practiceByLevel[lvl] = { rules, items }
    practiceItemsTotal += items
  }

  let assessmentQuestions = 0
  const assessmentPath = path.join(ROOT, 'sources', 'en', 'assessment.json')
  if (existsSync(assessmentPath)) {
    const assessment = readJson(assessmentPath)
    if (Array.isArray(assessment.questions)) {
      assessmentQuestions = assessment.questions.length
    } else if (assessment.questions && typeof assessment.questions === 'object') {
      for (const list of Object.values(assessment.questions)) {
        if (Array.isArray(list)) assessmentQuestions += list.length
      }
    }
  }

  let applicationLines = 0
  for (const lvl of ['A2', 'B1', 'B2', 'C1', 'C2']) {
    const p = path.join(ROOT, 'sources', 'en', 'application', `${lvl}.txt`)
    if (!existsSync(p)) continue
    const lines = readFileSync(p, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
    applicationLines += lines.length
  }

  return {
    levelCounts,
    pilotByLevel,
    pilotCardsTotal,
    pilotCardsReviewed,
    practiceByLevel,
    practiceItemsTotal,
    assessmentQuestions,
    applicationLines,
  }
}

function scanTranslationsJson() {
  const trPath = path.join(ROOT, 'translations.json')
  const byLocale = {}
  let totalDraft = 0
  let totalReviewed = 0
  if (!existsSync(trPath)) {
    return { present: false, byLocale, totalDraft, totalReviewed }
  }
  const data = readJson(trPath)
  for (const [key, val] of Object.entries(data)) {
    const parts = key.split('/')
    const locale = parts[1] || 'unknown'
    const isDraft = String(val).startsWith('draft-')
    if (!byLocale[locale]) byLocale[locale] = { draft: 0, reviewed: 0 }
    if (isDraft) {
      byLocale[locale].draft++
      totalDraft++
    } else {
      byLocale[locale].reviewed++
      totalReviewed++
    }
  }
  return { present: true, byLocale, totalDraft, totalReviewed }
}

function scanLocales(explainLocales) {
  const localesDir = path.join(ROOT, 'locales')
  const enPath = path.join(localesDir, 'en.json')
  const itPath = path.join(localesDir, 'it.json')

  const refKeysSet = new Set()
  if (existsSync(enPath)) {
    for (const k of Object.keys(readJson(enPath))) refKeysSet.add(k)
  }
  if (existsSync(itPath)) {
    for (const k of Object.keys(readJson(itPath))) refKeysSet.add(k)
  }
  const refKeys = [...refKeysSet].sort()

  const files = existsSync(localesDir)
    ? readdirSync(localesDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
    : []

  const rows = []
  for (const file of files) {
    const locale = file.replace(/\.json$/, '')
    const data = readJson(path.join(localesDir, file))
    const missing = refKeys.filter((k) => {
      const v = data[k]
      return typeof v !== 'string' || v.trim().length === 0
    })
    const done = refKeys.length - missing.length
    const explainAvailable = explainLocales.has(locale) ? 1 : 0
    let status = 'partial'
    if (missing.length === 0 && explainAvailable === 1) status = 'complete'
    else if (missing.length === 0) status = 'ui_only'

    rows.push({
      locale,
      name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : locale,
      ui_keys_done: done,
      ui_keys_total: refKeys.length,
      explain_available: explainAvailable,
      missing_keys: JSON.stringify(missing),
      status,
    })
  }
  return rows
}

function buildRoadmapTasks(contentStats, trStats) {
  return [
    {
      id: 'curriculum-en-a1-c2',
      area: 'curriculum',
      title: 'English CEFR A1-C2 curriculum (180 objectives, pilot cards, practice, assessments)',
      status: 'done',
      priority: 'high',
      notes: '34 A1 + 36 A2 + 33 B1 + 32 B2 + 25 C1 + 20 C2 objectives authored with IT/EN explanations.',
    },
    {
      id: 'iso-urls-shell-themes',
      area: 'ui',
      title: 'Canonical ISO 639-1 URLs, unified sticky shell, and light/paper/dark themes',
      status: 'done',
      priority: 'high',
      notes: 'Unified header/footer shell across landing and studio routes (/, /en/, /en/a1/..c2/).',
    },
    {
      id: 'stage-map-anki-backup',
      area: 'study',
      title: 'Prerequisite-stage course map, spaced review schedule, Anki TSV export, and JSON backup',
      status: 'done',
      priority: 'high',
      notes: 'Local-first browser progress with #tools backup/import and Anki deck generation.',
    },
    {
      id: 'local-totp-admin',
      area: 'admin',
      title: 'Local admin server with Email + Password + RFC 6238 TOTP and SQLite/D1 sync scripts',
      status: 'done',
      priority: 'high',
      notes: 'Runs locally via ./0_start.sh --admin with db:export / db:import snapshot tooling.',
    },
    {
      id: 'llm-reviewer-api',
      area: 'api',
      title: 'Advisory-only LLM Reviewer API and llms.txt discovery',
      status: 'done',
      priority: 'medium',
      notes: 'Scoped SHA-256 agent tokens on both local admin server and Cloudflare Admin Worker.',
    },
    {
      id: 'repo-consolidation-ci',
      area: 'infra',
      title: 'Monorepo consolidation, brand assets, CI verification, and semantic-release pipelines',
      status: 'done',
      priority: 'high',
      notes: 'Single repository with npm run verify, audit:public, and Cloudflare Pages workflows.',
    },
    {
      id: 'progress-sqlite-tracker',
      area: 'docs',
      title: 'Tracked SQLite progress & translation database (docs/tracker.sqlite) and SCORECARD.md',
      status: 'done',
      priority: 'medium',
      notes: 'Generated idempotently with zero external dependencies via scripts/dev/tracker.mjs.',
    },
    {
      id: 'editorial-review-a1-c2',
      area: 'content',
      title: 'Human editorial review of draft A1-C2 lessons and question pools',
      status: 'in_progress',
      priority: 'high',
      notes: `${contentStats.taxonomyReviewed}/${contentStats.taxonomyTotal} A1 taxonomy structures and ${contentStats.questionsReviewed}/${contentStats.questionsTotal} A1 questions reviewed; A2-C2 pilot cards still in draft.`,
    },
    {
      id: 'review-ui-translations',
      area: 'i18n',
      title: 'Review draft UI strings tracked in translations.json',
      status: 'in_progress',
      priority: 'medium',
      notes: `${trStats.totalReviewed} reviewed / ${trStats.totalDraft} draft strings currently tracked in translations.json.`,
    },
    {
      id: 'deploy-admin-d1',
      area: 'infra',
      title: 'Deploy online Admin Worker (admin.poliglotta.org) on Cloudflare Workers + D1',
      status: 'todo',
      priority: 'high',
      notes: 'Pending owner confirmation on Cloudflare Workers/D1 provisioning and Access policy.',
    },
    {
      id: 'translate-explanations-de-es-fr',
      area: 'i18n',
      title: 'Translate grammar explanations and course UI for German (de), Spanish (es), and French (fr)',
      status: 'todo',
      priority: 'high',
      notes: 'Landing UI keys are complete, but content/en/in/{de,es,fr} explanations are not yet translated.',
    },
    {
      id: 'translate-explanations-ja-zh-others',
      area: 'i18n',
      title: 'Translate grammar explanations for Japanese (ja), Chinese (zh), and remaining UI locales',
      status: 'todo',
      priority: 'medium',
      notes: 'Extends explanation coverage beyond en/it to ar, hi, ja, ko, nl, pl, pt, ru, tr, zh.',
    },
    {
      id: 'user-accounts-roles',
      area: 'admin',
      title: 'Optional learner/editor accounts and per-language editorial roles',
      status: 'done',
      priority: 'medium',
      notes: 'Anonymous local-first study remains default; scoped contributor/editor roles implemented.',
    },
    {
      id: 'opt-in-leaderboard',
      area: 'study',
      title: 'Opt-in privacy-preserving leaderboard and synced progress backup',
      status: 'done',
      priority: 'low',
      notes: 'Strictly opt-in leaderboard and synced backup implemented with minimal data retention.',
    },
    {
      id: 'release-tag-sync',
      area: 'infra',
      title: 'Zero-dependency release tag alignment script (scripts/dev/sync-release-tags.mjs)',
      status: 'done',
      priority: 'medium',
      notes: 'Detects and repairs orphaned semantic-release v* tags after Git history rewrites.',
    },
    {
      id: 'anki-card-preview',
      area: 'study',
      title: 'Interactive Anki flashcard preview before TSV export',
      status: 'done',
      priority: 'medium',
      notes: 'Lets learners preview generated flashcards directly in the study tools before downloading.',
    },
    {
      id: 'unified-15-lang-picker',
      area: 'ui',
      title: 'Unified 15-language picker across landing and course studio',
      status: 'done',
      priority: 'medium',
      notes: 'Consistent ISO 639-1 language selector wired across all 15 UI locales.',
    },
    {
      id: 'editorial-authoring-studio',
      area: 'admin',
      title: 'Editorial authoring studio with multi-blank support, unified submit, and version timeline',
      status: 'done',
      priority: 'high',
      notes: 'Adds multi-gap schema/grading/pack/UI, editable exercise Titolo/Traccia, red-flash validation, unified verdict+reason submit panel, redesigned version history with load-to-editor, + Nuovo elemento authoring backed by /items/new, and deduplicated portal.css.',
    },
    {
      id: 'additional-courses-it-de-es-ja-zh',
      area: 'curriculum',
      title: 'Author CEFR A1-C2 courses for Italian, German, Spanish, Japanese, and Chinese',
      status: 'todo',
      priority: 'low',
      notes: 'Expansion phase after English A1-C2 editorial review and multilingual explanation pipeline mature.',
    },
  ]
}

function initSchema(db) {
  db.exec(`
    PRAGMA journal_mode = DELETE;

    CREATE TABLE meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE curriculum_levels (
      language TEXT NOT NULL,
      level TEXT NOT NULL,
      lessons_count INTEGER NOT NULL,
      status TEXT NOT NULL,
      notes TEXT NOT NULL,
      PRIMARY KEY (language, level)
    );

    CREATE TABLE translation_coverage (
      locale TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      ui_keys_done INTEGER NOT NULL,
      ui_keys_total INTEGER NOT NULL,
      explain_available INTEGER NOT NULL,
      missing_keys TEXT NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE roadmap_tasks (
      id TEXT PRIMARY KEY,
      area TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('done','in_progress','todo','blocked')),
      priority TEXT NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_translations (
      language TEXT NOT NULL,
      level TEXT NOT NULL,
      slug TEXT NOT NULL,
      locale TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('complete','missing','stale')),
      source_hash TEXT NOT NULL,
      translated_hash TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(language, level, slug, locale)
    );

    CREATE INDEX IF NOT EXISTS idx_content_translations_locale_status
      ON content_translations (locale, status, level);

    CREATE TABLE IF NOT EXISTS lesson_enrichment (
      language TEXT NOT NULL,
      level TEXT NOT NULL,
      slug TEXT NOT NULL,
      has_table INTEGER NOT NULL,
      has_list INTEGER NOT NULL,
      has_callout INTEGER NOT NULL,
      has_inline INTEGER NOT NULL,
      rich_status TEXT NOT NULL CHECK(rich_status IN ('rich','partial','plain')),
      file_it TEXT NOT NULL,
      file_en TEXT NOT NULL,
      PRIMARY KEY(language, level, slug)
    );

    CREATE INDEX IF NOT EXISTS idx_lesson_enrichment_status
      ON lesson_enrichment (rich_status, language, level);

    CREATE TABLE IF NOT EXISTS level_modules (
      language TEXT NOT NULL,
      level TEXT NOT NULL,
      vocab_count INTEGER NOT NULL,
      listening_count INTEGER NOT NULL,
      has_sources_doc INTEGER NOT NULL,
      PRIMARY KEY(language, level)
    );
  `)
}

function detectRichFeatures(text) {
  const src = String(text || '')
  const has_table = /\|[^\n]+\|\s*\n\s*\|[\s:-]+\|/m.test(src) ? 1 : 0
  const has_list = /^(?:\s*[-*]\s+|\s*\d+\.\s+)/m.test(src) ? 1 : 0
  const has_callout = /^(?:>\s*)?\[!(TIP|NOTE|WARNING|COMPARE)\]/im.test(src) ? 1 : 0
  const has_inline = /\*\*[^*\n]+\*\*|`[^`\n]+`/.test(src) ? 1 : 0
  return { has_table, has_list, has_callout, has_inline }
}

function computeRichStatus(has_table, has_list, has_callout) {
  const score = has_table + has_list + has_callout
  if (score >= 2) return 'rich'
  if (score >= 1) return 'partial'
  return 'plain'
}

function toRelPosix(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/')
}

function scanLessonEnrichment() {
  const rows = []
  const rulesPath = path.join(ROOT, 'sources', 'en', 'rules.csv')
  const itExplainBySlug = indexFilesBySlug(path.join(ROOT, 'content', 'en', 'in', 'it', 'taxonomy'), '.md')
  const enExplainBySlug = indexFilesBySlug(path.join(ROOT, 'content', 'en', 'in', 'en', 'taxonomy'), '.md')

  const pilotByLevel = {}
  for (const lvl of ['A2', 'B1', 'B2', 'C1', 'C2']) {
    const p = path.join(ROOT, 'sources', 'en', 'pilot', `${lvl}.json`)
    pilotByLevel[lvl] = existsSync(p) ? readJson(p) : {}
  }

  if (existsSync(rulesPath)) {
    const lines = readFileSync(rulesPath, 'utf8').trim().split(/\r?\n/)
    for (const line of lines.slice(1)) {
      const [levelRaw, slugRaw] = line.split(',')
      const level = levelRaw?.trim()
      const slug = slugRaw?.trim()
      if (!level || !slug || !CEFR_LEVELS.includes(level)) continue

      if (level === 'A1') {
        const itFile = itExplainBySlug.get(slug)
        const enFile = enExplainBySlug.get(slug)
        const itFeat = itFile ? detectRichFeatures(readFileSync(itFile, 'utf8')) : { has_table: 0, has_list: 0, has_callout: 0, has_inline: 0 }
        const enFeat = enFile ? detectRichFeatures(readFileSync(enFile, 'utf8')) : { has_table: 0, has_list: 0, has_callout: 0, has_inline: 0 }
        const has_table = itFeat.has_table && enFeat.has_table ? 1 : 0
        const has_list = itFeat.has_list && enFeat.has_list ? 1 : 0
        const has_callout = itFeat.has_callout && enFeat.has_callout ? 1 : 0
        const has_inline = itFeat.has_inline && enFeat.has_inline ? 1 : 0
        rows.push({
          language: 'en',
          level,
          slug,
          has_table,
          has_list,
          has_callout,
          has_inline,
          rich_status: computeRichStatus(has_table, has_list, has_callout),
          file_it: itFile ? toRelPosix(itFile) : `content/en/in/it/taxonomy/foundations/${slug}.md`,
          file_en: enFile ? toRelPosix(enFile) : `content/en/in/en/taxonomy/foundations/${slug}.md`,
        })
      } else {
        const entry = pilotByLevel[level]?.[slug]
        const itFeat = detectRichFeatures([entry?.it, entry?.rule].filter(Boolean).join('\n\n'))
        const enFeat = detectRichFeatures([entry?.en, entry?.rule].filter(Boolean).join('\n\n'))
        const has_table = itFeat.has_table && enFeat.has_table ? 1 : 0
        const has_list = itFeat.has_list && enFeat.has_list ? 1 : 0
        const has_callout = itFeat.has_callout && enFeat.has_callout ? 1 : 0
        const has_inline = itFeat.has_inline || enFeat.has_inline ? 1 : 0
        rows.push({
          language: 'en',
          level,
          slug,
          has_table,
          has_list,
          has_callout,
          has_inline,
          rich_status: computeRichStatus(has_table, has_list, has_callout),
          file_it: `sources/en/pilot/${level}.json`,
          file_en: `sources/en/practice/${level}.txt`,
        })
      }
    }
  }

  for (const lesson of DE_LESSONS) {
    const itFeat = detectRichFeatures(`${lesson.bodyIt || ''}\n\n${lesson.richIt || ''}`)
    const enFeat = detectRichFeatures(`${lesson.bodyEn || ''}\n\n${lesson.richEn || ''}`)
    const has_table = itFeat.has_table && enFeat.has_table ? 1 : 0
    const has_list = itFeat.has_list && enFeat.has_list ? 1 : 0
    const has_callout = itFeat.has_callout && enFeat.has_callout ? 1 : 0
    const has_inline = itFeat.has_inline && enFeat.has_inline ? 1 : 0
    rows.push({
      language: 'de',
      level: lesson.level,
      slug: lesson.id,
      has_table,
      has_list,
      has_callout,
      has_inline,
      rich_status: computeRichStatus(has_table, has_list, has_callout),
      file_it: 'scripts/landing/german-preview.mjs',
      file_en: 'scripts/landing/german-preview.mjs',
    })
  }

  return rows
}

function scanLevelModules() {
  const rows = []
  for (const course of COURSE_CATALOG) {
    if (!course.ready) continue
    const hasSourcesDoc = existsSync(path.join(ROOT, 'sources', course.code, 'SOURCES.md')) ? 1 : 0
    for (const level of CEFR_LEVELS) {
      const mod = getLevelModules(course.code, level)
      rows.push({
        language: course.code,
        level,
        vocab_count: mod.vocabulary.length,
        listening_count: mod.listening.length,
        has_sources_doc: hasSourcesDoc,
      })
    }
  }
  return rows
}

function summarizeItemTranslations(itemRows, locales) {
  const byLocale = new Map()
  for (const l of locales) {
    byLocale.set(l.locale, { locale: l.locale, name: l.name, complete: 0, stale: 0, missing: 0, total: 0 })
  }
  let complete = 0
  let stale = 0
  let missing = 0
  for (const r of itemRows) {
    const bucket = byLocale.get(r.locale)
    if (bucket) {
      bucket[r.status]++
      bucket.total++
    }
    if (r.status === 'complete') complete++
    else if (r.status === 'stale') stale++
    else missing++
  }
  return { total: itemRows.length, complete, stale, missing, rows: [...byLocale.values()] }
}

function renderScorecard({
  meta,
  levels,
  locales,
  tasks,
  contentStats,
  sourceStats,
  trStats,
  itemSummary,
  enrichmentRows,
  moduleRows,
}) {
  const explainCount = locales.filter((l) => l.explain_available === 1).length
  const uiCompleteCount = locales.filter((l) => l.ui_keys_done === l.ui_keys_total).length
  const doneTasks = tasks.filter((t) => t.status === 'done')
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress')
  const openTasks = tasks.filter((t) => t.status === 'todo' || t.status === 'blocked')

  const lines = []
  lines.push('# Poliglotta Scorecard')
  lines.push('')
  lines.push(
    '> Auto-generated by `node scripts/dev/tracker.mjs sync` from repository sources and stored in [`docs/tracker.sqlite`](tracker.sqlite). Do not edit by hand.',
  )
  lines.push('')
  lines.push(`**Last synced:** \`${meta.updated_at}\` · **Brand:** ${meta.brand}`)
  lines.push('')
  lines.push('## Summary KPIs')
  lines.push('')
  lines.push('| Metric | Value | Notes |')
  lines.push('|---|---|---|')
  lines.push(`| English CEFR lessons | **${meta.total_lessons}** | A1 (34), A2 (36), B1 (33), B2 (32), C1 (25), C2 (20) |`)
  lines.push(`| Total tracked source records | **${meta.total_records}** | Lessons, A1 questions (${contentStats.questionsTotal}), A2-C2 pilot cards (${sourceStats.pilotCardsTotal}), practice (${sourceStats.practiceItemsTotal}), applications (${sourceStats.applicationLines}), assessments (${sourceStats.assessmentQuestions}) |`)
  lines.push(`| A1 editorial review | **${contentStats.taxonomyReviewed}/${contentStats.taxonomyTotal}** structures · **${contentStats.questionsReviewed}/${contentStats.questionsTotal}** questions | Only \`reviewed\` items publish to \`apps/site/dist\` |`)
  lines.push(`| UI locales | **${uiCompleteCount}/${locales.length}** complete | 16/16 landing keys per locale |`)
  lines.push(`| Explanation locales | **${explainCount}/${locales.length}** available | Full grammar explanations currently in \`en\` and \`it\` only |`)
  lines.push(`| Item-level translations | **${itemSummary.complete}/${itemSummary.total}** complete | ${itemSummary.stale} stale · ${itemSummary.missing} missing across ${meta.total_lessons} lessons × ${locales.length} locales |`)
  lines.push(`| \`translations.json\` review | **${trStats.totalReviewed}** reviewed · **${trStats.totalDraft}** draft | Tracked landing, course, and studio UI strings |`)
  lines.push(`| Roadmap progress | **${doneTasks.length}** done · **${inProgressTasks.length}** in progress · **${openTasks.length}** planned | ${tasks.length} tracked milestones |`)
  lines.push(`| Rich content (EN A1) | **${meta.en_a1_rich_done}/${meta.en_a1_rich_total}** lessons rich | Table, list, and/or callout in both IT & EN |`)
  lines.push(`| Level modules | **${meta.vocab_total}** vocab words · **${meta.listening_total}** listening items | Across ready courses & CEFR levels |`)
  lines.push('')
  lines.push('## Rich Content & Level Modules')
  lines.push('')
  lines.push('| Course | Level | Rich | Partial | Plain | Vocab Words | Listening Items | `SOURCES.md` |')
  lines.push('|---|---|---:|---:|---:|---:|---:|---|')
  for (const mod of moduleRows) {
    const bucket = enrichmentRows.filter((r) => r.language === mod.language && r.level === mod.level)
    const rich = bucket.filter((r) => r.rich_status === 'rich').length
    const partial = bucket.filter((r) => r.rich_status === 'partial').length
    const plain = bucket.filter((r) => r.rich_status === 'plain').length
    lines.push(
      `| \`${mod.language}\` | ${mod.level} | ${rich} | ${partial} | ${plain} | ${mod.vocab_count} | ${mod.listening_count} | ${mod.has_sources_doc ? 'Yes' : 'Missing'} |`,
    )
  }
  lines.push('')
  lines.push('## CEFR Curriculum Coverage')
  lines.push('')
  lines.push('| Language | Level | Lessons | Status | Notes |')
  lines.push('|---|---|---:|---|---|')
  for (const row of levels) {
    lines.push(`| \`${row.language}\` | ${row.level} | ${row.lessons_count} | \`${row.status}\` | ${row.notes} |`)
  }
  lines.push('')
  lines.push('## Live Translation Coverage')
  lines.push('')
  lines.push(
    'UI keys are verified against the union of keys in `locales/en.json` and `locales/it.json`. Grammar explanations require translated files under `content/en/in/<locale>/` (currently only `en` and `it`; `de`, `es`, `fr`, `ja`, `zh`, and others still need explanation translations).',
  )
  lines.push('')
  lines.push('| Locale | Language | UI Keys | Explanations | `translations.json` (reviewed/draft) | Missing Keys | Status |')
  lines.push('|---|---|---:|---:|---:|---|---|')
  for (const row of locales) {
    const tr = trStats.byLocale[row.locale] || { draft: 0, reviewed: 0 }
    const missing = JSON.parse(row.missing_keys)
    const missingCell = missing.length === 0 ? '—' : missing.map((k) => `\`${k}\``).join(', ')
    const explainCell = row.explain_available === 1 ? 'Yes' : 'Missing'
    lines.push(
      `| \`${row.locale}\` | ${row.name} | ${row.ui_keys_done}/${row.ui_keys_total} | ${explainCell} | ${tr.reviewed}/${tr.draft} | ${missingCell} | \`${row.status}\` |`,
    )
  }
  lines.push('')
  lines.push('## Item-Level Translation Matrix')
  lines.push('')
  lines.push(
    `Every English lesson slug (${meta.total_lessons} total: A1 from \`content/en/\`, A2–C2 from \`sources/en/pilot/*.json\`) is tracked against all ${locales.length} UI locales in \`content_translations\` (**${itemSummary.total}** rows). Translated items for non-\`en\`/\`it\` locales live at \`content/en/in/<locale>/items/<slug>.md\` and match \`source_hash\` via a \`source_hash: <hex>\` frontmatter line.`,
  )
  lines.push('')
  lines.push('| Locale | Language | Complete | Stale | Missing | Total | Coverage |')
  lines.push('|---|---|---:|---:|---:|---:|---:|')
  for (const row of itemSummary.rows) {
    const pct = row.total > 0 ? Math.round((row.complete / row.total) * 100) : 0
    lines.push(`| \`${row.locale}\` | ${row.name} | ${row.complete} | ${row.stale} | ${row.missing} | ${row.total} | ${pct}% |`)
  }
  const totalPct = itemSummary.total > 0 ? Math.round((itemSummary.complete / itemSummary.total) * 100) : 0
  lines.push(`| **All** | — | **${itemSummary.complete}** | **${itemSummary.stale}** | **${itemSummary.missing}** | **${itemSummary.total}** | **${totalPct}%** |`)
  lines.push('')
  lines.push('## Roadmap')
  lines.push('')
  lines.push('### Done')
  lines.push('')
  for (const t of doneTasks) {
    lines.push(`- [x] **\`${t.id}\`** (${t.area}, ${t.priority}) — ${t.title}  `)
    lines.push(`  _${t.notes}_`)
  }
  lines.push('')
  lines.push('### Next Up (In Progress)')
  lines.push('')
  for (const t of inProgressTasks) {
    lines.push(`- [ ] **\`${t.id}\`** (${t.area}, ${t.priority}) — ${t.title}  `)
    lines.push(`  _${t.notes}_`)
  }
  lines.push('')
  lines.push('### Planned')
  lines.push('')
  for (const t of openTasks) {
    const badge = t.status === 'blocked' ? ' `[blocked]`' : ''
    lines.push(`- [ ] **\`${t.id}\`** (${t.area}, ${t.priority})${badge} — ${t.title}  `)
    lines.push(`  _${t.notes}_`)
  }
  lines.push('')
  lines.push('## Querying `docs/tracker.sqlite`')
  lines.push('')
  lines.push('Contributors and agents can query the live SQLite tracker directly in one command:')
  lines.push('')
  lines.push('```bash')
  lines.push('# Rebuild tracker and scorecard from repository sources')
  lines.push('node scripts/dev/tracker.mjs sync')
  lines.push('')
  lines.push('# Print concise terminal status summary')
  lines.push('node scripts/dev/tracker.mjs status')
  lines.push('')
  lines.push('# Token-saving work queue: next un-enriched lessons, vocab gaps, listening gaps, or open tasks')
  lines.push('npm run tracker:next -- --kind rich --level A1 --limit 15')
  lines.push('npm run tracker:next -- --kind vocab --limit 12')
  lines.push('npm run tracker:next -- --kind listening --limit 12')
  lines.push('npm run tracker:next -- --kind tasks --limit 10')
  lines.push('')
  lines.push('# Inspect missing or stale lesson translations (e.g. German, level A1)')
  lines.push('node scripts/dev/tracker.mjs missing --locale de --level A1 --limit 25')
  lines.push('')
  lines.push('# Summarize missing/stale item translations per locale')
  lines.push('sqlite3 -column -header docs/tracker.sqlite "SELECT locale, status, COUNT(*) AS items FROM content_translations GROUP BY locale, status ORDER BY locale, status;"')
  lines.push('')
  lines.push('# List missing German A1 lessons with their canonical source hash')
  lines.push('sqlite3 -column -header docs/tracker.sqlite "SELECT level, slug, status, source_hash FROM content_translations WHERE locale = \'de\' AND level = \'A1\' AND status != \'complete\' ORDER BY slug;"')
  lines.push('')
  lines.push('# Which locales still need grammar explanation translations?')
  lines.push('sqlite3 -column -header docs/tracker.sqlite "SELECT locale, name, ui_keys_done || \'/\' || ui_keys_total AS ui, status FROM translation_coverage WHERE explain_available = 0 ORDER BY locale;"')
  lines.push('')
  lines.push('# Which locales have missing UI keys?')
  lines.push('sqlite3 -column -header docs/tracker.sqlite "SELECT locale, name, missing_keys FROM translation_coverage WHERE ui_keys_done < ui_keys_total;"')
  lines.push('')
  lines.push('# List open high-priority roadmap tasks')
  lines.push('sqlite3 -column -header docs/tracker.sqlite "SELECT id, area, status, title FROM roadmap_tasks WHERE status != \'done\' ORDER BY CASE priority WHEN \'high\' THEN 1 WHEN \'medium\' THEN 2 ELSE 3 END, id;"')
  lines.push('```')
  lines.push('')

  return lines.join('\n')
}

function runSync() {
  const contentStats = scanContentEn()
  const sourceStats = scanSourcesEn()
  const trStats = scanTranslationsJson()
  const locales = scanLocales(contentStats.explainLocales)
  const tasks = buildRoadmapTasks(contentStats, trStats)

  const totalLessons = Object.values(sourceStats.levelCounts).reduce((a, b) => a + b, 0)
  const totalRecords =
    totalLessons +
    contentStats.questionsTotal +
    sourceStats.pilotCardsTotal +
    sourceStats.practiceItemsTotal +
    sourceStats.applicationLines +
    sourceStats.assessmentQuestions

  const levels = [
    {
      language: 'en',
      level: 'A1',
      lessons_count: sourceStats.levelCounts.A1,
      status: 'in_review',
      notes: `${contentStats.taxonomyReviewed}/${contentStats.taxonomyTotal} structures reviewed; ${contentStats.questionsReviewed}/${contentStats.questionsTotal} questions reviewed`,
    },
    ...['A2', 'B1', 'B2', 'C1', 'C2'].map((lvl) => ({
      language: 'en',
      level: lvl,
      lessons_count: sourceStats.levelCounts[lvl],
      status: 'draft',
      notes: `${sourceStats.pilotByLevel[lvl].total} pilot cards (${sourceStats.pilotByLevel[lvl].reviewed} reviewed), ${sourceStats.practiceByLevel[lvl].items} practice items`,
    })),
    ...PLANNED_COURSES.map((c) => ({
      language: c.language,
      level: 'A1-C2',
      lessons_count: 0,
      status: 'planned',
      notes: `${c.label}: ${c.notes}`,
    })),
  ]

  const updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  const itemTranslations = scanLessonTranslations(
    locales.map((l) => l.locale),
    updatedAt,
  )
  const itemSummary = summarizeItemTranslations(itemTranslations.rows, locales)
  const enrichmentRows = scanLessonEnrichment()
  const moduleRows = scanLevelModules()

  const enA1Rows = enrichmentRows.filter((r) => r.language === 'en' && r.level === 'A1')
  const enAllRows = enrichmentRows.filter((r) => r.language === 'en')
  const enA1RichDone = enA1Rows.filter((r) => r.rich_status === 'rich').length
  const enAllRichDone = enAllRows.filter((r) => r.rich_status === 'rich').length
  const vocabTotal = moduleRows.reduce((s, r) => s + r.vocab_count, 0)
  const listeningTotal = moduleRows.reduce((s, r) => s + r.listening_count, 0)

  const meta = {
    updated_at: updatedAt,
    total_lessons: String(totalLessons),
    total_records: String(totalRecords),
    brand: 'Poliglotta',
    a1_taxonomy_reviewed: String(contentStats.taxonomyReviewed),
    a1_taxonomy_total: String(contentStats.taxonomyTotal),
    a1_questions_reviewed: String(contentStats.questionsReviewed),
    a1_questions_total: String(contentStats.questionsTotal),
    pilot_cards_total: String(sourceStats.pilotCardsTotal),
    practice_items_total: String(sourceStats.practiceItemsTotal),
    translations_draft: String(trStats.totalDraft),
    translations_reviewed: String(trStats.totalReviewed),
    content_translations_total: String(itemSummary.total),
    content_translations_complete: String(itemSummary.complete),
    content_translations_stale: String(itemSummary.stale),
    content_translations_missing: String(itemSummary.missing),
    en_a1_rich_done: String(enA1RichDone),
    en_a1_rich_total: String(enA1Rows.length),
    en_all_rich_done: String(enAllRichDone),
    en_all_rich_total: String(enAllRows.length),
    vocab_total: String(vocabTotal),
    listening_total: String(listeningTotal),
  }

  mkdirSync(path.dirname(DB_PATH), { recursive: true })
  if (existsSync(DB_PATH)) rmSync(DB_PATH)

  const db = new DatabaseSync(DB_PATH)
  try {
    initSchema(db)

    const insMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)')
    for (const [k, v] of Object.entries(meta)) insMeta.run(k, v)

    const insLevel = db.prepare(
      'INSERT INTO curriculum_levels (language, level, lessons_count, status, notes) VALUES (?, ?, ?, ?, ?)',
    )
    for (const row of levels) {
      insLevel.run(row.language, row.level, row.lessons_count, row.status, row.notes)
    }

    const insLoc = db.prepare(
      'INSERT INTO translation_coverage (locale, name, ui_keys_done, ui_keys_total, explain_available, missing_keys, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    for (const row of locales) {
      insLoc.run(
        row.locale,
        row.name,
        row.ui_keys_done,
        row.ui_keys_total,
        row.explain_available,
        row.missing_keys,
        row.status,
      )
    }

    const insTask = db.prepare(
      'INSERT INTO roadmap_tasks (id, area, title, status, priority, notes) VALUES (?, ?, ?, ?, ?, ?)',
    )
    for (const row of tasks) {
      insTask.run(row.id, row.area, row.title, row.status, row.priority, row.notes)
    }

    const insItem = db.prepare(
      'INSERT INTO content_translations (language, level, slug, locale, status, source_hash, translated_hash, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insEnrich = db.prepare(
      'INSERT INTO lesson_enrichment (language, level, slug, has_table, has_list, has_callout, has_inline, rich_status, file_it, file_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insMod = db.prepare(
      'INSERT INTO level_modules (language, level, vocab_count, listening_count, has_sources_doc) VALUES (?, ?, ?, ?, ?)',
    )
    db.exec('BEGIN TRANSACTION')
    try {
      for (const row of itemTranslations.rows) {
        insItem.run(
          row.language,
          row.level,
          row.slug,
          row.locale,
          row.status,
          row.source_hash,
          row.translated_hash,
          row.updated_at,
        )
      }
      for (const row of enrichmentRows) {
        insEnrich.run(
          row.language,
          row.level,
          row.slug,
          row.has_table,
          row.has_list,
          row.has_callout,
          row.has_inline,
          row.rich_status,
          row.file_it,
          row.file_en,
        )
      }
      for (const row of moduleRows) {
        insMod.run(row.language, row.level, row.vocab_count, row.listening_count, row.has_sources_doc)
      }
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  } finally {
    db.close()
  }

  const scorecard = renderScorecard({
    meta,
    levels,
    locales,
    tasks,
    contentStats,
    sourceStats,
    trStats,
    itemSummary,
    enrichmentRows,
    moduleRows,
  })
  writeFileSync(SCORECARD_PATH, scorecard, 'utf8')
  console.log(
    `Synced docs/tracker.sqlite and docs/SCORECARD.md (${totalLessons} lessons, ${totalRecords} records, ${locales.length} locales, ${itemSummary.total} item-translation rows, ${tasks.length} roadmap tasks).`,
  )
}

function pad(str, width) {
  const s = String(str)
  return s.length >= width ? s : s + ' '.repeat(width - s.length)
}

function runStatus() {
  if (!existsSync(DB_PATH)) {
    runSync()
  }
  const db = new DatabaseSync(DB_PATH, { readOnly: true })
  try {
    const metaRows = db.prepare('SELECT key, value FROM meta').all()
    const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]))
    const locales = db
      .prepare('SELECT locale, name, ui_keys_done, ui_keys_total, explain_available, status FROM translation_coverage ORDER BY explain_available DESC, locale ASC')
      .all()
    const openTasks = db
      .prepare(
        "SELECT id, area, status, priority, title FROM roadmap_tasks WHERE status != 'done' ORDER BY CASE status WHEN 'in_progress' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END, CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, id",
      )
      .all()

    console.log(`\n${meta.brand} Tracker — synced ${meta.updated_at}`)
    console.log(
      `Lessons: ${meta.total_lessons} | Records: ${meta.total_records} | A1 reviewed: ${meta.a1_taxonomy_reviewed}/${meta.a1_taxonomy_total} structures, ${meta.a1_questions_reviewed}/${meta.a1_questions_total} questions | translations.json: ${meta.translations_reviewed} reviewed / ${meta.translations_draft} draft`,
    )
    if (meta.content_translations_total) {
      console.log(
        `Item translations: ${meta.content_translations_complete} complete · ${meta.content_translations_stale} stale · ${meta.content_translations_missing} missing (${meta.content_translations_total} total)`,
      )
    }
    if (meta.en_a1_rich_total) {
      console.log(
        `Rich content: EN A1 ${meta.en_a1_rich_done}/${meta.en_a1_rich_total} · EN all ${meta.en_all_rich_done}/${meta.en_all_rich_total} | Modules: ${meta.vocab_total} vocab · ${meta.listening_total} listening`,
      )
    }

    console.log('\nTranslation coverage:')
    console.log(`  ${pad('Locale', 8)} ${pad('Name', 14)} ${pad('UI Keys', 10)} ${pad('Explain', 10)} Status`)
    console.log(`  ${'-'.repeat(54)}`)
    for (const r of locales) {
      const ui = `${r.ui_keys_done}/${r.ui_keys_total}`
      const exp = r.explain_available ? 'yes' : 'missing'
      console.log(`  ${pad(r.locale, 8)} ${pad(r.name, 14)} ${pad(ui, 10)} ${pad(exp, 10)} ${r.status}`)
    }

    console.log('\nOpen roadmap tasks:')
    console.log(`  ${pad('ID', 34)} ${pad('Area', 12)} ${pad('Status', 13)} ${pad('Prio', 8)} Title`)
    console.log(`  ${'-'.repeat(110)}`)
    for (const t of openTasks) {
      console.log(`  ${pad(t.id, 34)} ${pad(t.area, 12)} ${pad(t.status, 13)} ${pad(t.priority, 8)} ${t.title}`)
    }
    console.log('')
  } finally {
    db.close()
  }
}

function parseMissingArgs(args) {
  let locale = null
  let level = null
  let limit = 25

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--locale' && args[i + 1]) {
      locale = args[++i].trim().toLowerCase()
    } else if (arg.startsWith('--locale=')) {
      locale = arg.slice('--locale='.length).trim().toLowerCase()
    } else if (arg === '--level' && args[i + 1]) {
      level = args[++i].trim().toUpperCase()
    } else if (arg.startsWith('--level=')) {
      level = arg.slice('--level='.length).trim().toUpperCase()
    } else if (arg === '--limit' && args[i + 1]) {
      limit = Number.parseInt(args[++i], 10)
    } else if (arg.startsWith('--limit=')) {
      limit = Number.parseInt(arg.slice('--limit='.length), 10)
    } else {
      console.error(
        `Unknown option: ${arg}\nUsage: node scripts/dev/tracker.mjs missing [--locale <code>] [--level <A1..C2>] [--limit <n>]`,
      )
      process.exit(1)
    }
  }

  if (!Number.isFinite(limit) || limit < 1) {
    console.error('Invalid --limit value; expected a positive integer.')
    process.exit(1)
  }
  if (level && !CEFR_LEVELS.includes(level)) {
    console.error(`Invalid --level value: ${level}. Expected one of ${CEFR_LEVELS.join(', ')}.`)
    process.exit(1)
  }

  return { locale, level, limit }
}

function ensureContentTranslationsTable() {
  if (!existsSync(DB_PATH)) {
    runSync()
    return
  }
  const probe = new DatabaseSync(DB_PATH, { readOnly: true })
  let hasTable = false
  try {
    const row = probe
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'content_translations'")
      .get()
    hasTable = Boolean(row)
  } finally {
    probe.close()
  }
  if (!hasTable) runSync()
}

function runMissing(args) {
  const { locale, level, limit } = parseMissingArgs(args)
  ensureContentTranslationsTable()

  const db = new DatabaseSync(DB_PATH, { readOnly: true })
  try {
    const clauses = ["status IN ('missing', 'stale')"]
    const params = []
    if (locale) {
      clauses.push('locale = ?')
      params.push(locale)
    }
    if (level) {
      clauses.push('level = ?')
      params.push(level)
    }
    const whereSql = clauses.join(' AND ')

    const counts = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'missing' THEN 1 ELSE 0 END) AS missing,
           SUM(CASE WHEN status = 'stale' THEN 1 ELSE 0 END) AS stale
         FROM content_translations
         WHERE ${whereSql}`,
      )
      .get(...params)

    const filterLabel = [
      locale ? `locale=${locale}` : 'locale=all',
      level ? `level=${level}` : 'level=all',
    ].join(', ')

    const total = Number(counts.total || 0)
    const missingCount = Number(counts.missing || 0)
    const staleCount = Number(counts.stale || 0)

    console.log(`\nMissing/stale translations (${filterLabel}): ${total} total (${missingCount} missing, ${staleCount} stale)`)

    if (total === 0) {
      console.log('Nothing missing or stale for the selected filter.\n')
      return
    }

    if (!locale) {
      const perLocale = db
        .prepare(
          `SELECT locale,
                  SUM(CASE WHEN status = 'missing' THEN 1 ELSE 0 END) AS missing,
                  SUM(CASE WHEN status = 'stale' THEN 1 ELSE 0 END) AS stale
           FROM content_translations
           WHERE ${whereSql}
           GROUP BY locale
           ORDER BY locale ASC`,
        )
        .all(...params)
      const summaryLine = perLocale
        .map((r) => `${r.locale}:${Number(r.missing) + Number(r.stale)}`)
        .join('  ')
      console.log(`By locale: ${summaryLine}`)
    }

    const levelOrder =
      "CASE level WHEN 'A1' THEN 1 WHEN 'A2' THEN 2 WHEN 'B1' THEN 3 WHEN 'B2' THEN 4 WHEN 'C1' THEN 5 WHEN 'C2' THEN 6 ELSE 9 END"
    const sample = db
      .prepare(
        `SELECT level, slug, locale, status, source_hash
         FROM content_translations
         WHERE ${whereSql}
         ORDER BY ${levelOrder}, locale ASC, slug ASC
         LIMIT ?`,
      )
      .all(...params, limit)

    console.log('')
    console.log(`  ${pad('Level', 6)} ${pad('Slug', 34)} ${pad('Locale', 7)} ${pad('Status', 9)} Source Hash`)
    console.log(`  ${'-'.repeat(76)}`)
    for (const row of sample) {
      console.log(
        `  ${pad(row.level, 6)} ${pad(row.slug, 34)} ${pad(row.locale, 7)} ${pad(row.status, 9)} ${row.source_hash}`,
      )
    }
    if (total > sample.length) {
      console.log(`\n  Showing ${sample.length} of ${total} row(s). Pass --limit <n> to see more.`)
    }
    console.log('')
  } finally {
    db.close()
  }
}

function ensureTrackerTables() {
  if (!existsSync(DB_PATH)) {
    runSync()
    return
  }
  const probe = new DatabaseSync(DB_PATH, { readOnly: true })
  let ok = false
  try {
    const names = new Set(
      probe
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => r.name),
    )
    ok = names.has('content_translations') && names.has('lesson_enrichment') && names.has('level_modules')
  } finally {
    probe.close()
  }
  if (!ok) runSync()
}

function parseNextArgs(args) {
  let kind = 'rich'
  let course = null
  let level = null
  let limit = 15

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--kind' && args[i + 1]) kind = args[++i].trim().toLowerCase()
    else if (arg.startsWith('--kind=')) kind = arg.slice('--kind='.length).trim().toLowerCase()
    else if (arg === '--course' && args[i + 1]) course = args[++i].trim().toLowerCase()
    else if (arg.startsWith('--course=')) course = arg.slice('--course='.length).trim().toLowerCase()
    else if (arg === '--level' && args[i + 1]) level = args[++i].trim().toUpperCase()
    else if (arg.startsWith('--level=')) level = arg.slice('--level='.length).trim().toUpperCase()
    else if (arg === '--limit' && args[i + 1]) limit = Number.parseInt(args[++i], 10)
    else if (arg.startsWith('--limit=')) limit = Number.parseInt(arg.slice('--limit='.length), 10)
    else {
      console.error(
        `Unknown option: ${arg}\nUsage: node scripts/dev/tracker.mjs next [--kind rich|vocab|listening|tasks] [--course <code>] [--level <A1..C2>] [--limit <n>]`,
      )
      process.exit(1)
    }
  }
  if (!['rich', 'vocab', 'listening', 'tasks'].includes(kind)) {
    console.error(`Invalid --kind value: ${kind}. Expected one of rich, vocab, listening, tasks.`)
    process.exit(1)
  }
  if (!Number.isFinite(limit) || limit < 1) {
    console.error('Invalid --limit value; expected a positive integer.')
    process.exit(1)
  }
  if (level && !CEFR_LEVELS.includes(level)) {
    console.error(`Invalid --level value: ${level}. Expected one of ${CEFR_LEVELS.join(', ')}.`)
    process.exit(1)
  }
  return { kind, course, level, limit }
}

function runNext(args) {
  const { kind, course, level, limit } = parseNextArgs(args)
  ensureTrackerTables()
  const db = new DatabaseSync(DB_PATH, { readOnly: true })
  const levelOrder =
    "CASE level WHEN 'A1' THEN 1 WHEN 'A2' THEN 2 WHEN 'B1' THEN 3 WHEN 'B2' THEN 4 WHEN 'C1' THEN 5 WHEN 'C2' THEN 6 ELSE 9 END"
  try {
    if (kind === 'rich') {
      const clauses = ["rich_status != 'rich'"]
      const params = []
      if (course) { clauses.push('language = ?'); params.push(course) }
      if (level) { clauses.push('level = ?'); params.push(level) }
      const whereSql = clauses.join(' AND ')
      const total = Number(db.prepare(`SELECT COUNT(*) AS c FROM lesson_enrichment WHERE ${whereSql}`).get(...params).c || 0)
      const rows = db
        .prepare(
          `SELECT language, level, slug, rich_status, file_it, file_en
           FROM lesson_enrichment
           WHERE ${whereSql}
           ORDER BY CASE language WHEN 'en' THEN 1 ELSE 2 END, ${levelOrder}, slug ASC
           LIMIT ?`,
        )
        .all(...params, limit)
      console.log(`\nNext rich-content targets (${total} remaining):`)
      if (!rows.length) {
        console.log('  0 remaining — all matching lessons are enriched!\n')
        return
      }
      console.log(`  ${pad('Course', 7)} ${pad('Level', 6)} ${pad('Slug', 34)} ${pad('Status', 9)} Files`)
      console.log(`  ${'-'.repeat(96)}`)
      for (const r of rows) {
        const files = r.file_it === r.file_en ? r.file_it : `${r.file_it} | ${r.file_en}`
        console.log(`  ${pad(r.language, 7)} ${pad(r.level, 6)} ${pad(r.slug, 34)} ${pad(r.rich_status, 9)} ${files}`)
      }
      if (total > rows.length) console.log(`\n  Showing ${rows.length} of ${total}. Pass --limit <n> to see more.`)
      console.log('')
      return
    }
    if (kind === 'vocab') {
      const clauses = ['vocab_count < 20']
      const params = []
      if (course) { clauses.push('language = ?'); params.push(course) }
      if (level) { clauses.push('level = ?'); params.push(level) }
      const whereSql = clauses.join(' AND ')
      const rows = db
        .prepare(
          `SELECT language, level, vocab_count, has_sources_doc
           FROM level_modules
           WHERE ${whereSql}
           ORDER BY language ASC, ${levelOrder}
           LIMIT ?`,
        )
        .all(...params, limit)
      console.log(`\nLevels below 20 vocabulary words (${rows.length} shown):`)
      for (const r of rows) {
        console.log(`  ${pad(r.language, 4)} ${pad(r.level, 4)} vocab=${pad(r.vocab_count, 3)} sources=${r.has_sources_doc ? 'yes' : 'missing'}`)
      }
      console.log('')
      return
    }
    if (kind === 'listening') {
      const clauses = ['listening_count = 0']
      const params = []
      if (course) { clauses.push('language = ?'); params.push(course) }
      if (level) { clauses.push('level = ?'); params.push(level) }
      const whereSql = clauses.join(' AND ')
      const rows = db
        .prepare(
          `SELECT language, level, listening_count, has_sources_doc
           FROM level_modules
           WHERE ${whereSql}
           ORDER BY language ASC, ${levelOrder}
           LIMIT ?`,
        )
        .all(...params, limit)
      console.log(`\nLevels missing listening resources (${rows.length} shown):`)
      for (const r of rows) {
        console.log(`  ${pad(r.language, 4)} ${pad(r.level, 4)} listening=${r.listening_count} sources=${r.has_sources_doc ? 'yes' : 'missing'}`)
      }
      console.log('')
      return
    }
    const rows = db
      .prepare(
        `SELECT id, area, status, priority, title
         FROM roadmap_tasks
         WHERE status != 'done'
         ORDER BY CASE status WHEN 'in_progress' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END,
                  CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, id
         LIMIT ?`,
      )
      .all(limit)
    console.log(`\nOpen roadmap tasks (${rows.length} shown):`)
    for (const t of rows) {
      console.log(`  ${pad(t.id, 34)} ${pad(t.status, 12)} ${pad(t.priority, 7)} ${t.title}`)
    }
    console.log('')
  } finally {
    db.close()
  }
}

const cmd = process.argv[2] || 'sync'
if (cmd === 'sync') {
  runSync()
} else if (cmd === 'status') {
  runStatus()
} else if (cmd === 'missing') {
  runMissing(process.argv.slice(3))
} else if (cmd === 'next') {
  runNext(process.argv.slice(3))
} else {
  console.error(`Unknown command: ${cmd}\nUsage: node scripts/dev/tracker.mjs [sync|status|missing|next] [--kind rich|vocab|listening|tasks] [--course <code>] [--locale <code>] [--level <A1..C2>] [--limit <n>]`)
  process.exit(1)
}
