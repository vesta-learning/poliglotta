// Generates packages/core/src/progress-catalog-v1.ts in a strictly append-only way.
// Existing slot indices are never shifted or reused; retired IDs stay as null tombstones.
// Usage:
//   node scripts/dev/build-progress-catalog.mjs          # Append new IDs atomically
//   node scripts/dev/build-progress-catalog.mjs --check  # Verify append-only + complete coverage (CI)
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const CHECK_MODE = process.argv.includes('--check')
const OUT_PATH = resolve('packages/core/src/progress-catalog-v1.ts')
const IDS_LOG = resolve('content/en/ids.log')
const DATASET_JSON = resolve('dist/downloads/poliglotta-all.json')
const SOURCES_DIR = resolve('sources')
const GERMAN_PREVIEW = resolve('scripts/landing/german-preview.mjs')

function loadExisting() {
  if (!existsSync(OUT_PATH)) {
    return { version: 1, epochDays: 20_454, lessons: [], questions: [], vocab: [], chapters: [] }
  }
  const src = readFileSync(OUT_PATH, 'utf8')
  const match = /export const PROGRESS_CATALOG_V1: ProgressCatalogManifest = (\{[\s\S]*\})\s*$/m.exec(src)
  if (!match) {
    throw new Error(`Could not parse existing ${OUT_PATH}`)
  }
  return JSON.parse(match[1])
}

function findDuplicates(list) {
  const seen = new Set()
  const dups = []
  for (const item of list) {
    if (item === null || item === undefined) continue
    if (seen.has(item)) dups.push(item)
    else seen.add(item)
  }
  return dups
}

function appendUnique(base, additions) {
  const out = base.slice()
  const seen = new Set(out.filter((x) => x !== null && x !== undefined))
  for (const id of additions) {
    if (typeof id === 'string' && id.length > 0 && !seen.has(id)) {
      out.push(id)
      seen.add(id)
    }
  }
  return out
}

const existing = loadExisting()
const lessons = []
const questions = []
const vocab = []
const chapters = []

// 1. Append-only canonical slugs from content/en/ids.log first
if (existsSync(IDS_LOG)) {
  for (const line of readFileSync(IDS_LOG, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const rec = JSON.parse(trimmed)
    if (rec.op === 'assign' && rec.slug) lessons.push(rec.slug)
  }
}

// 2. Full EN curriculum (A1-C2) from built dataset export
if (!existsSync(DATASET_JSON)) {
  throw new Error('Missing dist/downloads/poliglotta-all.json. Run `npm run studio` first.')
}
const dataset = JSON.parse(readFileSync(DATASET_JSON, 'utf8'))
for (const lvl of Object.values(dataset.levels || {})) {
  for (const lesson of lvl.lessons || []) {
    if (lesson.slug) lessons.push(lesson.slug)
    if (lesson.chapter_it) chapters.push(lesson.chapter_it)
    if (lesson.chapter_en) chapters.push(lesson.chapter_en)
    for (const q of lesson.questions || []) {
      if (q.id) questions.push(q.id)
    }
  }
}

// 3. Dynamic discovery across sources/*/ (level-modules.json vocab + assessments/*.json banks)
if (existsSync(SOURCES_DIR)) {
  const dirs = readdirSync(SOURCES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'common')
    .map((d) => d.name)
    .sort()
  for (const iso of dirs) {
    const modPath = join(SOURCES_DIR, iso, 'level-modules.json')
    if (existsSync(modPath)) {
      const modData = JSON.parse(readFileSync(modPath, 'utf8'))
      for (const list of Object.values(modData.vocabulary || {})) {
        for (const entry of list || []) {
          if (entry?.id) vocab.push(entry.id)
        }
      }
    }
    const assessDir = join(SOURCES_DIR, iso, 'assessments')
    if (existsSync(assessDir)) {
      const files = readdirSync(assessDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
      for (const f of files) {
        const bank = JSON.parse(readFileSync(join(assessDir, f), 'utf8'))
        for (const item of bank.items || []) {
          if (item?.id) questions.push(item.id)
        }
      }
    }
  }
}

// 4. German starter IDs
if (existsSync(GERMAN_PREVIEW)) {
  const deSrc = readFileSync(GERMAN_PREVIEW, 'utf8')
  for (const m of deSrc.matchAll(/\bid:\s*'(de-[^']+)'/g)) {
    if (m[1].includes('-q-')) questions.push(m[1])
    else lessons.push(m[1])
  }
}

const next = {
  version: existing.version ?? 1,
  epochDays: existing.epochDays ?? 20_454,
  lessons: appendUnique(existing.lessons || [], lessons),
  questions: appendUnique(existing.questions || [], questions),
  vocab: appendUnique(existing.vocab || [], vocab),
  chapters: appendUnique(existing.chapters || [], chapters),
}

// Append-only invariant check (runs in both sync and --check modes)
const buckets = ['lessons', 'questions', 'vocab', 'chapters']
for (const bucket of buckets) {
  const base = existing[bucket] || []
  const dups = findDuplicates(base)
  if (dups.length > 0) {
    console.error(`Duplicate entries in progress catalog ${bucket}: ${dups.slice(0, 5).join(', ')}`)
    process.exit(1)
  }
  for (let i = 0; i < base.length; i++) {
    if (next[bucket][i] !== base[i]) {
      console.error(`Append-only violation in ${bucket} at slot ${i}: expected ${base[i]}, got ${next[bucket][i]}`)
      process.exit(1)
    }
  }
}

if (CHECK_MODE) {
  const missing = []
  for (const bucket of buckets) {
    const delta = next[bucket].length - (existing[bucket] || []).length
    if (delta > 0) missing.push(`${bucket}: +${delta}`)
  }
  if (missing.length > 0) {
    console.error(`Progress catalog is missing IDs (${missing.join(', ')}). Run \`npm run catalog:sync\`.`)
    process.exit(1)
  }
  console.log(
    `OK — progress catalog append-only & complete: ${next.lessons.length} lessons, ${next.questions.length} questions, ${next.vocab.length} vocab, ${next.chapters.length} chapters`,
  )
  process.exit(0)
}

const ts = [
  '// Auto-generated by scripts/dev/build-progress-catalog.mjs — STRICTLY APPEND-ONLY.',
  '// Never reorder or delete existing entries; replace retired IDs with null tombstones.',
  "import type { ProgressCatalogManifest } from './progress-bitmap.ts'",
  '',
  `export const PROGRESS_CATALOG_V1: ProgressCatalogManifest = ${JSON.stringify(next)}`,
  '',
].join('\n')

const tmpPath = `${OUT_PATH}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
writeFileSync(tmpPath, ts, 'utf8')
renameSync(tmpPath, OUT_PATH)
console.log(
  `Wrote ${OUT_PATH}: ${next.lessons.length} lessons, ${next.questions.length} questions, ${next.vocab.length} vocab, ${next.chapters.length} chapters`,
)
