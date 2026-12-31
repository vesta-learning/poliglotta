// Single-command project verification: build, validate, typecheck, i18n, tests, and CSS token parity.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function run(label, cmd, args) {
  console.log(`\n→ ${label}`)
  execFileSync(cmd, args, { stdio: 'inherit' })
}

run('Build local studio preview', 'npm', ['run', 'studio'])
run('Check editorial tracking, schemas, docs and exports', 'npm', ['run', 'foundations:check'])
run('Measure Studio routes', 'node', ['scripts/dev/measure-payload.mjs'])
run('Check public dataset credits', 'node', ['scripts/dev/check-export-gate.mjs'])
run('Audit English review records','node',['scripts/dev/review-english.mjs'])
run('Validate content catalog', 'npm', ['run', 'validate'])
run('Validate assessment banks across all courses', 'npm', ['run', 'assessment:check'])
run('Validate versioned JSON schemas and source datasets', 'npm', ['run', 'schemas:check'])
run('Verify append-only progress catalog coverage', 'npm', ['run', 'catalog:check'])
run('Typecheck all workspaces', 'npm', ['run', 'typecheck'])
run('Test i18n tooling', 'python3', ['-B', 'scripts/test_i18n.py'])
run('Check i18n consistency', 'python3', ['scripts/i18n.py', 'check'])
run('Run Vitest suite on the verified build', 'npm', ['run','test:built'])
run('Audit tracked files for public safety', 'npm', ['run', 'audit:public'])

console.log('\n→ Check CSS token parity between scripts/ui/tokens.css and apps/site/src/stili/globale.css')
const shared = readFileSync('scripts/ui/tokens.css', 'utf8')
const astro = readFileSync('apps/site/src/stili/globale.css', 'utf8')
const requiredHexes = [
  '#fbf9f1', '#152c53', '#ad371e', '#bcc4ce', '#465570', '#141c2a', '#1e2c42', '#eef1f7', '#b9c5d9', '#4b5c77', '#ffa588',
  '#855800', '#9a4a00', '#0369a1', '#1d4ed8', '#be123c', '#b91c1c',
  '#ad2036', '#785600', '#ff858c', '#facc15', '#fb923c', '#38bdf8', '#60a5fa', '#fb7185', '#f87171',
]
const missing = requiredHexes.filter((hex) => !shared.toLowerCase().includes(hex) || !astro.toLowerCase().includes(hex))
if (missing.length) {
  console.error('CSS token drift detected! Missing:', missing.join(', '))
  process.exit(1)
}

const cssDriftTargets = [
  'scripts/landing/home.css',
  'scripts/studio/portal.css',
  'scripts/studio/studio.css',
]
for (const file of cssDriftTargets) {
  const src = readFileSync(file, 'utf8')
  if (/--cefr-color\s*:\s*#/i.test(src)) {
    console.error(`CEFR color drift detected in ${file}! Define --cefr-a1..--cefr-c2 only in scripts/ui/tokens.css.`)
    process.exit(1)
  }
  if ((file === 'scripts/landing/home.css' || file === 'scripts/studio/studio.css') && /(^|,)\s*select(?::hover)?\s*[,{]/m.test(src)) {
    console.error(`Bare <select> style drift detected in ${file}! Style <select> only in scripts/ui/controls.css.`)
    process.exit(1)
  }
}

const footerCssDriftTargets = [
  'scripts/ui/shell.css',
  'scripts/ui/controls.css',
  'scripts/landing/home.css',
  'scripts/studio/portal.css',
  'scripts/studio/studio.css',
  'apps/site/src/stili/globale.css',
  'apps/admin/src/index.ts',
]
for (const file of footerCssDriftTargets) {
  const src = readFileSync(file, 'utf8')
  if (/^\s*\.site-footer\s*[,{]|^\s*\.footer-links\s*[,{]/m.test(src)) {
    console.error(`Footer CSS drift detected in ${file}! Define footer styles only in scripts/ui/footer-css.mjs.`)
    process.exit(1)
  }
}

console.log(`OK — all ${requiredHexes.length} shared palette + CEFR tokens match across landing, studio, and Astro (zero drift).`)
