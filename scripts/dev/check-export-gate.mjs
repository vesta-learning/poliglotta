/**
 * Read-only export release gate (`cefr-export-gate`).
 *
 * Audits `dist/downloads/` release formats (`manifest.json`, JSON bundles,
 * CSV exports, SQLite `meta` + content tables via `node:sqlite`, and HTML
 * landing pages) for:
 *   1. Excluded source references (e.g. `universalcefr`)
 *   2. Required CC BY 4.0 license & attribution/credit metadata
 *   3. Manifest integrity (referenced files exist on disk)
 *
 * Zero external network calls, zero file mutations.
 *
 * Usage:
 *   node scripts/dev/check-export-gate.mjs [--dir <rootDir>] [--json]
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const LICENSE_RE = /\bCC[\s-]+BY[\s-]+4\.0\b|\bcreative\s+commons\b/i
const ATTRIBUTION_RE = /\b(?:poliglotta|vesta-learning|attribution|credits?)\b|sources\//i

const DEFAULT_EXCLUSIONS = [
  { id: 'universalcefr', label: 'universalcefr', pattern: /\buniversal[\s_-]?cefr\b/i },
]

function toPosix(p) {
  return p.split('\\').join('/')
}

function isTempArtifact(name) {
  return (
    name === '.DS_Store' ||
    name === 'Thumbs.db' ||
    name.endsWith('.tmp') ||
    name.endsWith('.tmp-journal') ||
    name.endsWith('.bak') ||
    name.endsWith('-journal') ||
    name.endsWith('-wal') ||
    name.endsWith('-shm')
  )
}

function collectFiles(dir) {
  const out = []
  if (!existsSync(dir)) return out
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (isTempArtifact(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectFiles(full))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return out
}

function scanTextExclusions(text, relPath, exclusions, exclusionsOut, findingsOut) {
  for (const rule of exclusions) {
    const match = rule.pattern.exec(text)
    if (match) {
      const detail = `Matched excluded source "${rule.label}" ("${match[0]}")`
      exclusionsOut.push({ file: relPath, pattern: rule.id, detail })
      findingsOut.push({
        severity: 'error',
        code: 'EXCLUDED_SOURCE',
        file: relPath,
        message: detail,
        suggestion: `Remove all "${rule.label}" references and rebuild exports before publishing.`,
      })
    }
  }
}

function extractCreditSummary(text) {
  return {
    hasLicense: LICENSE_RE.test(text),
    hasAttribution: ATTRIBUTION_RE.test(text),
  }
}

function recordCreditCheck(relPath, format, text, suggestion, missingCredits, findings) {
  const { hasLicense, hasAttribution } = extractCreditSummary(text)
  const missing = []
  if (!hasLicense) missing.push('CC BY 4.0 license')
  if (!hasAttribution) missing.push('attribution/credits reference')
  if (missing.length > 0) {
    missingCredits.push({ file: relPath, format, missing, suggestion })
    findings.push({
      severity: 'error',
      code: 'MISSING_CREDITS',
      file: relPath,
      message: `${format.toUpperCase()} export is missing ${missing.join(' and ')}.`,
      suggestion,
    })
  }
}

function checkManifest(manifestPath, downloadsDir, relPath, exclusions, state) {
  let raw
  try {
    raw = readFileSync(manifestPath, 'utf8')
  } catch (err) {
    state.errors.push({ file: relPath, message: `Unable to read manifest: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'READ_ERROR',
      file: relPath,
      message: `Unable to read manifest: ${err.message}`,
    })
    return
  }

  state.checked.manifest = true
  scanTextExclusions(raw, relPath, exclusions, state.exclusions, state.findings)

  let data
  try {
    data = JSON.parse(raw)
  } catch (err) {
    state.errors.push({ file: relPath, message: `Invalid JSON: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'PARSE_ERROR',
      file: relPath,
      message: `Invalid JSON in manifest: ${err.message}`,
    })
    return
  }

  const creditText = JSON.stringify({
    license: data.license ?? '',
    license_url: data.license_url ?? '',
    credits: data.credits ?? '',
    attribution: data.attribution ?? '',
    repository: data.repository ?? '',
    source: data.source ?? '',
    sources: data.sources ?? '',
  })

  recordCreditCheck(
    relPath,
    'manifest',
    creditText,
    'Add top-level "license": "CC-BY-4.0" (or "CC BY 4.0") and "credits"/"attribution"/"repository" fields to manifest.json.',
    state.missingCredits,
    state.findings,
  )

  const listed = [
    ...(Array.isArray(data.files) ? data.files : []),
    ...(Array.isArray(data.csv_files) ? data.csv_files : []),
  ]
  state.counts.manifest_files = listed.length
  for (const entry of listed) {
    if (!entry || typeof entry.filename !== 'string') continue
    const target = join(downloadsDir, entry.filename)
    if (!existsSync(target)) {
      const msg = `Manifest lists "${entry.filename}", which does not exist in ${toPosix(relative(state.rootDir, downloadsDir))}.`
      state.errors.push({ file: relPath, message: msg })
      state.findings.push({
        severity: 'error',
        code: 'MISSING_MANIFEST_FILE',
        file: relPath,
        message: msg,
        suggestion: 'Re-run npm run export:datasets to regenerate missing export artifacts.',
      })
    }
  }
}

function checkJsonFile(filePath, relPath, exclusions, state) {
  let raw
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch (err) {
    state.errors.push({ file: relPath, message: `Unable to read JSON: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'READ_ERROR',
      file: relPath,
      message: `Unable to read JSON: ${err.message}`,
    })
    return
  }

  state.checked.json += 1
  state.counts.json_files += 1
  scanTextExclusions(raw, relPath, exclusions, state.exclusions, state.findings)

  let data
  try {
    data = JSON.parse(raw)
  } catch (err) {
    state.errors.push({ file: relPath, message: `Invalid JSON: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'PARSE_ERROR',
      file: relPath,
      message: `Invalid JSON: ${err.message}`,
    })
    return
  }

  // Require license/attribution metadata on dataset bundle JSON exports (poliglotta-*.json)
  if (/^poliglotta-.*\.json$/i.test(basename(filePath))) {
    const creditText = JSON.stringify({
      license: data.license ?? '',
      license_url: data.license_url ?? '',
      credits: data.credits ?? '',
      attribution: data.attribution ?? '',
      repository: data.repository ?? '',
      meta: data.meta ?? '',
      sources: data.sources ?? '',
    })
    recordCreditCheck(
      relPath,
      'json',
      creditText,
      'Include "license": "CC BY 4.0" and "attribution"/"repository" metadata on each JSON dataset bundle.',
      state.missingCredits,
      state.findings,
    )
  }
}

function checkCsvFile(filePath, relPath, exclusions, state) {
  let raw
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch (err) {
    state.errors.push({ file: relPath, message: `Unable to read CSV: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'READ_ERROR',
      file: relPath,
      message: `Unable to read CSV: ${err.message}`,
    })
    return
  }

  state.checked.csv += 1
  state.counts.csv_files += 1
  scanTextExclusions(raw, relPath, exclusions, state.exclusions, state.findings)

  recordCreditCheck(
    relPath,
    'csv',
    raw,
    'Include a license/attribution column or metadata header containing "CC BY 4.0" and "Poliglotta" attribution.',
    state.missingCredits,
    state.findings,
  )
}

function checkSqliteFile(filePath, relPath, exclusions, state) {
  state.checked.sqlite += 1
  state.counts.sqlite_files += 1

  let db
  try {
    db = new DatabaseSync(filePath, { readOnly: true })
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => String(r.name))

    if (!tables.includes('meta')) {
      const msg = 'SQLite export is missing the required "meta" table.'
      state.errors.push({ file: relPath, message: msg })
      state.findings.push({
        severity: 'error',
        code: 'MISSING_META_TABLE',
        file: relPath,
        message: msg,
        suggestion: 'Ensure export-datasets.mjs writes a key/value "meta" table with license and repository rows.',
      })
    } else {
      const metaRows = db.prepare('SELECT key, value FROM meta').all()
      const metaText = metaRows.map((r) => `${r.key ?? ''}=${r.value ?? ''}`).join('\n')
      scanTextExclusions(metaText, `${relPath}#meta`, exclusions, state.exclusions, state.findings)
      recordCreditCheck(
        relPath,
        'sqlite',
        metaText,
        'Add "license" ("CC BY 4.0") and "attribution" / "repository" rows to the SQLite meta table.',
        state.missingCredits,
        state.findings,
      )
    }

    // Scan text/blob-as-text columns across remaining tables for excluded sources
    for (const table of tables) {
      if (table === 'meta' || table.startsWith('sqlite_')) continue
      const safeTable = `"${table.replaceAll('"', '""')}"`
      const rows = db.prepare(`SELECT * FROM ${safeTable}`).all()
      for (let i = 0; i < rows.length; i += 1) {
        const rowText = Object.values(rows[i])
          .filter((v) => typeof v === 'string')
          .join(' ')
        if (!rowText) continue
        let matched = false
        for (const rule of exclusions) {
          const match = rule.pattern.exec(rowText)
          if (match) {
            matched = true
            const detail = `Table "${table}" row ${i + 1} matched excluded source "${rule.label}" ("${match[0]}")`
            state.exclusions.push({ file: `${relPath}#${table}`, pattern: rule.id, detail })
            state.findings.push({
              severity: 'error',
              code: 'EXCLUDED_SOURCE',
              file: `${relPath}#${table}`,
              message: detail,
              suggestion: `Remove all "${rule.label}" references from table "${table}" and rebuild exports.`,
            })
          }
        }
        if (matched) break // one actionable finding per table is sufficient
      }
    }
  } catch (err) {
    state.errors.push({ file: relPath, message: `Unable to inspect SQLite database: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'SQLITE_ERROR',
      file: relPath,
      message: `Unable to inspect SQLite database: ${err.message}`,
    })
  } finally {
    if (db) {
      try {
        db.close()
      } catch {
        // ignore close errors
      }
    }
  }
}

function checkHtmlFile(filePath, relPath, exclusions, state) {
  let raw
  try {
    raw = readFileSync(filePath, 'utf8')
  } catch (err) {
    state.errors.push({ file: relPath, message: `Unable to read HTML: ${err.message}` })
    state.findings.push({
      severity: 'error',
      code: 'READ_ERROR',
      file: relPath,
      message: `Unable to read HTML: ${err.message}`,
    })
    return
  }

  state.checked.html += 1
  scanTextExclusions(raw, relPath, exclusions, state.exclusions, state.findings)
  recordCreditCheck(
    relPath,
    'html',
    raw,
    'Include CC BY 4.0 license and Poliglotta attribution notice in generated download pages.',
    state.missingCredits,
    state.findings,
  )
}

/**
 * Audit all release exports under `<rootDir>/dist/downloads` (or `options.downloadsDir`).
 * Pure read-only check; never modifies files or performs network requests.
 */
export function checkExportGate(rootDir = '.', options = {}) {
  const absRoot = resolve(rootDir)
  const downloadsDir = options.downloadsDir
    ? resolve(options.downloadsDir)
    : join(absRoot, 'dist', 'downloads')
  const exclusions = options.exclusions ?? DEFAULT_EXCLUSIONS

  const state = {
    rootDir: absRoot,
    downloadsDir,
    checked: {
      manifest: false,
      json: 0,
      csv: 0,
      sqlite: 0,
      html: 0,
    },
    counts: {
      manifest_files: 0,
      json_files: 0,
      csv_files: 0,
      sqlite_files: 0,
    },
    exclusions: [],
    missingCredits: [],
    errors: [],
    findings: [],
  }

  if (!existsSync(downloadsDir)) {
    const rel = toPosix(relative(absRoot, downloadsDir)) || downloadsDir
    state.errors.push({ file: rel, message: `Downloads directory does not exist: ${rel}` })
    state.findings.push({
      severity: 'error',
      code: 'MISSING_DOWNLOADS_DIR',
      file: rel,
      message: `Downloads directory does not exist: ${rel}`,
      suggestion: 'Run npm run export:datasets (or npm run studio) to generate dist/downloads/.',
    })
    return {
      ok: false,
      downloadsDir: state.downloadsDir,
      checked: state.checked,
      counts: state.counts,
      exclusions: state.exclusions,
      missingCredits: state.missingCredits,
      errors: state.errors,
      findings: state.findings,
    }
  }

  const manifestPath = join(downloadsDir, 'manifest.json')
  if (existsSync(manifestPath)) {
    checkManifest(
      manifestPath,
      downloadsDir,
      toPosix(relative(absRoot, manifestPath)),
      exclusions,
      state,
    )
  } else {
    const rel = toPosix(relative(absRoot, manifestPath))
    state.errors.push({ file: rel, message: 'Missing manifest.json in downloads directory.' })
    state.findings.push({
      severity: 'error',
      code: 'MISSING_MANIFEST',
      file: rel,
      message: 'Missing manifest.json in downloads directory.',
      suggestion: 'Run npm run export:datasets to generate manifest.json.',
    })
  }

  const files = collectFiles(downloadsDir)
  for (const filePath of files) {
    const name = basename(filePath)
    if (filePath === manifestPath) continue
    const relPath = toPosix(relative(absRoot, filePath))
    if (name.endsWith('.json')) {
      checkJsonFile(filePath, relPath, exclusions, state)
    } else if (name.endsWith('.csv')) {
      checkCsvFile(filePath, relPath, exclusions, state)
    } else if (name.endsWith('.sqlite') || name.endsWith('.db')) {
      checkSqliteFile(filePath, relPath, exclusions, state)
    } else if (name.endsWith('.html')) {
      checkHtmlFile(filePath, relPath, exclusions, state)
    }
  }

  const hasError = state.findings.some((f) => f.severity === 'error')
  return {
    ok: !hasError,
    downloadsDir: state.downloadsDir,
    checked: state.checked,
    counts: state.counts,
    exclusions: state.exclusions,
    missingCredits: state.missingCredits,
    errors: state.errors,
    findings: state.findings,
  }
}

function parseCliArgs(argv) {
  let rootDir = '.'
  let json = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') {
      json = true
    } else if (arg === '--dir' && i + 1 < argv.length) {
      rootDir = argv[i + 1]
      i += 1
    }
  }
  return { rootDir, json }
}

function printHumanReport(report) {
  const { checked, exclusions, missingCredits, errors, findings } = report
  console.log(
    `Export Gate: ${report.ok ? 'PASS' : 'FAIL'} ` +
      `(manifest=${checked.manifest ? 'yes' : 'no'}, json=${checked.json}, csv=${checked.csv}, sqlite=${checked.sqlite}, html=${checked.html})`,
  )
  console.log(
    `Summary: ${exclusions.length} exclusion hit(s), ${missingCredits.length} missing-credit file(s), ${errors.length} error(s).`,
  )
  for (const f of findings) {
    console.log(`  [${f.severity.toUpperCase()}] ${f.code} ${f.file}: ${f.message}`)
    if (f.suggestion) {
      console.log(`    -> ${f.suggestion}`)
    }
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const { rootDir, json } = parseCliArgs(process.argv.slice(2))
  const report = checkExportGate(rootDir)
  if (json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    printHumanReport(report)
  }
  process.exitCode = report.ok ? 0 : 1
}
