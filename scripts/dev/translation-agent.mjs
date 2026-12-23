// Contributor LLM helper CLI for Poliglotta translations.
// Credentials are supplied strictly via POLIGLOTTA_AGENT_TOKEN (never lesson text or CLI args).
import { text } from 'node:stream/consumers'

const args = process.argv.slice(2)
const command = args[0]
const usage = `Usage:
  POLIGLOTTA_AGENT_TOKEN=pg_agent_... node scripts/dev/translation-agent.mjs <command>

Commands:
  manifest                 Show agent role, scopes, and allowed tools
  jobs [--locale <code>]   List up to 20 approved items needing translation (e.g. --locale hi)
  submit                   Submit one translation JSON object on stdin: {id,revision,locale,text}
  submit-batch             Submit a JSON array of translation objects on stdin

Optional env:
  POLIGLOTTA_API_ORIGIN    Override API origin (default: https://admin.poliglotta.org)`

if (!command || command === '--help' || command === '-h') {
  console.log(usage)
  process.exit(0)
}

const token = process.env.POLIGLOTTA_AGENT_TOKEN
if (!['manifest', 'jobs', 'submit', 'submit-batch'].includes(command) || !token?.startsWith('pg_agent_')) {
  console.error(usage)
  process.exit(2)
}

const rawOrigin = (process.env.POLIGLOTTA_API_ORIGIN || 'https://admin.poliglotta.org').trim().replace(/\/+$/, '')
if (!/^https:\/\//i.test(rawOrigin) && !/^http:\/\/(127\.0\.0\.1|localhost):[0-9]+$/i.test(rawOrigin)) {
  console.error('POLIGLOTTA_API_ORIGIN must use https:// (or http://127.0.0.1:<port> for local testing).')
  process.exit(2)
}

const baseHeaders = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }

async function callApi(path, method = 'GET', bodyObj = undefined) {
  const res = await fetch(rawOrigin + path, {
    method,
    redirect: 'error',
    headers: baseHeaders,
    signal: AbortSignal.timeout(30000),
    ...(bodyObj !== undefined ? { body: JSON.stringify(bodyObj) } : {}),
  })
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) }
}

if (command === 'manifest') {
  const out = await callApi('/api/agent/manifest')
  if (!out.ok) {
    console.error('Agent API returned HTTP ' + out.status)
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'jobs') {
  const localeIdx = args.indexOf('--locale')
  const locale = localeIdx >= 0 ? (args[localeIdx + 1] || '').trim().toLowerCase() : ''
  const qs = locale ? '?locale=' + encodeURIComponent(locale) : ''
  const out = await callApi('/api/agent/translations' + qs)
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
  const out = await callApi('/api/agent/translations', 'POST', { id, revision, locale, text: translation })
  if (!out.ok) {
    console.error('Agent API returned HTTP ' + out.status)
    process.exit(1)
  }
  console.log(JSON.stringify(out.data, null, 2))
} else if (command === 'submit-batch') {
  const items = JSON.parse(await text(process.stdin))
  if (!Array.isArray(items)) throw Error('Expected a JSON array on stdin')
  const summary = { submitted: 0, skipped: 0, errors: [] }
  for (const item of items) {
    const { id, revision, locale, text: translation } = item || {}
    if (![id, revision, locale, translation].every((v) => typeof v === 'string' && v.trim())) {
      summary.errors.push({ id: id || null, locale: locale || null, error: 'Missing required fields' })
      continue
    }
    const out = await callApi('/api/agent/translations', 'POST', { id, revision, locale, text: translation })
    if (out.ok) summary.submitted++
    else if (out.status === 409) summary.skipped++
    else summary.errors.push({ id, locale, status: out.status, error: out.data?.error || 'Request failed' })
  }
  console.log(JSON.stringify(summary, null, 2))
  if (summary.errors.length) process.exit(1)
}
