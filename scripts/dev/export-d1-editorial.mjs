#!/usr/bin/env node
// Pure offline D1 -> Git PR handoff bundle exporter for approved editorial changes,
// translation drafts, community contributions, and teacher verdicts.
// Never runs git, never modifies tracked source files directly, and never auto-approves drafts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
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
  const editorialChanges = Array.isArray(input.changes) ? input.changes : []
  const translationDrafts = Array.isArray(input.drafts) ? input.drafts : []
  const contributions = Array.isArray(input.submissions) ? input.submissions : []
  const verdicts = Array.isArray(input.verdicts) ? input.verdicts : []

  const approvedChanges = editorialChanges.filter((c) => c && c.status === 'approved')
  const approvedDrafts = translationDrafts.filter((d) => d && d.status === 'approved')
  const approvedContributions = contributions.filter((s) => s && s.status === 'approved')

  const patchEntries = []
  for (const c of approvedContributions) {
    const payload = safeJsonParse(c.payload_json ?? c.payload, {})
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
    `- Unified diff patch entries: **${c.patch_entries}**`,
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

async function fetchFromApi() {
  const origin = (process.env.POLIGLOTTA_API_ORIGIN || 'https://staff.poliglotta.org').replace(/\/+$/, '')
  const token = process.env.POLIGLOTTA_TOKEN || ''
  if (!token) {
    throw new Error('Set POLIGLOTTA_TOKEN in your environment when using --fetch')
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  const [edRes, contribRes] = await Promise.all([
    fetch(`${origin}/api/editorial`, { headers }),
    fetch(`${origin}/api/contrib/submissions?status=approved`, { headers }),
  ])
  if (!edRes.ok) throw new Error(`GET /api/editorial failed (${edRes.status})`)
  if (!contribRes.ok) throw new Error(`GET /api/contrib/submissions failed (${contribRes.status})`)
  const ed = await edRes.json()
  const contrib = await contribRes.json()
  return {
    changes: ed.changes || [],
    drafts: ed.drafts || [],
    submissions: contrib.submissions || [],
    verdicts: [],
  }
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
  if ((!inPath && !doFetch) || !outDir) {
    throw new Error('Usage: node scripts/dev/export-d1-editorial.mjs (--in <file.json> | --fetch) --out <dir>')
  }
  const raw = doFetch ? await fetchFromApi() : JSON.parse(readFileSync(resolve(inPath), 'utf8'))
  const bundle = buildEditorialExportBundle(raw)
  const patch = bundle.patch_entries.length ? formatUnifiedDiff(bundle.patch_entries) : '# poliglotta-contrib-patch v1\n# (no file-targeted patch entries)\n'
  const checklist = renderReviewChecklist(bundle)

  const targetDir = resolve(outDir)
  mkdirSync(targetDir, { recursive: true })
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
