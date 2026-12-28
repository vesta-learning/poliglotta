#!/usr/bin/env node
// Pure, offline unified-diff exporter for approved community contributions.
// Never executes git, never spawns shell commands, and never mutates repository files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replaceGeneratedFiles } from './atomic-files.mjs'

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g

function escapeMeta(value) {
  return String(value ?? '').replace(CONTROL_CHARS_RE, (ch) => {
    const code = ch.charCodeAt(0).toString(16).padStart(2, '0')
    return `\\x${code}`
  })
}

export function validateTargetPath(target) {
  if (typeof target !== 'string' || target.length === 0) {
    throw new Error('Contribution target path must be a non-empty string')
  }
  if (CONTROL_CHARS_RE.test(target)) {
    throw new Error(`Invalid control character in contribution target: ${escapeMeta(target)}`)
  }
  if (target.includes('\\')) {
    throw new Error(`Backslashes are not allowed in contribution target: ${target}`)
  }
  if (target.startsWith('/') || /^[A-Za-z]:/.test(target)) {
    throw new Error(`Absolute path is not allowed in contribution target: ${target}`)
  }
  const segments = target.split('/')
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new Error(`Unsafe path segment in contribution target: ${target}`)
    }
  }
  return segments.join('/')
}

function splitLines(text) {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  if (normalized.length === 0) return { lines: [], hasTrailingNewline: true }
  const hasTrailingNewline = normalized.endsWith('\n')
  const trimmed = hasTrailingNewline ? normalized.slice(0, -1) : normalized
  return { lines: trimmed.split('\n'), hasTrailingNewline }
}

function compareText(a, b) {
  const sa = String(a ?? '')
  const sb = String(b ?? '')
  if (sa < sb) return -1
  if (sa > sb) return 1
  return 0
}

function normalizeEntries(input) {
  if (Array.isArray(input)) return input
  if (input && typeof input === 'object') {
    if (Array.isArray(input.contributions)) return input.contributions
    if (Array.isArray(input.items)) return input.items
  }
  throw new Error('Expected an array of contribution entries or an object with contributions/items array')
}

export function formatUnifiedDiff(input) {
  const rawEntries = normalizeEntries(input)
  const validated = rawEntries.map((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error(`Contribution entry at index ${index} must be an object`)
    }
    if (entry.status !== undefined && entry.status !== 'approved') {
      throw new Error(`Contribution entry ${escapeMeta(entry.id ?? index)} is not approved (status: ${escapeMeta(entry.status)})`)
    }
    const target = validateTargetPath(entry.target)
    return {
      id: String(entry.id ?? ''),
      target,
      field: String(entry.field ?? ''),
      before: String(entry.before ?? ''),
      after: String(entry.after ?? ''),
      author: String(entry.author ?? ''),
      locale: String(entry.locale ?? ''),
    }
  })

  validated.sort((a, b) =>
    compareText(a.target, b.target) ||
    compareText(a.field, b.field) ||
    compareText(a.locale, b.locale) ||
    compareText(a.id, b.id),
  )

  const lines = ['# poliglotta-contrib-patch v1']
  for (const entry of validated) {
    const before = splitLines(entry.before)
    const after = splitLines(entry.after)
    const oldStart = before.lines.length === 0 ? 0 : 1
    const newStart = after.lines.length === 0 ? 0 : 1
    const context = entry.field ? ` ${escapeMeta(entry.field)}` : ''

    lines.push(
      `# entry: ${escapeMeta(entry.id)} | locale: ${escapeMeta(entry.locale)} | field: ${escapeMeta(entry.field)} | author: ${escapeMeta(entry.author)}`,
    )
    lines.push(`diff --git a/${entry.target} b/${entry.target}`)
    lines.push(`--- a/${entry.target}`)
    lines.push(`+++ b/${entry.target}`)
    lines.push(`@@ -${oldStart},${before.lines.length} +${newStart},${after.lines.length} @@${context}`)

    for (const line of before.lines) {
      lines.push(`-${line}`)
    }
    if (!before.hasTrailingNewline && before.lines.length > 0) {
      lines.push('\\ No newline at end of file')
    }
    for (const line of after.lines) {
      lines.push(`+${line}`)
    }
    if (!after.hasTrailingNewline && after.lines.length > 0) {
      lines.push('\\ No newline at end of file')
    }
  }

  return `${lines.join('\n')}\n`
}

function parseArgs(argv) {
  const args = { inPath: null, outPath: null }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--in' && i + 1 < argv.length) {
      args.inPath = argv[++i]
    } else if (flag === '--out' && i + 1 < argv.length) {
      args.outPath = argv[++i]
    } else {
      throw new Error(`Unknown or incomplete argument: ${flag}`)
    }
  }
  return args
}

function runCli() {
  const { inPath, outPath } = parseArgs(process.argv.slice(2))
  if (!inPath) {
    throw new Error('Usage: node scripts/dev/export-contrib-patch.mjs --in <file> [--out <file>]')
  }
  const parsed = JSON.parse(readFileSync(resolve(inPath), 'utf8'))
  const patch = formatUnifiedDiff(parsed)
  if (!outPath) {
    process.stdout.write(patch)
    return
  }
  const target = resolve(outPath)
  mkdirSync(dirname(target), { recursive: true })
  replaceGeneratedFiles([target], ([tempFile]) => {
    writeFileSync(tempFile, patch, 'utf8')
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli()
}
