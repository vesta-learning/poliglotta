// Automated private D1 backup export and isolated SQLite restore verifier.
// Usage:
//   node scripts/dev/d1-backup-verify.mjs --verify <dump.sql>
//   node scripts/dev/d1-backup-verify.mjs --export [--keep 14] [--archive daily|pre-migrate]
//   node scripts/dev/d1-backup-verify.mjs --sync-local
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { renameSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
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

// Baseline through migration 0008. Extend only AFTER a new table reaches production:
// the release backup runs before schema changes.
export const REQUIRED_TABLES = [
  'utenti',
  'user_roles',
  'sessioni',
  'inviti',
  'proposte',
  'segnalazioni',
  'editor_events',
  'held_proposals',
  'agent_tokens',
  'agent_reviews',
  'content_revisions',
  'user_profiles',
  'user_progress',
  'user_reputation',
  'question_votes',
  'teacher_verdicts',
  'profile_languages',
  'vote_ratings',
  'editorial_changes',
  'translation_drafts',
  'rate_limits',
  'user_elo',
  'reputation_events',
  'contributor_tokens',
  'community_contributions',
  'contribution_votes',
  'user_totp',
  'admin_elevations',
  'admin_elevated_sessions',
  'user_avatars',
  'user_xp_snapshots',
  'league_stats_cache',
  'report_authors',
  'neutral_votes',
  'moderation_events',
]

export function archiveVerifiedDump(dumpPath, kind, env, run = (cmd, args, opts) => { execFileSync(cmd, args, opts) }) {
  if (!['daily', 'pre-migrate'].includes(kind)) throw Error('Invalid archive mode')
  const bucket = env.D1_BACKUP_R2_BUCKET?.trim()
  if (!bucket || !env.CLOUDFLARE_API_TOKEN?.trim() || !env.CLOUDFLARE_ACCOUNT_ID?.trim()) {
    throw Error('Archiving requires D1_BACKUP_R2_BUCKET and Cloudflare credentials')
  }
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '/')
  const prefix = kind === 'daily' ? 'daily/' + date : kind
  const key = [bucket, prefix, basename(dumpPath)].join('/')
  const jurisdiction = env.D1_BACKUP_R2_JURISDICTION?.trim()
  const scope = jurisdiction ? ['--jurisdiction', jurisdiction] : []
  const copy = dumpPath + '.' + randomUUID() + '.readback'
  const transfer = (action, path) => run('npx',
    ['wrangler', 'r2', 'object', action, key, '--file', path, ...scope],
    { env, stdio: ['ignore', 'ignore', 'inherit'] })
  try {
    transfer('put', dumpPath)
    transfer('get', copy)
    if (!readFileSync(dumpPath).equals(readFileSync(copy))) throw Error('R2 readback mismatch')
  } finally {
    rmSync(copy, { force: true })
  }
}

export function verifyDumpIntoTempDb(dumpPath, tempDbPath) {
  if (!existsSync(dumpPath)) throw new Error(`Dump not found: ${dumpPath}`)
  if (existsSync(tempDbPath)) throw Error('Restore requires an empty destination')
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
  const archiveIdx = args.indexOf('--archive')
  const kind = archiveIdx < 0 ? null : args[archiveIdx + 1]
  if (archiveIdx >= 0 && (!['daily', 'pre-migrate'].includes(kind) || !args.includes('--export')
    || args.includes('--sync-local') || args.includes('--verify'))) throw Error('Expected --export --archive daily|pre-migrate')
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
        if (kind) archiveVerifiedDump(dumpPath, kind, buildCloudflareEnv())
        pruneOldDumps(backupDir, keep)
        if (kind) {
          console.log('Verified SQLite restore and byte-for-byte R2 readback (' + kind + ').')
          return
        }
        console.log(JSON.stringify({ dump: `backups/${dumpPath.split('/').pop()}`, ...report }, null, 2))
      }
    } finally {
      rmSync(pending, { force: true })
      rmSync(tempDb, { force: true })
    }
    return
  }

  console.error('Usage: node scripts/dev/d1-backup-verify.mjs --verify <dump.sql> | --export [--keep 14] [--archive daily|pre-migrate] | --sync-local')
  process.exit(1)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
