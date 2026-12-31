// Generates the unified role-gated Dashboard Hub (dist/dashboard/index.html)
// and a legacy redirect page at dist/staff/index.html.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'
import { emitHashedAsset, emitMinifiedJsAsset } from '../ui/assets.mjs'

const PAGE_CSS = `
.dash-hub-head-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; padding-block: 0.85rem 0.35rem; margin-bottom: 0.75rem; }
.dash-hub-head-bar h1 { font: normal clamp(2rem, 4.4vw, 2.85rem)/1.08 var(--font-serif); letter-spacing: -0.03em; margin: 0; }
.dash-hub-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }
.dash-role-pill { display: inline-flex; align-items: center; gap: 0.38rem; padding: 0.3rem 0.72rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 650 0.74rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; text-decoration: none; }
.dash-role-pill svg { width: 0.9rem; height: 0.9rem; color: var(--accent); flex-shrink: 0; }
.dash-role-pill.is-zt-ok { border-color: color-mix(in srgb, var(--good) 50%, var(--rule)); background: color-mix(in srgb, var(--good) 12%, var(--surface)); color: var(--good); }
.dash-role-pill.is-zt-ok svg { color: var(--good); }
.dash-role-pill.is-zt-warn { border-color: color-mix(in srgb, var(--accent) 55%, var(--rule)); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); cursor: pointer; }
.dash-role-pill.is-zt-warn:hover { filter: brightness(1.06); text-decoration: none; }
.dash-role-pill.is-zt-warn svg { color: var(--accent); }
.dash-hub-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.1rem; margin: 1.1rem 0 2.5rem; }
.dash-hub-card { --card-tone: var(--accent); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.65rem; min-height: 8.2rem; text-align: center; padding: 1.5rem 1.25rem; background: var(--card); border: 1px solid var(--rule); border-top: 3px solid var(--card-tone); border-radius: 0.75rem; color: var(--ink); text-decoration: none; cursor: pointer; font: inherit; transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease; }
.dash-hub-card[data-tone="personal"] { --card-tone: var(--accent); }
.dash-hub-card[data-tone="editorial"] { --card-tone: var(--cefr-a2); }
.dash-hub-card[data-tone="moderation"] { --card-tone: var(--cefr-b1); }
.dash-hub-card[data-tone="admin"] { --card-tone: var(--cefr-c2); }
.dash-hub-card:hover { background: color-mix(in srgb, var(--card-tone) 6%, var(--surface)); border-color: var(--card-tone); color: var(--ink); transform: translateY(-1px); text-decoration: none; }
.dash-hub-card h2 { margin: 0; font: normal 1.35rem/1.2 var(--font-serif); color: var(--ink); }
.dash-hub-icon { width: 1.75rem; height: 1.75rem; color: var(--card-tone); flex-shrink: 0; }
.dash-hub-grid .dash-hub-card:last-child:nth-child(odd) { grid-column: 1 / -1; max-width: calc(50% - 0.55rem); width: 100%; justify-self: center; }
.st-section-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0.5rem 0 1rem; }
.st-section-head h1 { font: normal clamp(1.75rem, 3.6vw, 2.3rem)/1.12 var(--font-serif); letter-spacing: -0.025em; margin: 0; }
.st-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.95rem; margin-bottom: 2rem; }
.st-notice-card { max-width: 34rem; margin: 2rem auto; text-align: center; justify-items: center; }
.st-card h2 { font: normal 1.35rem/1.2 var(--font-serif); margin: 0; }
.st-card h3 { font: 650 1rem/1.25 var(--font-sans); margin: 0.5rem 0 0; }
.st-card p { margin: 0; color: var(--muted); font-size: 0.94rem; line-height: 1.5; }
.st-muted { color: var(--muted); font-size: 0.84rem; }
.st-inline { display: flex; flex-wrap: wrap; gap: 0.65rem; align-items: flex-end; }
.st-inline label { display: grid; gap: 0.25rem; font-size: 0.82rem; font-weight: 600; color: var(--muted); }
.st-inline input { min-height: 2.4rem; padding: 0.4rem 0.7rem; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; flex: 1 1 14rem; }
.st-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; justify-content: center; }
.st-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 2.35rem; padding: 0.4rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem/1.2 var(--font-sans); text-decoration: none; cursor: pointer; transition: border-color 0.14s ease, color 0.14s ease, background 0.14s ease; }
.st-btn svg { width: 0.95rem; height: 0.95rem; flex-shrink: 0; }
.st-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); text-decoration: none; }
.st-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.st-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.st-btn.is-primary:hover:not(:disabled) { color: var(--paper); filter: brightness(1.08); }
.st-btn.is-danger { background: var(--bad); border-color: var(--bad); color: #fff; }
.st-btn.is-danger:hover:not(:disabled) { color: #fff; filter: brightness(1.08); }
.st-pill { display: inline-flex; align-items: center; padding: 0.22rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); font: 650 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.st-pill.is-accent { border-color: var(--accent); color: var(--accent); }
.st-list { display: grid; gap: 0.85rem; }
.st-row { padding: 1rem 1.1rem; border-radius: 0.7rem; border: 1px solid var(--rule); background: var(--surface); display: grid; gap: 0.65rem; }
.st-row .st-actions { justify-content: flex-start; }
.st-user-head { display: flex; align-items: flex-start; gap: 0.85rem; min-width: 0; }
.st-user-head-meta { display: grid; gap: 0.22rem; min-width: 0; flex: 1; }
.st-user-title { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }
.st-user-title strong { font: 700 0.98rem/1.25 var(--font-mono); color: var(--ink); }
.st-user-bio { margin: 0; font-size: 0.86rem; line-height: 1.45; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.st-user-langs { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.st-lang-pill { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.16rem 0.55rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--card); color: var(--muted); font: 600 0.72rem/1.2 var(--font-mono); }
.st-role-group { display: grid; gap: 0.4rem; }
.st-group-label { color: var(--muted); font: 650 0.74rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.st-role-select { display: flex; flex-wrap: wrap; gap: 0.42rem; }
.st-role-capsule { display: inline-flex; align-items: center; gap: 0.36rem; padding: 0.32rem 0.72rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--card); color: var(--muted); font: 600 0.8rem/1.2 var(--font-sans); cursor: pointer; transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease; }
.st-role-capsule svg { width: 0.88rem; height: 0.88rem; flex-shrink: 0; opacity: 0.78; }
.st-role-capsule:hover:not(.is-locked) { border-color: var(--accent); color: var(--ink); }
.st-role-capsule[aria-pressed="true"],
.st-role-capsule.is-active { background: color-mix(in srgb, var(--accent) 14%, var(--card)); border-color: var(--accent); color: var(--accent); }
.st-role-capsule[aria-pressed="true"] svg,
.st-role-capsule.is-active svg { opacity: 1; }
.st-role-capsule.is-locked { cursor: default; background: color-mix(in srgb, var(--cefr-c2) 16%, var(--card)); border-color: var(--cefr-c2); color: var(--cefr-c2); }
.st-perm-grid { display: flex; flex-wrap: wrap; gap: 0.32rem; }
.st-perm-chip { display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.2rem 0.56rem; border-radius: 0.4rem; border: 1px solid var(--rule); font: 550 0.74rem/1.2 var(--font-sans); transition: opacity 0.14s ease, border-color 0.14s ease, background 0.14s ease, color 0.14s ease; }
.st-perm-chip svg { width: 0.74rem; height: 0.74rem; flex-shrink: 0; }
.st-perm-chip.is-disabled { background: transparent; color: var(--muted); opacity: 0.45; }
.st-perm-chip.is-enabled { background: color-mix(in srgb, var(--good) 12%, var(--card)); border-color: color-mix(in srgb, var(--good) 45%, var(--rule)); color: var(--good); opacity: 1; }
.st-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.65rem; padding-top: 0.35rem; border-top: 1px solid var(--rule); }
.st-pagination-info { color: var(--muted); font: 600 0.82rem/1.2 var(--font-mono); }
.st-code { display: block; padding: 0.6rem 0.8rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); font: 700 0.86rem/1.3 var(--font-mono); overflow-wrap: anywhere; user-select: all; direction: ltr; }
.st-status { margin: 0; font-size: 0.86rem; color: var(--muted); }
.st-status:empty { display: none; }
.st-status.is-ok { color: var(--good); font-weight: 600; }
.st-status.is-error { color: var(--bad); font-weight: 600; }
.review-level-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
.review-level-card { display: grid; gap: 0.25rem; text-align: start; padding: 0.8rem 0.95rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); cursor: pointer; }
.review-level-card[aria-pressed="true"] { border-color: var(--accent); }
.wb-mode-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.55rem; }
.wb-mode-group { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.wb-session-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font: 600 0.8rem/1.2 var(--font-mono); color: var(--muted); }
.wb-progress { width: 100%; height: 0.45rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--rule); overflow: hidden; }
.wb-progress-fill { height: 100%; width: 0%; background: var(--good); transition: width 0.2s ease; }
.wb-row-top { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; }
.wb-dot { font: 700 0.78rem/1 var(--font-mono); flex-shrink: 0; }
.wb-dot.is-ok { color: var(--good); }
.wb-dot.is-bad { color: var(--bad); }
.wb-dot.is-none { color: var(--muted); }
.wb-nav-acts { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.wb-helper-grid { display: grid; gap: 0.45rem; }
.wb-source-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.45rem; }
.wb-layout { display: grid; grid-template-columns: minmax(17rem, 23rem) minmax(0, 1fr); gap: 1rem; align-items: start; }
.wb-list { max-height: 44rem; overflow-y: auto; padding-inline-end: 0.2rem; }
.st-row-btn { width: 100%; text-align: start; cursor: pointer; font: inherit; color: var(--ink); transition: border-color 0.12s ease, background 0.12s ease; }
.st-row-btn:hover { border-color: var(--accent); }
.st-row-btn[aria-pressed="true"] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, var(--surface)); }
.wb-inspector { border: 1px solid var(--rule); border-radius: 0.75rem; background: var(--surface); padding: 1.15rem 1.25rem; display: grid; gap: 0.95rem; min-width: 0; }
.wb-insp-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; border-bottom: 1px solid var(--rule); padding-bottom: 0.7rem; }
.wb-insp-title { display: grid; gap: 0.2rem; min-width: 0; }
.wb-insp-title h3 { margin: 0; font: 700 1.05rem/1.25 var(--font-mono); overflow-wrap: anywhere; }
.wb-badges { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
.wb-block { display: grid; gap: 0.35rem; padding: 0.75rem 0.9rem; border-radius: 0.55rem; border: 1px solid var(--rule); background: var(--card); }
.wb-block pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 400 0.86rem/1.5 var(--font-sans); color: var(--ink); max-height: 18rem; overflow-y: auto; }
.wb-opt-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.4rem; }
.wb-opt { padding: 0.45rem 0.65rem; border-radius: 0.45rem; border: 1px solid var(--rule); background: var(--surface); font-size: 0.88rem; display: grid; gap: 0.2rem; }
.wb-opt.is-correct { border-color: var(--good); background: color-mix(in srgb, var(--good) 10%, var(--surface)); }
.wb-warn { color: var(--accent); font: 600 0.78rem/1.3 var(--font-sans); }
.wb-src-list { margin: 0; padding-inline-start: 1.15rem; display: grid; gap: 0.35rem; font-size: 0.85rem; }
.wb-src-list a { color: var(--brand); overflow-wrap: anywhere; }
.wb-checklist { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 0.45rem; }
.wb-check { display: flex; align-items: center; gap: 0.45rem; font-size: 0.84rem; color: var(--ink); cursor: pointer; }
.wb-textarea, .wb-input { width: 100%; min-height: 2.3rem; padding: 0.5rem 0.7rem; font: 400 0.88rem/1.45 var(--font-sans); color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; }
.wb-textarea { min-height: 5.5rem; resize: vertical; }
.wb-details { border: 1px solid var(--rule); border-radius: 0.5rem; padding: 0.45rem 0.7rem; background: var(--card); }
.wb-details summary { cursor: pointer; font: 600 0.82rem/1.3 var(--font-sans); color: var(--muted); }
.wb-details pre { margin: 0.55rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 400 0.78rem/1.45 var(--font-mono); color: var(--ink); max-height: 16rem; overflow-y: auto; }
@media (max-width: 56rem) {
  .wb-layout { grid-template-columns: minmax(0, 1fr); }
  .wb-list { max-height: 20rem; }
}
@media (max-width: 44rem) {
  .dash-hub-grid { grid-template-columns: minmax(0, 1fr); }
  .dash-hub-grid .dash-hub-card:last-child:nth-child(odd) { max-width: none; }
  .review-level-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`

const LEGACY_STAFF_REDIRECT = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <title>Poliglotta · Dashboard</title>
  <meta http-equiv="refresh" content="0;url=../dashboard/index.html">
  <script>location.replace('../dashboard/index.html' + location.search + location.hash)</script>
</head>
<body>
  <p><a href="../dashboard/index.html">Apri la Dashboard →</a></p>
</body>
</html>
`

export async function exportStaffPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'dashboard')
  const legacyDir = join(baseDir, 'dist', 'staff')
  await mkdir(outDir, { recursive: true })
  await mkdir(legacyDir, { recursive: true })
  const bundled = await build({
    entryPoints: [join(baseDir, 'scripts/ui/staff-page-client.js')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
  })
  const accountJs = await readFile(join(baseDir, 'scripts/ui/account.js'), 'utf8')
  const pageAsset = await emitHashedAsset(baseDir, 'staff-page', bundled.outputFiles[0].text, 'js')
  const accountAsset = await emitMinifiedJsAsset(baseDir, 'account', accountJs)
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Dashboard',
    description: 'Pannello di revisione editoriale, moderazione proposte e gestione ruoli di Poliglotta.',
    canonicalPath: '/dashboard/',
    noindex: true,
    crumbs: [{ label: 'Dashboard' }],
    headerRightHtml: '<div class="dash-header-end" id="dash-header-end"><a class="dash-header-btn is-home" id="dash-home-link" href="../index.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg><span>Home page</span></a></div>',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="staff-page-root" data-localized-page><h1 class="sr-only">Dashboard</h1></div>',
    externalScripts: [`../assets/${pageAsset}`, `../assets/${accountAsset}`],
  })
  await writeFile(join(outDir, 'index.html'), html)
  await writeFile(join(legacyDir, 'index.html'), LEGACY_STAFF_REDIRECT)
}
