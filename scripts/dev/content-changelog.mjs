#!/usr/bin/env node
// Automated curriculum & dataset changelog generator (zero external deps, node:sqlite).
// Compares two content snapshots (or a live repo snapshot against an empty baseline)
// to summarize added/removed lessons, append-only ID integrity, verification coverage,
// and 4-5 option MCQ upgrade progress across releases.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DEFAULT_ROOT = path.resolve(__dirname, '../..')

function atomicWrite(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, content, 'utf8')
  fs.renameSync(tmpPath, targetPath)
}

function parseIdsLog(rootDir) {
  const logPath = path.join(rootDir, 'content', 'en', 'ids.log')
  if (!fs.existsSync(logPath)) return { ids: [], slugs: [], count: 0 }
  const lines = fs.readFileSync(logPath, 'utf8').split(/\r?\n/).filter((l) => l.trim().length > 0)
  const ids = []
  const slugs = []
  for (const line of lines) {
    try {
      const entry = JSON.parse(line)
      if (typeof entry.id === 'number') ids.push(entry.id)
      if (typeof entry.slug === 'string' && entry.slug.length > 0) slugs.push(entry.slug)
    } catch {
      // Skip malformed lines without crashing snapshot collection
    }
  }
  ids.sort((a, b) => a - b)
  slugs.sort()
  return { ids, slugs, count: lines.length }
}

function scanAssessments(rootDir) {
  const sourcesDir = path.join(rootDir, 'sources')
  const byCourseLevel = {}
  let total = 0
  let mcq4Plus = 0
  let mcq2Opt = 0

  if (!fs.existsSync(sourcesDir)) {
    return { total, mcq4Plus, mcq2Opt, byCourseLevel }
  }

  const courseDirs = fs.readdirSync(sourcesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()

  for (const lang of courseDirs) {
    const assessDir = path.join(sourcesDir, lang, 'assessments')
    if (!fs.existsSync(assessDir)) continue
    const files = fs.readdirSync(assessDir).filter((f) => f.endsWith('.json')).sort()
    for (const file of files) {
      let data
      try {
        data = JSON.parse(fs.readFileSync(path.join(assessDir, file), 'utf8'))
      } catch {
        continue
      }
      if (!data || !Array.isArray(data.items) || data.items.length === 0) continue
      for (const item of data.items) {
        const level = typeof item?.level === 'string' ? item.level : 'unknown'
        const key = `${lang}:${level}`
        if (!byCourseLevel[key]) {
          byCourseLevel[key] = { total: 0, mcq4Plus: 0, mcq2Opt: 0 }
        }
        total += 1
        byCourseLevel[key].total += 1
        if (item?.type === 'mcq' && Array.isArray(item.options)) {
          if (item.options.length >= 4) {
            mcq4Plus += 1
            byCourseLevel[key].mcq4Plus += 1
          } else if (item.options.length === 2) {
            mcq2Opt += 1
            byCourseLevel[key].mcq2Opt += 1
          }
        }
      }
    }
  }

  const sortedByCourseLevel = {}
  for (const key of Object.keys(byCourseLevel).sort()) {
    sortedByCourseLevel[key] = byCourseLevel[key]
  }
  return { total, mcq4Plus, mcq2Opt, byCourseLevel: sortedByCourseLevel }
}

/**
 * Collect a deterministic content snapshot from tracker.sqlite, content/en/ids.log,
 * and sources/<lang>/assessments/*.json. Zero local filesystem paths are embedded.
 */
export function collectContentSnapshot(rootDir = DEFAULT_ROOT) {
  const trackerPath = path.join(rootDir, 'docs', 'tracker.sqlite')
  const lessonsByCourseLevel = {}
  const lessonIdsSet = new Set()
  const verifiedCounts = {
    a1TaxonomyReviewed: 0,
    a1TaxonomyTotal: 0,
    a1QuestionsReviewed: 0,
    a1QuestionsTotal: 0,
    translationsComplete: 0,
    translationsStale: 0,
    translationsReviewed: 0,
  }
  let trackerMcq3Plus = 0
  let trackerMcq2 = 0
  let trackerQuestionTotal = 0

  if (fs.existsSync(trackerPath)) {
    const db = new DatabaseSync(trackerPath, { readOnly: true })
    try {
      const tables = new Set(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name),
      )

      if (tables.has('curriculum_levels')) {
        const rows = db.prepare('SELECT language, level, lessons_count FROM curriculum_levels ORDER BY language, level').all()
        for (const r of rows) {
          lessonsByCourseLevel[`${r.language}:${r.level}`] = Number(r.lessons_count) || 0
        }
      }

      if (tables.has('lesson_enrichment')) {
        const rows = db.prepare('SELECT language, level, slug FROM lesson_enrichment ORDER BY language, level, slug').all()
        for (const r of rows) {
          lessonIdsSet.add(`${r.language}:${r.level}:${r.slug}`)
        }
      } else if (tables.has('content_translations')) {
        const rows = db.prepare('SELECT DISTINCT language, level, slug FROM content_translations ORDER BY language, level, slug').all()
        for (const r of rows) {
          lessonIdsSet.add(`${r.language}:${r.level}:${r.slug}`)
        }
      }

      if (tables.has('meta')) {
        const metaRows = db.prepare('SELECT key, value FROM meta').all()
        const metaMap = Object.fromEntries(metaRows.map((r) => [r.key, r.value]))
        verifiedCounts.a1TaxonomyReviewed = Number(metaMap.a1_taxonomy_reviewed) || 0
        verifiedCounts.a1TaxonomyTotal = Number(metaMap.a1_taxonomy_total) || 0
        verifiedCounts.a1QuestionsReviewed = Number(metaMap.a1_questions_reviewed) || 0
        verifiedCounts.a1QuestionsTotal = Number(metaMap.a1_questions_total) || 0
        verifiedCounts.translationsComplete = Number(metaMap.content_translations_complete) || 0
        verifiedCounts.translationsStale = Number(metaMap.content_translations_stale) || 0
        verifiedCounts.translationsReviewed = Number(metaMap.translations_reviewed) || 0
      }

      if (tables.has('question_type_stats')) {
        const rows = db.prepare('SELECT mcq_3plus, mcq_2, total FROM question_type_stats').all()
        for (const r of rows) {
          trackerMcq3Plus += Number(r.mcq_3plus) || 0
          trackerMcq2 += Number(r.mcq_2) || 0
          trackerQuestionTotal += Number(r.total) || 0
        }
      }
    } finally {
      db.close()
    }
  }

  const idsLog = parseIdsLog(rootDir)
  const assessments = scanAssessments(rootDir)
  const lessonIds = [...lessonIdsSet].sort()

  return {
    schemaVersion: 1,
    lessonsByCourseLevel,
    lessonIds,
    lessonsCount: lessonIds.length,
    idsLogIds: idsLog.ids,
    idsLogCount: idsLog.count,
    verifiedCounts,
    questionStats: {
      total: trackerQuestionTotal,
      mcq3Plus: trackerMcq3Plus,
      mcq2: trackerMcq2,
    },
    assessmentStats: assessments,
  }
}

function emptySnapshot() {
  return {
    schemaVersion: 1,
    lessonsByCourseLevel: {},
    lessonIds: [],
    lessonsCount: 0,
    idsLogIds: [],
    idsLogCount: 0,
    verifiedCounts: {
      a1TaxonomyReviewed: 0,
      a1TaxonomyTotal: 0,
      a1QuestionsReviewed: 0,
      a1QuestionsTotal: 0,
      translationsComplete: 0,
      translationsStale: 0,
      translationsReviewed: 0,
    },
    questionStats: { total: 0, mcq3Plus: 0, mcq2: 0 },
    assessmentStats: { total: 0, mcq4Plus: 0, mcq2Opt: 0, byCourseLevel: {} },
  }
}

/**
 * Diff two content snapshots produced by collectContentSnapshot().
 * Flags any removed lesson IDs or retired ids.log entries because IDs are append-only.
 */
export function diffContentSnapshots(prevInput, next) {
  const prev = prevInput || emptySnapshot()

  const prevLessons = new Set(prev.lessonIds || [])
  const nextLessons = new Set(next.lessonIds || [])
  const addedLessons = [...nextLessons].filter((id) => !prevLessons.has(id)).sort()
  const removedLessons = [...prevLessons].filter((id) => !nextLessons.has(id)).sort()

  const prevIds = new Set(prev.idsLogIds || [])
  const nextIds = new Set(next.idsLogIds || [])
  const addedIds = [...nextIds].filter((id) => !prevIds.has(id)).sort((a, b) => a - b)
  const retiredIds = [...prevIds].filter((id) => !nextIds.has(id)).sort((a, b) => a - b)

  const prevV = prev.verifiedCounts || {}
  const nextV = next.verifiedCounts || {}
  const verifiedDelta = {
    a1TaxonomyReviewed: (nextV.a1TaxonomyReviewed || 0) - (prevV.a1TaxonomyReviewed || 0),
    a1QuestionsReviewed: (nextV.a1QuestionsReviewed || 0) - (prevV.a1QuestionsReviewed || 0),
    translationsComplete: (nextV.translationsComplete || 0) - (prevV.translationsComplete || 0),
    translationsStale: (nextV.translationsStale || 0) - (prevV.translationsStale || 0),
    translationsReviewed: (nextV.translationsReviewed || 0) - (prevV.translationsReviewed || 0),
  }

  const prevA = prev.assessmentStats || { total: 0, mcq4Plus: 0, mcq2Opt: 0, byCourseLevel: {} }
  const nextA = next.assessmentStats || { total: 0, mcq4Plus: 0, mcq2Opt: 0, byCourseLevel: {} }
  const allCourseKeys = [...new Set([
    ...Object.keys(prevA.byCourseLevel || {}),
    ...Object.keys(nextA.byCourseLevel || {}),
  ])].sort()

  const assessmentDeltaByCourse = {}
  for (const key of allCourseKeys) {
    const p = prevA.byCourseLevel?.[key] || { total: 0, mcq4Plus: 0, mcq2Opt: 0 }
    const n = nextA.byCourseLevel?.[key] || { total: 0, mcq4Plus: 0, mcq2Opt: 0 }
    const delta = {
      total: n.total - p.total,
      mcq4Plus: n.mcq4Plus - p.mcq4Plus,
      mcq2Opt: n.mcq2Opt - p.mcq2Opt,
    }
    if (delta.total !== 0 || delta.mcq4Plus !== 0 || delta.mcq2Opt !== 0) {
      assessmentDeltaByCourse[key] = delta
    }
  }

  const prevQ = prev.questionStats || { total: 0, mcq3Plus: 0, mcq2: 0 }
  const nextQ = next.questionStats || { total: 0, mcq3Plus: 0, mcq2: 0 }

  return {
    addedLessons,
    removedLessons,
    addedIds,
    retiredIds,
    appendOnlyViolation: retiredIds.length > 0 || removedLessons.length > 0,
    verifiedDelta,
    verifiedCurrent: { ...nextV },
    mcq4PlusDelta: (nextA.mcq4Plus || 0) - (prevA.mcq4Plus || 0),
    mcq2OptDelta: (nextA.mcq2Opt || 0) - (prevA.mcq2Opt || 0),
    assessmentTotalDelta: (nextA.total || 0) - (prevA.total || 0),
    assessmentDeltaByCourse,
    questionStatsDelta: {
      total: (nextQ.total || 0) - (prevQ.total || 0),
      mcq3Plus: (nextQ.mcq3Plus || 0) - (prevQ.mcq3Plus || 0),
      mcq2: (nextQ.mcq2 || 0) - (prevQ.mcq2 || 0),
    },
    totals: {
      lessons: next.lessonsCount || 0,
      idsLog: next.idsLogCount || 0,
      assessments: nextA.total || 0,
      mcq4Plus: nextA.mcq4Plus || 0,
      mcq2Opt: nextA.mcq2Opt || 0,
      trackerMcq3Plus: nextQ.mcq3Plus || 0,
      trackerMcq2: nextQ.mcq2 || 0,
    },
  }
}

function fmtDelta(n) {
  if (n > 0) return `+${n}`
  return String(n)
}

/**
 * Render a concise, researcher-friendly Markdown changelog from a diff object.
 */
export function renderChangelogMarkdown(diff, meta = {}) {
  const fromLabel = meta.from || 'baseline'
  const toLabel = meta.to || 'current'
  const lines = [
    `# Curriculum & Dataset Changelog (${fromLabel} → ${toLabel})`,
    '',
    'Generated automatically from `docs/tracker.sqlite`, `content/en/ids.log`, and `sources/*/assessments/*.json`.',
    '',
    '## Summary',
    '',
    '| Metric | Current | Delta |',
    '|---|---:|---:|',
    `| Tracked lessons | ${diff.totals.lessons} | ${fmtDelta(diff.addedLessons.length - diff.removedLessons.length)} |`,
    `| Append-only IDs (\`ids.log\`) | ${diff.totals.idsLog} | ${fmtDelta(diff.addedIds.length - diff.retiredIds.length)} |`,
    `| Assessment bank items | ${diff.totals.assessments} | ${fmtDelta(diff.assessmentTotalDelta)} |`,
    `| 4+ option MCQ (assessment banks) | ${diff.totals.mcq4Plus} | ${fmtDelta(diff.mcq4PlusDelta)} |`,
    `| 2-option MCQ (assessment banks) | ${diff.totals.mcq2Opt} | ${fmtDelta(diff.mcq2OptDelta)} |`,
    `| 3+ option MCQ (tracker total) | ${diff.totals.trackerMcq3Plus} | ${fmtDelta(diff.questionStatsDelta.mcq3Plus)} |`,
    `| 2-option MCQ (tracker total) | ${diff.totals.trackerMcq2} | ${fmtDelta(diff.questionStatsDelta.mcq2)} |`,
    '',
    '## Verification Coverage Delta',
    '',
    '| Metric | Current | Delta |',
    '|---|---:|---:|',
    `| A1 taxonomy reviewed | ${diff.verifiedCurrent.a1TaxonomyReviewed || 0} / ${diff.verifiedCurrent.a1TaxonomyTotal || 0} | ${fmtDelta(diff.verifiedDelta.a1TaxonomyReviewed)} |`,
    `| A1 questions reviewed | ${diff.verifiedCurrent.a1QuestionsReviewed || 0} / ${diff.verifiedCurrent.a1QuestionsTotal || 0} | ${fmtDelta(diff.verifiedDelta.a1QuestionsReviewed)} |`,
    `| Content translations complete | ${diff.verifiedCurrent.translationsComplete || 0} | ${fmtDelta(diff.verifiedDelta.translationsComplete)} |`,
    `| Content translations stale | ${diff.verifiedCurrent.translationsStale || 0} | ${fmtDelta(diff.verifiedDelta.translationsStale)} |`,
    `| Reviewed UI/editorial translations | ${diff.verifiedCurrent.translationsReviewed || 0} | ${fmtDelta(diff.verifiedDelta.translationsReviewed)} |`,
    '',
    '## 4–5 Option MCQ Upgrade Progress (By Course & Level)',
    '',
  ]

  const courseKeys = Object.keys(diff.assessmentDeltaByCourse || {})
  if (courseKeys.length === 0) {
    lines.push('No assessment bank changes between snapshots.', '')
  } else {
    lines.push('| Course:Level | Items Delta | 4+ Option MCQ Delta | 2-Option MCQ Delta |')
    lines.push('|---|---:|---:|---:|')
    for (const key of courseKeys) {
      const d = diff.assessmentDeltaByCourse[key]
      lines.push(`| \`${key}\` | ${fmtDelta(d.total)} | ${fmtDelta(d.mcq4Plus)} | ${fmtDelta(d.mcq2Opt)} |`)
    }
    lines.push('')
  }

  lines.push('## Added & Updated Lessons', '')
  if (diff.addedLessons.length === 0) {
    lines.push('No newly added lessons in this range.', '')
  } else {
    const preview = diff.addedLessons.slice(0, 50)
    for (const id of preview) lines.push(`- \`${id}\``)
    if (diff.addedLessons.length > preview.length) {
      lines.push(`- …and ${diff.addedLessons.length - preview.length} more`)
    }
    lines.push('')
  }

  lines.push('## Append-Only ID Integrity', '')
  if (!diff.appendOnlyViolation) {
    lines.push('OK: 0 removed lessons and 0 retired `content/en/ids.log` IDs.')
  } else {
    lines.push(`WARNING: ${diff.removedLessons.length} removed lesson(s) and ${diff.retiredIds.length} retired \`ids.log\` ID(s) detected.`)
    for (const id of diff.removedLessons) lines.push(`- Removed lesson: \`${id}\``)
    for (const id of diff.retiredIds) lines.push(`- Retired ID: \`${id}\``)
  }
  lines.push('')

  return lines.join('\n')
}

function parseArgs(argv) {
  const args = { snapshotOut: null, from: null, out: null, json: false, fromLabel: null, toLabel: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--snapshot-out') args.snapshotOut = argv[++i]
    else if (a === '--from') args.from = argv[++i]
    else if (a === '--out') args.out = argv[++i]
    else if (a === '--from-label') args.fromLabel = argv[++i]
    else if (a === '--to-label') args.toLabel = argv[++i]
    else if (a === '--json') args.json = true
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const current = collectContentSnapshot(DEFAULT_ROOT)

  if (args.snapshotOut) {
    atomicWrite(path.resolve(args.snapshotOut), `${JSON.stringify(current, null, 2)}\n`)
  }

  const prev = args.from ? JSON.parse(fs.readFileSync(path.resolve(args.from), 'utf8')) : null
  const diff = diffContentSnapshots(prev, current)
  const markdown = renderChangelogMarkdown(diff, {
    from: args.fromLabel || (args.from ? path.basename(args.from) : 'empty-baseline'),
    to: args.toLabel || 'current',
  })

  if (args.out) {
    atomicWrite(path.resolve(args.out), markdown)
  }

  if (args.json) {
    console.log(JSON.stringify(diff, null, 2))
  } else if (!args.out) {
    process.stdout.write(markdown)
  } else {
    console.log(`Wrote content changelog to ${path.basename(args.out)} (lessons: ${diff.totals.lessons}, assessments: ${diff.totals.assessments}, mcq4+: ${diff.totals.mcq4Plus}).`)
  }

  if (diff.appendOnlyViolation) {
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main()
}
