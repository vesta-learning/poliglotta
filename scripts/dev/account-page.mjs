// Generates the redesigned Private Area page (dist/account/index.html)
// with a real-time, shift-free Public Profile Preview card + Draft capsule,
// 16x16 pixel-art avatar uploader, language select pickers, hidden email eye toggle,
// and calm 4-tab layout.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { renderStaticPage } from '../ui/page-shell.mjs'
import { emitHashedAsset, emitMinifiedJsAsset } from '../ui/assets.mjs'

const PAGE_CSS = `
.ac-auth-shell { max-width: 30rem; margin: 1.5rem auto 2.5rem; display: grid; gap: 1rem; }
.ac-auth-hero { text-align: center; display: grid; gap: 0.45rem; }
.ac-auth-hero h1 { font: normal clamp(2rem, 4.4vw, 2.75rem)/1.08 var(--font-serif); letter-spacing: -0.03em; margin: 0; }
.ac-auth-hero p { margin: 0; color: var(--muted); font-size: 0.95rem; }
.ac-auth-card { width: 100%; }
.ac-recovery-card { max-width: 36rem; margin: 1.5rem auto 2.5rem; border-color: var(--accent); }
.ac-notice-card { max-width: 34rem; margin: 2rem auto; text-align: center; justify-items: center; }

.ac-shell { display: grid; gap: 1.25rem; max-width: 60rem; margin: 0.4rem auto 2.5rem; }
.ac-preview-card { position: relative; background: var(--card); border: 1px solid var(--rule); border-top: 3px solid var(--accent); border-radius: 0.9rem; padding: 1.15rem 1.45rem 1.35rem; display: grid; gap: 0.72rem; transition: border-color 0.16s ease, box-shadow 0.16s ease; }
.ac-preview-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.55rem; min-height: 2.38rem; }
.ac-preview-top-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.45rem; margin-inline-start: auto; }
.ac-lang-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
.ac-lang-group-label { font: 650 0.76rem/1.2 var(--font-sans); color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; margin-inline-end: 0.1rem; }
.ac-flag-dot { display: inline-flex; align-items: center; justify-content: center; width: 1.72rem; height: 1.72rem; border-radius: 999px; border: 1.5px solid var(--rule); background: var(--surface); font-size: 0.98rem; line-height: 1; }
.ac-flag-dot.is-studying { border-color: rgba(173, 55, 30, 0.5); border-color: color-mix(in srgb, var(--accent) 50%, var(--rule)); }
.ac-form label.ac-check-styled,
.ac-check-styled { display: inline-flex; flex-direction: row; align-items: center; gap: 0.55rem; margin-inline-start: auto; padding: 0.42rem 0.85rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--card); font: 600 0.84rem/1.2 var(--font-sans); color: var(--ink); white-space: nowrap; cursor: pointer; transition: border-color 0.14s, background 0.14s; }
.ac-check-styled:hover { border-color: var(--accent); }
.ac-check-styled input { width: 1.05rem; height: 1.05rem; min-height: 1.05rem; margin: 0; accent-color: var(--accent); cursor: pointer; }
.ac-preview-card.is-draft { border-color: color-mix(in srgb, var(--accent) 60%, var(--rule)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 12%, transparent); }
.ac-preview-head { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1rem; }
.ac-preview-avatar-slot { flex-shrink: 0; }
.avatar-ring { overflow: hidden; }
.avatar-px-svg { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
.ac-preview-meta { display: grid; gap: 0.35rem; min-width: 0; flex: 1 1 14rem; }
.ac-preview-name-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.ac-preview-meta h1 { font: normal clamp(1.55rem, 3vw, 2.05rem)/1.12 var(--font-serif); margin: 0; letter-spacing: -0.02em; }
.ac-email-row { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 1.45rem; color: var(--muted); font: 500 0.82rem/1.2 var(--font-mono); }
.ac-eye-btn { display: inline-flex; align-items: center; justify-content: center; width: 1.65rem; height: 1.65rem; min-height: 0; padding: 0; border: 1px solid var(--rule); border-radius: 0.4rem; background: var(--surface); color: var(--muted); cursor: pointer; }
.ac-eye-btn:hover { color: var(--ink); border-color: var(--accent); }
.ac-eye-btn svg { width: 0.88rem; height: 0.88rem; }
.ac-token-row .ac-eye-btn { width: 2.38rem; height: 2.38rem; min-height: 2.38rem; border-radius: 0.5rem; }
.ac-token-row .ac-eye-btn svg { width: 1rem; height: 1rem; }
.ac-preview-state { margin-inline-start: auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.45rem; min-width: 10.5rem; }
.ac-draft-pill { display: inline-flex; align-items: center; gap: 0.32rem; padding: 0.25rem 0.68rem; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--accent) 65%, var(--rule)); background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: var(--accent); font: 700 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.05em; }
.ac-draft-pill svg { width: 0.82rem; height: 0.82rem; }
.ac-saved-pill { display: inline-flex; align-items: center; gap: 0.32rem; padding: 0.25rem 0.68rem; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--good) 55%, var(--rule)); background: color-mix(in srgb, var(--good) 12%, var(--surface)); color: var(--good); font: 700 0.72rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.05em; }
.ac-saved-pill svg { width: 0.82rem; height: 0.82rem; }
.ac-preview-bio { margin: 0; color: var(--ink); font-size: 0.94rem; line-height: 1.5; min-height: 1.5rem; max-width: 68ch; }
.ac-preview-bio.is-empty { color: var(--muted); font-style: italic; }
.ac-preview-links { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; min-height: 1.95rem; }
.ac-link-chip { display: inline-flex; align-items: center; gap: 0.38rem; padding: 0.28rem 0.68rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 550 0.8rem/1.2 var(--font-sans); text-decoration: none; max-width: 100%; overflow-wrap: anywhere; }
.ac-link-chip:hover { border-color: var(--accent); color: var(--accent); text-decoration: none; }
.ac-link-chip svg { width: 0.9rem; height: 0.9rem; opacity: 0.85; flex-shrink: 0; }
.ac-lang-chip { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.24rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--paper); color: var(--muted); font: 600 0.74rem/1.2 var(--font-mono); text-transform: uppercase; }
.ac-lang-chip.is-studying { border-color: color-mix(in srgb, var(--accent) 45%, var(--rule)); color: var(--ink); }
.ac-preview-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; min-height: 2.5rem; padding-top: 0.65rem; border-top: 1px solid var(--rule); }
.ac-preview-hint { display: inline-flex; align-items: center; gap: 0.38rem; color: var(--muted); font-size: 0.8rem; }
.ac-preview-hint svg { width: 0.9rem; height: 0.9rem; }
.ac-preview-left { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.65rem; }
.is-invisible { visibility: hidden; opacity: 0; pointer-events: none; }

.ac-section-nav { display: flex; flex-wrap: wrap; gap: 0.35rem; padding: 0.3rem; border-radius: 0.7rem; background: var(--surface); border: 1px solid var(--rule); width: fit-content; max-width: 100%; margin-inline: auto; }
.ac-nav-btn { display: inline-flex; align-items: center; gap: 0.42rem; min-height: 2.35rem; padding: 0.4rem 0.9rem; border: 1px solid transparent; border-radius: 0.48rem; background: transparent; color: var(--muted); font: 600 0.86rem/1.2 var(--font-sans); cursor: pointer; transition: background 0.14s, color 0.14s, border-color 0.14s; }
.ac-nav-btn svg { width: 0.96rem; height: 0.96rem; flex-shrink: 0; opacity: 0.85; }
.ac-nav-btn:hover:not(.is-active) { color: var(--ink); background: color-mix(in srgb, var(--card) 60%, transparent); }
.ac-nav-btn.is-active { background: var(--card); color: var(--ink); border-color: var(--rule); box-shadow: 0 1px 3px color-mix(in srgb, #000 10%, transparent); }
.ac-nav-btn.is-danger { color: var(--bad); }
.ac-nav-btn.is-danger svg { opacity: 1; }
.ac-nav-btn.is-danger:hover:not(.is-active) { color: var(--bad); background: color-mix(in srgb, var(--bad) 10%, transparent); }
.ac-nav-btn.is-danger.is-active { color: var(--bad); background: color-mix(in srgb, var(--bad) 10%, var(--card)); border-color: color-mix(in srgb, var(--bad) 45%, var(--rule)); }

.ac-panel { display: grid; gap: 1rem; }
.ac-sec-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.ac-sec-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem; min-height: 7.5rem; padding: 1.4rem 1.25rem; text-align: center; background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; color: var(--ink); cursor: pointer; font: inherit; transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease; }
.ac-sec-tile:hover { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 6%, var(--surface)); transform: translateY(-1px); }
.ac-sec-tile > svg { width: 1.65rem; height: 1.65rem; color: var(--ink); flex-shrink: 0; }
.ac-sec-tile .ac-pill svg { width: 0.85rem; height: 0.85rem; color: currentColor; flex-shrink: 0; }
.ac-sec-tile strong { font: normal 1.25rem/1.2 var(--font-serif); color: var(--ink); }
.ac-sec-detail { width: 100%; max-width: 34rem; margin-inline: auto; display: grid; gap: 0.85rem; }
.ac-back-btn { justify-self: start; }
.ac-card { min-width: 0; overflow-wrap: anywhere; background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.3rem 1.4rem; display: flex; flex-direction: column; gap: 0.75rem; }
.ac-card-head { display: flex; align-items: center; gap: 0.55rem; }
.ac-card-head svg { width: 1.15rem; height: 1.15rem; color: var(--ink); flex-shrink: 0; }
.ac-card-head h2 { font: normal 1.25rem/1.2 var(--font-serif); margin: 0; }
.ac-card h2 { font: normal 1.28rem/1.2 var(--font-serif); margin: 0; }
.ac-card p { margin: 0; color: var(--muted); font-size: 0.9rem; line-height: 1.45; }
.ac-danger-card { border-color: color-mix(in srgb, var(--bad) 50%, var(--rule)); }
.ac-danger-card .ac-card-head svg { color: var(--bad); }
.ac-muted { color: var(--muted); font-size: 0.82rem; }
.ac-callout { display: flex; align-items: center; gap: 0.55rem; padding: 0.65rem 0.9rem; border-radius: 0.55rem; background: color-mix(in srgb, var(--accent) 10%, var(--surface)); border-inline-start: 3px solid var(--accent); color: var(--ink) !important; font-size: 0.87rem !important; margin: 0; }
.ac-callout svg { width: 1rem; height: 1rem; color: var(--accent); flex-shrink: 0; }
.ac-badges { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
.ac-pill { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.2rem 0.58rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 650 0.71rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; }
.ac-pill svg { width: 0.8rem; height: 0.8rem; flex-shrink: 0; }
.ac-pill.is-good { border-color: color-mix(in srgb, var(--good) 50%, var(--rule)); color: var(--good); background: color-mix(in srgb, var(--good) 12%, var(--surface)); }
.ac-pill.is-warn { border-color: color-mix(in srgb, var(--accent) 45%, var(--rule)); color: var(--accent); }
.ac-tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.3rem; padding: 0.25rem; background: var(--surface); border: 1px solid var(--rule); border-radius: 0.55rem; }
.ac-tab { min-height: 2.3rem; border: 0; border-radius: 0.4rem; background: transparent; color: var(--muted); font: 600 0.88rem var(--font-sans); cursor: pointer; }
.ac-tab.is-active { background: var(--panel); color: var(--ink); box-shadow: 0 1px 3px #0002; }
.ac-form { display: grid; gap: 0.7rem; }
.ac-form-2col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.8rem 1rem; }
.ac-span-2 { grid-column: 1 / -1; }
.ac-form label { display: grid; gap: 0.28rem; font-size: 0.84rem; font-weight: 550; color: var(--ink); }
.ac-label-row { display: inline-flex; align-items: center; gap: 0.35rem; }
.ac-label-row svg { width: 0.92rem; height: 0.92rem; color: var(--muted); flex-shrink: 0; }
.ac-form [hidden], .ac-qr-host[hidden], .ac-draft-pill[hidden], .ac-saved-pill[hidden], .ac-btn[hidden] { display: none !important; }
.ac-form label.ac-check { display: flex; align-items: center; gap: 0.55rem; font-weight: 550; cursor: pointer; }
.ac-form label.ac-check input { width: 1.05rem; height: 1.05rem; min-height: 1.05rem; margin: 0; accent-color: var(--brand); }
.ac-form input:not([type=checkbox]):not([type=file]), .ac-form textarea, .ac-inline-form input { width: 100%; min-height: 2.5rem; padding: 0.45rem 0.7rem; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: 0.45rem; }
.ac-avatar-editor { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; padding: 0.65rem 0.85rem; border-radius: 0.65rem; border: 1px solid var(--rule); background: var(--surface); }
.ac-avatar-editor-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.ac-lang-picker { display: grid; gap: 0.45rem; }
.ac-lang-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; min-height: 1.8rem; }
.ac-chip-remove { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.5rem 0.22rem 0.6rem; border-radius: 999px; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.78rem/1.2 var(--font-sans); }
.ac-chip-remove button { display: inline-flex; align-items: center; justify-content: center; width: 1.15rem; height: 1.15rem; min-height: 0; padding: 0; border: 0; border-radius: 999px; background: transparent; color: var(--muted); font-size: 0.95rem; line-height: 1; cursor: pointer; }
.ac-chip-remove button:hover { color: var(--bad); background: color-mix(in srgb, var(--bad) 12%, transparent); }
.ac-inline-form { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
.ac-inline-form input { flex: 1 1 14rem; }
.ac-actions { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; }
.ac-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; min-height: 2.38rem; padding: 0.42rem 0.92rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); font: 600 0.86rem/1.2 var(--font-sans); text-decoration: none; cursor: pointer; }
.ac-btn svg { width: 0.95rem; height: 0.95rem; flex-shrink: 0; }
.ac-btn:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); text-decoration: none; }
.ac-btn.is-primary { background: var(--brand); border-color: var(--brand); color: var(--paper); }
.ac-btn.is-primary svg { color: var(--paper); }
.ac-btn.is-primary:hover:not(:disabled) { color: var(--paper); filter: brightness(1.08); }
.ac-btn[aria-disabled="true"] { opacity: 0.52; cursor: not-allowed; }
.ac-field-head { display: inline-flex; align-items: center; gap: 0.4rem; }
.ac-field-head svg { width: 0.92rem; height: 0.92rem; color: var(--muted); flex-shrink: 0; }
.ac-data-chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: 0.65rem; }
.ac-data-chip { display: grid; gap: 0.2rem; padding: 0.7rem 0.9rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: var(--surface); }
.ac-data-chip strong { font: 700 1.35rem/1.1 var(--font-serif); color: var(--ink); font-variant-numeric: tabular-nums; }
.ac-data-chip span { font: 600 0.74rem/1.2 var(--font-sans); color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
@keyframes ac-flash-yellow {
  0%, 100% { border-color: var(--rule); box-shadow: none; }
  20%, 55%, 85% { border-color: #facc15; box-shadow: 0 0 0 4px rgba(250, 204, 21, 0.55); background: color-mix(in srgb, #facc15 16%, var(--card)); }
}
.is-flash-yellow { animation: ac-flash-yellow 1.8s ease; }
.ac-btn.is-danger { background: var(--bad); border-color: var(--bad); color: var(--paper); }
.ac-btn.is-danger svg { color: var(--paper); }
.ac-btn.is-danger:hover:not(:disabled) { background: var(--bad); border-color: var(--bad); color: var(--paper); filter: brightness(1.08); }
.ac-btn.is-danger-outline { border-color: color-mix(in srgb, var(--bad) 55%, var(--rule)); background: color-mix(in srgb, var(--bad) 8%, var(--surface)); color: var(--bad); }
.ac-btn.is-danger-outline:hover:not(:disabled) { background: var(--bad); border-color: var(--bad); color: var(--paper); }
.ac-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.ac-copy-row { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; }
.ac-code-box { flex: 1 1 14rem; padding: 0.55rem 0.75rem; border-radius: 0.45rem; border: 1px solid var(--rule); background: var(--surface); font: 700 0.88rem/1.3 var(--font-mono); overflow-wrap: anywhere; user-select: all; }
.ac-qr-host { display: grid; gap: 0.65rem; }
.ac-qr-wrap { display: inline-flex; padding: 0.6rem; border-radius: 0.6rem; border: 1px solid var(--rule); background: #fff; width: fit-content; }
.ac-qr-svg { display: block; }
.ac-manual-meta { color: var(--muted); font: 500 0.78rem/1.45 var(--font-mono); }
.ac-link-btn { justify-self: start; padding: 0; border: 0; background: none; color: var(--accent); font: 550 0.85rem/1.3 var(--font-sans); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.ac-link-btn:hover { filter: brightness(1.08); }
.ac-recover-head { font: normal 1.12rem/1.25 var(--font-serif); margin: 0.1rem 0 0.15rem; color: var(--ink); }
.ac-zt-box { border-top: 1px solid var(--rule); padding-top: 0.85rem; margin-top: 0.25rem; display: grid; gap: 0.55rem; }
.ac-status { margin: 0; font-size: 0.85rem; color: var(--muted); }
.ac-status:empty { display: none; }
.ac-status.is-ok { color: var(--good); font-weight: 600; }
.ac-status.is-error { color: var(--bad); font-weight: 600; }
.ac-token-list { display: grid; gap: 0.45rem; }
.ac-token-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.55rem 0.75rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); }
.ac-token-info { display: grid; gap: 0.15rem; min-width: 0; flex: 1 1 12rem; }
.ac-token-val { font: 600 0.78rem/1.3 var(--font-mono); color: var(--ink); overflow-wrap: anywhere; }
@media (max-width: 52rem) {
  .ac-sec-grid, .ac-form-2col { grid-template-columns: minmax(0, 1fr); }
  .ac-preview-state { margin-inline-start: 0; min-width: 0; justify-content: flex-start; }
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
  const accountJs = await readFile(join(baseDir, 'scripts/ui/account.js'), 'utf8')
  const pageAsset = await emitHashedAsset(baseDir, 'account-page', bundled.outputFiles[0].text, 'js')
  const accountAsset = await emitMinifiedJsAsset(baseDir, 'account', accountJs)
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Area privata',
    description: 'Gestisci il tuo profilo Poliglotta, la sincronizzazione opzionale, la sicurezza 2FA e i token personali.',
    canonicalPath: '/account/',
    noindex: true,
    crumb: 'Area privata',
    headerRightHtml: '<div class="dash-header-end" id="dash-header-end"><a class="dash-header-btn is-home" id="dash-home-link" href="../index.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg><span>Home page</span></a></div>',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: '<div id="account-page-root" data-localized-page><h1 class="sr-only">Area privata</h1></div>',
    externalScripts: [`../assets/${pageAsset}`, `../assets/${accountAsset}`],
  })
  await writeFile(join(outDir, 'index.html'), html)
}
