// Generates the public API & LLM/Codex Integration Guide (dist/api/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { API_I18N } from './i18n/api-i18n.mjs'
import { copyIcon } from '../ui/code-preview.mjs'
import { ICONS } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.api-hero {
  padding-block: 1.25rem 0.85rem;
  margin-bottom: 1.35rem;
}
.api-hero h1 {
  font: normal clamp(2rem, 4.4vw, 3.1rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0 0 0.5rem;
}
.api-hero p {
  margin: 0;
  color: var(--muted);
  font-size: 1rem;
  max-width: 72ch;
}
.api-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;
  margin-bottom: 2rem;
}
.api-card {
  min-width: 0;
  overflow-wrap: anywhere;
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.35rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.api-card-wide { grid-column: 1 / -1; }
.api-card h2 {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font: normal 1.35rem/1.2 var(--font-serif);
  margin: 0;
}
.api-card h2 svg {
  width: 1.2rem;
  height: 1.2rem;
  color: var(--ink);
  flex-shrink: 0;
}
.http-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 3.1rem;
  padding: 0.18rem 0.5rem;
  border-radius: 0.35rem;
  font: 700 0.72rem/1.1 var(--font-mono);
  letter-spacing: 0.04em;
  border: 1px solid transparent;
}
.http-get {
  color: #065f46;
  background: #d1fae5;
  border-color: #6ee7b7;
}
.http-post {
  color: #075985;
  background: #e0f2fe;
  border-color: #7dd3fc;
}
.http-put {
  color: #92400e;
  background: #fef3c7;
  border-color: #fcd34d;
}
.http-delete {
  color: #991b1b;
  background: #fee2e2;
  border-color: #fca5a5;
}
:root[data-theme='dark'] .http-get {
  color: #6ee7b7;
  background: color-mix(in srgb, #10b981 18%, transparent);
  border-color: color-mix(in srgb, #10b981 45%, transparent);
}
:root[data-theme='dark'] .http-post {
  color: #7dd3fc;
  background: color-mix(in srgb, #0ea5e9 18%, transparent);
  border-color: color-mix(in srgb, #0ea5e9 45%, transparent);
}
:root[data-theme='dark'] .http-put {
  color: #fcd34d;
  background: color-mix(in srgb, #f59e0b 18%, transparent);
  border-color: color-mix(in srgb, #f59e0b 45%, transparent);
}
:root[data-theme='dark'] .http-delete {
  color: #fca5a5;
  background: color-mix(in srgb, #ef4444 18%, transparent);
  border-color: color-mix(in srgb, #ef4444 45%, transparent);
}
.api-card p, .api-card li {
  color: var(--muted);
  font-size: 0.94rem;
  line-height: 1.5;
  margin: 0;
}
.api-card a:not(.api-btn) {
  color: var(--accent);
  text-underline-offset: 0.18em;
}
.api-card ol, .api-card ul {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.45rem;
}
.api-card pre {
  margin: 0;
  padding: 0.85rem 3rem 0.85rem 1rem;
  border-radius: 0.55rem;
  background: var(--surface);
  border: 1px solid var(--rule);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-width: 0;
  direction: ltr;
  font: 0.82rem/1.55 var(--font-mono);
}
.api-copy-status {
  display: block;
  font-size: 0.82rem;
  color: var(--muted);
}
.api-copy-status:empty { display: none; }
.api-table-wrap { overflow-x: auto; }
.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
  overflow-wrap: normal;
  word-break: normal;
}
.api-table th, .api-table td {
  text-align: start;
  padding: 0.55rem 0.75rem;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
.api-table th:first-child,
.api-table td:first-child,
.api-table td:nth-child(2) code {
  white-space: nowrap;
}
.api-table th {
  color: var(--muted);
  font: 650 0.76rem/1.2 var(--font-sans);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.api-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: auto;
  padding-top: 0.25rem;
}
.api-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
  min-height: 2.35rem;
  padding: 0.4rem 0.95rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  font: 600 0.88rem/1.2 var(--font-sans);
  text-decoration: none;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.api-btn svg {
  width: 1.05rem;
  height: 1.05rem;
  flex-shrink: 0;
}
.api-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
@media (max-width: 52rem) {
  .api-grid { grid-template-columns: minmax(0, 1fr); }
}
`

export async function exportApiPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'api')
  await mkdir(outDir, { recursive: true })
  const t = API_I18N.it
  const bodyHtml = `<div data-localized-page>
    <section class="api-hero">
      <h1 data-api="h1">${t.h1}</h1>
    </section>

    <section class="api-grid">
      <article class="api-card">
        <h2>${ICONS.api}<span data-api="c1Title">${t.c1Title}</span></h2>
        <ol>
          <li><strong data-api="c1Li1Lead">${t.c1Li1Lead}</strong><span data-api="c1Li1A">${t.c1Li1A}</span><a href="../index.html" data-api="c1Li1LinkHome">${t.c1Li1LinkHome}</a><span data-api="c1Li1B">${t.c1Li1B}</span><a href="../account/index.html" data-api="c1Li1LinkAccount">${t.c1Li1LinkAccount}</a><span data-api="c1Li1C">${t.c1Li1C}</span><strong data-api="c1Li1Strong2">${t.c1Li1Strong2}</strong><span data-api="c1Li1D">${t.c1Li1D}</span><code>pg_pat_…</code><span data-api="c1Li1E">${t.c1Li1E}</span></li>
          <li><strong data-api="c1Li2Lead">${t.c1Li2Lead}</strong><span data-api="c1Li2A">${t.c1Li2A}</span><code>POLIGLOTTA_TOKEN</code><span data-api="c1Li2B">${t.c1Li2B}</span><code>Authorization: Bearer $POLIGLOTTA_TOKEN</code><span data-api="c1Li2C">${t.c1Li2C}</span></li>
          <li><strong data-api="c1Li3Lead">${t.c1Li3Lead}</strong><span data-api="c1Li3A">${t.c1Li3A}</span><code>GET /api/contrib/guide</code><span data-api="c1Li3B">${t.c1Li3B}</span><code>GET /api/contrib/tasks</code><span data-api="c1Li3C">${t.c1Li3C}</span><code>POST /api/contrib/submit</code><span data-api="c1Li3D">${t.c1Li3D}</span></li>
        </ol>
        <div class="api-actions">
          <a class="api-btn" href="https://github.com/vesta-learning/poliglotta/blob/main/apps/site/public/llms.txt" target="_blank" rel="noopener noreferrer">${ICONS.fileText}<span data-api="btnLlms">${t.btnLlms}</span></a>
        </div>
      </article>

      <article class="api-card">
        <h2>${ICONS.terminal}<span data-api="c2Title">${t.c2Title}</span></h2>
        <div class="code-copy-wrap">
          <pre id="api-cli-example"><code># 1. Imposta il tuo token personale (creato in Area privata)
export POLIGLOTTA_TOKEN="pg_pat_..."

# 2. Scarica l'elenco dei compiti aperti (es. spagnolo)
node scripts/dev/translation-agent.mjs tasks --locale es

# 3. Controlla che drafts.json rispetti la licenza CC BY 4.0
node scripts/dev/translation-agent.mjs verify-cc &lt; drafts.json

# 4. Invia le bozze nella coda di revisione umana
node scripts/dev/translation-agent.mjs submit-contrib &lt; drafts.json</code></pre>
          <button type="button" class="code-copy-btn" data-copy-target="api-cli-example" aria-label="${t.copyAria}">${copyIcon}</button>
        </div>
        <span class="api-copy-status" id="api-copy-status" role="status"></span>
        <p data-api="c2Note">${t.c2Note}</p>
      </article>

      <article class="api-card api-card-wide">
        <h2>${ICONS.dataset}<span data-api="c3Title">${t.c3Title}</span></h2>
        <div class="api-table-wrap">
          <table class="api-table">
            <thead><tr><th data-api="thMethod">${t.thMethod}</th><th data-api="thPath">${t.thPath}</th><th data-api="thAccess">${t.thAccess}</th><th data-api="thDesc">${t.thDesc}</th></tr></thead>
            <tbody>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/guide</code></td><td data-api="accPublic">${t.accPublic}</td><td data-api="d1">${t.d1}</td></tr>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/tasks</code></td><td><span data-api="accBearer">${t.accBearer}</span><code>pg_pat_*</code></td><td><span data-api="d2A">${t.d2A}</span><code>locale</code><span data-api="d2B">${t.d2B}</span><code>course</code><span data-api="d2C">${t.d2C}</span><code>level</code><span data-api="d2D">${t.d2D}</span></td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submit</code></td><td><span data-api="accBearer">${t.accBearer}</span><code>pg_pat_*</code></td><td data-api="d3">${t.d3}</td></tr>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/submissions</code></td><td><span data-api="accBearer">${t.accBearer}</span><code>pg_pat_*</code></td><td data-api="d4">${t.d4}</td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submissions/:id/vote</code></td><td><span data-api="accBearer">${t.accBearer}</span><code>pg_pat_*</code></td><td><span data-api="d5A">${t.d5A}</span><code>approve</code><span data-api="d5B">${t.d5B}</span><code>reject</code><span data-api="d5C">${t.d5C}</span></td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submissions/:id/decision</code></td><td data-api="accStaff">${t.accStaff}</td><td data-api="d6">${t.d6}</td></tr>
            </tbody>
          </table>
        </div>
      </article>

      <article class="api-card api-card-wide">
        <h2>${ICONS.license}<span data-api="c4Title">${t.c4Title}</span></h2>
        <ul>
          <li><strong data-api="c4Li1Lead">${t.c4Li1Lead}</strong><span data-api="c4Li1A">${t.c4Li1A}</span><code>POST /api/contrib/submit</code><span data-api="c4Li1B">${t.c4Li1B}</span><code>CC-BY-4.0</code><span data-api="c4Li1C">${t.c4Li1C}</span><code>CC0-1.0</code><span data-api="c4Li1D">${t.c4Li1D}</span><code>NC</code><span data-api="c4Li1E">${t.c4Li1E}</span><code>ND</code><span data-api="c4Li1F">${t.c4Li1F}</span><code>SA</code><span data-api="c4Li1G">${t.c4Li1G}</span><a href="../licenses/index.html" data-api="c4Li1Link">${t.c4Li1Link}</a><span data-api="c4Li1H">${t.c4Li1H}</span></li>
          <li><strong data-api="c4Li2Lead">${t.c4Li2Lead}</strong><span data-api="c4Li2A">${t.c4Li2A}</span><code>0.4–3.0</code><span data-api="c4Li2B">${t.c4Li2B}</span><code>400–2400</code><span data-api="c4Li2C">${t.c4Li2C}</span><code>1000</code><span data-api="c4Li2D">${t.c4Li2D}</span><a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/REPUTATION.md" target="_blank" rel="noopener noreferrer">docs/REPUTATION.md ↗</a><span data-api="c4Li2E">${t.c4Li2E}</span></li>
        </ul>
      </article>
    </section>
    </div>`
  const extraScript = `(function () {
    var dict = ${JSON.stringify(API_I18N)}
    var cur = dict.it
    var status = document.getElementById('api-copy-status')
    function localize(code) {
      cur = dict[code] || dict.it
      document.title = cur.pageTitle
      var crumb = document.querySelector('.crumb-current')
      if (crumb) crumb.textContent = cur.crumb
      document.querySelectorAll('[data-api]').forEach(function (el) {
        var k = el.getAttribute('data-api')
        if (Object.hasOwn(cur, k)) el.textContent = cur[k]
      })
      document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
        btn.setAttribute('aria-label', cur.copyAria)
      })
      if (status) status.textContent = ''
    }
    window.addEventListener('poliglotta:language', function (e) { localize(e.detail) })
    localize(document.documentElement.lang || 'it')
    document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var target = document.getElementById(btn.dataset.copyTarget)
        if (!target) return
        try {
          await navigator.clipboard.writeText(target.textContent || '')
          btn.classList.add('is-copied')
          if (status) status.textContent = cur.copied
          setTimeout(function () {
            btn.classList.remove('is-copied')
            if (status) status.textContent = ''
          }, 1600)
        } catch {
          var range = document.createRange()
          range.selectNodeContents(target)
          var sel = window.getSelection()
          sel.removeAllRanges()
          sel.addRange(range)
          if (status) status.textContent = cur.copyManual
        }
      })
    })
  })()`
  const html = await renderStaticPage({
    baseDir,
    title: t.pageTitle,
    description: 'Documentazione API di Poliglotta per contributori e strumenti automatici di revisione e traduzione con token con ambito limitato.',
    canonicalPath: '/api/',
    crumb: t.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    extraCssFiles: ['scripts/ui/code-preview.css'],
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
