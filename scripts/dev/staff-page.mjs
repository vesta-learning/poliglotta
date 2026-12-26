// Generates the unified role-gated Dashboard Hub (dist/staff/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'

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
.st-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.85rem; margin-bottom: 2rem; }
.st-notice-card { max-width: 34rem; margin: 2rem auto; text-align: center; justify-items: center; }
.st-card h2 { font: normal 1.35rem/1.2 var(--font-serif); margin: 0; }
.st-card h3 { font: 650 1rem/1.25 var(--font-sans); margin: 0.5rem 0 0; }
.st-card p { margin: 0; color: var(--muted); font-size: 0.94rem; line-height: 1.5; }
.st-muted { color: var(--muted); font-size: 0.84rem; }
.st-inline { display: flex; flex-wrap: wrap; gap: 0.65rem; align-items: flex-end; }
.st-inline label { display: grid; gap: 0.25rem; font-size: 0.82rem; font-weight: 600; color: var(--muted); }
.st-inline input { min-height: 2.4rem; padding: 0.4rem 0.7rem; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; flex: 1 1 14rem; }
.st-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; justify-content: center; }
.st-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 2.35rem; padding: 0.4rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem/1.2 var(--font-sans); text-decoration: none; cursor: pointer; }
.st-btn svg { width: 0.95rem; height: 0.95rem; flex-shrink: 0; }
.st-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); text-decoration: none; }
.st-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.st-btn.is-primary:hover:not(:disabled) { color: var(--paper); filter: brightness(1.08); }
.st-btn.is-danger { background: var(--bad); border-color: var(--bad); color: #fff; }
.st-pill { display: inline-flex; align-items: center; padding: 0.22rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); font: 650 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.st-pill.is-accent { border-color: var(--accent); color: var(--accent); }
.st-list { display: grid; gap: 0.65rem; }
.st-row { padding: 0.8rem 0.95rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: var(--surface); display: grid; gap: 0.4rem; }
.st-row .st-actions { justify-content: flex-start; }
.st-role-select { display: flex; flex-wrap: wrap; gap: 0.35rem; border: 0; padding: 0; margin: 0; min-inline-size: 0; }
.st-role-select legend { color: var(--muted); font-size: 0.78rem; margin-bottom: 0.25rem; }
.st-role-chip { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.24rem 0.55rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--card); font-size: 0.8rem; cursor: pointer; }
.st-code { display: block; padding: 0.6rem 0.8rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); font: 700 0.86rem/1.3 var(--font-mono); overflow-wrap: anywhere; user-select: all; direction: ltr; }
.st-status { margin: 0; font-size: 0.86rem; color: var(--muted); }
.st-status:empty { display: none; }
.st-status.is-ok { color: var(--good); font-weight: 600; }
.st-status.is-error { color: var(--bad); font-weight: 600; }
.review-level-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
.review-level-card { display: grid; gap: 0.25rem; text-align: start; padding: 0.8rem 0.95rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); cursor: pointer; }
.review-level-card[aria-pressed="true"] { border-color: var(--accent); }
@media (max-width: 44rem) {
  .dash-hub-grid { grid-template-columns: minmax(0, 1fr); }
  .dash-hub-grid .dash-hub-card:last-child:nth-child(odd) { max-width: none; }
  .review-level-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`

export async function exportStaffPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'staff')
  await mkdir(outDir, { recursive: true })
  const bundled = await build({
    entryPoints: [join(baseDir, 'scripts/ui/staff-page-client.js')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
  })
  const extraScript = bundled.outputFiles[0].text.replaceAll('</script', '<\\/script')
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Dashboard',
    crumbs: [{ label: 'Dashboard' }],
    headerRightHtml: '<div class="dash-header-end" id="dash-header-end"></div>',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="staff-page-root" data-localized-page></div>',
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
