// Generates the internal Poliglotta Anki Setup Guide (dist/anki-guide/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { ANKI_GUIDE_I18N } from './i18n/anki-guide-i18n.mjs'
import { escapeHtml } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const FRONT_HTML_TEMPLATE = `<div class="pg-note">
  <div class="pg-front">{{Front}}</div>
  {{#Tags}}<div class="pg-tags">{{Tags}}</div>{{/Tags}}
</div>`

const BACK_HTML_TEMPLATE = `{{FrontSide}}
<hr id="answer">
<div class="pg-back">{{Back}}</div>`

const CARD_CSS_TEMPLATE = `.card {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 19px;
  line-height: 1.5;
  text-align: left;
  color: #152c53;
  background-color: #fbf9f1;
  padding: 24px;
}

.pg-note, .pg-back {
  max-width: 36rem;
  margin: 0 auto;
}

.pg-front {
  font-family: Georgia, "Iowan Old Style", Palatino, serif;
  font-size: 1.35em;
  line-height: 1.3;
}

#answer {
  border: 0;
  border-top: 1px solid #bcc4ce;
  margin: 1.1rem auto;
  max-width: 36rem;
}

.pg-tags {
  display: inline-block;
  margin-top: 1rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-size: 0.68em;
  letter-spacing: 0.03em;
  color: #465570;
  background: #e8edf4;
  border: 1px solid #bcc4ce;
}

.nightMode.card {
  color: #eef1f7;
  background-color: #141c2a;
}

.nightMode #answer {
  border-top-color: #4b5c77;
}

.nightMode .pg-tags {
  color: #b9c5d9;
  background: #263751;
  border-color: #4b5c77;
}`

const PAGE_CSS = `
.ag-hero {
  padding-block: 1rem 1.75rem;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 2rem;
}
.ag-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font: 700 0.78rem/1 var(--font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--rule));
  border-radius: 999px;
  padding: 0.3rem 0.75rem;
  margin-bottom: 0.85rem;
}
.ag-hero h1 {
  font: normal clamp(2rem, 4.4vw, 3.1rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0 0 0.75rem;
}
.ag-hero p {
  margin: 0;
  max-width: 64ch;
  color: var(--muted);
  font-size: 1.05rem;
}
.ag-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
  margin-bottom: 2rem;
}
.ag-card {
  min-width:0;
  overflow-wrap:anywhere;
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.8rem;
  padding: 1.35rem 1.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.ag-card-wide {
  grid-column: 1 / -1;
}
.ag-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
  align-items: start;
}
.ag-code-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}
.ag-code-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.ag-code-block.is-full {
  grid-column: 1 / -1;
}
.ag-code-label {
  font: 650 0.76rem/1.2 var(--font-sans);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
}
.ag-card pre {
  margin: 0;
  padding: 0.85rem 1rem;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 0.55rem;
  overflow-x: auto;
  font: 400 0.82rem/1.55 var(--font-mono);
  color: var(--ink);
}
.ag-card pre code {
  font: inherit;
  white-space: pre;
}
.ag-subhead {
  margin: 0.15rem 0 0;
  font: 650 0.82rem/1.25 var(--font-sans);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
}
.ag-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.ag-card h2 {
  font: normal 1.35rem/1.25 var(--font-serif);
  margin: 0;
}
.ag-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.95rem;
}
.ag-card ol,
.ag-card ul {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.45rem;
  font-size: 0.93rem;
}
.ag-table-wrap {
  overflow-x: auto;
}
.ag-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
.ag-table th,
.ag-table td {
  text-align: start;
  padding: 0.45rem 0.6rem;
  border-bottom: 1px solid var(--rule);
}
.ag-table th {
  color: var(--muted);
  font: 650 0.76rem/1.2 var(--font-sans);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.ag-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: auto;
  padding-top: 0.35rem;
}
.ag-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 2.35rem;
  padding: 0.4rem 0.9rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  font: 600 0.88rem/1.2 var(--font-sans);
  text-decoration: none;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.ag-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
@media (max-width: 52rem) {
  .ag-card {padding:1rem}
  .ag-btn {max-width:100%;white-space:normal}
  .ag-grid,
  .ag-split,
  .ag-code-grid {
    grid-template-columns: minmax(0,1fr);
  }
}
`

export async function exportAnkiGuide(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'anki-guide')
  await mkdir(outDir, { recursive: true })
  const t = ANKI_GUIDE_I18N.it
  const bodyHtml = `<div data-localized-page>
    <section class="ag-hero">
      <div class="ag-eyebrow" data-ag="eyebrow">${t.eyebrow}</div>
      <h1 data-ag="h1">${t.h1}</h1>
      <p data-ag="lead">${t.lead}</p>
    </section>

    <section class="ag-grid" aria-label="Sezioni della guida">
      <article class="ag-card">
        <div class="ag-card-head">
          <h2 data-ag="s1Title">${t.s1Title}</h2>
          <span class="pg-pill" data-ag="s1Pill">${t.s1Pill}</span>
        </div>
        <p data-ag="s1P">${t.s1P}</p>
        <ul>
          <li data-ag="s1Li1">${t.s1Li1}</li>
          <li data-ag="s1Li2">${t.s1Li2}</li>
          <li data-ag="s1Li3">${t.s1Li3}</li>
        </ul>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2 data-ag="s2Title">${t.s2Title}</h2>
          <span class="pg-pill" data-ag="s2Pill">${t.s2Pill}</span>
        </div>
        <p><span data-ag="s2PA">${t.s2PA}</span><strong data-ag="s2PStrong">${t.s2PStrong}</strong><span data-ag="s2PB">${t.s2PB}</span><code>.tsv</code><span data-ag="s2PC">${t.s2PC}</span></p>
        <div class="ag-table-wrap">
          <table class="ag-table">
            <thead><tr><th data-ag="s2Th1">${t.s2Th1}</th><th data-ag="s2Th2">${t.s2Th2}</th><th data-ag="s2Th3">${t.s2Th3}</th></tr></thead>
            <tbody>
              <tr><td><code>1</code></td><td data-ag="s2R1F">${t.s2R1F}</td><td><code>en-a1-be</code></td></tr>
              <tr><td><code>2</code></td><td data-ag="s2R2F">${t.s2R2F}</td><td><code>be (verb)</code></td></tr>
              <tr><td><code>3</code></td><td data-ag="s2R3F">${t.s2R3F}</td><td><code>essere — I am ready for class.</code></td></tr>
              <tr><td><code>4</code></td><td data-ag="s2R4F">${t.s2R4F}</td><td><code>Poliglotta::English::A1::Vocabulary</code></td></tr>
            </tbody>
          </table>
        </div>
        <p><span data-ag="s2FootA">${t.s2FootA}</span><em data-ag="s2FootEm">${t.s2FootEm}</em><span data-ag="s2FootB">${t.s2FootB}</span></p>
      </article>

      <article class="ag-card ag-card-wide">
        <div class="ag-card-head">
          <h2 data-ag="s3Title">${t.s3Title}</h2>
          <span class="pg-pill" data-ag="s3Pill">${t.s3Pill}</span>
        </div>
        <p><strong>FSRS</strong><span data-ag="s3PA">${t.s3PA}</span><em>Free Spaced Repetition Scheduler</em><span data-ag="s3PB">${t.s3PB}</span></p>
        <div class="ag-split">
          <div>
            <h3 class="ag-subhead" data-ag="s3Sub1">${t.s3Sub1}</h3>
            <ol>
              <li><span data-ag="s3Ol1A">${t.s3Ol1A}</span><strong data-ag="s3Ol1Strong">${t.s3Ol1Strong}</strong><span data-ag="s3Ol1B">${t.s3Ol1B}</span><em data-ag="s3Ol1Em">${t.s3Ol1Em}</em><span data-ag="s3Ol1C">${t.s3Ol1C}</span></li>
              <li><span data-ag="s3Ol2A">${t.s3Ol2A}</span><strong>FSRS</strong><span data-ag="s3Ol2B">${t.s3Ol2B}</span></li>
              <li><span data-ag="s3Ol3A">${t.s3Ol3A}</span><strong>Desired Retention</strong><span data-ag="s3Ol3B">${t.s3Ol3B}</span>
                <ul>
                  <li><code>0.90</code><span data-ag="s3Ret1">${t.s3Ret1}</span></li>
                  <li><code>0.85</code><span data-ag="s3Ret2">${t.s3Ret2}</span></li>
                  <li><code>0.92</code><span data-ag="s3Ret3">${t.s3Ret3}</span></li>
                </ul>
              </li>
              <li><strong data-ag="s3Ol4Lead">${t.s3Ol4Lead}</strong><span data-ag="s3Ol4A">${t.s3Ol4A}</span><strong>Optimize</strong><span data-ag="s3Ol4B">${t.s3Ol4B}</span></li>
            </ol>
          </div>
          <div>
            <h3 class="ag-subhead" data-ag="s3Sub2">${t.s3Sub2}</h3>
            <div class="ag-table-wrap">
              <table class="ag-table">
                <thead><tr><th data-ag="s3Th1">${t.s3Th1}</th><th data-ag="s3Th2">${t.s3Th2}</th><th data-ag="s3Th3">${t.s3Th3}</th><th data-ag="s3Th4">${t.s3Th4}</th></tr></thead>
                <tbody>
                  <tr><td data-ag="s3R1Name">${t.s3R1Name}</td><td><code>3–5</code><span data-ag="perDay">${t.perDay}</span></td><td><code>10</code><span data-ag="perDay">${t.perDay}</span></td><td>~10 min</td></tr>
                  <tr><td data-ag="s3R2Name">${t.s3R2Name}</td><td><code>5–8</code><span data-ag="perDay">${t.perDay}</span></td><td><code>15–20</code><span data-ag="perDay">${t.perDay}</span></td><td>~20 min</td></tr>
                  <tr><td data-ag="s3R3Name">${t.s3R3Name}</td><td><code>10–12</code><span data-ag="perDay">${t.perDay}</span></td><td><code>30</code><span data-ag="perDay">${t.perDay}</span></td><td>~35–45 min</td></tr>
                </tbody>
              </table>
            </div>
            <p style="margin-top:0.65rem"><span data-ag="s3FootA">${t.s3FootA}</span><strong data-ag="s3FootStrong">${t.s3FootStrong}</strong><span data-ag="s3FootB">${t.s3FootB}</span><code>9999</code><span data-ag="s3FootC">${t.s3FootC}</span></p>
          </div>
        </div>
      </article>

      <article class="ag-card ag-card-wide">
        <div class="ag-card-head">
          <h2 data-ag="s4Title">${t.s4Title}</h2>
          <span class="pg-pill" data-ag="s4Pill">${t.s4Pill}</span>
        </div>
        <p><span data-ag="s4PA">${t.s4PA}</span><strong data-ag="s4PStrong">${t.s4PStrong}</strong><span data-ag="s4PB">${t.s4PB}</span><code>.nightMode</code><span data-ag="s4PC">${t.s4PC}</span></p>
        <div class="ag-code-grid">
          <div class="ag-code-block">
            <span class="ag-code-label" data-ag="lblFront">${t.lblFront}</span>
            <pre><code>${escapeHtml(FRONT_HTML_TEMPLATE)}</code></pre>
          </div>
          <div class="ag-code-block">
            <span class="ag-code-label" data-ag="lblBack">${t.lblBack}</span>
            <pre><code>${escapeHtml(BACK_HTML_TEMPLATE)}</code></pre>
          </div>
          <div class="ag-code-block is-full">
            <span class="ag-code-label" data-ag="lblCss">${t.lblCss}</span>
            <pre><code>${escapeHtml(CARD_CSS_TEMPLATE)}</code></pre>
          </div>
        </div>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2 data-ag="s5Title">${t.s5Title}</h2>
          <span class="pg-pill" data-ag="s5Pill">${t.s5Pill}</span>
        </div>
        <p><span data-ag="s5PA">${t.s5PA}</span><strong data-ag="s5PStrong">${t.s5PStrong}</strong><span data-ag="s5PB">${t.s5PB}</span></p>
        <div class="ag-code-block">
          <span class="ag-code-label" data-ag="lblDeck1">${t.lblDeck1}</span>
          <pre><code>${escapeHtml('tag:Poliglotta::English::A1::Vocabulary is:due')}</code></pre>
        </div>
        <div class="ag-code-block">
          <span class="ag-code-label" data-ag="lblDeck2">${t.lblDeck2}</span>
          <pre><code>${escapeHtml('tag:Poliglotta::English::A1::* rated:7:1')}</code></pre>
        </div>
        <div class="ag-code-block">
          <span class="ag-code-label" data-ag="lblDeck3">${t.lblDeck3}</span>
          <pre><code>${escapeHtml('is:review -is:suspended')}</code></pre>
        </div>
        <p><span data-ag="s5FootA">${t.s5FootA}</span><em data-ag="s5FootEm">${t.s5FootEm}</em><span data-ag="s5FootB">${t.s5FootB}</span></p>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2 data-ag="s6Title">${t.s6Title}</h2>
          <span class="pg-pill" data-ag="s6Pill">${t.s6Pill}</span>
        </div>
        <p data-ag="s6P">${t.s6P}</p>
        <div class="ag-actions">
          <a class="ag-btn" href="../roadmap/index.html" data-ag="btnRoadmap">${t.btnRoadmap}</a>
          <a class="ag-btn" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer" data-ag="btnGithub">${t.btnGithub}</a>
        </div>
      </article>
    </section>
    </div>`
  const extraScript = `(function () {
  var dict = ${JSON.stringify(ANKI_GUIDE_I18N)};
  function localize(code) {
    var t = dict[code] || dict.it;
    document.title = t.pageTitle;
    var crumb = document.querySelector('.crumb-current');
    if (crumb) crumb.textContent = t.crumb;
    document.querySelectorAll('[data-ag]').forEach(function (el) {
      var k = el.getAttribute('data-ag');
      if (Object.hasOwn(t, k)) el.textContent = t[k];
    });
  }
  window.addEventListener('poliglotta:language', function (e) { localize(e.detail); });
  localize(document.documentElement.lang || 'it');
})();`
  const html = await renderStaticPage({
    baseDir,
    title: t.pageTitle,
    description: 'Guida pratica per esportare le schede di Poliglotta in formato TSV e importarle gratuitamente in Anki con ripetizione spaziata.',
    canonicalPath: '/anki-guide/',
    crumb: t.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
