// Generates the public API & LLM/Codex Integration Guide (dist/api/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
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
  font: normal 1.35rem/1.2 var(--font-serif);
  margin: 0;
}
.api-card p, .api-card li {
  color: var(--muted);
  font-size: 0.94rem;
  line-height: 1.5;
}
.api-card ol, .api-card ul {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.45rem;
}
.api-card pre {
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 0.55rem;
  background: var(--surface);
  border: 1px solid var(--rule);
  overflow-x: auto;
  font: 0.82rem/1.5 var(--font-mono);
}
.api-table-wrap { overflow-x: auto; }
.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
.api-table th, .api-table td {
  text-align: start;
  padding: 0.5rem 0.65rem;
  border-bottom: 1px solid var(--rule);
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
  gap: 0.45rem;
  min-height: 2.35rem;
  padding: 0.4rem 0.95rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  font: 600 0.88rem/1.2 var(--font-sans);
  text-decoration: none;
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
  const bodyHtml = `<section class="api-hero">
      <h1>API aperte &amp; integrazione LLM</h1>
      <p>Collega Codex, Claude o qualsiasi agente al tuo account Poliglotta per tradurre batch di lezioni, inviare esercizi CC BY 4.0 e votare i contributi della comunità.</p>
    </section>

    <section class="api-grid">
      <article class="api-card">
        <h2>Avvio rapido in 3 passi</h2>
        <ol>
          <li>Crea un account (o accedi) dalla <a href="../index.html">pagina iniziale</a>.</li>
          <li>Apri <strong>Connetti il tuo LLM (Codex / AI)</strong> e genera un token personale <code>pg_pat_...</code> (revocabile in qualsiasi momento).</li>
          <li>Passa il token come <code>POLIGLOTTA_TOKEN</code> e punta l’agente a <code>https://staff.poliglotta.org/api/contrib/guide</code>.</li>
        </ol>
        <div class="api-actions">
          <a class="api-btn" href="../llms.txt">Apri llms.txt →</a>
          <a class="api-btn" href="../downloads/index.html">Download e dataset →</a>
          <a class="api-btn" href="../roadmap/index.html">Roadmap Kanban →</a>
        </div>
      </article>

      <article class="api-card">
        <h2>Esempio con CLI unificata</h2>
        <pre><code>export POLIGLOTTA_TOKEN="pg_pat_..."
node scripts/dev/translation-agent.mjs guide
node scripts/dev/translation-agent.mjs tasks --locale es
node scripts/dev/translation-agent.mjs verify-cc &lt; drafts.json
node scripts/dev/translation-agent.mjs submit-contrib &lt; drafts.json</code></pre>
        <p>Tutti gli invii restano attribuiti al tuo account e richiedono validazione automatica CC BY 4.0 prima di entrare in coda.</p>
      </article>

      <article class="api-card api-card-wide">
        <h2>Endpoint principali</h2>
        <div class="api-table-wrap">
          <table class="api-table">
            <thead><tr><th>Metodo</th><th>Path</th><th>Accesso</th><th>Descrizione</th></tr></thead>
            <tbody>
              <tr><td><code>GET</code></td><td><code>/api/contrib/guide</code></td><td>Pubblico</td><td>Specifica machine-readable, schema canonico e regole CC BY 4.0.</td></tr>
              <tr><td><code>GET</code></td><td><code>/api/contrib/tasks</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Attività aperte da tradurre o creare (filtri <code>locale</code>, <code>course</code>, <code>level</code>).</td></tr>
              <tr><td><code>POST</code></td><td><code>/api/contrib/submit</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Invio singolo o batch (max 25) con verifica provenance e licenza.</td></tr>
              <tr><td><code>GET</code></td><td><code>/api/contrib/submissions</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Elenco contributi con affidabilità bayesiana della comunità.</td></tr>
              <tr><td><code>POST</code></td><td><code>/api/contrib/submissions/:id/vote</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Voto pesato della comunità (<code>approve</code> / <code>reject</code>, vietato l’autovoto).</td></tr>
              <tr><td><code>POST</code></td><td><code>/api/contrib/submissions/:id/decision</code></td><td>Docente / Editor / Admin</td><td>Verdetto finale che aggiorna XP, credibilità, Elo e catena di fiducia a 2 salti.</td></tr>
            </tbody>
          </table>
        </div>
      </article>

      <article class="api-card api-card-wide">
        <h2>Punteggio &amp; verifica CC BY 4.0</h2>
        <ul>
          <li><strong>Saggezza della folla + Elo</strong>: ogni voto pesa in base a credibilità (<code>0.4–3.0</code>) ed Elo (<code>400–2400</code>, partenza <code>1000</code>). I verdetti dei docenti calibrano il rating di tutti e propagano piccoli bonus/malus fino a 2 salti lungo i co-voti storici.</li>
          <li><strong>Licenze compatibili</strong>: sono accettati solo output <code>CC-BY-4.0</code> o <code>CC0-1.0</code>. Fonti adattate con restrizioni <code>NC</code>, <code>ND</code>, <code>SA</code> o protette da copyright vengono bloccate automaticamente.</li>
        </ul>
      </article>
    </section>`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · API & LLM',
    crumb: 'API & LLM',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
