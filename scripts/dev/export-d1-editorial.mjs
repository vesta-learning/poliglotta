#!/usr/bin/env node
// Pure offline D1 -> Git PR handoff bundle exporter for approved editorial changes,
// translation drafts, community contributions, and teacher verdicts.
// Never runs git, never modifies tracked source files directly, and never auto-approves drafts.
import { mkdirSync, realpathSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replaceGeneratedFiles } from './atomic-files.mjs'
import { formatUnifiedDiff } from './export-contrib-patch.mjs'

function safeJsonParse(raw, fallback = null) {
  if (raw && typeof raw === 'object') return raw
  if (typeof raw !== 'string') return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function buildEditorialExportBundle(input = {}) {
  if (Array.isArray(input?.actions)) throw Error('A teacher session log is not a D1 decision export')
  const keys = ['changes', 'drafts', 'submissions', 'verdicts']
  if (!input || !keys.some(k => Array.isArray(input[k])) ||
      keys.some(k => Object.hasOwn(input, k) && !Array.isArray(input[k]))) {
    throw Error('Expected D1 changes, drafts, submissions or verdicts arrays')
  }
  const editorialChanges = Array.isArray(input.changes) ? input.changes : []
  const translationDrafts = Array.isArray(input.drafts) ? input.drafts : []
  const contributions = Array.isArray(input.submissions) ? input.submissions : []
  const verdicts = Array.isArray(input.verdicts) ? input.verdicts : []

  const approvedChanges = editorialChanges.filter((c) => c && c.status === 'approved')
  const approvedDrafts = translationDrafts.filter((d) => d && d.status === 'approved')
  const approvedContributions = contributions.filter((s) => s && s.status === 'approved')

  const patchEntries = []
  for (const c of approvedContributions) {
    const payload = safeJsonParse(c.fields ?? c.payload_json ?? c.payload, {})
    if (payload && typeof payload.target === 'string' && payload.after !== undefined) {
      patchEntries.push({
        id: String(c.id ?? ''),
        status: 'approved',
        target: payload.target,
        field: String(payload.field ?? c.kind ?? ''),
        before: String(payload.before ?? ''),
        after: String(payload.after ?? ''),
        author: String(c.user_id ?? c.author ?? 'contributor'),
        locale: String(c.target_locale ?? ''),
      })
    }
  }

  return {
    schema_version: 1,
    generated_at: typeof input.generated_at === 'string' ? input.generated_at : new Date().toISOString(),
    requires_human_pr_review: true,
    counts: {
      approved_editorial_changes: approvedChanges.length,
      approved_translation_drafts: approvedDrafts.length,
      approved_contributions: approvedContributions.length,
      teacher_verdicts: verdicts.length,
      patch_entries: patchEntries.length,
    },
    approved_editorial_changes: approvedChanges,
    approved_translation_drafts: approvedDrafts,
    approved_contributions: approvedContributions,
    teacher_verdicts: verdicts,
    patch_entries: patchEntries,
  }
}

export function renderReviewChecklist(bundle) {
  const c = bundle.counts
  return [
    '# D1 -> Git Editorial Handoff Checklist',
    '',
    `Generated: \`${bundle.generated_at}\``,
    '',
    '## Counts',
    '',
    `- Approved editorial changes: **${c.approved_editorial_changes}**`,
    `- Approved translation drafts: **${c.approved_translation_drafts}**`,
    `- Approved community contributions: **${c.approved_contributions}**`,
    `- Teacher verdicts included: **${c.teacher_verdicts}**`,
    `- Illustrative diff entries: **${c.patch_entries}**`,
    `- Approved contributions requiring manual file mapping: **${c.approved_contributions - c.patch_entries}**`,
    '',
    '## Maintainer Steps (Manual PR Required)',
    '',
    '1. Review `editorial-bundle.json` and `editorial-changes.patch` for linguistic accuracy, CC BY 4.0 provenance, and zero personal data.',
    '2. Apply verified changes to canonical files (`content/`, `sources/`). Never commit raw database dumps.',
    '3. Record approved human revisions in `docs/editorial-decisions.json` with exact `source_hash`, `target_hash`, and PR review URL fragment (`#pullrequestreview-...`).',
    '4. Run `npm run tracker:sync && npm run verify && git diff --check` before opening/merging the Pull Request.',
    '',
  ].join('\n')
}

export async function fetchFromApi(env = process.env, request = (url, opts) => fetch(url, opts)) {
  const url = new URL(env.POLIGLOTTA_API_ORIGIN || 'https://staff.poliglotta.org')
  if (url.username || url.password || (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw Error('Use HTTPS or a local test server')
  }
  const token = env.POLIGLOTTA_TOKEN
  if (!token) throw Error('Set POLIGLOTTA_TOKEN in your environment when using --fetch')
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  const get = async path => {
    const res = await request(url.origin + path, { headers, redirect: 'error' })
    if (!res.ok) throw Error(`GET ${path} failed (${res.status})`)
    return res.json()
  }
  const ed = await get('/api/editorial')
  if (!Array.isArray(ed.changes) || !Array.isArray(ed.drafts)) throw Error('Invalid editorial response')
  const submissions = []
  let after = ''
  while (true) {
    const page = await get('/api/contrib/submissions?status=approved&limit=100&after=' + encodeURIComponent(after))
    if (!Array.isArray(page.submissions)) throw Error('Invalid submissions response')
    for (const row of page.submissions) {
      if (typeof row.id !== 'string' || row.id <= after || row.status !== 'approved') {
        throw Error('Invalid contribution order or decision')
      }
      submissions.push(row)
      after = row.id
    }
    if (page.next_cursor === null) break
    if (!page.submissions.length || page.next_cursor !== after) throw Error('Missing or inconsistent submissions cursor')
  }
  return { changes: ed.changes, drafts: ed.drafts, submissions, verdicts: [] }
}

function parseArgs(argv) {
  const out = { inPath: null, outDir: null, doFetch: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--in' && i + 1 < argv.length) out.inPath = argv[++i]
    else if (a === '--out' && i + 1 < argv.length) out.outDir = argv[++i]
    else if (a === '--fetch') out.doFetch = true
    else throw new Error(`Unknown or incomplete argument: ${a}`)
  }
  return out
}

async function runCli() {
  const { inPath, outDir, doFetch } = parseArgs(process.argv.slice(2))
  if (Boolean(inPath) === doFetch || !outDir) {
    throw new Error('Usage: node scripts/dev/export-d1-editorial.mjs (--in <file.json> | --fetch) --out <dir>')
  }
  process.umask(0o077)
  const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../..'))
  mkdirSync(resolve(outDir), { recursive: true, mode: 0o700 })
  const targetDir = realpathSync(resolve(outDir))
  const rel = relative(root, targetDir)
  if (rel !== '..' && !rel.startsWith('..' + sep)) throw Error('Keep private handoffs outside the repository')
  const raw = doFetch ? await fetchFromApi() : JSON.parse(readFileSync(resolve(inPath), 'utf8'))
  const bundle = buildEditorialExportBundle(raw)
  const patch = bundle.patch_entries.length ? formatUnifiedDiff(bundle.patch_entries) : '# poliglotta-contrib-patch v1\n# (no file-targeted patch entries)\n'
  const checklist = renderReviewChecklist(bundle)

  const files = [
    join(targetDir, 'editorial-bundle.json'),
    join(targetDir, 'editorial-changes.patch'),
    join(targetDir, 'REVIEW_CHECKLIST.md'),
  ]
  replaceGeneratedFiles(files, ([bundleTmp, patchTmp, checklistTmp]) => {
    writeFileSync(bundleTmp, JSON.stringify(bundle, null, 2) + '\n', 'utf8')
    writeFileSync(patchTmp, patch, 'utf8')
    writeFileSync(checklistTmp, checklist, 'utf8')
  })
  console.log(`Exported D1 editorial handoff bundle → ${targetDir}`, bundle.counts)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err))
    process.exitCode = 1
  })
}
