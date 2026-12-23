// Idempotent Cloudflare Admin Worker (poliglotta-admin) + D1 provisioning and deployment.
// Reads .env.cloudflare (gitignored) with process.env overrides. Zero external dependencies.
// Usage: node scripts/dev/deploy-admin-worker.mjs [--dry-run]
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const DRY_RUN = process.argv.includes('--dry-run')
const API_BASE = 'https://api.cloudflare.com/client/v4'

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

const fileEnv = loadEnvFile(resolve('.env.cloudflare'))
const get = (key, fallback = '') => (process.env[key] ?? fileEnv[key] ?? fallback).trim()

const config = {
  token: get('CLOUDFLARE_API_TOKEN'),
  accountId: get('CLOUDFLARE_ACCOUNT_ID'),
  zoneName: get('CLOUDFLARE_ZONE_NAME', 'poliglotta.org'),
  adminHost: get('CLOUDFLARE_ADMIN_HOST', 'admin.poliglotta.org'),
  workerName: get('CLOUDFLARE_ADMIN_WORKER', 'poliglotta-admin'),
  dbName: get('CLOUDFLARE_D1_NAME', 'poliglotta-admin-db'),
}

function printPlan() {
  console.log('Cloudflare Admin Worker + D1 deploy plan:')
  console.log(`  Worker name:    ${config.workerName}`)
  console.log(`  Custom domain:  https://${config.adminHost}`)
  console.log(`  D1 database:    ${config.dbName}`)
  console.log('  Schema file:    apps/admin/schema.sql (idempotent)')
  console.log('  Access note:    Scope Zero Trust Access to /admin only so /api/* stays reachable by poliglotta.org')
}

if (DRY_RUN) {
  printPlan()
  if (!config.token || !config.accountId) {
    console.log('\n[dry-run] CLOUDFLARE_API_TOKEN and/or CLOUDFLARE_ACCOUNT_ID not set yet.')
  } else {
    console.log('\n[dry-run] Credentials detected. Ready to run: npm run cf:deploy-admin')
  }
  process.exit(0)
}

if (!config.token || !config.accountId) {
  console.error('Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID.')
  console.error('Fill them in .env.cloudflare (see .env.cloudflare.example) and re-run: npm run cf:deploy-admin')
  process.exit(1)
}

async function cf(method, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok && data.success !== false, status: res.status, data }
}

function formatErrors(res) {
  const errs = res?.data?.errors
  if (Array.isArray(errs) && errs.length) {
    return errs.map((e) => `${e.code ?? res.status}: ${e.message}`).join('; ')
  }
  return `HTTP ${res?.status}`
}

async function ensureD1Database() {
  const listRes = await cf('GET', `/accounts/${config.accountId}/d1/database?name=${encodeURIComponent(config.dbName)}`)
  if (!listRes.ok) {
    throw new Error(`D1 list failed (${formatErrors(listRes)}). Ensure token has D1:Edit permission.`)
  }
  const existing = (listRes.data.result || []).find((d) => d.name === config.dbName)
  if (existing?.uuid) {
    console.log(`✓ D1 database '${config.dbName}' already exists (${existing.uuid})`)
    return existing.uuid
  }
  const createRes = await cf('POST', `/accounts/${config.accountId}/d1/database`, {
    name: config.dbName,
  })
  if (!createRes.ok || !createRes.data?.result?.uuid) {
    throw new Error(`D1 create failed (${formatErrors(createRes)}). Ensure token has D1:Edit permission.`)
  }
  const uuid = createRes.data.result.uuid
  console.log(`✓ Created D1 database '${config.dbName}' (${uuid})`)
  return uuid
}

function updateWranglerToml(databaseId) {
  const tomlPath = resolve('apps/admin/wrangler.toml')
  const content = [
    `name = "${config.workerName}"`,
    'main = "src/index.ts"',
    'compatibility_date = "2026-08-10"',
    `routes = [{ pattern = "${config.adminHost}", custom_domain = true }]`,
    '',
    '[[d1_databases]]',
    'binding = "DB"',
    `database_name = "${config.dbName}"`,
    `database_id = "${databaseId}"`,
    '',
  ].join('\n')
  writeFileSync(tomlPath, content, 'utf8')
  console.log(`✓ Updated apps/admin/wrangler.toml with real D1 database_id and route '${config.adminHost}'`)
}

function runWrangler(args) {
  const env = {
    ...process.env,
    CLOUDFLARE_API_TOKEN: config.token,
    CLOUDFLARE_ACCOUNT_ID: config.accountId,
  }
  execFileSync('npx', ['wrangler', ...args], {
    cwd: resolve('apps/admin'),
    env,
    stdio: 'inherit',
  })
}

async function main() {
  printPlan()
  console.log('')

  const verify = await cf('GET', '/user/tokens/verify')
  if (!verify.ok) {
    throw new Error(`Cloudflare API token verification failed (${formatErrors(verify)})`)
  }
  console.log('✓ Cloudflare API token verified')

  const databaseId = await ensureD1Database()
  updateWranglerToml(databaseId)

  console.log('\n→ Applying apps/admin/schema.sql to remote D1...')
  runWrangler(['d1', 'execute', config.dbName, '--remote', '--file=schema.sql', '--yes'])

  console.log('\n→ Deploying Worker via wrangler...')
  runWrangler(['deploy'])

  console.log(`\n✓ Deployed ${config.workerName} → https://${config.adminHost}`)
  console.log('  Verify: curl -sf https://' + config.adminHost + '/api/leaderboard')
}

main().catch((err) => {
  console.error('\nError:', err.message)
  process.exit(1)
})
