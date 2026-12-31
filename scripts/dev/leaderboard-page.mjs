// Generates the dedicated Public Leaderboards page (dist/leaderboard/index.html) with Top-3 Podium.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'
import { emitHashedAsset, emitMinifiedJsAsset } from '../ui/assets.mjs'

const PAGE_CSS = `
.lb-wrap { max-width: 56rem; margin: 0 auto; padding: 1.5rem 0 3rem; display: grid; gap: 1.5rem; }
.lb-hero { text-align: center; display: grid; gap: 0.55rem; justify-items: center; }
.lb-hero h1 { font: normal clamp(2rem, 4.4vw, 2.9rem)/1.08 var(--font-serif); margin: 0; letter-spacing: -0.025em; }
.lb-hero p { margin: 0; color: var(--muted); max-width: 38rem; }
.lb-filters { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.45rem; margin-top: 0.35rem; }
.lb-filter-btn { min-height: 2.3rem; padding: 0.35rem 0.9rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem/1.2 var(--font-sans); cursor: pointer; }
.lb-filter-btn.is-active { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.lb-status { margin: 0; text-align: center; color: var(--muted); font-size: 0.92rem; }
.lb-status:empty { display: none; }
.lb-podium { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: end; gap: 1rem; margin-top: 0.5rem; }
.lb-podium-card { position: relative; background: var(--card); border: 1px solid var(--rule); border-radius: 0.9rem; padding: 1.35rem 1rem 1.2rem; display: grid; justify-items: center; gap: 0.5rem; text-align: center; }
.lb-podium-card.is-rank-1 { border-color: #eab308; border-top-width: 4px; padding-block: 1.9rem 1.4rem; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.14); }
.lb-podium-card.is-rank-2 { border-color: #94a3b8; border-top-width: 3px; }
.lb-podium-card.is-rank-3 { border-color: #b45309; border-top-width: 3px; }
.lb-crown-svg { width: 1.6rem; height: 1.6rem; color: #eab308; margin-bottom: -0.25rem; }
.lb-rank-pill { padding: 0.18rem 0.55rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--rule); font: 700 0.74rem/1.1 var(--font-mono); color: var(--ink); }
.lb-name { font: 650 1rem/1.2 var(--font-mono); color: var(--ink); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lb-metric { font: 600 0.84rem/1.2 var(--font-sans); color: var(--muted); }
.lb-flags { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem; }
.lb-flag-dot { display: inline-flex; align-items: center; justify-content: center; width: 1.45rem; height: 1.45rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); font-size: 0.82rem; line-height: 1; }
.lb-list { display: grid; gap: 0.55rem; }
.lb-row { display: flex; align-items: center; gap: 0.85rem; padding: 0.7rem 1rem; border-radius: 0.7rem; border: 1px solid var(--rule); background: var(--card); }
.lb-row-rank { min-width: 2.2rem; font: 700 0.88rem/1 var(--font-mono); color: var(--muted); }
.lb-row-meta { display: grid; gap: 0.25rem; flex: 1; min-width: 0; }
.lb-row-meta .lb-flags { justify-content: flex-start; }
.lb-row-score { font: 650 0.88rem/1.2 var(--font-mono); color: var(--ink); white-space: nowrap; }
.lb-empty { text-align: center; justify-items: center; display: grid; gap: 0.85rem; padding: 2rem 1.25rem; }
.lb-empty p { margin: 0; color: var(--muted); }
@media (max-width: 42rem) {
  .lb-podium { grid-template-columns: minmax(0, 1fr); }
  .lb-podium-card.is-rank-1 { order: -1; }
}
`

export async function exportLeaderboardPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'leaderboard')
  await mkdir(outDir, { recursive: true })
  const bundled = await build({
    entryPoints: [join(baseDir, 'scripts/ui/leaderboard-page-client.js')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
  })
  const accountJs = await readFile(join(baseDir, 'scripts/ui/account.js'), 'utf8')
  const pageAsset = await emitHashedAsset(baseDir, 'leaderboard-page', bundled.outputFiles[0].text, 'js')
  const accountAsset = await emitMinifiedJsAsset(baseDir, 'account', accountJs)
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Classifiche',
    description: 'Classifiche pubbliche opzionali della community Poliglotta per studio, contributi e revisioni linguistiche.',
    canonicalPath: '/leaderboard/',
    crumb: 'Classifiche',
    headerRightHtml: '<div class="dash-header-end" id="dash-header-end"></div>',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="leaderboard-root" class="lb-wrap" data-localized-page><h1 class="sr-only">Classifiche</h1></div>',
    externalScripts: [`../assets/${pageAsset}`, `../assets/${accountAsset}`],
  })
  await writeFile(join(outDir, 'index.html'), html)
}
