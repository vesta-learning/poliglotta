// Generates the public Poliglotta Accessibility Statement page (dist/accessibility/index.html).
// Uses renderStaticPage, data-localized-page, and DOM textContent updates.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { ACCESSIBILITY_COPY } from './i18n/accessibility-i18n.mjs'
import { escapeHtml } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const PAGE_CSS = `
.a11y-hero {
  padding-block: 1.25rem 0.75rem;
  margin-bottom: 1.35rem;
  display: grid;
  gap: 0.65rem;
}
.a11y-hero-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.a11y-hero h1 {
  font: normal clamp(2rem, 4.4vw, 3.1rem)/1.1 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0;
}
.a11y-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  border: 1px solid var(--accent);
  color: var(--accent);
  background: var(--surface);
  font: 700 0.78rem/1.2 var(--font-sans);
  letter-spacing: 0.02em;
}
.a11y-intro {
  margin: 0;
  max-width: 68ch;
  color: var(--muted);
  font-size: 1.02rem;
  line-height: 1.55;
}
.a11y-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
  margin-bottom: 2rem;
}
.a11y-card {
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
.a11y-card-wide {
  grid-column: 1 / -1;
}
.a11y-card h2 {
  font: normal 1.35rem/1.2 var(--font-serif);
  margin: 0;
}
.a11y-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.95rem;
  line-height: 1.55;
}
.a11y-list {
  margin: 0;
  padding-inline-start: 1.2rem;
  display: grid;
  gap: 0.45rem;
  font-size: 0.94rem;
  line-height: 1.5;
  color: var(--ink);
}
.a11y-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
  margin-top: 0.25rem;
}
.a11y-meta-item {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-inline-start: 4px solid var(--accent);
  border-radius: 0.65rem;
  padding: 0.85rem 1rem;
  display: grid;
  gap: 0.3rem;
}
.a11y-meta-item dt {
  font: 700 0.82rem/1.2 var(--font-sans);
  color: var(--ink);
}
.a11y-meta-item dd {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--muted);
}
.a11y-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.25rem;
}
.a11y-btn {
  display: inline-flex;
  align-items: center;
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
.a11y-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
.a11y-btn-primary {
  border-color: var(--accent);
  color: var(--accent);
}
@media (max-width: 52rem) {
  .a11y-grid,
  .a11y-meta {
    grid-template-columns: minmax(0, 1fr);
  }
  .a11y-card {
    padding: 1rem;
  }
}
`

const REPORT_ISSUE_URL =
  'https://github.com/vesta-learning/poliglotta/issues/new?labels=accessibility'

export async function exportAccessibilityPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'accessibility')
  await mkdir(outDir, { recursive: true })
  const text = ACCESSIBILITY_COPY.it
  const t = (key, tag = 'span', cls = '') =>
    `<${tag}${cls ? ` class="${cls}"` : ''} data-a11y="${key}">${escapeHtml(text[key])}</${tag}>`

  const bodyHtml = `<section class="a11y-hero" data-localized-page>
      <div class="a11y-hero-head">
        ${t('title', 'h1')}
        ${t('conformanceBadge', 'span', 'a11y-badge')}
      </div>
      ${t('intro', 'p', 'a11y-intro')}
    </section>
    <section class="a11y-grid">
      <article class="a11y-card a11y-card-wide">
        ${t('conformanceTitle', 'h2')}
        ${t('conformanceBody', 'p')}
        <dl class="a11y-meta">
          <div class="a11y-meta-item">
            ${t('stdLabel', 'dt')}
            ${t('stdValue', 'dd')}
          </div>
          <div class="a11y-meta-item">
            ${t('contrastLabel', 'dt')}
            ${t('contrastValue', 'dd')}
          </div>
          <div class="a11y-meta-item">
            ${t('motionLabel', 'dt')}
            ${t('motionValue', 'dd')}
          </div>
        </dl>
      </article>
      <article class="a11y-card">
        ${t('keyboardTitle', 'h2')}
        ${t('keyboardBody', 'p')}
        <ul class="a11y-list">
          ${['kbSkip', 'kbTab', 'kbEsc', 'kbArrows'].map((k) => t(k, 'li')).join('')}
        </ul>
      </article>
      <article class="a11y-card">
        ${t('rtlTitle', 'h2')}
        ${t('rtlBody', 'p')}
        ${t('srTitle', 'h2')}
        ${t('srBody', 'p')}
      </article>
      <article class="a11y-card a11y-card-wide">
        ${t('ergoTitle', 'h2')}
        ${t('ergoBody', 'p')}
      </article>
      <article class="a11y-card a11y-card-wide">
        ${t('feedbackTitle', 'h2')}
        ${t('feedbackBody', 'p')}
        <div class="a11y-actions">
          <a class="a11y-btn a11y-btn-primary" href="${REPORT_ISSUE_URL}" target="_blank" rel="noopener noreferrer">${t('reportCta')}</a>
          <a class="a11y-btn" href="../index.html">${t('backHome')}</a>
        </div>
      </article>
    </section>`

  const extraScript = `window.addEventListener('poliglotta:language', function(event) {
    var copy = ${JSON.stringify(ACCESSIBILITY_COPY)}[event.detail]
    if (!copy) return
    document.querySelectorAll('[data-a11y]').forEach(function(node) {
      var val = copy[node.dataset.a11y]
      if (typeof val === 'string') node.textContent = val
    })
    document.title = copy.title
    var crumb = document.querySelector('.crumb-current')
    if (crumb) crumb.textContent = copy.crumb
  })`

  const html = await renderStaticPage({
    baseDir,
    title: text.title,
    description: 'Dichiarazione di accessibilità di Poliglotta: supporto tastiera, modalità ad alto contrasto, dislessia, daltonismo e riduzione del movimento.',
    canonicalPath: '/accessibility/',
    crumb: text.crumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml,
    extraScript,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
