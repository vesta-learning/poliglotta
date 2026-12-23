// Single-command project verification: build, validate, typecheck, i18n, tests, and CSS token parity.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function run(label, cmd, args) {
  console.log(`\n→ ${label}`)
  execFileSync(cmd, args, { stdio: 'inherit' })
}

run('Build local studio preview', 'npm', ['run', 'studio'])
run('Audit English review records','node',['scripts/dev/review-english.mjs'])
run('Validate content catalog', 'npm', ['run', 'validate'])
run('Typecheck all workspaces', 'npm', ['run', 'typecheck'])
run('Test i18n tooling', 'python3', ['-B', 'scripts/test_i18n.py'])
run('Check i18n consistency', 'python3', ['scripts/i18n.py', 'check'])
run('Run Vitest suite', 'npm', ['test'])
run('Audit tracked files for public safety', 'npm', ['run', 'audit:public'])

console.log('\n→ Check CSS token parity between scripts/ui/tokens.css and apps/site/src/stili/globale.css')
const shared = readFileSync('scripts/ui/tokens.css', 'utf8')
const astro = readFileSync('apps/site/src/stili/globale.css', 'utf8')
const requiredHexes = ['#fbf9f1', '#152c53', '#ad371e', '#bcc4ce', '#465570', '#141c2a', '#1e2c42', '#eef1f7', '#b9c5d9', '#4b5c77', '#ffa588']
const missing = requiredHexes.filter((hex) => !shared.toLowerCase().includes(hex) || !astro.toLowerCase().includes(hex))
if (missing.length) {
  console.error('CSS token drift detected! Missing:', missing.join(', '))
  process.exit(1)
}
console.log(`OK — all ${requiredHexes.length} shared palette tokens match across landing, studio, and Astro.`)
