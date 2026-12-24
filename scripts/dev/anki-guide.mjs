// Generates the internal Poliglotta Anki Setup Guide (dist/anki-guide/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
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
  const bodyHtml = `<section class="ag-hero">
      <div class="ag-eyebrow">Guida completa · Open source</div>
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

      <article class="ag-card ag-card-wide">
        <div class="ag-card-head">
          <h2>3. Impostazioni consigliate (FSRS)</h2>
          <span class="pg-pill">Consigliato</span>
        </div>
        <p><strong>FSRS</strong> (<em>Free Spaced Repetition Scheduler</em>) adatta gli intervalli di ripasso al tuo ritmo reale di memoria riducendo le ripetizioni inutili.</p>
        <div class="ag-split">
          <div>
            <h3 class="ag-subhead">Attivazione e Desired Retention</h3>
            <ol>
              <li>Apri le <strong>Opzioni del mazzo</strong> (icona ingranaggio accanto al mazzo → <em>Opzioni</em>).</li>
              <li>Scorri fino alla sezione <strong>FSRS</strong>, attiva l’interruttore e salva il preset.</li>
              <li>Imposta la <strong>Desired Retention</strong> in base al tuo obiettivo:
                <ul>
                  <li><code>0.90</code> — consigliata per lo studio generale quotidiano (buon equilibrio tra carico e ricordo).</li>
                  <li><code>0.85</code> — ritmo rilassato con meno ripassi giornalieri per sessioni di mantenimento.</li>
                  <li><code>0.92</code> — preparazione intensiva a esami o verifiche di livello.</li>
                </ul>
              </li>
              <li><strong>Suggerimento mensile:</strong> una volta al mese (dopo almeno qualche centinaio di ripassi) clicca <strong>Optimize</strong> nelle opzioni FSRS per ricalibrare i parametri sulla tua cronologia.</li>
            </ol>
          </div>
          <div>
            <h3 class="ag-subhead">Nuove carte al giorno consigliate</h3>
            <div class="ag-table-wrap">
              <table class="ag-table">
                <thead><tr><th>Ritmo</th><th>Grammatica</th><th>Lessico</th><th>Ripasso stimato</th></tr></thead>
                <tbody>
                  <tr><td>Leggero</td><td><code>3–5</code> / giorno</td><td><code>10</code> / giorno</td><td>~10 min</td></tr>
                  <tr><td>Standard</td><td><code>5–8</code> / giorno</td><td><code>15–20</code> / giorno</td><td>~20 min</td></tr>
                  <tr><td>Intensivo</td><td><code>10–12</code> / giorno</td><td><code>30</code> / giorno</td><td>~35–45 min</td></tr>
                </tbody>
              </table>
            </div>
            <p style="margin-top:0.65rem">Imposta i <strong>Ripassi massimi/giorno</strong> su <code>9999</code>: limitare i ripassi accumula arretrato senza ridurre il carico reale; per rallentare, abbassa solo le nuove carte.</p>
          </div>
        </div>
      </article>

      <article class="ag-card ag-card-wide">
        <div class="ag-card-head">
          <h2>4. Template Note Type (HTML + CSS)</h2>
          <span class="pg-pill">Chiaro &amp; Scuro</span>
        </div>
        <p>In Anki apri <strong>Strumenti → Gestisci tipi di nota → Carte…</strong> e incolla questo template minimo per ottenere una resa leggibile in modalità chiara e scura (<code>.nightMode</code>) ispirata a Poliglotta.</p>
        <div class="ag-code-grid">
          <div class="ag-code-block">
            <span class="ag-code-label">Fronte (Front Template)</span>
            <pre><code>${escapeHtml(FRONT_HTML_TEMPLATE)}</code></pre>
          </div>
          <div class="ag-code-block">
            <span class="ag-code-label">Retro (Back Template)</span>
            <pre><code>${escapeHtml(BACK_HTML_TEMPLATE)}</code></pre>
          </div>
          <div class="ag-code-block is-full">
            <span class="ag-code-label">Stile (Styling CSS)</span>
            <pre><code>${escapeHtml(CARD_CSS_TEMPLATE)}</code></pre>
          </div>
        </div>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2>5. Mazzi filtrati (Filtered Decks)</h2>
          <span class="pg-pill">Tag CEFR</span>
        </div>
        <p>Crea sessioni mirate con <strong>Strumenti → Crea mazzo filtrato</strong> usando i tag gerarchici esportati da Poliglotta:</p>
        <div class="ag-code-block">
          <span class="ag-code-label">Lessico A1 in scadenza oggi</span>
          <pre><code>${escapeHtml('tag:Poliglotta::English::A1::Vocabulary is:due')}</code></pre>
        </div>
        <div class="ag-code-block">
          <span class="ag-code-label">Ripasso errori degli ultimi 7 giorni (Again = 1)</span>
          <pre><code>${escapeHtml('tag:Poliglotta::English::A1::* rated:7:1')}</code></pre>
        </div>
        <div class="ag-code-block">
          <span class="ag-code-label">Ripasso intensivo prima di un test di capitolo</span>
          <pre><code>${escapeHtml('is:review -is:suspended')}</code></pre>
        </div>
        <p>Per un ripasso libero pre-verifica senza modificare gli intervalli FSRS, disattiva l’opzione <em>Riprogramma le carte in base alle risposte</em>.</p>
      </article>

      <article class="ag-card">
        <div class="ag-card-head">
          <h2>6. Aiuta a scrivere questa guida</h2>
          <span class="pg-pill">Open source</span>
        </div>
        <p>Usi Anki ogni giorno? Puoi contribuire a migliorare questa pagina con screenshot, preset FSRS, template accessibili e consigli pratici direttamente tramite GitHub.</p>
        <div class="ag-actions">
          <a class="ag-btn" href="../roadmap/index.html">Apri la Roadmap Kanban →</a>
          <a class="ag-btn" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">Repository GitHub ↗</a>
        </div>
      </article>
    </section>`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Guida alla configurazione di Anki',
    crumb: 'Guida Anki',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
