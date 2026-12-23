// Generates the public Poliglotta Manifesto & License page (dist/mission/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.ms-hero {
  padding-block: 1.25rem 1.75rem;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 2rem;
}
.ms-eyebrow {
  display: inline-flex;
  align-items: center;
  font: 700 0.76rem/1 var(--font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--rule));
  border-radius: 999px;
  padding: 0.3rem 0.75rem;
  margin-bottom: 0.85rem;
}
.ms-hero h1 {
  font: normal clamp(2.1rem, 4.6vw, 3.2rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0 0 0.75rem;
}
.ms-hero p {
  margin: 0;
  max-width: 66ch;
  color: var(--muted);
  font-size: 1.06rem;
}
.ms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;
  margin-bottom: 2rem;
}
.ms-card {
  min-width:0;
  overflow-wrap:anywhere;
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.4rem 1.55rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.ms-card-wide {
  grid-column: 1 / -1;
}
.ms-card h2 {
  font: normal 1.4rem/1.2 var(--font-serif);
  margin: 0;
}
.ms-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.96rem;
  max-width: 72ch;
}
.ms-list {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.5rem;
  font-size: 0.95rem;
  line-height: 1.5;
}
.ms-license-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 0.35rem;
}
.ms-license-box {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-inline-start: 4px solid var(--accent);
  border-radius: 0.65rem;
  padding: 1rem 1.15rem;
  display: grid;
  gap: 0.45rem;
}
.ms-license-box strong {
  font: 700 1.05rem/1.2 var(--font-sans);
  color: var(--ink);
}
.ms-license-box p {
  font-size: 0.9rem;
}
.ms-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: auto;
  padding-top: 0.35rem;
}
.ms-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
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
.ms-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
@media (max-width: 52rem) {
  .ms-card {padding:1rem}
  .ms-btn {max-width:100%;white-space:normal}
  .ms-grid,
  .ms-license-grid {
    grid-template-columns: minmax(0,1fr);
  }
}
`

export async function exportMissionPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'mission')
  await mkdir(outDir, { recursive: true })
  const bodyHtml = `<section class="ms-hero">
      <div class="ms-eyebrow">No-profit · Open Source · Gratuito per sempre</div>
      <h1>Manifesto di Poliglotta</h1>
      <p>Rendere lo studio delle lingue libero, strutturato e accessibile a chiunque — senza pubblicità, senza paywall e senza account obbligatori.</p>
    </section>

    <section class="ms-grid" aria-label="Principi e missione">
      <article class="ms-card">
        <h2>La missione</h2>
        <ul class="ms-list">
          <li><strong>Totalmente gratuito e senza scopo di lucro</strong>: ogni lezione, esercizio e dataset resta libero.</li>
          <li><strong>Guest-first e rispetto della privacy</strong>: studi subito nel browser, esporti backup JSON e mazzi Anki senza registrazioni forzate.</li>
          <li><strong>Una pagina alla volta</strong>: spiegazioni chiare, esempi concreti e ripasso mirato senza distrazioni o gamification aggressiva.</li>
        </ul>
      </article>

      <article class="ms-card">
        <h2>Comunità + AI collaborativa</h2>
        <ul class="ms-list">
          <li><strong>Traduzioni e nuovi corsi aperti</strong>: l’architettura è progettata per permettere a persone e agenti AI di tradurre e creare corsi in nuove lingue.</li>
          <li><strong>Supervisione umana</strong>: i pareri o le bozze AI restano sempre consultivi; solo la revisione umana pubblica nei corsi ufficiali.</li>
          <li><strong>Dati portabili e trasparenti</strong>: tutto vive in file di testo e JSON/SQLite versionati su Git.</li>
        </ul>
      </article>

      <article id="license" class="ms-card ms-card-wide">
        <h2>Licenze aperte &amp; compatibilità</h2>
        <p>Puoi usare, condividere, adattare e ridistribuire liberamente codice e contenuti di Poliglotta rispettando queste due licenze standard:</p>
        <div class="ms-license-grid">
          <div class="ms-license-box">
            <strong>Contenuti didattici &amp; dataset — CC BY 4.0</strong>
            <p>Lezioni, spiegazioni, esercizi, liste di frequenza originali e dump JSON/SQLite sono distribuiti sotto Creative Commons Attribution 4.0 International.</p>
          </div>
          <div class="ms-license-box">
            <strong>Software &amp; codice sorgente — MIT</strong>
            <p>L’interfaccia web, lo Studio, gli script di build, il tracker e i tool di esportazione sono rilasciati sotto licenza MIT.</p>
          </div>
        </div>
        <p>Ogni fonte linguistica o lista di frequenza esterna è documentata e verificata per compatibilità Creative Commons in <code>sources/common/ATTRIBUTIONS.md</code>. Nessun testo o banca d’esame protetta da copyright viene copiato.</p>
        <div class="ms-actions">
          <a class="ms-btn" href="https://github.com/vesta-learning/poliglotta/blob/main/sources/common/ATTRIBUTIONS.md" target="_blank" rel="noopener noreferrer">Attribuzioni &amp; fonti ↗</a>
          <a class="ms-btn" href="https://github.com/vesta-learning/poliglotta/blob/main/apps/site/public/llms.txt" target="_blank" rel="noopener noreferrer">API LLM &amp; llms.txt ↗</a>
          <a class="ms-btn" href="../downloads/index.html">Download &amp; Dataset →</a>
          <a class="ms-btn" href="../roadmap/index.html">Roadmap Kanban →</a>
        </div>
      </article>

      <article class="ms-card ms-card-wide">
        <h2>Autore</h2>
        <p>Poliglotta è un progetto indipendente ideato e mantenuto da <strong>Pierpaolo Spadafora</strong>.</p>
        <div class="ms-actions">
          <a class="ms-btn" href="https://pierspad.com" target="_blank" rel="noopener noreferrer">Visita pierspad.com ↗</a>
          <a class="ms-btn" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">Repository GitHub ↗</a>
        </div>
      </article>
    </section>`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Manifesto & Licenze',
    crumb: 'Manifesto',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
