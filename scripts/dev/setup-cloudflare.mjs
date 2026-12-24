// Idempotent Cloudflare Pages + DNS + Zero Trust Access bootstrap for Poliglotta.
// Reads .env.cloudflare (gitignored) with process.env overrides. Zero external dependencies.
import { existsSync, readFileSync } from 'node:fs'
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
  project: get('CLOUDFLARE_PAGES_PROJECT', 'poliglotta'),
  adminHost: get('CLOUDFLARE_ADMIN_HOST', 'staff.poliglotta.org'),
  accessEmails: get('CLOUDFLARE_ACCESS_EMAILS')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
}

const devHost = `dev.${config.zoneName}`
const prodTarget = `${config.project}.pages.dev`
const devTarget = `dev.${config.project}.pages.dev`

function printPlan() {
  console.log('Cloudflare setup plan:')
  console.log(`  Pages project:      ${config.project} (production_branch: main)`)
  console.log(`  Production domain:  ${config.zoneName} → ${prodTarget}`)
  console.log(`  Dev preview domain: ${devHost} → ${devTarget}`)
  console.log(`  Access app host:    ${config.adminHost}`)
  console.log(`  Access allow count: ${config.accessEmails.length} email(s)`)
}

if (DRY_RUN) {
  printPlan()
  if (!config.token || !config.accountId) {
    console.log('\n[dry-run] CLOUDFLARE_API_TOKEN and/or CLOUDFLARE_ACCOUNT_ID not set yet.')
  } else {
    console.log('\n[dry-run] Credentials detected. Ready to run: npm run cf:setup')
  }
  process.exit(0)
}

if (!config.token || !config.accountId) {
  console.error('Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID.')
  console.error('Fill them in .env.cloudflare (see .env.cloudflare.example) and re-run: npm run cf:setup')
  process.exit(1)
}
if (!config.accessEmails.length) {
  console.error('Missing CLOUDFLARE_ACCESS_EMAILS in .env.cloudflare.')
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

async function ensurePagesProject() {
  const getRes = await cf('GET', `/accounts/${config.accountId}/pages/projects/${config.project}`)
  if (getRes.ok) {
    console.log(`✓ Pages project '${config.project}' already exists`)
    return
  }
  if (getRes.status !== 404) {
    throw new Error(`Failed to inspect Pages project: ${JSON.stringify(getRes.data.errors || getRes.status)}`)
  }
  const createRes = await cf('POST', `/accounts/${config.accountId}/pages/projects`, {
    name: config.project,
    production_branch: 'main',
  })
  if (!createRes.ok) {
    throw new Error(`Failed to create Pages project: ${JSON.stringify(createRes.data.errors || createRes.status)}`)
  }
  console.log(`✓ Created Pages project '${config.project}'`)
}

async function ensurePagesDomain(hostname) {
  const listRes = await cf('GET', `/accounts/${config.accountId}/pages/projects/${config.project}/domains`)
  if (!listRes.ok) {
    throw new Error(`Failed to list Pages domains: ${JSON.stringify(listRes.data.errors || listRes.status)}`)
  }
  const exists = (listRes.data.result || []).some((d) => d.name === hostname)
  if (exists) {
    console.log(`✓ Custom domain '${hostname}' already attached to Pages`)
    return
  }
  const addRes = await cf('POST', `/accounts/${config.accountId}/pages/projects/${config.project}/domains`, {
    name: hostname,
  })
  if (!addRes.ok) {
    throw new Error(`Failed to attach '${hostname}': ${JSON.stringify(addRes.data.errors || addRes.status)}`)
  }
  console.log(`✓ Attached custom domain '${hostname}' to Pages`)
}

async function ensureDnsRecord(zoneId, name, target) {
  const listRes = await cf('GET', `/zones/${zoneId}/dns_records?type=CNAME&name=${encodeURIComponent(name)}`)
  if (!listRes.ok) {
    throw new Error(`Failed to inspect DNS for '${name}': ${JSON.stringify(listRes.data.errors || listRes.status)}`)
  }
  const existing = (listRes.data.result || [])[0]
  if (existing) {
    console.log(`✓ DNS CNAME '${name}' already points to '${existing.content}'`)
    return
  }
  const createRes = await cf('POST', `/zones/${zoneId}/dns_records`, {
    type: 'CNAME',
    name,
    content: target,
    proxied: true,
    ttl: 1,
  })
  if (!createRes.ok) {
    console.warn(`! Could not create CNAME '${name}' → '${target}': ${JSON.stringify(createRes.data.errors || createRes.status)}`)
    console.warn(`  Create manually in Cloudflare DNS: CNAME ${name} → ${target} (proxied)`)
    return
  }
  console.log(`✓ Created DNS CNAME '${name}' → '${target}' (proxied)`)
}

async function ensureAccessApp() {
  const listRes = await cf('GET', `/accounts/${config.accountId}/access/apps`)
  if (!listRes.ok) {
    throw new Error(`Failed to list Access apps: ${JSON.stringify(listRes.data.errors || listRes.status)}`)
  }
  let app = (listRes.data.result || []).find((a) => a.domain === `${config.adminHost}/admin` || a.domain === config.adminHost)
  if (!app) {
    const createRes = await cf('POST', `/accounts/${config.accountId}/access/apps`, {
      name: 'Poliglotta Admin',
      domain: `${config.adminHost}/admin`,
      type: 'self_hosted',
      session_duration: '24h',
    })
    if (!createRes.ok) {
      throw new Error(`Failed to create Access app: ${JSON.stringify(createRes.data.errors || createRes.status)}`)
    }
    app = createRes.data.result
    console.log(`✓ Created Cloudflare Access app for '${config.adminHost}'`)
  } else {
    console.log(`✓ Cloudflare Access app for '${config.adminHost}' already exists`)
  }

  const polListRes = await cf('GET', `/accounts/${config.accountId}/access/apps/${app.id}/policies`)
  if (!polListRes.ok) {
    throw new Error(`Failed to list Access policies: ${JSON.stringify(polListRes.data.errors || polListRes.status)}`)
  }
  const includeRules = config.accessEmails.map((email) => ({ email: { email } }))
  const existingPolicy = (polListRes.data.result || []).find((p) => p.name === 'Poliglotta Admins')
  if (existingPolicy) {
    const updRes = await cf('PUT', `/accounts/${config.accountId}/access/apps/${app.id}/policies/${existingPolicy.id}`, {
      name: 'Poliglotta Admins',
      decision: 'allow',
      include: includeRules,
    })
    if (!updRes.ok) {
      throw new Error(`Failed to update Access policy: ${JSON.stringify(updRes.data.errors || updRes.status)}`)
    }
    console.log(`✓ Updated Access policy 'Poliglotta Admins' (${config.accessEmails.length} allowed emails)`)
  } else {
    const addRes = await cf('POST', `/accounts/${config.accountId}/access/apps/${app.id}/policies`, {
      name: 'Poliglotta Admins',
      decision: 'allow',
      include: includeRules,
    })
    if (!addRes.ok) {
      throw new Error(`Failed to create Access policy: ${JSON.stringify(addRes.data.errors || addRes.status)}`)
    }
    console.log(`✓ Created Access policy 'Poliglotta Admins' (${config.accessEmails.length} allowed emails)`)
  }
}

async function main() {
  printPlan()
  console.log('')

  const verify = await cf('GET', '/user/tokens/verify')
  if (!verify.ok) {
    throw new Error(`Cloudflare API token verification failed: ${JSON.stringify(verify.data.errors || verify.status)}`)
  }
  console.log('✓ Cloudflare API token verified')

  await ensurePagesProject()
  await ensurePagesDomain(config.zoneName)
  await ensurePagesDomain(devHost)

  const zoneRes = await cf('GET', `/zones?name=${encodeURIComponent(config.zoneName)}`)
  const zone = zoneRes.ok ? (zoneRes.data.result || [])[0] : null
  if (zone?.id) {
    await ensureDnsRecord(zone.id, config.zoneName, prodTarget)
    await ensureDnsRecord(zone.id, devHost, devTarget)
  } else {
    console.warn(`! Zone '${config.zoneName}' not found on this account. Configure DNS manually:`)
    console.warn(`  CNAME ${config.zoneName} → ${prodTarget} (proxied)`)
    console.warn(`  CNAME ${devHost} → ${devTarget} (proxied)`)
  }

  await ensureAccessApp()
  console.log('\nDone! Cloudflare Pages and Zero Trust Access are configured.')
}

main().catch((err) => {
  console.error('\nError:', err.message)
  process.exit(1)
})
