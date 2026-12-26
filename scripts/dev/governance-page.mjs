// Generates the public Editorial Governance & Quality Standard page (dist/governance/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.gov-wrap { max-width: 56rem; margin: 0 auto; padding: 1.5rem 0 3rem; display: grid; gap: 1.5rem; }
.gov-hero { display: grid; gap: 0.6rem; border-bottom: 1px solid var(--rule); padding-bottom: 1.25rem; }
.gov-hero h1 { font: normal clamp(2rem, 4.4vw, 3rem)/1.08 var(--font-serif); letter-spacing: -0.025em; margin: 0; }
.gov-hero p { margin: 0; color: var(--muted); font-size: 1rem; line-height: 1.6; max-width: 48rem; }
.gov-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.85rem; }
.gov-card h2 { font: normal 1.45rem/1.2 var(--font-serif); margin: 0; color: var(--ink); }
.gov-card p, .gov-card li { margin: 0; color: var(--ink); font-size: 0.94rem; line-height: 1.58; }
.gov-card ul, .gov-card ol { margin: 0; padding-inline-start: 1.3rem; display: grid; gap: 0.45rem; }
.gov-table-wrap { overflow-x: auto; }
.gov-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.gov-table th, .gov-table td { text-align: start; padding: 0.6rem 0.7rem; border-bottom: 1px solid var(--rule); vertical-align: top; }
.gov-table th { font: 700 0.74rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.gov-pill { display: inline-flex; white-space: nowrap; padding: 0.22rem 0.58rem; border-radius: 999px; font: 700 0.7rem/1 var(--font-mono); text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid var(--rule); }
.gov-pill.is-draft { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 45%, var(--rule)); background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
.gov-pill.is-sourced { color: var(--brand); border-color: color-mix(in srgb, var(--brand) 45%, var(--rule)); background: color-mix(in srgb, var(--brand) 10%, var(--surface)); }
.gov-pill.is-verified { color: var(--good); border-color: color-mix(in srgb, var(--good) 45%, var(--rule)); background: color-mix(in srgb, var(--good) 10%, var(--surface)); }
.gov-links { display: flex; flex-wrap: wrap; gap: 0.65rem; }
.gov-link { display: inline-flex; align-items: center; padding: 0.45rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); text-decoration: none; font: 600 0.86rem/1.2 var(--font-sans); }
.gov-link:hover { border-color: var(--accent); color: var(--accent); }
`

const BODY_HTML = `
<div class="gov-wrap">
  <section class="gov-hero">
    <h1>Standard Editoriale &amp; Governance</h1>
    <p>Come Poliglotta distingue bozze da contenuti verificati, chi controlla cosa, quali fonti sono accettate e come manteniamo la piattaforma aperta, citabile e priva di lock-in nel lungo periodo.</p>
  </section>

  <section class="gov-card">
    <h2>1. Stati editoriali trasparenti</h2>
    <p>Ogni lezione ed esercizio dichiara apertamente il proprio livello di revisione. Nessun contenuto senza valutazioni mostra un falso punteggio di confidenza del 50%: se non ci sono verifiche, lo stato è esplicitamente <strong>Non verificato</strong>.</p>
    <div class="gov-table-wrap">
      <table class="gov-table">
        <thead>
          <tr><th>Stato</th><th>Significato</th><th>Come ci arriva</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><span class="gov-pill is-draft">Bozza</span></td>
            <td>Contenuto iniziale (anche assistito da IA) non ancora revisionato da esseri umani.</td>
            <td>Stato iniziale di ogni nuovo elemento.</td>
          </tr>
          <tr>
            <td><span class="gov-pill is-sourced">Verificato · Fonti</span></td>
            <td>Voce supportata da riferimenti linguistici aperti e controllabili (modello Wikipedia).</td>
            <td>Citazione di almeno una fonte verificabile e compatibile CC BY 4.0.</td>
          </tr>
          <tr>
            <td><span class="gov-pill is-verified">Verificato</span></td>
            <td>Contenuto approvato esplicitamente da almeno un docente/revisore umano.</td>
            <td>Verdetto indipendente di un docente verificato manualmente dall'amministratore.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="gov-card">
    <h2>2. Chi revisiona cosa</h2>
    <div class="gov-table-wrap">
      <table class="gov-table">
        <thead>
          <tr><th>Ruolo</th><th>Responsabilità</th><th>Verifica</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Studente / Ospite</strong></td><td>Studia senza account, esporta backup JSON e Anki TSV, segnala errori o propone fonti (con login).</td><td>Accesso pubblico</td></tr>
          <tr><td><strong>Contributore</strong></td><td>Vota proposte della comunità, propone correzioni e traduzioni.</td><td>5 voti allineati confermati</td></tr>
          <tr><td><strong>Moderatore</strong></td><td>Consulta attività e code di segnalazione, tutela la qualità comunitaria.</td><td>Nomina amministratore</td></tr>
          <tr><td><strong>Editor</strong></td><td>Modifica contenuti in Markdown, integra fonti e controlla forma/coerenza.</td><td>Nomina amministratore</td></tr>
          <tr><td><strong>Docente (Teacher)</strong></td><td>Valida correttezza linguistica, esempi, distrattori e verdetti finali.</td><td><strong>Approvazione manuale privata</strong> del titolare del progetto</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="gov-card">
    <h2>3. Criteri di accettazione e rifiuto</h2>
    <ul>
      <li><strong>Spiegazioni grammaticali:</strong> regole concise, 3–5 esempi autentici, errori tipici per parlanti L1, contrasto con forme simili e fonti verificabili in fondo alla pagina (<code>## Fonti</code>).</li>
      <li><strong>Domande a scelta multipla (MCQ):</strong> gli esami richiedono <strong>4–5 opzioni</strong> (una chiave univoca + 3–4 distrattori realistici). Le domande a 2 opzioni vengono eliminate dagli esami perché il 50% di probabilità casuale riduce l'affidabilità.</li>
      <li><strong>Feedback didattico:</strong> ogni item di verifica dovrebbe fornire spiegazione strutturata (perché funziona, errore tipico, regola chiave, consiglio rapido).</li>
      <li><strong>Rifiuto immediato:</strong> testi copiati da libri di testo o banche d'esame protette da copyright, licenze NC/SA non autorizzate mescolate nei dataset CC BY 4.0, o traduzioni silenziosamente sostituite dall'inglese.</li>
      <li><strong>Separazione ricerca:</strong> i corpus di ricerca (es. UniversalCEFR) restano fisicamente separati dai dataset pubblici finché gli autori non concedono esplicita autorizzazione.</li>
    </ul>
  </section>

  <section class="gov-card">
    <h2>4. Impegni di cultura libera &amp; longevità</h2>
    <ul>
      <li><strong>Guest-first:</strong> studio completo, backup JSON versionato, esportazione Anki TSV e download SQLite/JSON funzionano senza registrarsi.</li>
      <li><strong>Doppia licenza trasparente:</strong> codice <strong>MIT</strong>, contenuti educativi e dataset <strong>CC BY 4.0</strong>.</li>
      <li><strong>Cataloghi append-only &amp; backup duraturi:</strong> gli identificatori degli esercizi non vengono mai riutilizzati; ogni release di dataset segue versionamento semantico (con archiviazione DOI gratuita su Zenodo pianificata nel Kanban).</li>
    </ul>
    <div class="gov-links">
      <a class="gov-link" href="../contribute/index.html">Come contribuire</a>
      <a class="gov-link" href="../licenses/index.html">Licenze</a>
      <a class="gov-link" href="../roadmap/index.html">Roadmap &amp; Kanban</a>
      <a class="gov-link" href="../downloads/index.html">Download &amp; Dataset</a>
    </div>
  </section>
</div>
`

export async function exportGovernancePage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'governance')
  await mkdir(outDir, { recursive: true })
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Standard Editoriale & Governance',
    crumb: 'Governance',
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: BODY_HTML,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
