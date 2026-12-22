// Export/import non-secret editorial & moderation tables between local SQLite and Cloudflare D1 JSON snapshots.
// Usage:
//   node scripts/dev/sync-db.mjs export [output.json]
//   node scripts/dev/sync-db.mjs import <input.json>
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { privateDir } from '../studio/private.mjs'

const dbFile = process.env.POLIGLOTTA_DB || join(privateDir, 'simulation.sqlite')
const [mode = 'export', fileArg] = process.argv.slice(2)

const TABLES = ['segnalazioni', 'simulation_events', 'local_agent_reviews']

function ensureTables(db) {
  db.exec(readFileSync(new URL('../../apps/admin/schema.sql', import.meta.url), 'utf8'))
  db.exec(`CREATE TABLE IF NOT EXISTS simulation_events(
    seq INTEGER PRIMARY KEY, report TEXT NOT NULL, actor TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS local_agent_reviews(
    id TEXT PRIMARY KEY, record_id TEXT NOT NULL, agent_label TEXT NOT NULL,
    opinion TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
  );`)
}

if (mode === 'export') {
  mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(dbFile)
  ensureTables(db)
  const snapshot = {
    format: 'poliglotta-db-snapshot-1',
    exportedAt: new Date().toISOString(),
    tables: {},
  }
  for (const table of TABLES) {
    snapshot.tables[table] = db.prepare(`SELECT * FROM ${table}`).all()
  }
  const out = resolve(fileArg || join(privateDir, `db-export-${Date.now()}.json`))
  writeFileSync(out, JSON.stringify(snapshot, null, 2) + '\n', { mode: 0o600 })
  console.log(`Exported ${Object.values(snapshot.tables).reduce((n, r) => n + r.length, 0)} rows → ${out}`)
  db.close()
} else if (mode === 'import') {
  if (!fileArg) {
    console.error('Usage: node scripts/dev/sync-db.mjs import <input.json>')
    process.exit(1)
  }
  const data = JSON.parse(readFileSync(resolve(fileArg), 'utf8'))
  if (data.format !== 'poliglotta-db-snapshot-1' || typeof data.tables !== 'object') {
    throw Error('Unsupported snapshot format')
  }
  mkdirSync(dirname(dbFile), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(dbFile)
  ensureTables(db)
  let inserted = 0
  for (const table of TABLES) {
    const rows = Array.isArray(data.tables[table]) ? data.tables[table] : []
    for (const row of rows) {
      const cols = Object.keys(row)
      if (!cols.length) continue
      const placeholders = cols.map(() => '?').join(',')
      const stmt = db.prepare(`INSERT OR IGNORE INTO ${table}(${cols.join(',')}) VALUES (${placeholders})`)
      inserted += stmt.run(...cols.map((c) => row[c])).changes
    }
  }
  console.log(`Imported ${inserted} new row(s) into ${dbFile}`)
  db.close()
} else {
  console.error('Usage: node scripts/dev/sync-db.mjs <export|import> [file]')
  process.exit(1)
}
