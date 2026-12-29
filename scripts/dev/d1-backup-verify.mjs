// Automated private D1 backup export and isolated SQLite restore verifier.
// Usage:
//   node scripts/dev/d1-backup-verify.mjs --verify <dump.sql>
//   node scripts/dev/d1-backup-verify.mjs --export [--keep 14]
//   node scripts/dev/d1-backup-verify.mjs --sync-local
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { renameSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { privateDir } from '../studio/private.mjs'

function loadEnvFile(path) {
  if (!existsSync(path)) return {}
  const out = {}
  for (const rawLine of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    const val = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
    out[key] = val
  }
  return out
}

function buildCloudflareEnv() {
  const fileEnv = loadEnvFile(resolve('.env.cloudflare'))
  const env = { ...process.env }
  if (!env.CLOUDFLARE_API_TOKEN && fileEnv.CLOUDFLARE_API_TOKEN) {
    env.CLOUDFLARE_API_TOKEN = fileEnv.CLOUDFLARE_API_TOKEN
  }
  if (!env.CLOUDFLARE_ACCOUNT_ID && fileEnv.CLOUDFLARE_ACCOUNT_ID) {
    env.CLOUDFLARE_ACCOUNT_ID = fileEnv.CLOUDFLARE_ACCOUNT_ID
  }
  return env
}

export const REQUIRED_TABLES = [
  'utenti',
  'user_profiles',
  'user_progress',
  'sessioni',
  'user_reputation',
  'question_votes',
  'community_contributions',
  'rate_limits',
  'content_revisions',
  'user_roles',
  'teacher_verdicts',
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
      if (!report.ok) process.exitCode = 1
    } finally {
      rmSync(tempDb, { force: true })
    }
    return
  }

  if (args.includes('--export') || args.includes('--sync-local')) {
    const syncLocal = args.includes('--sync-local')
    const keepIdx = args.indexOf('--keep')
    const keep = keepIdx !== -1 ? Math.max(1, Number(args[keepIdx + 1]) || 14) : 14
    const backupDir = join(privateDir, 'backups')
    const targetDb = resolve(process.env.POLIGLOTTA_DB || join(privateDir, 'simulation.sqlite'))
    if (isInsideRepo(backupDir)) {
      throw new Error('Refusing to store private D1 backups inside the repository tree.')
    }
    if (syncLocal && isInsideRepo(targetDb)) {
      throw new Error('Refusing to sync private D1 data into a database inside the repository tree.')
    }
    mkdirSync(backupDir, { recursive: true, mode: 0o700 })
    if (syncLocal) mkdirSync(dirname(targetDb), { recursive: true, mode: 0o700 })
    const stamp = Date.now() + '-' + randomUUID()
    const dumpPath = join(backupDir, `d1-poliglotta-admin-db-${stamp}.sql`)
    const tempDb = syncLocal
      ? join(dirname(targetDb), `.sync-${stamp}.sqlite`)
      : join(backupDir, `verify-${stamp}.sqlite`)
    const pending = dumpPath + '.pending'
    process.umask(0o077)
    try {
      // Suppress stdout so temporary signed download URLs are never logged.
      execFileSync('npx', ['wrangler', 'd1', 'export', 'poliglotta-admin-db', '--remote', `--output=${pending}`], {
        cwd: resolve('apps/admin'),
        env: buildCloudflareEnv(),
        stdio: ['ignore', 'ignore', 'inherit'],
      })
      chmodSync(pending, 0o600)
      const report = verifyDumpIntoTempDb(pending, tempDb)
      if (!report.ok) throw Error('Invalid D1 export. Existing data retained.')
      if (syncLocal) {
        chmodSync(tempDb, 0o600)
        renameSync(tempDb, targetDb)
        console.log(JSON.stringify({ synced: true, ...report }, null, 2))
      } else {
        renameSync(pending, dumpPath)
        pruneOldDumps(backupDir, keep)
        console.log(JSON.stringify({ dump: `backups/${dumpPath.split('/').pop()}`, ...report }, null, 2))
      }
    } finally {
      rmSync(pending, { force: true })
      rmSync(tempDb, { force: true })
    }
    return
  }

  console.error('Usage: node scripts/dev/d1-backup-verify.mjs --verify <dump.sql> | --export [--keep 14] | --sync-local')
  process.exit(1)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
