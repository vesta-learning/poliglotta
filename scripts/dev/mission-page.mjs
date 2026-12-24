// Generates the public Poliglotta Manifesto & License page (dist/mission/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { ICONS } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const HEADING_ICONS = {
  mission:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  community:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  license:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  author:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  code:
    '<svg class="ms-inline-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  cc:
    '<svg class="ms-inline-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10.5 9.5a2.5 2.5 0 1 0 0 5"/><path d="M16 9.5a2.5 2.5 0 1 0 0 5"/></svg>',
}

const PAGE_CSS = `
.ms-hero {
  padding-block: 1.25rem 0.75rem;
  margin-bottom: 1.35rem;
}
.ms-hero h1 {
  font: normal clamp(2.1rem, 4.6vw, 3.2rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0;
}
.ms-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;
  margin-bottom: 2rem;
}
.ms-card {
  min-width: 0;
  overflow-wrap: anywhere;
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.4rem 1.55rem;
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}
.ms-card-wide {
  grid-column: 1 / -1;
}
.ms-card h2 {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font: normal 1.4rem/1.2 var(--font-serif);
  margin: 0;
}
.ms-heading-icon {
  width: 1.22rem;
  height: 1.22rem;
  color: var(--accent);
  flex-shrink: 0;
}
.ms-inline-icon {
  width: 1.05rem;
  height: 1.05rem;
  color: var(--accent);
  flex-shrink: 0;
}
.ms-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.96rem;
  line-height: 1.55;
}
.ms-card a:not(.ms-btn) {
  color: var(--accent);
  text-underline-offset: 0.2em;
}
.ms-list {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.55rem;
  font-size: 0.95rem;
  line-height: 1.5;
}
.ms-license-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 0.25rem;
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
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font: 700 1.02rem/1.2 var(--font-sans);
  color: var(--ink);
}
.ms-license-box p {
  font-size: 0.9rem;
}
.ms-license-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.9rem;
  font-size: 0.86rem;
  font-weight: 600;
}
.ms-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: auto;
  padding-top: 0.25rem;
}
.ms-btn {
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
.ms-btn svg {
  width: 1.05rem;
  height: 1.05rem;
  flex-shrink: 0;
}
.ms-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
@media (max-width: 52rem) {
  .ms-card { padding: 1rem; }
  .ms-btn { max-width: 100%; white-space: normal; }
  .ms-grid,
  .ms-license-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
`

export async function exportMissionPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'mission')
  await mkdir(outDir, { recursive: true })
  const bodyHtml = `<section class="ms-hero">
      <h1>Manifesto di Poliglotta</h1>
    </section>

    <section class="ms-grid" aria-label="Principi e missione">
      <article class="ms-card">
        <h2>${HEADING_ICONS.mission}<span>La missione</span></h2>
        <ul class="ms-list">
          <li><strong>Dataset aperto e gratuito</strong>: costruire un archivio libero e facilmente riutilizzabile di item linguistici, lezioni ed esercizi per ogni lingua.</li>
          <li><strong>Privacy e studio libero</strong>: studiare subito senza registrazione obbligatoria, senza pubblicità e senza alcun tracker.</li>
          <li><strong>Chiarezza e preparazione agli esami</strong>: spiegazioni lineari, esempi concreti, ripasso guidato e simulazioni per le certificazioni linguistiche.</li>
        </ul>
      </article>

      <article class="ms-card">
        <h2>${HEADING_ICONS.community}<span>Comunità</span></h2>
        <ul class="ms-list">
          <li><strong>Contributi semplici e aperti</strong>: chiunque può aggiungere traduzioni mancanti, esercizi o nuovi corsi, anche con un LLM tramite le <a href="../api/index.html">API aperte</a>.</li>
          <li><strong>Ranking meritocratico</strong>: un sistema di punteggio (Elo, credibilità e verifica dei docenti) premia chi contribuisce in modo più accurato.</li>
          <li><strong>Dati portabili e trasparenti</strong>: ogni risorsa vive in file standard (JSON, SQLite, Markdown e YAML) versionati su Git.</li>
        </ul>
      </article>

      <article id="license" class="ms-card ms-card-wide">
        <h2>${HEADING_ICONS.license}<span>Licenze aperte &amp; compatibilità</span></h2>
        <p>Puoi usare, condividere, adattare e ridistribuire liberamente codice e contenuti di Poliglotta rispettando queste due licenze standard:</p>
        <div class="ms-license-grid">
          <div class="ms-license-box">
            <strong>${HEADING_ICONS.cc}<span>Contenuti didattici &amp; dataset — CC BY 4.0</span></strong>
            <p>Lezioni, spiegazioni, esercizi, liste di frequenza originali e dump JSON/SQLite sono distribuiti sotto Creative Commons Attribution 4.0 International.</p>
            <div class="ms-license-links">
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">Testo completo CC BY 4.0 ↗</a>
              <a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/LICENSE-CONTENT.md" target="_blank" rel="noopener noreferrer">LICENSE-CONTENT.md ↗</a>
            </div>
          </div>
          <div class="ms-license-box">
            <strong>${HEADING_ICONS.code}<span>Software &amp; codice sorgente — MIT</span></strong>
            <p>L’interfaccia web, lo Studio, gli script di build, il tracker e i tool di esportazione sono rilasciati sotto licenza MIT.</p>
            <div class="ms-license-links">
              <a href="https://opensource.org/license/mit" target="_blank" rel="noopener noreferrer">Testo completo MIT ↗</a>
              <a href="https://github.com/vesta-learning/poliglotta/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">LICENSE ↗</a>
            </div>
          </div>
        </div>
        <p>Ogni fonte linguistica o lista di frequenza esterna è documentata e verificata per compatibilità Creative Commons in <a href="https://github.com/vesta-learning/poliglotta/blob/main/sources/common/ATTRIBUTIONS.md" target="_blank" rel="noopener noreferrer"><code>sources/common/ATTRIBUTIONS.md</code></a>. Nessun testo o banca d’esame protetta da copyright viene copiato.</p>
      </article>

      <article class="ms-card ms-card-wide">
        <h2>${HEADING_ICONS.author}<span>Autore</span></h2>
        <p>Poliglotta è un progetto indipendente ideato e mantenuto da <strong>Pierpaolo Spadafora</strong>.</p>
        <div class="ms-actions">
          <a class="ms-btn" href="https://pierspad.com" target="_blank" rel="noopener noreferrer"><img class="footer-avatar" src="../pierspad.webp" alt="" width="18" height="18" loading="lazy"><span>Visita pierspad.com ↗</span></a>
          <a class="ms-btn" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">${ICONS.github}<span>Repository GitHub ↗</span></a>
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
