#!/usr/bin/env node
// Offline, read-only media catalogue validator for Poliglotta listening resources.
// Scans sources/*/level-modules.json with zero network calls.
//
// Usage:
//   node scripts/dev/check-media-catalogue.mjs
//   node scripts/dev/check-media-catalogue.mjs --json
//   node scripts/dev/check-media-catalogue.mjs --root /path/to/repo

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const VALID_CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])

export const UNSAFE_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'ftp:',
  'mailto:',
])

/**
 * Find all `sources/<course>/level-modules.json` files under `rootDir`.
 * @param {string} rootDir
 * @returns {string[]}
 */
export function findLevelModuleFiles(rootDir) {
  const sourcesDir = join(rootDir, 'sources')
  if (!existsSync(sourcesDir)) return []
  const files = []
  for (const entry of readdirSync(sourcesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(sourcesDir, entry.name, 'level-modules.json')
    if (existsSync(candidate)) {
      files.push(candidate)
    }
  }
  return files.sort()
}

/**
 * Normalize a URL for duplicate detection within a level.
 * Strips hash fragments and lowercases the origin/host.
 * @param {URL} parsed
 * @returns {string}
 */
function normalizeUrlKey(parsed) {
  const copy = new URL(parsed.href)
  copy.hash = ''
  return copy.href.replace(/\/$/, '')
}

/**
 * Validate a listening resource URL strictly offline.
 * Requires valid `https:` scheme and non-empty hostname; explicitly flags unsafe schemes.
 * @param {unknown} rawUrl
 * @returns {{ ok: boolean, parsed: URL | null, normalizedKey: string | null, issue: { code: string, message: string } | null }}
 */
export function validateMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return {
      ok: false,
      parsed: null,
      normalizedKey: null,
      issue: { code: 'missing-url', message: 'Resource URL is missing or empty.' },
    }
  }

  const trimmed = rawUrl.trim()
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return {
      ok: false,
      parsed: null,
      normalizedKey: null,
      issue: { code: 'invalid-url', message: `Malformed URL: ${trimmed}` },
    }
  }

  const scheme = parsed.protocol.toLowerCase()
  if (UNSAFE_SCHEMES.has(scheme)) {
    return {
      ok: false,
      parsed,
      normalizedKey: null,
      issue: { code: 'unsafe-scheme', message: `Unsafe URL scheme "${scheme}" is not allowed.` },
    }
  }

  if (scheme !== 'https:') {
    return {
      ok: false,
      parsed,
      normalizedKey: null,
      issue: { code: 'insecure-scheme', message: `Expected https: URL, got "${scheme}".` },
    }
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return {
      ok: false,
      parsed,
      normalizedKey: null,
      issue: { code: 'invalid-host', message: `Invalid hostname "${parsed.hostname}" in URL.` },
    }
  }

  return {
    ok: true,
    parsed,
    normalizedKey: normalizeUrlKey(parsed),
    issue: null,
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

/**
 * Audit all external listening resources across `sources/<course>/level-modules.json`.
 * Purely offline and read-only (zero network calls, zero writes).
 *
 * @param {{ rootDir?: string }} [options]
 */
export function auditMediaCatalogue(options = {}) {
  const rootDir = resolve(options.rootDir || process.cwd())
  const files = findLevelModuleFiles(rootDir)
  const issues = []
  const byCourse = {}
  let totalResources = 0

  for (const filePath of files) {
    const relPath = relative(rootDir, filePath).replaceAll('\\', '/')
    const parts = relPath.split('/')
    const course = parts[1] || 'unknown'

    byCourse[course] = {
      file: relPath,
      total: 0,
      byLevel: {},
      errors: 0,
      warnings: 0,
    }

    let data
    try {
      data = JSON.parse(readFileSync(filePath, 'utf8'))
    } catch (error) {
      issues.push({
        severity: 'error',
        code: 'invalid-json',
        course,
        file: relPath,
        level: null,
        id: null,
        message: `Failed to parse JSON: ${error instanceof Error ? error.message : String(error)}`,
      })
      byCourse[course].errors += 1
      continue
    }

    const listening = data?.listening
    if (!listening || typeof listening !== 'object' || Array.isArray(listening)) {
      issues.push({
        severity: 'warning',
        code: 'missing-listening-section',
        course,
        file: relPath,
        level: null,
        id: null,
        message: 'No "listening" object found in level-modules.json.',
      })
      byCourse[course].warnings += 1
      continue
    }

    for (const [level, items] of Object.entries(listening)) {
      if (!VALID_CEFR_LEVELS.has(level)) {
        issues.push({
          severity: 'error',
          code: 'invalid-cefr-level',
          course,
          file: relPath,
          level,
          id: null,
          message: `Invalid CEFR level key "${level}". Expected one of A1..C2.`,
        })
        byCourse[course].errors += 1
      }

      if (!Array.isArray(items)) {
        issues.push({
          severity: 'error',
          code: 'invalid-level-array',
          course,
          file: relPath,
          level,
          id: null,
          message: `Listening entries for level "${level}" must be an array.`,
        })
        byCourse[course].errors += 1
        continue
      }

      byCourse[course].byLevel[level] = items.length
      const seenUrls = new Map()

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]
        totalResources += 1
        byCourse[course].total += 1
        const itemId = isNonEmptyString(item?.id) ? item.id.trim() : `${course}-${level}-#${i + 1}`

        const pushError = (code, message) => {
          issues.push({
            severity: 'error',
            code,
            course,
            file: relPath,
            level,
            id: itemId,
            message,
          })
          byCourse[course].errors += 1
        }

        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          pushError('invalid-entry', 'Listening entry must be a JSON object.')
          continue
        }

        if (!isNonEmptyString(item.title)) {
          pushError('missing-title', 'Listening resource is missing a non-empty "title".')
        }

        const provider = isNonEmptyString(item.provider) ? item.provider.trim() : ''
        const source = isNonEmptyString(item.source) ? item.source.trim() : ''
        if (!provider && !source) {
          pushError('missing-attribution', 'Listening resource is missing source attribution ("provider" or "source").')
        }

        if (!isNonEmptyString(item.license)) {
          pushError('missing-license', 'Listening resource is missing a non-empty "license" field.')
        }

        const urlCheck = validateMediaUrl(item.url)
        if (!urlCheck.ok && urlCheck.issue) {
          pushError(urlCheck.issue.code, urlCheck.issue.message)
        } else if (urlCheck.normalizedKey) {
          const prev = seenUrls.get(urlCheck.normalizedKey)
          if (prev) {
            pushError(
              'duplicate-url-in-level',
              `Duplicate URL in ${course} ${level}: also used by "${prev}".`
            )
          } else {
            seenUrls.set(urlCheck.normalizedKey, itemId)
          }
        }
      }
    }
  }

  const errorCount = issues.filter(i => i.severity === 'error').length
  const warningCount = issues.filter(i => i.severity === 'warning').length

  return {
    ok: errorCount === 0,
    checkedFiles: files.length,
    totalResources,
    issueCount: issues.length,
    errorCount,
    warningCount,
    byCourse,
    issues,
  }
}

/**
 * Format an audit report as a concise human-readable summary.
 * @param {ReturnType<typeof auditMediaCatalogue>} report
 * @returns {string}
 */
export function formatHumanSummary(report) {
  const lines = [
    `Media Catalogue Audit (${report.ok ? 'PASS' : 'FAIL'})`,
    `Files checked: ${report.checkedFiles}`,
    `Total listening resources: ${report.totalResources}`,
    `Errors: ${report.errorCount} | Warnings: ${report.warningCount}`,
  ]

  for (const [course, info] of Object.entries(report.byCourse)) {
    const levelText = Object.entries(info.byLevel)
      .map(([lvl, count]) => `${lvl}:${count}`)
      .join(', ')
    lines.push(`  - ${course}: ${info.total} resources (${levelText || 'none'})`)
  }

  if (report.issues.length > 0) {
    lines.push('', 'Issues:')
    for (const issue of report.issues) {
      const loc = [issue.course, issue.level, issue.id].filter(Boolean).join('/')
      lines.push(`  [${issue.severity.toUpperCase()}] ${issue.code} (${loc}): ${issue.message}`)
    }
  }

  return lines.join('\n')
}

function parseCliArgs(argv) {
  let json = false
  let rootDir = process.cwd()
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') {
      json = true
    } else if (arg === '--root' && argv[i + 1]) {
      rootDir = argv[i + 1]
      i += 1
    }
  }
  return { json, rootDir }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { json, rootDir } = parseCliArgs(process.argv.slice(2))
  const report = auditMediaCatalogue({ rootDir })
  if (json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(formatHumanSummary(report))
  }
  process.exit(report.ok ? 0 : 1)
}
