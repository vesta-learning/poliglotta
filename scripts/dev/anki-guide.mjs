// Generates the internal Poliglotta Anki Setup Guide (dist/anki-guide/index.html).
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { LOGO_INNER } from '../ui/brand.mjs'
import { buildSiteFooterLinks, renderFooterHtml } from '../ui/html.mjs'
import { readSharedUiCss } from '../ui/assets.mjs'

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
.ag-card.is-wip {
  border-style: dashed;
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
  .ag-grid {
    grid-template-columns: minmax(0,1fr);
  }
}
`

const THEME_SCRIPT = `(function () {
  var btn = document.getElementById('theme-toggle')
  if (!btn) return
  var key = 'polyglotta.reading.v1'
  var system = matchMedia('(prefers-color-scheme: dark)')
  function readSettings() {
    var s = {}
    try { s = JSON.parse(localStorage.getItem(key) || 'null') || {} } catch (e) {}
    return s
  }
  var settings = readSettings()
  function isNight() {
    var t = settings.theme || 'auto'
    return t === 'night' || (t !== 'light' && t !== 'paper' && system.matches)
  }
  function apply() {
    var night = isNight()
    document.documentElement.dataset.theme = settings.theme === 'paper' ? 'paper' : night ? 'night' : 'light'
    btn.textContent = night ? '☀' : '☾'
    var label = night ? 'Tema chiaro' : 'Tema scuro'
    btn.setAttribute('aria-label', label)
    btn.title = label
  }
  apply()
  btn.addEventListener('click', function () {
    settings.theme = isNight() ? 'light' : 'night'
    apply()
    try { localStorage.setItem(key, JSON.stringify(settings)) } catch (e) {}
  })
})()`

export async function exportAnkiGuide(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'anki-guide')
  await mkdir(outDir, { recursive: true })
  const css = await readSharedUiCss(baseDir)
  const themeInit = (await readFile(join(baseDir, 'scripts/ui/theme-init.js'), 'utf8')).trim()

  const html = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Poliglotta · Guida alla configurazione di Anki</title>
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <style>${css}\n${PAGE_CSS}</style>
  <script>${themeInit}</script>
</head>
<body>
  <header>
    <a class="logo" href="../index.html">${LOGO_INNER}</a>
    <span class="crumb" aria-hidden="true">/</span>
    <span class="crumb-current" aria-current="page">Guida Anki</span>
  </header>
  <div class="floating-controls">
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Cambia tema">☾</button>
  </div>
  <main>
    <section class="ag-hero">
      <div class="ag-eyebrow">In divenire · Guida aperta</div>
      <h1>Come configurare Anki con Poliglotta</h1>
      <p>Una guida pratica e essenziale per importare regole grammaticali e mazzi di lessico da Poliglotta in Anki, mantenendo gli intervalli di ripasso aggiornati nel tempo.</p>
    </section>

    <section class="ag-grid" aria-label="Sezioni della guida">
      <article class="ag-card">
        <div class="ag-card-head">
          <h2>1. Perché usare Anki</h2>
          <span class="pg-pill">ID stabili</span>
        </div>
        <p>Ogni mazzo TSV esportato da Poliglotta usa la prima colonna come identificatore univoco e stabile.</p>
        <ul>
          <li>Se reimporti un file aggiornato in futuro, Anki riconosce le carte esistenti.</li>
          <li>I testi vengono aggiornati sul posto senza azzerare la cronologia di studio.</li>
          <li>Funziona su computer, Android (AnkiDroid) e iOS senza dipendere da un account Poliglotta.</li>
        </ul>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2>2. Importare un file TSV</h2>
          <span class="pg-pill">4 colonne</span>
        </div>
        <p>Apri Anki desktop e scegli <strong>File → Importa</strong> selezionando il file <code>.tsv</code> scaricato dal corso.</p>
        <div class="ag-table-wrap">
          <table class="ag-table">
            <thead><tr><th>Colonna</th><th>Campo</th><th>Esempio</th></tr></thead>
            <tbody>
              <tr><td><code>1</code></td><td>ID stabile</td><td><code>en-a1-be</code></td></tr>
              <tr><td><code>2</code></td><td>Fronte</td><td><code>be (verb)</code></td></tr>
              <tr><td><code>3</code></td><td>Retro</td><td><code>essere — I am ready for class.</code></td></tr>
              <tr><td><code>4</code></td><td>Tag</td><td><code>Poliglotta::English::A1::Vocabulary</code></td></tr>
            </tbody>
          </table>
        </div>
        <p>Scegli la voce <em>Aggiorna note esistenti quando il primo campo corrisponde</em> per preservare i tuoi intervalli.</p>
      </article>

      <article class="ag-card is-wip">
        <div class="ag-card-head">
          <h2>3. Impostazioni consigliate (FSRS)</h2>
          <span class="pg-pill is-warn">Da completare</span>
        </div>
        <p>Questa sezione è in divenire. In futuro includerà preset consigliati per:</p>
        <ul>
          <li>Attivazione e parametri base di <strong>FSRS</strong> (Free Spaced Repetition Scheduler).</li>
          <li>Limite giornaliero di nuove carte consigliato per grammatica e lessico.</li>
          <li>Template CSS puliti per carte fronte/retro con tema chiaro e scuro.</li>
          <li>Mazzi filtrati per livello CEFR (usando i tag <code>Poliglotta::*::A1::*</code>).</li>
        </ul>
      </article>

      <article class="ag-card is-wip">
        <div class="ag-card-head">
          <h2>4. Aiuta a scrivere questa guida</h2>
          <span class="pg-pill">Open source</span>
        </div>
        <p>Usi Anki ogni giorno? Puoi contribuire a completare questa pagina con screenshot, template e consigli pratici direttamente tramite GitHub.</p>
        <div class="ag-actions">
          <a class="ag-btn" href="../roadmap/index.html">Apri la Roadmap Kanban →</a>
          <a class="ag-btn" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">Repository GitHub ↗</a>
        </div>
      </article>
    </section>
  </main>
  ${renderFooterHtml({
    links: buildSiteFooterLinks('..'),
  })}
  <script>${THEME_SCRIPT}</script>
</body>
</html>
`
  await writeFile(join(outDir, 'index.html'), html)
}
