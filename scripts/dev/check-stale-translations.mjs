#!/usr/bin/env node
// Read-only CI check for stale rows in docs/tracker.sqlite (content_translations).
// Zero external dependencies — uses Node's built-in node:sqlite (DatabaseSync).

import { existsSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')
const DB_PATH = path.join(ROOT, 'docs', 'tracker.sqlite')

function main() {
  if (!existsSync(DB_PATH)) {
    console.log('docs/tracker.sqlite not found; skipping stale translation check.')
    return
  }

  const db = new DatabaseSync(DB_PATH, { readOnly: true })
  try {
    const byLocale = db.prepare(`
      SELECT locale,
             SUM(CASE WHEN status = 'missing' THEN 1 ELSE 0 END) AS missing,
             SUM(CASE WHEN status = 'stale' THEN 1 ELSE 0 END) AS stale,
             SUM(CASE WHEN status = 'complete' THEN 1 ELSE 0 END) AS complete
      FROM content_translations
      GROUP BY locale
      ORDER BY locale ASC
    `).all()

    let totalMissing = 0
    let totalStale = 0
    let totalComplete = 0

    console.log('\nTranslation status by locale (content_translations):')
    console.log(`${'Locale'.padEnd(8)}  ${'Complete'.padStart(8)}  ${'Missing'.padStart(8)}  ${'Stale'.padStart(8)}`)
    console.log(`${'-'.repeat(8)}  ${'-'.repeat(8)}  ${'-'.repeat(8)}  ${'-'.repeat(8)}`)
    for (const row of byLocale) {
      const complete = Number(row.complete || 0)
      const missing = Number(row.missing || 0)
      const stale = Number(row.stale || 0)
      totalComplete += complete
      totalMissing += missing
      totalStale += stale
      console.log(`${String(row.locale).padEnd(8)}  ${String(complete).padStart(8)}  ${String(missing).padStart(8)}  ${String(stale).padStart(8)}`)
    }
    console.log(`${'-'.repeat(8)}  ${'-'.repeat(8)}  ${'-'.repeat(8)}  ${'-'.repeat(8)}`)
    console.log(`${'TOTAL'.padEnd(8)}  ${String(totalComplete).padStart(8)}  ${String(totalMissing).padStart(8)}  ${String(totalStale).padStart(8)}`)

    if (totalStale === 0) {
      console.log(`\nOK: 0 stale translations (${totalMissing} missing drafts across ${byLocale.length} locales).\n`)
      return
    }

    const staleRows = db.prepare(`
      SELECT locale, level, slug, source_hash
      FROM content_translations
      WHERE status = 'stale'
      ORDER BY locale ASC, level ASC, slug ASC
      LIMIT 20
    `).all()

    console.error(`\nFound ${totalStale} stale translation(s) (showing up to 20):`)
    for (const row of staleRows) {
      console.error(`  - (${row.locale}, ${row.level}, ${row.slug}, ${row.source_hash})`)
    }
    console.error('')
    process.exitCode = 1
  } finally {
    db.close()
  }
}

main()
