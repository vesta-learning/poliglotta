// Unified Poliglotta LLM & Community Contributor CLI (Codex / Claude / automated batches).
// Supports:
//   - POLIGLOTTA_TOKEN (pg_pat_* personal contributor token or session token)
//   - POLIGLOTTA_USERNAME + POLIGLOTTA_PASSWORD (auto-login via POST /api/auth/login)
//   - POLIGLOTTA_AGENT_TOKEN (legacy pg_agent_* editorial/advisory token)
import { text } from 'node:stream/consumers'
import { verifyContributionSubmission } from '../../packages/core/src/cc-verify.ts'

const args = process.argv.slice(2)
const command = args[0]
const usage = `Usage:
  node scripts/dev/translation-agent.mjs <command> [options]

Auth (via env, never CLI args):
  POLIGLOTTA_TOKEN=pg_pat_...            Personal contributor token (or session token)
  POLIGLOTTA_USERNAME + POLIGLOTTA_PASSWORD  Login automatically with your Poliglotta account
  POLIGLOTTA_AGENT_TOKEN=pg_agent_...    Editorial/advisory agent token (legacy flow)

Community & AI Commands (CC BY 4.0 verified):
  guide                                  Fetch public machine-readable /api/contrib/guide
  login                                  Sign in via POLIGLOTTA_USERNAME/PASSWORD and print session token
  tasks [--locale <code>] [--course <iso>] [--level <A1..C2>] [--kind <translation|lesson|question|vocab>]
  verify-cc                              Validate JSON object/array on stdin locally against CC BY 4.0 rules
  submit-contrib                         Pre-check CC BY 4.0 locally and POST batch to /api/contrib/submit
  submissions [--mine] [--status <s>]    List submitted contributions with crowd reliability scores
  vote <id> <approve|reject> [reason]    Cast a weighted peer vote on another user's contribution

Editorial Agent Commands (pg_agent_*):
  manifest                               Show agent role, scopes, and allowed tools
  jobs [--locale <code>]                 List up to 20 approved items needing translation
  submit                                 Submit one translation JSON object on stdin: {id,revision,locale,text}
  submit-batch                           Submit a JSON array of translation objects on stdin

Optional env:
  POLIGLOTTA_API_ORIGIN                  Override API origin (default: https://staff.poliglotta.org)`

if (!command || command === '--help' || command === '-h') {
  console.log(usage)
  process.exit(0)
}

const rawOrigin = (process.env.POLIGLOTTA_API_ORIGIN || 'https://staff.poliglotta.org').trim().replace(/\/+$/, '')
if (!/^https:\/\//i.test(rawOrigin) && !/^http:\/\/(127\.0\.0\.1|localhost):[0-9]+$/i.test(rawOrigin)) {
  console.error('POLIGLOTTA_API_ORIGIN must use https:// (or http://127.0.0.1:<port> for local testing).')
  process.exit(2)
}

function flagValue(name) {
  const idx = args.indexOf(name)
  return idx >= 0 ? (args[idx + 1] || '').trim() : ''
}

async function callApi(path, method = 'GET', bodyObj = undefined, bearer = '') {
  const headers = { 'Content-Type': 'application/json' }
  if (bearer) headers.Authorization = 'Bearer ' + bearer
  const res = await fetch(rawOrigin + path, {
    method,
    redirect: 'error',
    headers,
    signal: AbortSignal.timeout(30000),
    ...(bodyObj !== undefined ? { body: JSON.stringify(bodyObj) } : {}),
  })
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) }
}

async function resolveBearer(preferAgent = false) {
  const agent = process.env.POLIGLOTTA_AGENT_TOKEN || ''
  const personal = process.env.POLIGLOTTA_TOKEN || ''
  if (preferAgent && agent) return agent
  if (personal) return personal
  if (agent) return agent
  const username = (process.env.POLIGLOTTA_USERNAME || '').trim()
  const password = process.env.POLIGLOTTA_PASSWORD || ''
  if (username && password) {
    const out = await callApi('/api/auth/login', 'POST', { identifier: username, password })
    if (!out.ok || !out.data?.token) {
      console.error('Login failed with HTTP ' + out.status)
      process.exit(1)
    }
    return String(out.data.token)
  }
  console.error(usage)
  process.exit(2)
}

function parseBatch(rawText) {
  const parsed = JSON.parse(rawText)
  if (Array.isArray(parsed)) return parsed
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) return parsed.items
  return [parsed]
}

if (command === 'guide') {
  const out = await callApi('/api/contrib/guide')
  if (!out.ok) {
    console.error('API returned HTTP ' + out.status)
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'login') {
  const username = (process.env.POLIGLOTTA_USERNAME || '').trim()
  const password = process.env.POLIGLOTTA_PASSWORD || ''
  if (!username || !password) {
    console.error('Set POLIGLOTTA_USERNAME and POLIGLOTTA_PASSWORD env vars first.')
    process.exit(2)
  }
  const out = await callApi('/api/auth/login', 'POST', { identifier: username, password })
  if (!out.ok) {
    console.error('Login failed with HTTP ' + out.status)
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'verify-cc') {
  const items = parseBatch(await text(process.stdin))
  const results = items.map((item, index) => ({ index, ...verifyContributionSubmission(item) }))
  const failed = results.filter((r) => !r.ok)
  console.log(JSON.stringify({ total: results.length, ok: results.length - failed.length, failed: failed.length, results }, null, 2))
  if (failed.length) process.exit(1)
} else if (command === 'tasks') {
  const token = await resolveBearer()
  const params = new URLSearchParams()
  for (const flag of ['locale', 'course', 'level', 'kind', 'limit']) {
    const val = flagValue('--' + flag)
    if (val) params.set(flag, val)
  }
  const qs = params.toString()
  const out = await callApi('/api/contrib/tasks' + (qs ? '?' + qs : ''), 'GET', undefined, token)
  if (!out.ok) {
    console.error('API returned HTTP ' + out.status, out.data?.error || '')
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'submit-contrib') {
  const items = parseBatch(await text(process.stdin))
  const localChecks = items.map((item, index) => ({ index, ...verifyContributionSubmission(item) }))
  const localFailed = localChecks.filter((r) => !r.ok)
  if (localFailed.length) {
    console.error(JSON.stringify({ local_cc_errors: localFailed }, null, 2))
    process.exit(1)
  }
  const token = await resolveBearer()
  const out = await callApi('/api/contrib/submit', 'POST', { items }, token)
  console.log(JSON.stringify(out.data, null, 2))
  if (!out.ok) process.exit(1)
} else if (command === 'submissions') {
  const token = await resolveBearer()
  const params = new URLSearchParams()
  if (args.includes('--mine')) params.set('mine', '1')
  for (const flag of ['status', 'locale', 'course', 'limit']) {
    const val = flagValue('--' + flag)
    if (val) params.set(flag, val)
  }
  const qs = params.toString()
  const out = await callApi('/api/contrib/submissions' + (qs ? '?' + qs : ''), 'GET', undefined, token)
  if (!out.ok) {
    console.error('API returned HTTP ' + out.status, out.data?.error || '')
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'vote') {
  const id = args[1] || ''
  const vote = (args[2] || '').toLowerCase()
  const reason = args.slice(3).join(' ').trim()
  if (!id || !['approve', 'reject'].includes(vote)) {
    console.error('Usage: vote <contribution_id> <approve|reject> [reason]')
    process.exit(2)
  }
  const token = await resolveBearer()
  const out = await callApi('/api/contrib/submissions/' + encodeURIComponent(id) + '/vote', 'POST', {
    vote,
    ...(reason ? { reason } : {}),
  }, token)
  console.log(JSON.stringify(out.data, null, 2))
  if (!out.ok) process.exit(1)
} else if (['manifest', 'jobs', 'submit', 'submit-batch'].includes(command)) {
  const token = await resolveBearer(true)
  if (!token.startsWith('pg_agent_')) {
    console.error('Legacy editorial commands require POLIGLOTTA_AGENT_TOKEN=pg_agent_...')
    process.exit(2)
  }
  if (command === 'manifest') {
    const out = await callApi('/api/agent/manifest', 'GET', undefined, token)
    if (!out.ok) {
      console.error('Agent API returned HTTP ' + out.status)
      process.exit(1)
    }
    console.log(JSON.stringify(out.data, null, 2))
  } else if (command === 'jobs') {
    const locale = flagValue('--locale').toLowerCase()
    const qs = locale ? '?locale=' + encodeURIComponent(locale) : ''
    const out = await callApi('/api/agent/translations' + qs, 'GET', undefined, token)
    if (!out.ok) {
      console.error('Agent API returned HTTP ' + out.status)
      process.exit(1)
    }
    console.log(JSON.stringify(out.data, null, 2))
  } else if (command === 'submit') {
    const { id, revision, locale, text: translation } = JSON.parse(await text(process.stdin))
    if (![id, revision, locale, translation].every((v) => typeof v === 'string' && v.trim())) {
      throw Error('Missing translation fields: {id, revision, locale, text}')
    }
    const out = await callApi('/api/agent/translations', 'POST', { id, revision, locale, text: translation }, token)
    if (!out.ok) {
      console.error('Agent API returned HTTP ' + out.status)
      process.exit(1)
    }
    console.log(JSON.stringify(out.data, null, 2))
  } else {
    const items = JSON.parse(await text(process.stdin))
    if (!Array.isArray(items)) throw Error('Expected a JSON array on stdin')
    const summary = { submitted: 0, skipped: 0, errors: [] }
    for (const item of items) {
      const { id, revision, locale, text: translation } = item || {}
      if (![id, revision, locale, translation].every((v) => typeof v === 'string' && v.trim())) {
        summary.errors.push({ id: id || null, locale: locale || null, error: 'Missing required fields' })
        continue
      }
      const out = await callApi('/api/agent/translations', 'POST', { id, revision, locale, text: translation }, token)
      if (out.ok) summary.submitted++
      else if (out.status === 409) summary.skipped++
      else summary.errors.push({ id, locale, status: out.status, error: out.data?.error || 'Request failed' })
    }
    console.log(JSON.stringify(summary, null, 2))
    if (summary.errors.length) process.exit(1)
  }
} else {
  console.error(usage)
  process.exit(2)
}
