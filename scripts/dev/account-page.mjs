// Generates the dedicated Private User Area page (dist/account/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.ac-hero { padding-block: 1.2rem 0.65rem; margin-bottom: 1.15rem; }
.ac-hero h1 { font: normal clamp(2rem, 4.4vw, 3rem)/1.08 var(--font-serif); letter-spacing: -0.03em; margin: 0 0 0.45rem; }
.ac-hero p { margin: 0; color: var(--muted); font-size: 0.98rem; max-width: 72ch; }
.ac-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.15rem; margin-bottom: 2rem; }
.ac-card { min-width: 0; overflow-wrap: anywhere; background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.45rem; display: flex; flex-direction: column; gap: 0.75rem; }
.ac-card-wide { grid-column: 1 / -1; }
.ac-auth-shell { min-height: calc(100dvh - 13rem); display: flex; flex-direction: column; align-items: center; justify-content: center; padding-block: 1.5rem 2.5rem; }
.ac-auth-shell .ac-hero { text-align: center; margin-bottom: 1.25rem; padding-block: 0; }
.ac-auth-shell .ac-hero p { margin-inline: auto; max-width: 44ch; }
.ac-auth-shell .ac-auth-card { width: 100%; max-width: 28rem; margin-inline: auto; }
.ac-auth-card { max-width: 30rem; }
.ac-recovery-card { max-width: 36rem; border-color: var(--accent); }
.ac-danger-card { border-color: color-mix(in srgb, var(--bad) 50%, var(--rule)); }
.ac-card h2 { font: normal 1.32rem/1.2 var(--font-serif); margin: 0; }
.ac-card p { margin: 0; color: var(--muted); font-size: 0.93rem; line-height: 1.5; }
.ac-muted { color: var(--muted); font-size: 0.84rem; }
.ac-callout { padding: 0.65rem 0.85rem; border-radius: 0.5rem; background: color-mix(in srgb, var(--accent) 10%, var(--surface)); border-inline-start: 3px solid var(--accent); color: var(--ink) !important; font-size: 0.88rem !important; }
.ac-identity-row { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
.ac-identity-meta { display: grid; gap: 0.35rem; min-width: 0; flex: 1; }
.ac-identity-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; margin-inline-start: auto; }
.ac-badges { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ac-pill { display: inline-flex; align-items: center; padding: 0.22rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 650 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.ac-pill.is-good { border-color: color-mix(in srgb, var(--good) 50%, var(--rule)); color: var(--good); background: color-mix(in srgb, var(--good) 12%, var(--surface)); }
.ac-pill.is-warn { border-color: color-mix(in srgb, var(--accent) 45%, var(--rule)); color: var(--accent); }
.ac-tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.3rem; padding: 0.25rem; background: var(--surface); border: 1px solid var(--rule); border-radius: 0.55rem; }
.ac-tab { min-height: 2.3rem; border: 0; border-radius: 0.4rem; background: transparent; color: var(--muted); font: 600 0.88rem var(--font-sans); cursor: pointer; }
.ac-tab.is-active { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px #0002; }
.ac-form { display: grid; gap: 0.65rem; }
.ac-form label { display: grid; gap: 0.25rem; font-size: 0.85rem; font-weight: 550; color: var(--ink); }
.ac-form [hidden], .ac-qr-host[hidden] { display: none !important; }
.ac-form label.ac-check { display: flex; align-items: center; gap: 0.5rem; font-weight: 500; cursor: pointer; }
.ac-form label.ac-check input { width: 1.05rem; height: 1.05rem; min-height: 1.05rem; margin: 0; accent-color: var(--brand); }
.ac-form input:not([type=checkbox]), .ac-form textarea, .ac-inline-form input { width: 100%; min-height: 2.5rem; padding: 0.45rem 0.7rem; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; }
.ac-inline-form { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
.ac-inline-form input { flex: 1 1 14rem; }
.ac-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.ac-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 2.4rem; padding: 0.45rem 0.95rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.88rem/1.2 var(--font-sans); text-decoration: none; cursor: pointer; }
.ac-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.ac-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.ac-btn.is-primary:hover:not(:disabled) { color: var(--paper); filter: brightness(1.08); }
.ac-btn.is-danger { background: var(--bad); border-color: var(--bad); color: #fff; }
.ac-btn.is-danger:hover:not(:disabled) { color: #fff; filter: brightness(1.06); }
.ac-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.ac-copy-row { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; }
.ac-code-box { flex: 1 1 14rem; padding: 0.55rem 0.75rem; border-radius: 0.45rem; border: 1px solid var(--rule); background: var(--surface); font: 700 0.9rem/1.3 var(--font-mono); overflow-wrap: anywhere; user-select: all; }
.ac-qr-host { display: grid; gap: 0.65rem; }
.ac-qr-wrap { display: inline-flex; padding: 0.6rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: #fff; width: fit-content; }
.ac-qr-svg { display: block; }
.ac-manual-meta { color: var(--muted); font: 500 0.78rem/1.45 var(--font-mono); }
.ac-top-callout { margin: 0 0 1.15rem; }
.ac-link-btn { justify-self: start; padding: 0; border: 0; background: none; color: var(--accent); font: 550 0.85rem/1.3 var(--font-sans); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.ac-link-btn:hover { filter: brightness(1.08); }
.ac-recover-head { font: normal 1.12rem/1.25 var(--font-serif); margin: 0.1rem 0 0.15rem; color: var(--ink); }
.ac-zt-box { border-top: 1px solid var(--rule); padding-top: 0.85rem; margin-top: 0.25rem; display: grid; gap: 0.55rem; }
.ac-status { margin: 0; font-size: 0.86rem; color: var(--muted); }
.ac-status:empty { display: none; }
.ac-status.is-ok { color: var(--good); font-weight: 600; }
.ac-status.is-error { color: var(--bad); font-weight: 600; }
.ac-details { border-top: 1px solid var(--rule); padding-top: 0.7rem; display: grid; gap: 0.6rem; }
.ac-details summary { cursor: pointer; font-weight: 600; color: var(--ink); font-size: 0.9rem; }
.ac-token-list { display: grid; gap: 0.45rem; }
.ac-token-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.45rem 0.65rem; border-radius: 0.45rem; border: 1px solid var(--rule); background: var(--surface); }
.ac-token-row small { margin-inline-end: auto; }
@media (max-width: 52rem) {
  .ac-grid { grid-template-columns: minmax(0, 1fr); }
  .ac-identity-actions { margin-inline-start: 0; }
}
`

export async function exportAccountPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'account')
  await mkdir(outDir, { recursive: true })
  const bundled = await build({
    entryPoints: [join(baseDir, 'scripts/ui/account-page-client.js')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
  })
  const extraScript = bundled.outputFiles[0].text.replaceAll('</script', '<\\/script')
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Area privata',
    crumb: 'Account',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="account-page-root" data-localized-page></div>',
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
