// Generates the public Editorial Governance & Quality Standard page (dist/governance/index.html)
// with live build-time transparency metrics read from docs/tracker.sqlite and sources/.
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { GOVERNANCE_I18N } from './i18n/governance-i18n.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.gov-wrap { max-width: 56rem; margin: 0 auto; padding: 1.5rem 0 3rem; display: grid; gap: 1.5rem; }
.gov-hero { display: grid; gap: 0.6rem; border-bottom: 1px solid var(--rule); padding-bottom: 1.25rem; }
.gov-hero h1 { font: normal clamp(2rem, 4.4vw, 3rem)/1.08 var(--font-serif); letter-spacing: -0.025em; margin: 0; }
.gov-hero p { margin: 0; color: var(--muted); font-size: 1rem; line-height: 1.6; max-width: 48rem; }
.gov-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.85rem; }
.gov-kpi { background: var(--surface); border: 1px solid var(--rule); border-radius: 0.7rem; padding: 0.9rem 1rem; display: grid; gap: 0.25rem; }
.gov-kpi strong { font: 700 1.45rem/1.1 var(--font-serif); color: var(--ink); }
.gov-kpi span { font: 600 0.75rem/1.3 var(--font-sans); color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
.gov-card { background: var(--card); border: 1px solid var(--rule); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.85rem; }
.gov-card h2 { font: normal 1.45rem/1.2 var(--font-serif); margin: 0; color: var(--ink); }
.gov-card p, .gov-card li { margin: 0; color: var(--ink); font-size: 0.94rem; line-height: 1.58; }
.gov-card ul, .gov-card ol { margin: 0; padding-inline-start: 1.3rem; display: grid; gap: 0.45rem; }
.gov-table-wrap { overflow-x: auto; }
.gov-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.gov-table th, .gov-table td { text-align: start; padding: 0.6rem 0.7rem; border-bottom: 1px solid var(--rule); vertical-align: top; }
.gov-table th { font: 700 0.74rem/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.gov-pill { display: inline-flex; white-space: nowrap; padding: 0.22rem 0.58rem; border-radius: 999px; font: 700 0.7rem/1 var(--font-mono); text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid var(--rule); }
.gov-pill.is-draft { color: var(--accent); border-color: var(--accent); background: rgba(173, 55, 30, 0.1); }
.gov-pill.is-sourced { color: var(--brand); border-color: var(--brand); background: rgba(21, 44, 83, 0.1); }
.gov-pill.is-verified { color: var(--good); border-color: var(--good); background: rgba(29, 122, 70, 0.1); }
.gov-links { display: flex; flex-wrap: wrap; gap: 0.65rem; }
.gov-link { display: inline-flex; align-items: center; padding: 0.45rem 0.9rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink); text-decoration: none; font: 600 0.86rem/1.2 var(--font-sans); }
.gov-link:hover { border-color: var(--accent); color: var(--accent); }
`

function collectTransparencyMetrics(baseDir) {
  let totalLessons = 0
  let draftLessons = 0
  let openTasks = 0
  let doneTasks = 0
  let assessmentItems = 0

  const trackerPath = join(baseDir, 'docs', 'tracker.sqlite')
  if (existsSync(trackerPath)) {
    const db = new DatabaseSync(trackerPath, { readOnly: true })
    try {
      totalLessons = Number(db.prepare("SELECT COUNT(*) AS n FROM lesson_enrichment WHERE language = 'en'").get()?.n) || 0
      let reviewedLessons = 0
      try {
        reviewedLessons = Number(
          db.prepare(
            "SELECT COUNT(DISTINCT id) AS n FROM editorial_matrix WHERE course = 'en' AND kind = 'lesson' AND state = 'approved'",
          ).get()?.n,
        ) || 0
      } catch {}
      draftLessons = Math.max(0, totalLessons - reviewedLessons)
      openTasks = Number(db.prepare("SELECT COUNT(*) AS n FROM roadmap_tasks WHERE status != 'done'").get()?.n) || 0
      doneTasks = Number(db.prepare("SELECT COUNT(*) AS n FROM roadmap_tasks WHERE status = 'done'").get()?.n) || 0
    } finally {
      db.close()
    }
  }

  const pgBankPath = join(baseDir, 'sources', 'en', 'assessments', 'poliglotta-en.json')
  if (existsSync(pgBankPath)) {
    try {
      const bank = JSON.parse(readFileSync(pgBankPath, 'utf8'))
      assessmentItems = Array.isArray(bank.items) ? bank.items.length : 0
    } catch {}
  }

  return {
    totalLessons,
    reviewedLessons: Math.max(0, totalLessons - draftLessons),
    draftLessons,
    assessmentItems,
    openTasks,
    doneTasks,
  }
}

function buildBodyHtml(metrics) {
  const t = GOVERNANCE_I18N.it
  return `
<div class="gov-wrap" data-localized-page>
  <section class="gov-hero">
    <h1 data-gov="h1">${t.h1}</h1>
    <p data-gov="lead">${t.lead}</p>
  </section>

  <section class="gov-card" aria-labelledby="gov-metrics-heading">
    <h2 id="gov-metrics-heading" data-gov="metricsHeading">${t.metricsHeading}</h2>
    <div class="gov-kpi-grid">
      <div class="gov-kpi"><strong>${metrics.totalLessons}</strong><span data-gov="kpiLessons">${t.kpiLessons}</span></div>
      <div class="gov-kpi"><strong>${metrics.reviewedLessons}</strong><span data-gov="kpiReviewed">${t.kpiReviewed}</span></div>
      <div class="gov-kpi"><strong>${metrics.draftLessons}</strong><span data-gov="kpiDraft">${t.kpiDraft}</span></div>
      <div class="gov-kpi"><strong>${metrics.assessmentItems}</strong><span data-gov="kpiAssessments">${t.kpiAssessments}</span></div>
      <div class="gov-kpi"><strong>${metrics.doneTasks} / ${metrics.openTasks + metrics.doneTasks}</strong><span data-gov="kpiTasks">${t.kpiTasks}</span></div>
    </div>
    <p><span data-gov="metricsNoteA">${t.metricsNoteA}</span><strong data-gov="metricsNoteStrong">${t.metricsNoteStrong}</strong><span data-gov="metricsNoteB">${t.metricsNoteB}</span></p>
  </section>

  <section class="gov-card">
    <h2 data-gov="s1Title">${t.s1Title}</h2>
    <div class="gov-table-wrap">
      <table class="gov-table">
        <thead>
          <tr><th data-gov="s1Th1">${t.s1Th1}</th><th data-gov="s1Th2">${t.s1Th2}</th><th data-gov="s1Th3">${t.s1Th3}</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><span class="gov-pill is-draft" data-gov="pillDraft">${t.pillDraft}</span></td>
            <td data-gov="s1R1D">${t.s1R1D}</td>
            <td data-gov="s1R1H">${t.s1R1H}</td>
          </tr>
          <tr>
            <td><span class="gov-pill is-sourced" data-gov="pillSourced">${t.pillSourced}</span></td>
            <td data-gov="s1R2D">${t.s1R2D}</td>
            <td data-gov="s1R2H">${t.s1R2H}</td>
          </tr>
          <tr>
            <td><span class="gov-pill is-verified" data-gov="pillVerified">${t.pillVerified}</span></td>
            <td data-gov="s1R3D">${t.s1R3D}</td>
            <td><span data-gov="s1R3HA">${t.s1R3HA}</span><code>teacher</code><span data-gov="s1R3HB">${t.s1R3HB}</span><code>admin</code><span data-gov="s1R3HC">${t.s1R3HC}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="gov-card">
    <h2 data-gov="s2Title">${t.s2Title}</h2>
    <div class="gov-table-wrap">
      <table class="gov-table">
        <thead>
          <tr><th data-gov="s2Th1">${t.s2Th1}</th><th data-gov="s2Th2">${t.s2Th2}</th><th data-gov="s2Th3">${t.s2Th3}</th><th data-gov="s2Th4">${t.s2Th4}</th></tr>
        </thead>
        <tbody>
          <tr><td><strong data-gov="r1Role">${t.r1Role}</strong></td><td><code>1.0</code></td><td data-gov="r1Resp">${t.r1Resp}</td><td data-gov="r1Ver">${t.r1Ver}</td></tr>
          <tr><td><strong data-gov="r2Role">${t.r2Role}</strong></td><td><code>1.5</code></td><td data-gov="r2Resp">${t.r2Resp}</td><td data-gov="r2Ver">${t.r2Ver}</td></tr>
          <tr><td><strong data-gov="r3Role">${t.r3Role}</strong></td><td><code>1.5</code></td><td data-gov="r3Resp">${t.r3Resp}</td><td data-gov="r3Ver">${t.r3Ver}</td></tr>
          <tr><td><strong data-gov="r4Role">${t.r4Role}</strong></td><td><code>2.0</code></td><td><span data-gov="r4RespA">${t.r4RespA}</span><strong data-gov="r4RespStrong">${t.r4RespStrong}</strong><span data-gov="r4RespB">${t.r4RespB}</span></td><td data-gov="r4Ver">${t.r4Ver}</td></tr>
          <tr><td><strong data-gov="r5Role">${t.r5Role}</strong></td><td><code>3.0</code></td><td><span data-gov="r5RespA">${t.r5RespA}</span><code>teacher_verdicts</code><span data-gov="r5RespB">${t.r5RespB}</span></td><td><strong data-gov="r5VerStrong">${t.r5VerStrong}</strong><span data-gov="r5VerB">${t.r5VerB}</span></td></tr>
          <tr><td><strong data-gov="r6Role">${t.r6Role}</strong></td><td><code>3.0</code></td><td data-gov="r6Resp">${t.r6Resp}</td><td data-gov="r6Ver">${t.r6Ver}</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="gov-card">
    <h2 data-gov="s3Title">${t.s3Title}</h2>
    <p><span data-gov="s3PA">${t.s3PA}</span><strong data-gov="s3PStrong1">${t.s3PStrong1}</strong><span data-gov="s3PB">${t.s3PB}</span><code>study_xp</code><span data-gov="s3PC">${t.s3PC}</span><strong data-gov="s3PStrong2">${t.s3PStrong2}</strong><span data-gov="s3PD">${t.s3PD}</span></p>
    <ul>
      <li><strong data-gov="s3Li1A">${t.s3Li1A}</strong><span data-gov="s3Li1B">${t.s3Li1B}</span><strong data-gov="s3Li1C">${t.s3Li1C}</strong><span data-gov="s3Li1D">${t.s3Li1D}</span><strong data-gov="s3Li1E">${t.s3Li1E}</strong><span data-gov="s3Li1F">${t.s3Li1F}</span><strong data-gov="s3Li1G">${t.s3Li1G}</strong><span data-gov="s3Li1H">${t.s3Li1H}</span></li>
      <li><strong data-gov="s3Li2Lead">${t.s3Li2Lead}</strong><span data-gov="s3Li2Body">${t.s3Li2Body}</span></li>
    </ul>
  </section>

  <section class="gov-card">
    <h2 data-gov="s4Title">${t.s4Title}</h2>
    <ul>
      <li><strong data-gov="s4Li1Lead">${t.s4Li1Lead}</strong><span data-gov="s4Li1Mid">${t.s4Li1Mid}</span><code>## Fonti</code><span data-gov="s4Li1Tail">${t.s4Li1Tail}</span></li>
      <li><strong data-gov="s4Li2Lead">${t.s4Li2Lead}</strong><span data-gov="s4Li2Body">${t.s4Li2Body}</span></li>
      <li><strong data-gov="s4Li3Lead">${t.s4Li3Lead}</strong><span data-gov="s4Li3A">${t.s4Li3A}</span><strong>MIT</strong><span data-gov="s4Li3B">${t.s4Li3B}</span><strong>CC BY 4.0</strong><span data-gov="s4Li3C">${t.s4Li3C}</span></li>
    </ul>
    <div class="gov-links">
      <a class="gov-link" href="../teachers/index.html" data-gov="linkTeachers">${t.linkTeachers}</a>
      <a class="gov-link" href="../contribute/index.html" data-gov="linkContribute">${t.linkContribute}</a>
      <a class="gov-link" href="../licenses/index.html" data-gov="linkLicenses">${t.linkLicenses}</a>
      <a class="gov-link" href="../roadmap/index.html" data-gov="linkRoadmap">${t.linkRoadmap}</a>
      <a class="gov-link" href="../downloads/index.html" data-gov="linkDownloads">${t.linkDownloads}</a>
    </div>
  </section>
</div>
`
}

const GOVERNANCE_SCRIPT = `(function () {
  var dict = ${JSON.stringify(GOVERNANCE_I18N)};
  function localize(code) {
    var t = dict[code] || dict.it;
    document.title = t.pageTitle;
    var crumb = document.querySelector('.crumb-current');
    if (crumb) crumb.textContent = t.crumb;
    document.querySelectorAll('[data-gov]').forEach(function (el) {
      var k = el.getAttribute('data-gov');
      if (Object.hasOwn(t, k)) el.textContent = t[k];
    });
  }
  window.addEventListener('poliglotta:language', function (e) { localize(e.detail); });
  localize(document.documentElement.lang || 'it');
})();`

export async function exportGovernancePage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'governance')
  await mkdir(outDir, { recursive: true })
  const metrics = collectTransparencyMetrics(baseDir)
  const html = await renderStaticPage({
    baseDir,
    title: GOVERNANCE_I18N.it.pageTitle,
    description: 'Standard editoriale, metriche live di revisione, fonti verificabili e governance aperta di Poliglotta.',
    canonicalPath: '/governance/',
    crumb: GOVERNANCE_I18N.it.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: buildBodyHtml(metrics),
    extraScript: GOVERNANCE_SCRIPT,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
