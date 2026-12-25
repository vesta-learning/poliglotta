// Generates the public Poliglotta Manifesto and License pages.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { MISSION_COPY } from '../ui/mission-copy.mjs'
import { ICONS, escapeHtml } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const HEADING_ICONS = {
  mission:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  community:
    '<svg class="ms-heading-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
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

// The credits file uses headings, paragraphs, lists and source links only.
function renderCredits(markdown) {
  function inline(line) {
    return escapeHtml(line).replace(/\[([^\]]+)\]\((https:\/\/[^)]+|[a-zA-Z0-9_./-]+)\)/g, (_, title, path) => {
      const url = path.startsWith('https://') ? path : 'https://github.com/vesta-learning/poliglotta/blob/main/' + path
      return `<a href="${url}">${title}</a>`
    })
  }
  return markdown.trim().split(/\n\n+/).map(block => {
    if (block.startsWith('# ')) return ''
    if (block.startsWith('### ')) return `<h4>${inline(block.slice(4))}</h4>`
    if (block.startsWith('## ')) return `<h3>${inline(block.slice(3))}</h3>`
    if (block.startsWith('- ')) return '<ul>' + block.split('\n').map(line => '<li>' + inline(line.slice(2)) + '</li>').join('') + '</ul>'
    return `<p>${inline(block)}</p>`
  }).join('\n')
}

export async function exportMissionPage(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'mission')
  await mkdir(outDir, { recursive: true })
  const credits = await readFile(join(baseDir, 'CONTRIBUTORS.md'), 'utf8')
  const text = MISSION_COPY.it
  const t = (key, tag = 'span') => `<${tag} data-mission="${key}">${escapeHtml(text[key])}</${tag}>`
  const bodyHtml = `<section class="ms-hero">${t('title','h1')}</section>
    <section class="ms-grid">
      <article class="ms-card"><h2>${HEADING_ICONS.mission}${t('mission')}</h2><ul class="ms-list">${['open','privacy','study','independent'].map(k=>t(k,'li')).join('')}</ul></article>
      <article class="ms-card"><h2>${HEADING_ICONS.community}${t('community')}</h2><ul class="ms-list">${['contribute','ranking','portable'].map(k=>t(k,'li')).join('')}</ul></article>
      <article class="ms-card ms-card-wide"><h2>${HEADING_ICONS.author}${t('author')}</h2>${t('authorBody','p')}${t('thanks','p')}<div class="ms-actions"><a class="ms-btn" href="https://pierspad.com" target="_blank" rel="noopener noreferrer"><img class="footer-avatar" src="../pierspad.webp" alt="" width="18" height="18">${t('visit')}</a><a class="ms-btn" href="https://github.com/vesta-learning/poliglotta/graphs/contributors" target="_blank" rel="noopener noreferrer">${ICONS.github}${t('contributors')}</a></div>
        <details class="ms-credits"><summary>CONTRIBUTORS.md · EN</summary>
          <div lang="en" dir="ltr">${renderCredits(credits)}</div>
        </details>
      </article>
    </section>`
  const html = await renderStaticPage({
    baseDir,
    title: text.title,
    crumb: 'Manifesto',
    rootPrefix: '..',
    pageCss: PAGE_CSS + '.ms-credits summary{cursor:pointer;color:var(--accent);font-weight:600;padding-block:1rem}.ms-credits li{margin-block:.45rem}.ms-credits h3{margin-top:1.75rem}',
    bodyHtml,
    extraScript: `window.addEventListener('poliglotta:language', function(event) {
      var copy = ${JSON.stringify(MISSION_COPY)}[event.detail]
      if (!copy) return
      document.querySelectorAll('[data-mission]').forEach(function(node) { node.textContent = copy[node.dataset.mission] })
      document.title = copy.title
      document.querySelector('.crumb-current').textContent = copy.crumb
    })`,
  })
  await writeFile(join(outDir, 'index.html'), html)

  const licenseDir = join(baseDir, 'dist', 'licenses')
  await mkdir(licenseDir, { recursive: true })
  const licenseHtml = await renderStaticPage({
    baseDir,
    title: text.licenses,
    crumb: text.licenseCrumb,
    rootPrefix: '..',
    pageCss: PAGE_CSS,
    bodyHtml: `<section class="ms-hero">${t('licenses','h1')}</section>
      <section class="ms-grid">
      <article id="license" class="ms-card ms-card-wide">${t('licenseIntro','p')}
        <div class="ms-license-grid">
          <div class="ms-license-box"><strong>${HEADING_ICONS.cc}${t('content')}</strong>${t('contentBody','p')}<ul><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/content"><code>content/</code></a></li><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/locales"><code>locales/</code></a></li><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/sources"><code>sources/</code></a></li><li><a href="../downloads/index.html"><code>dist/downloads/ · JSON + SQLite</code></a></li></ul><div class="ms-license-links"><a href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noopener noreferrer">${t('ccLink')}</a><a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/LICENSE-CONTENT.md" target="_blank" rel="noopener noreferrer">LICENSE-CONTENT.md ↗</a></div></div>
          <div class="ms-license-box"><strong>${HEADING_ICONS.code}${t('software')}</strong>${t('softwareBody','p')}<ul><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/apps"><code>apps/</code></a></li><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/packages"><code>packages/</code></a></li><li><a href="https://github.com/vesta-learning/poliglotta/tree/main/scripts"><code>scripts/</code></a></li></ul><div class="ms-license-links"><a href="https://opensource.org/license/mit" target="_blank" rel="noopener noreferrer">${t('mitLink')}</a><a href="https://github.com/vesta-learning/poliglotta/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">LICENSE ↗</a></div></div>
        </div>${t('sources','p')}<a href="https://github.com/vesta-learning/poliglotta/blob/main/sources/common/ATTRIBUTIONS.md" target="_blank" rel="noopener noreferrer"><code>GitHub · ATTRIBUTIONS.md ↗</code></a>
      </article>
      </section>`,
    extraScript: `window.addEventListener('poliglotta:language', function(event) {
      var copy = ${JSON.stringify(MISSION_COPY)}[event.detail]
      if (!copy) return
      document.querySelectorAll('[data-mission]').forEach(function(node) { node.textContent = copy[node.dataset.mission] })
      document.title = copy.licenses
      document.querySelector('.crumb-current').textContent = copy.licenseCrumb
    })`,
  })
  await writeFile(join(licenseDir, 'index.html'), licenseHtml)
}
