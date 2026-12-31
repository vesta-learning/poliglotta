// Generates the public "For Teachers & Reviewers" page (dist/teachers/index.html).
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { TEACHERS_I18N } from './i18n/teachers-i18n.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.tch-wrap { max-width: 54rem; margin: 0 auto; padding: 1.5rem 0 3rem; display: grid; gap: 1.35rem; }
.tch-hero { display: grid; gap: 0.65rem; border-bottom: 1px solid var(--rule); padding-bottom: 1.25rem; }
.tch-hero h1 { font: normal clamp(2rem, 4.4vw, 2.95rem)/1.08 var(--font-serif); letter-spacing: -0.025em; margin: 0; }
.tch-hero p { margin: 0; color: var(--muted); font-size: 1rem; line-height: 1.6; max-width: 48rem; }
.tch-card { background: var(--card); border: 1px solid var(--rule); border-inline-start: 4px solid var(--cefr-b1); border-radius: 0.85rem; padding: 1.35rem 1.5rem; display: grid; gap: 0.75rem; }
.tch-card h2 { font: normal 1.35rem/1.2 var(--font-serif); margin: 0; color: var(--ink); }
.tch-card p, .tch-card li { margin: 0; color: var(--ink); font-size: 0.94rem; line-height: 1.6; }
.tch-card ul { margin: 0; padding-inline-start: 1.25rem; display: grid; gap: 0.4rem; }
.tch-card a { color: var(--accent); text-underline-offset: 0.2em; }
.tch-actions { display: flex; flex-wrap: wrap; gap: 0.65rem; margin-top: 0.35rem; }
.tch-btn { display: inline-flex; align-items: center; padding: 0.5rem 0.95rem; border-radius: 0.5rem; border: 1px solid var(--rule); background: var(--surface); color: var(--ink) !important; font: 600 0.88rem/1.2 var(--font-sans); text-decoration: none !important; }
.tch-btn:hover { border-color: var(--accent); color: var(--accent) !important; }
.tch-btn.is-primary { background: var(--accent); border-color: var(--accent); color: #141c2a !important; }
`

function buildBody() {
  const t = TEACHERS_I18N.it
  return `
<div class="tch-wrap" data-localized-page>
  <section class="tch-hero">
    <h1 data-tch="h1">${t.h1}</h1>
    <p data-tch="lead">${t.lead}</p>
    <div class="tch-actions">
      <a class="tch-btn is-primary" href="../dashboard/index.html" data-tch="ctaDashboard">${t.ctaDashboard}</a>
      <a class="tch-btn" href="../governance/index.html" data-tch="ctaGovernance">${t.ctaGovernance}</a>
      <a class="tch-btn" href="../rules/index.html" data-tch="ctaRules">${t.ctaRules}</a>
    </div>
  </section>

  <section class="tch-card">
    <h2 data-tch="s1Title">${t.s1Title}</h2>
    <p data-tch="s1Body">${t.s1Body}</p>
  </section>

  <section class="tch-card">
    <h2 data-tch="s2Title">${t.s2Title}</h2>
    <ul>
      <li data-tch="s2Li1">${t.s2Li1}</li>
      <li data-tch="s2Li2">${t.s2Li2}</li>
      <li data-tch="s2Li3">${t.s2Li3}</li>
      <li data-tch="s2Li4">${t.s2Li4}</li>
    </ul>
  </section>

  <section class="tch-card">
    <h2 data-tch="s3Title">${t.s3Title}</h2>
    <p data-tch="s3Body">${t.s3Body}</p>
  </section>

  <section class="tch-card">
    <h2 data-tch="s4Title">${t.s4Title}</h2>
    <p><span data-tch="s4Body">${t.s4Body}</span> <a href="mailto:teachers@poliglotta.org">teachers@poliglotta.org</a>.</p>
  </section>
</div>
`
}

const TEACHERS_SCRIPT = `(function () {
  var dict = ${JSON.stringify(TEACHERS_I18N)};
  function localize(code) {
    var t = dict[code] || dict.it;
    document.title = t.pageTitle;
    var crumb = document.querySelector('.crumb-current');
    if (crumb) crumb.textContent = t.crumb;
    document.querySelectorAll('[data-tch]').forEach(function (el) {
      var k = el.getAttribute('data-tch');
      if (Object.hasOwn(t, k)) el.textContent = t[k];
    });
  }
  window.addEventListener('poliglotta:language', function (e) { localize(e.detail); });
  localize(document.documentElement.lang || 'it');
})();`

export async function exportTeachersPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'teachers')
  await mkdir(outDir, { recursive: true })
  const html = await renderStaticPage({
    baseDir,
    title: TEACHERS_I18N.it.pageTitle,
    description: 'Collabora come docente o revisore linguistico su Poliglotta: linee guida editoriali, accordo CC BY 4.0 e strumenti online di revisione.',
    canonicalPath: '/teachers/',
    crumb: TEACHERS_I18N.it.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: buildBody(),
    extraScript: TEACHERS_SCRIPT,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
