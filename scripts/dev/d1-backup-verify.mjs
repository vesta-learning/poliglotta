// Automated private D1 backup export and isolated SQLite restore verifier.
// Usage:
//   node scripts/dev/d1-backup-verify.mjs --verify <dump.sql>
//   node scripts/dev/d1-backup-verify.mjs --export [--keep 14]
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { privateDir } from '../studio/private.mjs'

export const REQUIRED_TABLES = [
  'utenti',
  'user_profiles',
  'user_progress',
  'sessioni',
  'user_reputation',
  'question_votes',
  'community_contributions',
  'rate_limits',
]

export function verifyDumpIntoTempDb(dumpPath, tempDbPath) {
  if (!existsSync(dumpPath)) throw new Error(`Dump not found: ${dumpPath}`)
  const sql = readFileSync(dumpPath, 'utf8')
  const db = new DatabaseSync(tempDbPath)
  try {
    db.exec(sql)
    const integrity = db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check)
    const fkErrors = db.prepare('PRAGMA foreign_key_check').all()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((r) => r.name)
    const missingTables = REQUIRED_TABLES.filter((t) => !tables.includes(t))
    const counts = {}
    for (const t of REQUIRED_TABLES) {
      if (tables.includes(t)) {
        counts[t] = db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n
      }
    }
    const ok =
      integrity.length === 1 &&
      integrity[0] === 'ok' &&
      fkErrors.length === 0 &&
      missingTables.length === 0
    return { ok, integrity, fkErrors: fkErrors.length, tableCount: tables.length, missingTables, counts }
  } finally {
    db.close()
  }
}

export function isInsideRepo(targetPath, repoRoot = process.cwd()) {
  const absTarget = resolve(targetPath)
  const absRepo = resolve(repoRoot)
  return absTarget === absRepo || absTarget.startsWith(absRepo + '/')
}

function pruneOldDumps(dir, keep) {
  const dumps = readdirSync(dir)
    .filter((f) => /^d1-poliglotta-admin-db-.*\.sql$/.test(f))
    .map((f) => ({ name: f, mtime: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  for (const old of dumps.slice(keep)) {
    unlinkSync(join(dir, old.name))
  }
}

function main() {
  const args = process.argv.slice(2)
  const verifyIdx = args.indexOf('--verify')
  if (verifyIdx !== -1 && args[verifyIdx + 1]) {
    const dumpPath = resolve(args[verifyIdx + 1])
    const tempDir = join(privateDir, 'backups')
    mkdirSync(tempDir, { recursive: true, mode: 0o700 })
    const tempDb = join(tempDir, `verify-${Date.now()}.sqlite`)
    try {
      const report = verifyDumpIntoTempDb(dumpPath, tempDb)
      console.log(JSON.stringify(report, null, 2))
      if (!report.ok) process.exit(1)
    } finally {
      rmSync(tempDb, { force: true })
    }
    return
  }

  if (args.includes('--export')) {
    const keepIdx = args.indexOf('--keep')
    const keep = keepIdx !== -1 ? Math.max(1, Number(args[keepIdx + 1]) || 14) : 14
    const backupDir = join(privateDir, 'backups')
    if (isInsideRepo(backupDir)) {
      throw new Error('Refusing to store private D1 backups inside the repository tree.')
    }
    mkdirSync(backupDir, { recursive: true, mode: 0o700 })
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    const dumpPath = join(backupDir, `d1-poliglotta-admin-db-${stamp}.sql`)
    const tempDb = join(backupDir, `verify-${stamp}.sqlite`)
    // Suppress stdout so temporary signed download URLs are never logged.
    execFileSync('npx', ['--prefix', 'apps/admin', 'wrangler', 'd1', 'export', 'poliglotta-admin-db', '--remote', `--output=${dumpPath}`], {
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    chmodSync(dumpPath, 0o600)
    try {
      const report = verifyDumpIntoTempDb(dumpPath, tempDb)
      pruneOldDumps(backupDir, keep)
      console.log(JSON.stringify({ dump: `backups/${dumpPath.split('/').pop()}`, ...report }, null, 2))
      if (!report.ok) process.exit(1)
    } finally {
      rmSync(tempDb, { force: true })
    }
    return
  }

  console.error('Usage: node scripts/dev/d1-backup-verify.mjs --verify <dump.sql> | --export [--keep 14]')
  process.exit(1)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
