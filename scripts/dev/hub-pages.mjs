// Generates the public hub & legal pages:
// - dist/project/index.html (Manifesto, Roadmap, Governance, Licenze)
// - dist/resources/index.html (Download & Dataset, API & Integrazione, Contribuisci, Guida Anki)
// - dist/rules/index.html (Community Rules, Privacy/GDPR, Licensing & Disclaimers)
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { PROJECT_I18N, RESOURCES_I18N, RULES_I18N } from './i18n/hub-i18n.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

const HUB_CSS = `
.hub-head {
  padding-block: 1.1rem 0.5rem;
  margin-bottom: 1.15rem;
}
.hub-head h1 {
  font: normal clamp(2rem, 4.4vw, 2.9rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0;
}
.hub-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
  margin: 0.75rem 0 2.5rem;
}
.hub-card {
  --card-tone: var(--accent);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.7rem;
  min-height: 9rem;
  text-align: center;
  padding: 1.75rem 1.4rem;
  background: var(--card);
  border: 1px solid var(--rule);
  border-top: 3px solid var(--card-tone);
  border-radius: 0.85rem;
  color: var(--ink);
  text-decoration: none;
  transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease;
}
.hub-card:hover {
  background: color-mix(in srgb, var(--card-tone) 6%, var(--surface));
  border-color: var(--card-tone);
  color: var(--ink);
  transform: translateY(-1px);
  text-decoration: none;
}
.hub-card[data-tone="a1"] { --card-tone: var(--cefr-a1); }
.hub-card[data-tone="a2"] { --card-tone: var(--cefr-a2); }
.hub-card[data-tone="b1"] { --card-tone: var(--cefr-b1); }
.hub-card[data-tone="b2"] { --card-tone: var(--cefr-b2); }
.hub-card[data-tone="c1"] { --card-tone: var(--cefr-c1); }
.hub-card[data-tone="c2"] { --card-tone: var(--cefr-c2); }
.hub-card svg {
  width: 1.9rem;
  height: 1.9rem;
  color: var(--card-tone);
  flex-shrink: 0;
}
.hub-card h2 {
  margin: 0;
  font: normal 1.4rem/1.2 var(--font-serif);
  color: var(--ink);
}
.rules-wrap {
  max-width: 54rem;
  margin: 0 auto;
  padding: 1.15rem 0 2.75rem;
  display: grid;
  gap: 1.25rem;
}
.rules-hero {
  display: grid;
  gap: 0.45rem;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 1rem;
}
.rules-hero h1 {
  font: normal clamp(2rem, 4.4vw, 2.85rem)/1.08 var(--font-serif);
  letter-spacing: -0.025em;
  margin: 0;
}
.rules-lead {
  margin: 0 auto 0.25rem;
  max-width: 46rem;
  text-align: center;
  color: var(--muted);
  font-size: 1rem;
  line-height: 1.6;
}
.rules-card {
  background: var(--card);
  border: 1px solid var(--rule);
  border-inline-start: 4px solid var(--accent);
  border-radius: 0.8rem;
  padding: 1.35rem 1.5rem;
  display: grid;
  gap: 0.7rem;
}
.rules-card[data-tone="privacy"] { border-inline-start-color: var(--cefr-a2); }
.rules-card[data-tone="license"] { border-inline-start-color: var(--cefr-b1); }
.rules-card[data-tone="disclaimer"] { border-inline-start-color: var(--cefr-c1); }
.rules-card h2 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font: normal 1.35rem/1.2 var(--font-serif);
  margin: 0;
  color: var(--ink);
}
.rules-card h2 svg {
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
  color: var(--ink);
}
.rules-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: 0.25rem;
}
.rules-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
  padding: 0.5rem 0.95rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink) !important;
  font: 600 0.88rem/1.2 var(--font-sans);
  text-decoration: none !important;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.rules-btn:hover {
  border-color: var(--accent);
  color: var(--accent) !important;
  background: var(--surface-hover);
}
.rules-btn svg {
  width: 1.05rem;
  height: 1.05rem;
  flex-shrink: 0;
}
.rules-card p,
.rules-card li {
  margin: 0;
  color: var(--ink);
  font-size: 0.94rem;
  line-height: 1.6;
}
.rules-card ul {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.4rem;
}
.rules-card a {
  color: var(--accent);
  text-underline-offset: 0.2em;
}
.rules-meta {
  font-size: 0.82rem;
  color: var(--muted);
}
@media (max-width: 44rem) {
  .hub-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
`

const HUB_ICONS = {
  mission: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  roadmap: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="16" y="4" width="5" height="14" rx="1.2"/></svg>',
  governance: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v5c0 5-3.5 9-8 9s-8-4-8-9V7l8-4z"/><path d="M9 12l2 2 4-4"/></svg>',
  license: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  download: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg>',
  api: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/><path d="m14 4-4 16"/></svg>',
  contribute: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>',
  anki: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2"/><path d="M7 9h6M7 13h4"/><path d="M17 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9"/></svg>',
}

function renderHubBody(heading, cards) {
  const cardMarkup = cards
    .map(
      (c) =>
        `<a class="hub-card" href="${c.href}" data-tone="${c.tone}">${HUB_ICONS[c.icon]}<h2><span data-hub-card="${c.icon}">${c.label}</span></h2></a>`,
    )
    .join('\n')
  return `<div data-localized-page>\n<section class="hub-head"><h1 data-hub-heading>${heading}</h1></section>\n<div class="hub-grid">\n${cardMarkup}\n</div>\n</div>`
}

function buildHubScript(i18n) {
  return `(function () {
  var dict = ${JSON.stringify(i18n)};
  function localize(code) {
    var t = dict[code] || dict.it;
    document.title = t.pageTitle;
    var crumb = document.querySelector('.crumb-current');
    if (crumb) crumb.textContent = t.crumb;
    var h = document.querySelector('[data-hub-heading]');
    if (h) h.textContent = t.heading;
    document.querySelectorAll('[data-hub-card]').forEach(function (el) {
      var k = el.getAttribute('data-hub-card');
      if (t.cards && Object.hasOwn(t.cards, k)) el.textContent = t.cards[k];
    });
  }
  window.addEventListener('poliglotta:language', function (e) { localize(e.detail); });
  localize(document.documentElement.lang || 'it');
})();`
}

const RULES_ICONS = {
  rules: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  privacy: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  license: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  disclaimer: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
}

const r = RULES_I18N.it
const RULES_BODY = `
<div class="rules-wrap" data-localized-page>
  <section class="rules-hero">
    <h1 data-rules="h1">${r.h1}</h1>
  </section>
  <p class="rules-lead" data-rules="lead">${r.lead}</p>

  <section class="rules-card" data-tone="rules">
    <h2>${RULES_ICONS.rules}<span data-rules="s1Title">${r.s1Title}</span></h2>
    <p data-rules="s1Intro">${r.s1Intro}</p>
    <ul>
      <li><strong data-rules="s1Li1Lead">${r.s1Li1Lead}</strong><span data-rules="s1Li1Body">${r.s1Li1Body}</span></li>
      <li><strong data-rules="s1Li2Lead">${r.s1Li2Lead}</strong><span data-rules="s1Li2Body">${r.s1Li2Body}</span></li>
      <li><strong data-rules="s1Li3Lead">${r.s1Li3Lead}</strong><span data-rules="s1Li3Body">${r.s1Li3Body}</span></li>
      <li><strong data-rules="s1Li4Lead">${r.s1Li4Lead}</strong><span data-rules="s1Li4Body">${r.s1Li4Body}</span></li>
    </ul>
    <p><span data-rules="s1GuardMid">${r.s1GuardMid}</span><code>poliglotta.org</code><span data-rules="s1GuardTail">${r.s1GuardTail}</span></p>
  </section>

  <section class="rules-card" data-tone="privacy">
    <h2>${RULES_ICONS.privacy}<span data-rules="s2Title">${r.s2Title}</span></h2>
    <ul>
      <li><strong data-rules="s2Li1Lead">${r.s2Li1Lead}</strong><span data-rules="s2Li1Mid">${r.s2Li1Mid}</span><code>localStorage</code><span data-rules="s2Li1Tail">${r.s2Li1Tail}</span></li>
      <li><strong data-rules="s2Li2Lead">${r.s2Li2Lead}</strong><span data-rules="s2Li2Body">${r.s2Li2Body}</span></li>
      <li><strong data-rules="s2Li3Lead">${r.s2Li3Lead}</strong><span data-rules="s2Li3Body">${r.s2Li3Body}</span></li>
      <li><strong data-rules="s2Li4Lead">${r.s2Li4Lead}</strong><span data-rules="s2Li4Mid">${r.s2Li4Mid}</span><a href="../account/index.html" data-rules="s2Li4Link">${r.s2Li4Link}</a><span data-rules="s2Li4Tail">${r.s2Li4Tail}</span></li>
      <li><strong data-rules="s2Li5Lead">${r.s2Li5Lead}</strong><span data-rules="s2Li5Body">${r.s2Li5Body}</span><a href="mailto:privacy@poliglotta.org">privacy@poliglotta.org</a>.</li>
      <li><strong data-rules="s2Li6Lead">${r.s2Li6Lead}</strong><span data-rules="s2Li6Body">${r.s2Li6Body}</span></li>
      <li><strong data-rules="s2Li7Lead">${r.s2Li7Lead}</strong><span data-rules="s2Li7Body">${r.s2Li7Body}</span></li>
      <li><strong data-rules="s2Li8Lead">${r.s2Li8Lead}</strong><span data-rules="s2Li8Body">${r.s2Li8Body}</span></li>
    </ul>
  </section>

  <section class="rules-card" data-tone="license">
    <h2>${RULES_ICONS.license}<span data-rules="s3Title">${r.s3Title}</span></h2>
    <p><span data-rules="s3P1A">${r.s3P1A}</span><strong>MIT</strong><span data-rules="s3P1B">${r.s3P1B}</span><strong>CC BY 4.0</strong><span data-rules="s3P1C">${r.s3P1C}</span><a href="../licenses/index.html" data-rules="s3P1Link">${r.s3P1Link}</a><span data-rules="s3P1D">${r.s3P1D}</span></p>
    <p><span data-rules="s3P2A">${r.s3P2A}</span><a href="https://github.com/vesta-learning/poliglotta/issues" target="_blank" rel="noopener noreferrer">GitHub</a><span data-rules="s3P2B">${r.s3P2B}</span></p>
    <div class="rules-actions">
      <a class="rules-btn" href="../licenses/index.html">${RULES_ICONS.license}<span data-rules="s3BtnLicenses">${r.s3BtnLicenses}</span></a>
    </div>
  </section>

  <section class="rules-card" data-tone="disclaimer">
    <h2>${RULES_ICONS.disclaimer}<span data-rules="s4Title">${r.s4Title}</span></h2>
    <p><span data-rules="s4BodyA">${r.s4BodyA}</span><em data-rules="s4BodyEm">${r.s4BodyEm}</em><span data-rules="s4BodyB">${r.s4BodyB}</span></p>
  </section>
</div>
`

const RULES_SCRIPT = `(function () {
  var dict = ${JSON.stringify(RULES_I18N)};
  function localize(code) {
    var t = dict[code] || dict.it;
    document.title = t.pageTitle;
    var crumb = document.querySelector('.crumb-current');
    if (crumb) crumb.textContent = t.crumb;
    document.querySelectorAll('[data-rules]').forEach(function (el) {
      var k = el.getAttribute('data-rules');
      if (Object.hasOwn(t, k)) el.textContent = t[k];
    });
  }
  window.addEventListener('poliglotta:language', function (e) { localize(e.detail); });
  localize(document.documentElement.lang || 'it');
})();`

export async function exportHubPages(root = '.') {
  const baseDir = resolve(root)

  const projectDir = join(baseDir, 'dist', 'project')
  await mkdir(projectDir, { recursive: true })
  await writeFile(
    join(projectDir, 'index.html'),
    await renderStaticPage({
      baseDir,
      title: PROJECT_I18N.it.pageTitle,
      description: 'Esplora il progetto Poliglotta: manifesto, roadmap pubblica, governance editoriale e licenze aperte.',
      canonicalPath: '/project/',
      crumbs: [{ label: PROJECT_I18N.it.crumb }],
      rootPrefix: '..',
      pageCss: HUB_CSS,
      bodyHtml: renderHubBody(PROJECT_I18N.it.heading, [
        { href: '../mission/index.html', icon: 'mission', tone: 'a1', label: PROJECT_I18N.it.cards.mission },
        { href: '../roadmap/index.html', icon: 'roadmap', tone: 'a2', label: PROJECT_I18N.it.cards.roadmap },
        { href: '../governance/index.html', icon: 'governance', tone: 'b1', label: PROJECT_I18N.it.cards.governance },
        { href: '../licenses/index.html', icon: 'license', tone: 'c1', label: PROJECT_I18N.it.cards.license },
      ]),
      extraScript: buildHubScript(PROJECT_I18N),
    }),
  )

  const resourcesDir = join(baseDir, 'dist', 'resources')
  await mkdir(resourcesDir, { recursive: true })
  await writeFile(
    join(resourcesDir, 'index.html'),
    await renderStaticPage({
      baseDir,
      title: RESOURCES_I18N.it.pageTitle,
      description: 'Risorse aperte di Poliglotta: dataset scaricabili JSON/SQLite, API, guida ai contributi ed esportazione Anki.',
      canonicalPath: '/resources/',
      crumbs: [{ label: RESOURCES_I18N.it.crumb }],
      rootPrefix: '..',
      pageCss: HUB_CSS,
      bodyHtml: renderHubBody(RESOURCES_I18N.it.heading, [
        { href: '../downloads/index.html', icon: 'download', tone: 'a2', label: RESOURCES_I18N.it.cards.download },
        { href: '../api/index.html', icon: 'api', tone: 'b1', label: RESOURCES_I18N.it.cards.api },
        { href: '../contribute/index.html', icon: 'contribute', tone: 'b2', label: RESOURCES_I18N.it.cards.contribute },
        { href: '../anki-guide/index.html', icon: 'anki', tone: 'c2', label: RESOURCES_I18N.it.cards.anki },
      ]),
      extraScript: buildHubScript(RESOURCES_I18N),
    }),
  )

  const rulesDir = join(baseDir, 'dist', 'rules')
  await mkdir(rulesDir, { recursive: true })
  await writeFile(
    join(rulesDir, 'index.html'),
    await renderStaticPage({
      baseDir,
      title: RULES_I18N.it.pageTitle,
      description: 'Regole della community, informativa privacy GDPR, basi giuridiche, tempi di conservazione e diritti dell’utente su Poliglotta.',
      canonicalPath: '/rules/',
      crumbs: [{ label: RULES_I18N.it.crumb }],
      rootPrefix: '..',
      pageCss: HUB_CSS,
      bodyHtml: RULES_BODY,
      extraScript: RULES_SCRIPT,
    }),
  )
}
