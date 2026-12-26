// Generates the public API & LLM/Codex Integration Guide (dist/api/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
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
  const bodyHtml = `<section class="api-hero">
      <h1>API aperte &amp; integrazione LLM</h1>
    </section>

    <section class="api-grid">
      <article class="api-card">
        <h2>${ICONS.api}<span>Come collegare uno script o un assistente AI</span></h2>
        <ol>
          <li><strong>Crea un token personale:</strong> accedi dalla <a href="../index.html">pagina iniziale</a>, apri la tua <a href="../account/index.html">Area privata</a> → <strong>Token contributi API</strong> e genera un token <code>pg_pat_…</code> (revocabile in qualsiasi momento).</li>
          <li><strong>Passalo al tuo strumento:</strong> salva il token nella variabile d’ambiente <code>POLIGLOTTA_TOKEN</code> del tuo terminale o del tuo agente AI (mai in chat o su Git) e invialo nell’header <code>Authorization: Bearer $POLIGLOTTA_TOKEN</code>.</li>
          <li><strong>Leggi cosa manca e invia bozze:</strong> consulta le regole in <code>GET /api/contrib/guide</code>, recupera i compiti aperti con <code>GET /api/contrib/tasks</code> e invia le tue proposte tramite <code>POST /api/contrib/submit</code>.</li>
        </ol>
        <div class="api-actions">
          <a class="api-btn" href="https://github.com/vesta-learning/poliglotta/blob/main/apps/site/public/llms.txt" target="_blank" rel="noopener noreferrer">${ICONS.fileText}<span>Leggi llms.txt su GitHub ↗</span></a>
        </div>
      </article>

      <article class="api-card">
        <h2>${ICONS.terminal}<span>Esempio pratico da terminale</span></h2>
        <div class="code-copy-wrap">
          <pre id="api-cli-example"><code># 1. Imposta il tuo token personale (creato in Area privata)
export POLIGLOTTA_TOKEN="pg_pat_..."

# 2. Scarica l'elenco dei compiti aperti (es. spagnolo)
node scripts/dev/translation-agent.mjs tasks --locale es

# 3. Controlla che drafts.json rispetti la licenza CC BY 4.0
node scripts/dev/translation-agent.mjs verify-cc &lt; drafts.json

# 4. Invia le bozze nella coda di revisione umana
node scripts/dev/translation-agent.mjs submit-contrib &lt; drafts.json</code></pre>
          <button type="button" class="code-copy-btn" data-copy-target="api-cli-example" aria-label="Copia comandi CLI">${copyIcon}</button>
        </div>
        <span class="api-copy-status" id="api-copy-status" role="status"></span>
        <p>Ogni proposta inviata con questo token è firmata con il tuo username e verificata per licenza CC BY 4.0. Nulla viene pubblicato automaticamente: la bozza entra in coda di revisione e i punti reputazione arrivano solo dopo l’approvazione umana.</p>
      </article>

      <article class="api-card api-card-wide">
        <h2>${ICONS.dataset}<span>Endpoint principali</span></h2>
        <div class="api-table-wrap">
          <table class="api-table">
            <thead><tr><th>Metodo</th><th>Path</th><th>Accesso</th><th>Descrizione</th></tr></thead>
            <tbody>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/guide</code></td><td>Pubblico</td><td>Specifica machine-readable, schema canonico e regole CC BY 4.0.</td></tr>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/tasks</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Attività aperte da tradurre o creare (filtri <code>locale</code>, <code>course</code>, <code>level</code>).</td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submit</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Invio singolo o batch (max 25) con verifica provenance e licenza.</td></tr>
              <tr><td><span class="http-badge http-get">GET</span></td><td><code>/api/contrib/submissions</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Elenco contributi con affidabilità bayesiana della comunità.</td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submissions/:id/vote</code></td><td>Bearer / <code>pg_pat_*</code></td><td>Voto pesato della comunità (<code>approve</code> / <code>reject</code>, vietato l’autovoto).</td></tr>
              <tr><td><span class="http-badge http-post">POST</span></td><td><code>/api/contrib/submissions/:id/decision</code></td><td>Docente / Editor / Admin</td><td>Verdetto finale che aggiorna XP, credibilità, Elo e catena di fiducia a 2 salti.</td></tr>
            </tbody>
          </table>
        </div>
      </article>

      <article class="api-card api-card-wide">
        <h2>${ICONS.license}<span>Verifica CC BY 4.0 &amp; punteggio API</span></h2>
        <ul>
          <li><strong>Licenze compatibili</strong>: gli invii tramite <code>POST /api/contrib/submit</code> accettano solo output <code>CC-BY-4.0</code> o <code>CC0-1.0</code>. Fonti adattate con restrizioni <code>NC</code>, <code>ND</code>, <code>SA</code> o protette da copyright vengono bloccate automaticamente. Vedi i termini completi in <a href="../licenses/index.html">Licenze</a>.</li>
          <li><strong>Saggezza della folla + Elo</strong>: ogni voto inviato via API pesa in base a credibilità (<code>0.4–3.0</code>) ed Elo (<code>400–2400</code>, partenza <code>1000</code>). I verdetti dei docenti calibrano i rating e propagano piccoli aggiornamenti fino a 2 salti lungo i co-voti storici. Dettagli in <a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/REPUTATION.md" target="_blank" rel="noopener noreferrer">docs/REPUTATION.md ↗</a>.</li>
        </ul>
      </article>
    </section>`
  const extraScript = `(function () {
    const status = document.getElementById('api-copy-status')
    document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const target = document.getElementById(btn.dataset.copyTarget)
        if (!target) return
        try {
          await navigator.clipboard.writeText(target.textContent || '')
          btn.classList.add('is-copied')
          if (status) status.textContent = 'Copiato'
          setTimeout(function () {
            btn.classList.remove('is-copied')
            if (status) status.textContent = ''
          }, 1600)
        } catch {
          const range = document.createRange()
          range.selectNodeContents(target)
          const sel = window.getSelection()
          sel.removeAllRanges()
          sel.addRange(range)
          if (status) status.textContent = 'Seleziona il testo per copiarlo manualmente.'
        }
      })
    })
  })()`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · API & LLM',
    crumb: 'API & LLM',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    extraCssFiles: ['scripts/ui/code-preview.css'],
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
