#!/usr/bin/env node
// Lightweight external link-rot & hygiene checker for Poliglotta resources and citations.
// Scans sources/*/level-modules.json, sources/*/SOURCES.md, sources/common/ATTRIBUTIONS.md,
// and content/**/taxonomy/**/*.md. Never embeds remote media or tracking parameters.
//
// Usage:
//   node scripts/dev/check-external-links.mjs --dry-run
//   node scripts/dev/check-external-links.mjs --live --markdown summary.md --json report.json

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'si',
  'ref_src',
])

const IGNORED_HOSTS = new Set([
  'example.com',
  'www.example.com',
  'example.org',
  'www.example.org',
  'example.net',
  'www.example.net',
  'localhost',
  '127.0.0.1',
])

const USER_AGENT = 'PoliglottaLinkCheck/1.0 (+https://poliglotta.org)'

function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else if (entry.isFile()) out.push(full)
  }
  return out.sort()
}

function normalizeUrlToken(raw) {
  let cleaned = String(raw || '').trim()
  cleaned = cleaned.replace(/[.,;:!?'"`]+$/, '')
  while (cleaned.endsWith(')') && (cleaned.split('(').length < cleaned.split(')').length)) {
    cleaned = cleaned.slice(0, -1)
  }
  while (cleaned.endsWith(']') && (cleaned.split('[').length < cleaned.split(']').length)) {
    cleaned = cleaned.slice(0, -1)
  }
  return cleaned
}

function isIgnoredHost(url) {
  try {
    const parsed = new URL(url)
    return IGNORED_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

function extractUrlsFromMarkdown(text) {
  const urls = []
  // Match Markdown links [text](url) first, plus bare http(s) URLs.
  const regex = /https?:\/\/[^\s<>\]"']+/g
  let m
  while ((m = regex.exec(text)) !== null) {
    const candidate = normalizeUrlToken(m[0])
    if (candidate) urls.push(candidate)
  }
  return urls
}

/**
 * Collects and deduplicates external URLs across listening resources, cited sources,
 * provenance docs, and taxonomy Markdown lessons.
 * @param {string} [rootDir='.']
 */
export function collectExternalLinks(rootDir = '.') {
  const root = resolve(rootDir)
  /** @type {Map<string, { url: string, sources: Array<{ file: string, kind: string, id?: string }> }>} */
  const map = new Map()

  const addLink = (rawUrl, sourceMeta) => {
    const url = normalizeUrlToken(rawUrl)
    if (!url || !/^https?:\/\//i.test(url)) return
    if (isIgnoredHost(url)) return
    let entry = map.get(url)
    if (!entry) {
      entry = { url, sources: [] }
      map.set(url, entry)
    }
    const exists = entry.sources.some(
      (s) => s.file === sourceMeta.file && s.kind === sourceMeta.kind && s.id === sourceMeta.id,
    )
    if (!exists) entry.sources.push(sourceMeta)
  }

  // 1. sources/*/level-modules.json
  const sourcesDir = join(root, 'sources')
  if (existsSync(sourcesDir)) {
    for (const d of readdirSync(sourcesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!d.isDirectory()) continue
      const lmPath = join(sourcesDir, d.name, 'level-modules.json')
      if (existsSync(lmPath)) {
        const rel = relative(root, lmPath).replaceAll('\\', '/')
        try {
          const doc = JSON.parse(readFileSync(lmPath, 'utf8'))
          for (const [lvl, list] of Object.entries(doc.listening || {})) {
            if (!Array.isArray(list)) continue
            for (const item of list) {
              if (item?.url) addLink(item.url, { file: rel, kind: `listening:${lvl}`, id: item.id })
              if (Array.isArray(item?.sources)) {
                for (const src of item.sources) {
                  if (src?.url) addLink(src.url, { file: rel, kind: `listening-source:${lvl}`, id: item.id })
                }
              }
            }
          }
          for (const [lvl, list] of Object.entries(doc.vocabulary || {})) {
            if (!Array.isArray(list)) continue
            for (const item of list) {
              if (Array.isArray(item?.sources)) {
                for (const src of item.sources) {
                  if (src?.url) addLink(src.url, { file: rel, kind: `vocab-source:${lvl}`, id: item.id })
                }
              }
            }
          }
        } catch {
          // Ignore malformed JSON here; schemas:check reports schema errors.
        }
      }

      // 2. sources/*/SOURCES.md and sources/common/ATTRIBUTIONS.md
      const mdCandidates = [
        join(sourcesDir, d.name, 'SOURCES.md'),
        join(sourcesDir, d.name, 'ATTRIBUTIONS.md'),
      ]
      for (const mdPath of mdCandidates) {
        if (!existsSync(mdPath)) continue
        const rel = relative(root, mdPath).replaceAll('\\', '/')
        const text = readFileSync(mdPath, 'utf8')
        for (const url of extractUrlsFromMarkdown(text)) {
          addLink(url, { file: rel, kind: 'attribution-doc' })
        }
      }
    }
  }

  // 3. content/**/taxonomy/**/*.md
  const contentDir = join(root, 'content')
  for (const file of walkFiles(contentDir)) {
    if (!file.endsWith('.md')) continue
    const rel = relative(root, file).replaceAll('\\', '/')
    if (!rel.includes('/taxonomy/')) continue
    const text = readFileSync(file, 'utf8')
    for (const url of extractUrlsFromMarkdown(text)) {
      addLink(url, { file: rel, kind: 'taxonomy-lesson' })
    }
  }

  return [...map.values()].sort((a, b) => a.url.localeCompare(b.url))
}

/**
 * Offline hygiene audit: flags malformed URLs, non-HTTPS URLs, and tracking parameters.
 * @param {Array<{ url: string, sources?: Array<{ file: string, kind: string, id?: string }> }>} entries
 */
export function auditLinkHygiene(entries) {
  const issues = []
  for (const entry of entries) {
    let parsed
    try {
      parsed = new URL(entry.url)
    } catch {
      issues.push({ url: entry.url, type: 'malformed', detail: 'Invalid URL syntax', sources: entry.sources || [] })
      continue
    }
    if (parsed.protocol !== 'https:') {
      issues.push({
        url: entry.url,
        type: 'insecure-http',
        detail: `Uses ${parsed.protocol} instead of https:`,
        sources: entry.sources || [],
      })
    }
    const tracking = []
    for (const key of parsed.searchParams.keys()) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) tracking.push(key)
    }
    if (tracking.length) {
      issues.push({
        url: entry.url,
        type: 'tracking-param',
        detail: `Contains tracking parameter(s): ${tracking.join(', ')}`,
        sources: entry.sources || [],
      })
    }
  }
  return issues
}

/**
 * Checks a single external URL via HEAD with GET fallback on 403/405/429/501 or HEAD error.
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export async function checkSingleUrl(url, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const attempt = async (method) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(url, {
        method,
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT },
        signal: controller.signal,
      })
      if (method === 'GET' && res?.body?.cancel) {
        await res.body.cancel().catch(() => {})
      }
      return res
    } finally {
      clearTimeout(timer)
    }
  }

  let res
  let methodUsed = 'HEAD'
  let headError = null
  try {
    res = await attempt('HEAD')
  } catch (err) {
    headError = err
    res = null
  }

  const shouldFallback =
    !res || res.status === 403 || res.status === 405 || res.status === 429 || res.status === 501
  if (shouldFallback) {
    try {
      res = await attempt('GET')
      methodUsed = 'GET'
    } catch (err) {
      const cause = err || headError
      return {
        url,
        status: null,
        method: 'GET',
        finalUrl: null,
        outcome: 'broken',
        detail: cause?.name === 'AbortError' ? `Timeout after ${timeoutMs}ms` : String(cause?.message || cause),
      }
    }
  }

  const status = res.status
  const finalUrl = res.url || url
  let outcome = 'ok'
  let detail = `HTTP ${status}`
  if (status >= 200 && status < 400) {
    if (finalUrl.startsWith('http://')) {
      outcome = 'warn'
      detail = `HTTP ${status} (redirected to insecure HTTP)`
    }
  } else if (status === 403 || status === 429) {
    outcome = 'warn'
    detail = `HTTP ${status} (bot-gated or rate-limited)`
  } else {
    outcome = 'broken'
    detail = `HTTP ${status}`
  }

  return { url, status, method: methodUsed, finalUrl, outcome, detail }
}

/**
 * Runs bounded-concurrency live link checks.
 * @param {Array<{ url: string, sources?: Array<{ file: string, kind: string, id?: string }> }>} entries
 * @param {{ fetchImpl?: typeof fetch, concurrency?: number, timeoutMs?: number }} [options]
 */
export async function checkLinksLive(entries, { fetchImpl = fetch, concurrency = 6, timeoutMs = 10000 } = {}) {
  const results = new Array(entries.length)
  let nextIdx = 0
  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), entries.length || 1) }, async () => {
    while (nextIdx < entries.length) {
      const idx = nextIdx++
      const entry = entries[idx]
      const res = await checkSingleUrl(entry.url, { fetchImpl, timeoutMs })
      results[idx] = { ...res, sources: entry.sources || [] }
    }
  })
  await Promise.all(workers)
  const ok = results.filter((r) => r.outcome === 'ok').length
  const warn = results.filter((r) => r.outcome === 'warn').length
  const broken = results.filter((r) => r.outcome === 'broken').length
  return { total: results.length, ok, warn, broken, results }
}

/**
 * Formats a concise Markdown summary suitable for $GITHUB_STEP_SUMMARY.
 * @param {{ entries: any[], hygieneIssues: any[], liveSummary?: any, mode: string }} data
 */
export function formatMarkdownReport({ entries, hygieneIssues, liveSummary = null, mode = 'dry-run' }) {
  const lines = [
    '## External Link Monitor Report',
    '',
    `- **Mode:** \`${mode}\``,
    `- **Unique URLs scanned:** ${entries.length}`,
    `- **Hygiene issues:** ${hygieneIssues.length}`,
  ]
  if (liveSummary) {
    lines.push(`- **Live checks:** ${liveSummary.ok} ok · ${liveSummary.warn} warn · ${liveSummary.broken} broken`)
  }
  if (hygieneIssues.length) {
    lines.push('', '### Hygiene Issues', '', '| Type | URL | Detail |', '|---|---|---|')
    for (const issue of hygieneIssues) {
      lines.push(`| \`${issue.type}\` | ${issue.url} | ${issue.detail} |`)
    }
  }
  if (liveSummary) {
    const flagged = liveSummary.results.filter((r) => r.outcome !== 'ok')
    if (flagged.length) {
      lines.push('', '### Broken / Flagged Links', '', '| Outcome | Detail | Method | URL |', '|---|---|---|---|')
      for (const r of flagged) {
        lines.push(`| \`${r.outcome}\` | ${r.detail} | ${r.method} | ${r.url} |`)
      }
    } else {
      lines.push('', 'All external links returned healthy HTTP responses.')
    }
  }
  lines.push('')
  return lines.join('\n')
}

function getFlagValue(args, name) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name && args[i + 1]) return args[i + 1]
    if (args[i].startsWith(`${name}=`)) return args[i].slice(name.length + 1)
  }
  return null
}

async function main() {
  const args = process.argv.slice(2)
  const live = args.includes('--live')
  const strictHygiene = args.includes('--strict-hygiene')
  const failOnBroken = args.includes('--fail-on-broken')
  const jsonPath = getFlagValue(args, '--json')
  const markdownPath = getFlagValue(args, '--markdown')
  const mode = live ? 'live' : 'dry-run'

  const entries = collectExternalLinks('.')
  const hygieneIssues = auditLinkHygiene(entries)
  const liveSummary = live ? await checkLinksLive(entries) : null
  const markdown = formatMarkdownReport({ entries, hygieneIssues, liveSummary, mode })

  console.log(markdown)
  if (jsonPath) {
    writeFileSync(jsonPath, JSON.stringify({ generatedAt: new Date().toISOString(), mode, entriesCount: entries.length, hygieneIssues, liveSummary }, null, 2) + '\n', 'utf8')
  }
  if (markdownPath) {
    writeFileSync(markdownPath, markdown, 'utf8')
  }

  if (strictHygiene && hygieneIssues.length > 0) process.exit(1)
  if (failOnBroken && liveSummary && liveSummary.broken > 0) process.exit(1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('External link monitor failed:', err)
    process.exit(1)
  })
}
