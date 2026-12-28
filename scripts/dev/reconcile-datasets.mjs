import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

function toPosixPath(p) {
  return p.split('\\').join('/')
}

async function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  const raw = await readFile(filePath, 'utf8')
  return JSON.parse(raw)
}

async function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const entries = await readdir(dir, { withFileTypes: true })
  const out = []
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...(await walkFiles(full)))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out.sort()
}

async function sha256File(filePath) {
  const buf = await readFile(filePath)
  return {
    sha256: createHash('sha256').update(buf).digest('hex'),
    size_bytes: buf.length,
  }
}

async function loadGermanPreviewLessons(baseDir) {
  const previewPath = join(baseDir, 'scripts/landing/german-preview.mjs')
  if (!existsSync(previewPath)) return []
  try {
    const mod = await import(pathToFileURL(previewPath).href)
    return Array.isArray(mod.LESSONS) ? mod.LESSONS : []
  } catch {
    return []
  }
}

async function scanAssessmentBanks(baseDir) {
  const sourcesDir = join(baseDir, 'sources')
  const files = []
  if (!existsSync(sourcesDir)) return files

  const langs = (await readdir(sourcesDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()

  for (const lang of langs) {
    const assessDir = join(sourcesDir, lang, 'assessments')
    if (!existsSync(assessDir)) continue
    const entries = (await readdir(assessDir, { withFileTypes: true }))
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => e.name)
      .sort()
    for (const name of entries) {
      const full = join(assessDir, name)
      const data = await readJsonIfExists(full)
      const items = Array.isArray(data?.items) ? data.items : []
      files.push({
        path: toPosixPath(relative(baseDir, full)),
        language: data?.language || lang,
        source: data?.source || 'unknown',
        status: data?.status || null,
        learner_display_allowed: typeof data?.learner_display_allowed === 'boolean' ? data.learner_display_allowed : null,
        catalog_ref: data?.catalog_ref || null,
        rights_ref: data?.rights_ref || null,
        items_count: items.length,
      })
    }
  }
  return files
}

function parseIdsLog(raw) {
  const slugs = []
  const lines = raw.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'))
  let invalidLines = 0
  for (const line of lines) {
    try {
      const rec = JSON.parse(line)
      if (rec && typeof rec.slug === 'string') slugs.push(rec.slug)
    } catch {
      invalidLines += 1
    }
  }
  return { count: lines.length, slugs, invalid_lines: invalidLines }
}

/**
 * Reconcile docs/universalcefr-catalog.json and docs/universalcefr-coverage.json
 * against actual local assessment bank files in sources/<lang>/assessments/*.json.
 * Never fabricates missing counts; reports exact deltas.
 */
export async function reconcileUniversalCefrSnapshot(root = '.') {
  const baseDir = resolve(root)
  const catalogPath = join(baseDir, 'docs/universalcefr-catalog.json')
  const coveragePath = join(baseDir, 'docs/universalcefr-coverage.json')

  const catalog = await readJsonIfExists(catalogPath)
  const coverage = await readJsonIfExists(coveragePath)
  const banks = await scanAssessmentBanks(baseDir)

  const mismatches = []

  const catalogDatasets = Array.isArray(catalog?.datasets) ? catalog.datasets : []
  const catalogDeclared = typeof catalog?.count === 'number' ? catalog.count : null
  if (!catalog) {
    mismatches.push({ code: 'missing_catalog', message: 'Missing docs/universalcefr-catalog.json' })
  } else if (catalogDeclared !== null && catalogDeclared !== catalogDatasets.length) {
    mismatches.push({
      code: 'catalog_count_mismatch',
      message: `Catalog count (${catalogDeclared}) != datasets.length (${catalogDatasets.length})`,
    })
  }

  const coverageEntries = coverage && typeof coverage === 'object' && !Array.isArray(coverage)
    ? Object.entries(coverage)
    : []
  if (!coverage) {
    mismatches.push({ code: 'missing_coverage', message: 'Missing docs/universalcefr-coverage.json' })
  }

  const catalogIds = new Set(catalogDatasets.map((d) => d.id).filter(Boolean))
  const coverageIds = new Set(coverageEntries.map(([id]) => id))

  const inCatalogNotCoverage = [...catalogIds].filter((id) => !coverageIds.has(id)).sort()
  const inCoverageNotCatalog = [...coverageIds].filter((id) => !catalogIds.has(id)).sort()

  const coverageByRepo = {}
  const coverageByLanguage = {}
  let coverageTotalRows = 0

  for (const [repoId, rows] of coverageEntries) {
    if (!Array.isArray(rows)) continue
    let repoSum = 0
    const repoLangs = new Set()
    for (const row of rows) {
      const c = typeof row?.count === 'number' ? row.count : 0
      repoSum += c
      coverageTotalRows += c
      if (typeof row?.language === 'string' && row.language) {
        repoLangs.add(row.language)
        if (!coverageByLanguage[row.language]) {
          coverageByLanguage[row.language] = { repos: new Set(), rows: 0 }
        }
        coverageByLanguage[row.language].repos.add(repoId)
        coverageByLanguage[row.language].rows += c
      }
    }
    coverageByRepo[repoId] = {
      rows: repoSum,
      languages: [...repoLangs].sort(),
    }
  }

  const universalcefrBanks = banks.filter((b) => b.source === 'universalcefr')
  const poliglottaBanks = banks.filter((b) => b.source !== 'universalcefr')

  const localUcItemsTotal = universalcefrBanks.reduce((s, b) => s + b.items_count, 0)
  const localOtherItemsTotal = poliglottaBanks.reduce((s, b) => s + b.items_count, 0)

  const allLangs = new Set([
    ...Object.keys(coverageByLanguage),
    ...universalcefrBanks.map((b) => b.language),
    ...poliglottaBanks.map((b) => b.language),
  ])

  const byLanguage = [...allLangs].sort().map((lang) => {
    const cov = coverageByLanguage[lang]
    const covRows = cov ? cov.rows : 0
    const covRepos = cov ? cov.repos.size : 0
    const ucItems = universalcefrBanks
      .filter((b) => b.language === lang)
      .reduce((s, b) => s + b.items_count, 0)
    const otherItems = poliglottaBanks
      .filter((b) => b.language === lang)
      .reduce((s, b) => s + b.items_count, 0)
    return {
      language: lang,
      coverage_repos: covRepos,
      coverage_rows: covRows,
      local_universalcefr_items: ucItems,
      local_other_items: otherItems,
      delta_coverage_minus_local_uc: covRows - ucItems,
    }
  })

  return {
    schema_version: 1,
    status: mismatches.length === 0 ? 'ok' : 'mismatch',
    catalog: {
      present: Boolean(catalog),
      declared_count: catalogDeclared,
      actual_count: catalogDatasets.length,
    },
    coverage: {
      present: Boolean(coverage),
      repos_count: coverageEntries.length,
      total_rows: coverageTotalRows,
      by_repo: coverageByRepo,
    },
    catalog_vs_coverage: {
      in_catalog_not_coverage: inCatalogNotCoverage,
      in_coverage_not_catalog: inCoverageNotCatalog,
    },
    local_assessment_banks: {
      universalcefr_banks: universalcefrBanks,
      local_universalcefr_items_total: localUcItemsTotal,
      local_other_items_total: localOtherItemsTotal,
      delta_rows_minus_local_items: coverageTotalRows - localUcItemsTotal,
    },
    by_language: byLanguage,
    mismatches,
  }
}

/**
 * Read-only audit comparing authored source material (content/en/,
 * scripts/landing/german-preview.mjs, sources/*\/assessments/*.json)
 * against generated dist/downloads/ artifacts.
 */
export async function reconcileDatasets(root = '.') {
  const baseDir = resolve(root)
  const mismatches = []

  // --- Authored English ---
  const idsLogPath = join(baseDir, 'content/en/ids.log')
  const idsLogInfo = existsSync(idsLogPath)
    ? parseIdsLog(await readFile(idsLogPath, 'utf8'))
    : { count: 0, slugs: [], invalid_lines: 0 }

  if (idsLogInfo.invalid_lines > 0) {
    mismatches.push({
      code: 'ids_log_invalid_lines',
      message: `content/en/ids.log has ${idsLogInfo.invalid_lines} invalid JSON line(s)`,
    })
  }

  const taxonomyFiles = await walkFiles(join(baseDir, 'content/en/taxonomy'))
  const questionFiles = await walkFiles(join(baseDir, 'content/en/questions'))

  // --- Authored German ---
  const germanLessons = await loadGermanPreviewLessons(baseDir)
  const germanLessonIds = germanLessons.map((l) => l.id).filter(Boolean).sort()

  // --- Authored Assessment Banks ---
  const assessmentBanks = await scanAssessmentBanks(baseDir)
  const assessmentsByLang = {}
  const assessmentsBySource = {}
  let assessmentsTotalItems = 0
  for (const b of assessmentBanks) {
    assessmentsTotalItems += b.items_count
    assessmentsByLang[b.language] = (assessmentsByLang[b.language] || 0) + b.items_count
    assessmentsBySource[b.source] = (assessmentsBySource[b.source] || 0) + b.items_count
  }

  // --- Generated Downloads ---
  const downloadsDir = join(baseDir, 'dist/downloads')
  const manifestPath = join(downloadsDir, 'manifest.json')
  const manifest = await readJsonIfExists(manifestPath)
  const allJsonPath = join(downloadsDir, 'poliglotta-all.json')
  const allJson = await readJsonIfExists(allJsonPath)
  const allSqlitePath = join(downloadsDir, 'poliglotta-all.sqlite')
  const allSqlitePresent = existsSync(allSqlitePath)

  const deAllJsonPath = join(downloadsDir, 'de/poliglotta-de-all.json')
  const deAllJson = await readJsonIfExists(deAllJsonPath)
  const deA1JsonPath = join(downloadsDir, 'de/poliglotta-de-a1.json')
  const deA1Json = await readJsonIfExists(deA1JsonPath)
  const deAllSqlitePath = join(downloadsDir, 'de/poliglotta-de-all.sqlite')
  const deAllSqlitePresent = existsSync(deAllSqlitePath)

  const manifestMismatches = []
  if (manifest && Array.isArray(manifest.files)) {
    for (const entry of manifest.files) {
      if (entry.upcoming) continue
      const full = join(downloadsDir, entry.filename)
      if (!existsSync(full)) {
        manifestMismatches.push({
          filename: entry.filename,
          issue: 'missing_file',
        })
        mismatches.push({
          code: 'manifest_missing_file',
          message: `Manifest entry missing on disk: ${entry.filename}`,
        })
        continue
      }
      const actual = await sha256File(full)
      if (typeof entry.sha256 === 'string' && entry.sha256 !== actual.sha256) {
        manifestMismatches.push({
          filename: entry.filename,
          issue: 'sha256_mismatch',
          expected: entry.sha256,
          actual: actual.sha256,
        })
        mismatches.push({
          code: 'manifest_sha256_mismatch',
          message: `SHA-256 mismatch for ${entry.filename}`,
        })
      }
      if (typeof entry.size_bytes === 'number' && entry.size_bytes !== actual.size_bytes) {
        manifestMismatches.push({
          filename: entry.filename,
          issue: 'size_mismatch',
          expected: entry.size_bytes,
          actual: actual.size_bytes,
        })
        mismatches.push({
          code: 'manifest_size_mismatch',
          message: `Size mismatch for ${entry.filename}`,
        })
      }
    }
  } else if (!manifest) {
    mismatches.push({
      code: 'missing_manifest',
      message: 'Missing dist/downloads/manifest.json',
    })
  }

  // Per-level English breakdown & consistency checks
  const englishByLevel = {}
  const englishDownloadSlugs = new Set()
  const englishLevelFileMismatches = []

  if (allJson && allJson.levels && typeof allJson.levels === 'object') {
    for (const [level, pkg] of Object.entries(allJson.levels)) {
      const s = pkg?.stats || {}
      const lessons = Array.isArray(pkg?.lessons) ? pkg.lessons : []
      for (const l of lessons) {
        if (l?.slug) englishDownloadSlugs.add(l.slug)
      }
      const sumBreakdown =
        (s.lessons_count || 0) +
        (s.questions_count || 0) +
        (s.exam_questions_count || 0) +
        (s.scenarios_count || 0) +
        (s.applications_count || 0)
      englishByLevel[level] = {
        lessons_count: s.lessons_count || 0,
        chapters_count: s.chapters_count || 0,
        questions_count: s.questions_count || 0,
        exam_questions_count: s.exam_questions_count || 0,
        scenarios_count: s.scenarios_count || 0,
        applications_count: s.applications_count || 0,
        records_count: s.records_count || 0,
        sum_breakdown: sumBreakdown,
        unclassified_records_delta: (s.records_count || 0) - sumBreakdown,
      }

      const levelFile = join(downloadsDir, `poliglotta-en-${level.toLowerCase()}.json`)
      const levelJson = await readJsonIfExists(levelFile)
      if (!levelJson) {
        englishLevelFileMismatches.push({ level, issue: 'missing_level_file' })
        mismatches.push({
          code: 'missing_level_file',
          message: `Missing per-level download file for ${level}`,
        })
      } else if (levelJson.stats) {
        const keys = ['lessons_count', 'questions_count', 'exam_questions_count', 'scenarios_count', 'applications_count', 'records_count']
        for (const k of keys) {
          if (levelJson.stats[k] !== s[k]) {
            englishLevelFileMismatches.push({
              level,
              issue: 'stat_mismatch',
              field: k,
              all_bundle: s[k],
              level_file: levelJson.stats[k],
            })
            mismatches.push({
              code: 'level_stat_mismatch',
              message: `${level} ${k} differs: all=${s[k]} vs file=${levelJson.stats[k]}`,
            })
          }
        }
      }
    }
  } else if (!allJson) {
    mismatches.push({
      code: 'missing_all_json',
      message: 'Missing dist/downloads/poliglotta-all.json',
    })
  }

  const englishIdsLogMissingInDownloads = allJson
    ? idsLogInfo.slugs.filter((slug) => !englishDownloadSlugs.has(slug))
    : [...idsLogInfo.slugs]

  // German comparison
  const deDownloadSlugs = Array.isArray(deA1Json?.lessons)
    ? deA1Json.lessons.map((l) => l.slug).filter(Boolean).sort()
    : []
  const deDownloadSet = new Set(deDownloadSlugs)
  const germanAuthoredSet = new Set(germanLessonIds)

  const germanMissingInDownloads = germanLessonIds.filter((id) => !deDownloadSet.has(id))
  const germanExtraInDownloads = deDownloadSlugs.filter((slug) => !germanAuthoredSet.has(slug))

  if (germanLessonIds.length > 0 && deA1Json && germanMissingInDownloads.length > 0) {
    mismatches.push({
      code: 'german_missing_lessons',
      message: `${germanMissingInDownloads.length} German preview lesson(s) missing from dist/downloads/de/poliglotta-de-a1.json`,
      detail: germanMissingInDownloads,
    })
  }
  if (germanExtraInDownloads.length > 0) {
    mismatches.push({
      code: 'german_extra_lessons',
      message: `${germanExtraInDownloads.length} extra German lesson(s) in dist/downloads/de/poliglotta-de-a1.json not in german-preview.mjs`,
      detail: germanExtraInDownloads,
    })
  }

  const universalcefr = await reconcileUniversalCefrSnapshot(baseDir)
  if (universalcefr.mismatches.length > 0) {
    for (const m of universalcefr.mismatches) {
      mismatches.push({ code: `universalcefr_${m.code}`, message: m.message })
    }
  }

  return {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    status: mismatches.length === 0 ? 'ok' : 'mismatch',
    authored: {
      english: {
        ids_log_count: idsLogInfo.count,
        ids_log_invalid_lines: idsLogInfo.invalid_lines,
        taxonomy_files_count: taxonomyFiles.length,
        question_files_count: questionFiles.length,
      },
      german: {
        preview_lessons_count: germanLessons.length,
      },
      assessments: {
        total_files: assessmentBanks.length,
        total_items: assessmentsTotalItems,
        by_language: assessmentsByLang,
        by_source: assessmentsBySource,
        files: assessmentBanks,
      },
    },
    downloads: {
      manifest_present: Boolean(manifest),
      manifest_files_count: Array.isArray(manifest?.files) ? manifest.files.length : 0,
      english: {
        all_json_present: Boolean(allJson),
        all_sqlite_present: allSqlitePresent,
        all_sqlite_size_bytes: allSqlitePresent ? (await stat(allSqlitePath)).size : 0,
        all_stats: allJson?.stats || null,
        by_level: englishByLevel,
      },
      german: {
        all_json_present: Boolean(deAllJson),
        a1_json_present: Boolean(deA1Json),
        all_sqlite_present: deAllSqlitePresent,
        all_stats: deAllJson?.stats || null,
      },
    },
    checks: {
      english_ids_log_missing_in_downloads: englishIdsLogMissingInDownloads,
      manifest_mismatches: manifestMismatches,
      english_level_file_mismatches: englishLevelFileMismatches,
      german_missing_in_downloads: germanMissingInDownloads,
      german_extra_in_downloads: germanExtraInDownloads,
    },
    universalcefr,
    mismatches,
  }
}

function formatSummary(report) {
  const lines = []
  lines.push(`Dataset Reconciliation Report [${report.status.toUpperCase()}]`)
  lines.push(
    `  Authored EN: ids.log=${report.authored.english.ids_log_count}, taxonomy=${report.authored.english.taxonomy_files_count}, questions=${report.authored.english.question_files_count}`,
  )
  lines.push(`  Authored DE: preview_lessons=${report.authored.german.preview_lessons_count}`)
  lines.push(
    `  Assessment banks: ${report.authored.assessments.total_files} files, ${report.authored.assessments.total_items} items`,
  )
  if (report.downloads.english.all_stats) {
    const s = report.downloads.english.all_stats
    lines.push(
      `  Downloads EN: ${s.lessons_count} lessons, ${s.questions_count} questions, ${s.exam_questions_count} exam, ${s.scenarios_count} scenarios, ${s.applications_count} apps, ${s.records_count} records`,
    )
  } else {
    lines.push('  Downloads EN: missing poliglotta-all.json')
  }
  if (report.downloads.german.all_stats) {
    const s = report.downloads.german.all_stats
    lines.push(`  Downloads DE: ${s.lessons_count} lessons, ${s.questions_count} questions, ${s.records_count} records`)
  }
  if (report.checks.english_ids_log_missing_in_downloads.length > 0) {
    lines.push(
      `  EN ids.log not in downloads (${report.checks.english_ids_log_missing_in_downloads.length}): ${report.checks.english_ids_log_missing_in_downloads.join(', ')}`,
    )
  }
  const uc = report.universalcefr
  lines.push(
    `  UniversalCEFR: catalog=${uc.catalog.actual_count}/${uc.catalog.declared_count ?? '?'}, coverage_repos=${uc.coverage.repos_count}, coverage_rows=${uc.coverage.total_rows}, local_uc_items=${uc.local_assessment_banks.local_universalcefr_items_total}, delta=${uc.local_assessment_banks.delta_rows_minus_local_items}`,
  )
  if (uc.catalog_vs_coverage.in_catalog_not_coverage.length > 0) {
    lines.push(
      `  UniversalCEFR catalog-only (not in coverage): ${uc.catalog_vs_coverage.in_catalog_not_coverage.join(', ')}`,
    )
  }
  if (report.mismatches.length > 0) {
    lines.push(`  Mismatches (${report.mismatches.length}):`)
    for (const m of report.mismatches) {
      lines.push(`    - [${m.code}] ${m.message}`)
    }
  } else {
    lines.push('  Mismatches: 0')
  }
  return lines.join('\n')
}

function parseCliArgs(argv) {
  const opts = { json: false, root: '.' }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--json') opts.json = true
    else if (arg === '--root' && argv[i + 1]) opts.root = argv[++i]
  }
  return opts
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseCliArgs(process.argv.slice(2))
  const report = await reconcileDatasets(opts.root)
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(formatSummary(report))
  }
  process.exitCode = report.status === 'ok' ? 0 : 1
}
