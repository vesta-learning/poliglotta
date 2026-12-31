// Public repository safety check: flags local machine paths, emails, secrets, or forbidden files.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
const publicExceptions = new Set(['docs/tracker.sqlite', '.env.cloudflare.example'])
const privateFile = /(?:^|\/)(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|d1-poliglotta-admin-db-.*\.sql.*|editorial-bundle\.json|editorial-changes\.patch|poliglotta-teacher-session-.*\.json)$|\.(?:sqlite3?|db)(?:-(?:wal|shm|journal))?$|\.(?:pem|key)$/i
const forbiddenFiles = files.filter(f => !publicExceptions.has(f) && privateFile.test(f))
const textExt = /\.(md|jsonl?|js|mjs|ts|mts|css|html|astro|yml|yaml|py|sh|txt|csv|sql|toml|example)$/i
const rules = [
  { name: 'local-home-path', re: /\/home\/[a-z0-9_-]+\//i },
  { name: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'personal-token', re: /\b(?:github_pat_|pg_pat_|pg_agent_)[A-Za-z0-9_-]{24,}\b/ },
  { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { name: 'email-address', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
]
// Exclude package lockfile and internal/test synthetic fixtures.
const skipFile = (f) =>
  f === 'package-lock.json' ||
  f.startsWith('scripts/dev/audit-public.mjs') ||
  f.includes('/test/') ||
  f.endsWith('.test.ts')

const allowEmail = (match) =>
  match.endsWith('@example.com') ||
  match.endsWith('@example.org') ||
  match.endsWith('@poliglotta.org') ||
  match.endsWith('@poliglotta.local') ||
  match.endsWith('@localhost') ||
  match.startsWith('user@') ||
  match.startsWith('noreply@') ||
  match === 'git@github.com' ||
  match.includes('github-pierspad') ||
  match === 'example@email.com'

const findings = []
for (const f of forbiddenFiles) {
  findings.push({ file: f, rule: 'forbidden-file' })
}

for (const f of files) {
  if (forbiddenFiles.includes(f) || !textExt.test(f) || skipFile(f) || !existsSync(f)) continue
  const content = readFileSync(f, 'utf8')
  const lines = content.split(/\r?\n/)
  lines.forEach((line, idx) => {
    for (const rule of rules) {
      const m = line.match(rule.re)
      if (!m) continue
      if (rule.name === 'email-address' && allowEmail(m[0])) continue
      if (rule.name === 'local-home-path' && line.includes('garanteprivacy.it/home/docweb/')) continue
      findings.push({ file: f, line: idx + 1, rule: rule.name })
    }
  })
}

if (findings.length) {
  console.error(`Public audit found ${findings.length} potential issue(s):`)
  for (const x of findings) {
    console.error(`  ${x.file}${x.line ? ':' + x.line : ''} [${x.rule}]`)
  }
  process.exit(1)
}
console.log(`Public audit OK — scanned ${files.length} tracked files.`)
