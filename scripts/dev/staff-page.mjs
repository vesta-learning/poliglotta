// Generates the unified role-gated Staff & Admin Area (dist/staff/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.st-hero { padding-block: 1.2rem 0.65rem; margin-bottom: 1rem; display: grid; gap: 0.65rem; }
.st-hero h1 { font: normal clamp(2rem, 4.4vw, 3rem)/1.08 var(--font-serif); letter-spacing: -0.03em; margin: 0; }
.st-security-banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.85rem; padding: 0.9rem 1.15rem; margin-bottom: 1rem; border-radius: 0.75rem; border: 1px solid var(--rule); background: var(--surface); }
.st-security-banner.is-good { border-color: color-mix(in srgb, var(--good) 50%, var(--rule)); background: color-mix(in srgb, var(--good) 10%, var(--surface)); }
.st-security-banner.is-warn { border-color: color-mix(in srgb, var(--accent) 55%, var(--rule)); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
.st-banner-copy { display: grid; gap: 0.2rem; min-width: 0; flex: 1 1 18rem; }
.st-banner-copy small { color: var(--muted); font-size: 0.85rem; }
.st-tabs { display: flex; flex-wrap: wrap; gap: 0.45rem; margin-bottom: 1rem; border-bottom: 1px solid var(--rule); padding-bottom: 0.6rem; }
.st-tab { min-height: 2.3rem; padding: 0.4rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem var(--font-sans); cursor: pointer; }
.st-tab.is-active { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.st-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.85rem; margin-bottom: 2rem; }
.st-notice-card { max-width: 36rem; }
.st-card h2 { font: normal 1.35rem/1.2 var(--font-serif); margin: 0; }
.st-card h3 { font: 650 1rem/1.25 var(--font-sans); margin: 0.5rem 0 0; }
.st-card p { margin: 0; color: var(--muted); font-size: 0.94rem; line-height: 1.5; }
.st-muted { color: var(--muted); font-size: 0.84rem; }
.st-inline { display: flex; flex-wrap: wrap; gap: 0.65rem; align-items: flex-end; }
.st-inline label { display: grid; gap: 0.25rem; font-size: 0.82rem; font-weight: 600; color: var(--muted); }
.st-inline input { min-height: 2.4rem; padding: 0.4rem 0.7rem; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; flex: 1 1 14rem; }
.st-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; }
.st-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 2.35rem; padding: 0.4rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem/1.2 var(--font-sans); text-decoration: none; cursor: pointer; }
.st-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.st-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.st-btn.is-primary:hover:not(:disabled) { color: var(--paper); filter: brightness(1.08); }
.st-btn.is-danger { background: var(--bad); border-color: var(--bad); color: #fff; }
.st-pill { display: inline-flex; align-items: center; padding: 0.22rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); font: 650 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.st-pill.is-accent { border-color: var(--accent); color: var(--accent); }
.st-list { display: grid; gap: 0.65rem; }
.st-row { padding: 0.8rem 0.95rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: var(--surface); display: grid; gap: 0.4rem; }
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
@media (max-width: 50rem) {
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
    title: 'Poliglotta · Area Staff',
    crumb: 'Staff',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="staff-page-root" data-localized-page></div>',
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
