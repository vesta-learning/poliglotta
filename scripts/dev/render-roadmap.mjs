// Generates the public Contributor Kanban Roadmap (dist/roadmap/index.html) from docs/tracker.sqlite.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { LOGO_INNER } from '../ui/brand.mjs'
import { buildSiteFooterLinks, escapeHtml, renderFooterHtml } from '../ui/html.mjs'
import { readSharedUiCss } from '../ui/assets.mjs'

const PAGE_CSS = `
.rm-card {overflow-wrap:anywhere;scroll-margin-top:6rem}
.rm-card h3 a {color:inherit}
.rm-card:target {outline:2px solid var(--accent)}
.rm-hero {
  padding-block: 1rem 1.65rem;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 1.5rem;
}
.rm-hero h1 {
  font: normal clamp(2rem, 4.4vw, 3.1rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0 0 0.65rem;
}
.rm-hero p {
  margin: 0;
  max-width: 68ch;
  color: var(--muted);
  font-size: 1.02rem;
}
.rm-filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1.35rem;
}
.rm-filters > * {flex:1 1 14rem;min-width:0;max-width:100%}
.rm-more {width:100%;min-height:44px}
.rm-more[hidden],.rm-empty[hidden] {display:none}
.rm-card summary,.rm-contribute summary {cursor:pointer;font-weight:600}
.rm-card details[open] summary {margin-bottom:.55rem}
.rm-card code {font-size:.8rem;color:var(--muted)}
.rm-search {
  min-width: min(100%, 16rem);
  min-height: 2.2rem;
  padding: 0.32rem 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 0.9rem;
}
.rm-board {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 1.1rem;
  align-items: start;
  margin-bottom: 2.25rem;
}
.rm-col {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
.rm-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.55rem;
  border-bottom: 1px solid var(--rule);
}
.rm-col-head h2 {
  margin: 0;
  font: 650 0.92rem/1.2 var(--font-sans);
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--ink);
}
.rm-col-count {
  font: 700 0.76rem/1 var(--font-mono);
  color: var(--muted);
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 999px;
  padding: 0.2rem 0.55rem;
}
.rm-col-list {
  min-width: 0;
  padding: .2rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.rm-card {
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.7rem;
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.rm-card[hidden] {
  display: none;
}
.rm-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.rm-prio {
  font: 700 0.68rem/1 var(--font-mono);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 0.2rem 0.48rem;
  border-radius: 999px;
  border: 1px solid var(--rule);
  color: var(--muted);
  background: var(--surface);
}
.rm-prio-high {
  color: #96281f;
  background: color-mix(in srgb, #b83227 12%, var(--card));
  border-color: color-mix(in srgb, #b83227 40%, var(--rule));
}
.rm-prio-medium {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, var(--card));
  border-color: color-mix(in srgb, var(--accent) 40%, var(--rule));
}
.rm-hero a {
  color: var(--accent);
  text-underline-offset: 0.2em;
}
.rm-card h3 {
  margin: 0;
  font: 600 0.98rem/1.32 var(--font-sans);
  color: var(--ink);
}
.rm-card h3 a {
  color: inherit;
  text-decoration: none;
}
.rm-card h3 a:hover {
  color: var(--accent);
  text-decoration: underline;
}
.rm-card p {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.45;
  color: var(--muted);
}
.rm-card-link {
  margin-top: 0.2rem;
  font: 600 0.8rem/1.2 var(--font-sans);
  color: var(--accent);
  text-decoration: none;
  width: fit-content;
}
.rm-card-link:hover {
  text-decoration: underline;
}
.rm-empty {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
  font-style: italic;
}
.rm-contribute {
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.4rem 1.5rem;
  min-width:0;
  overflow-wrap:anywhere;
}
.rm-contribute h2 {
  margin: 0;
  font: normal 1.45rem/1.2 var(--font-serif);
}
.rm-contribute p {
  margin: 0;
  color: var(--muted);
  font-size: 0.95rem;
  max-width: 70ch;
}
.rm-contribute pre {
  margin: 0;
  padding: 0.85rem 1rem;
  border-radius: 0.55rem;
  background: var(--surface);
  border: 1px solid var(--rule);
  overflow-x: auto;
  font: 0.82rem/1.5 var(--font-mono);
}
.rm-doc-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}
.rm-doc-links a {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.2rem;
  padding: 0.32rem 0.8rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  font: 600 0.85rem/1.2 var(--font-sans);
  text-decoration: none;
}
.rm-doc-links a:hover {
  border-color: var(--accent);
  color: var(--accent);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']):not([data-theme='paper']) .rm-prio-high {
    color: #ff9c92;
    background: color-mix(in srgb, #e05a4d 18%, var(--card));
    border-color: color-mix(in srgb, #e05a4d 45%, var(--rule));
  }
}
:root[data-theme='night'] .rm-prio-high {
  color: #ff9c92;
  background: color-mix(in srgb, #e05a4d 18%, var(--card));
  border-color: color-mix(in srgb, #e05a4d 45%, var(--rule));
}
@media (max-width: 62rem) {
  .rm-board {
    grid-template-columns: 1fr;
  }
}
`

const PAGE_SCRIPT = `(function () {
  var btn = document.getElementById('theme-toggle')
  var key = 'polyglotta.reading.v1'
  var system = matchMedia('(prefers-color-scheme: dark)')
  function readSettings() {
    var s = {}
    try { s = JSON.parse(localStorage.getItem(key) || 'null') || {} } catch (e) {}
    return s
  }
  var settings = readSettings()
  function isNight() {
    var t = settings.theme || 'auto'
    return t === 'night' || (t !== 'light' && t !== 'paper' && system.matches)
  }
  function apply() {
    var night = isNight()
    document.documentElement.dataset.theme = settings.theme === 'paper' ? 'paper' : night ? 'night' : 'light'
    if (btn) {
      btn.textContent = night ? '☀' : '☾'
      var label = night ? 'Tema chiaro' : 'Tema scuro'
      btn.setAttribute('aria-label', label)
      btn.title = label
    }
  }
  apply()
  if (btn) {
    btn.addEventListener('click', function () {
      settings.theme = isNight() ? 'light' : 'night'
      apply()
      try { localStorage.setItem(key, JSON.stringify(settings)) } catch (e) {}
    })
  }

  const area = document.getElementById('rm-area')
  const search = document.getElementById('rm-search')
  const batch = 4
  const lists = Array.from(document.querySelectorAll('.rm-col'), col => {
    const cards = Array.from(col.querySelectorAll('.rm-card'))
    const more = col.querySelector('.rm-more')
    const count = col.querySelector('.rm-col-count')
    let limit = batch
    let pinned
    function update(reset, target) {
      if (reset) {
        limit = batch
        pinned = target
      }
      const query = search.value.trim().toLowerCase()
      const matches = cards.filter(card =>
        (!area.value || area.value === card.dataset.area) &&
        (card.id + ' ' + card.textContent).toLowerCase().includes(query))
      const targetIndex = matches.indexOf(pinned)
      if (targetIndex >= 0) {
        if (targetIndex >= batch) matches.splice(batch-1,0,...matches.splice(targetIndex,1))
        if (target) target.querySelector('details').open = true
      }
      cards.forEach(card => { card.hidden = true })
      matches.slice(0,limit).forEach(card => { card.hidden = false })
      count.textContent = String(matches.length)
      col.querySelector('.rm-empty').hidden = matches.length > 0
      more.hidden = limit >= matches.length
      more.textContent = 'Mostra altro (' + Math.max(0,matches.length-limit) + ')'
      return matches
    }
    more.onclick = () => {
      const first = limit
      limit += batch
      update(false)[first]?.querySelector('h3 a').focus({preventScroll:true})
    }
    return update
  })
  const filter = () => lists.forEach(update => update(true))
  area.onchange = filter
  search.oninput = filter
  function reveal() {
    const target = document.getElementById(location.hash.slice(1))
    if (target?.matches('.rm-card')) {
      search.value = area.value = ''
      lists.forEach(update => update(true,target))
      target.scrollIntoView({block:'center'})
    } else if (target?.id === 'contribute') target.open = true
  }
  filter()
  reveal()
  window.addEventListener('hashchange',reveal)
})()`

function loadTrackerSnapshot(baseDir) {
  const dbPath = join(baseDir, 'docs', 'tracker.sqlite')
  if (!existsSync(dbPath)) {
    throw Error('Run npm run tracker:sync before building the roadmap')
  }
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout=5000')
    const tasks = db
      .prepare(
        `SELECT id, area, title, status, priority, notes
         FROM roadmap_tasks WHERE status != 'done'
         ORDER BY
           CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
           area, id`,
      )
      .all()
    const updated = db.prepare("SELECT value FROM meta WHERE key='updated_at'").get().value
    return {tasks,updated}
  } finally {
    db.close()
  }
}

export async function exportRoadmap(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'roadmap')
  await mkdir(outDir, { recursive: true })
  const css = await readSharedUiCss(baseDir)
  const themeInit = (await readFile(join(baseDir, 'scripts/ui/theme-init.js'), 'utf8')).trim()
  const {tasks,updated} = loadTrackerSnapshot(baseDir)

  await writeFile(join(outDir, 'tasks.json'), JSON.stringify(tasks, null, 2))
  const areas = [...new Set(tasks.map((t) => t.area))].sort()
  const columns = [
    { key: 'todo', label: 'Da fare' },
    { key: 'in_progress', label: 'In corso' },
    ...(tasks.some(t=>t.status==='blocked')?[{key:'blocked',label:'In attesa'}]:[]),
  ]
  const prioLabel = { high: 'Alta', medium: 'Media', low: 'Bassa' }

  const renderCard = (t) => {
    const prioCls = t.priority === 'high' ? 'rm-prio rm-prio-high' : t.priority === 'medium' ? 'rm-prio rm-prio-medium' : 'rm-prio'
    const actionLink =
      t.status === 'todo' || t.status === 'in_progress'
        ? `<a class="rm-card-link" href="https://github.com/vesta-learning/poliglotta/issues?q=${encodeURIComponent(t.id)}" target="_blank" rel="noopener noreferrer">Cerca su GitHub ↗</a>`
        : ''
    return `<article class="rm-card" id="${escapeHtml(t.id)}" data-area="${escapeHtml(t.area)}">
      <div class="rm-card-meta">
        <span class="pg-pill">${escapeHtml(t.area)}</span>
        <span class="${prioCls}">${escapeHtml(prioLabel[t.priority] || t.priority)}</span>
      </div>
      <h3><a href="#${escapeHtml(t.id)}">${escapeHtml(t.title)}</a></h3>
      <details><summary>Dettagli</summary>
      <code>npm run -s kanban -- ${escapeHtml(t.id)}</code>
      <p>${escapeHtml(t.notes)}</p>
      ${actionLink}</details>
    </article>`
  }

  const boardHtml = columns
    .map((col) => {
      const colTasks = tasks.filter((t) => t.status === col.key)
      return `<section class="rm-col" data-status="${escapeHtml(col.key)}">
        <div class="rm-col-head">
          <h2>${escapeHtml(col.label)}</h2>
          <span class="rm-col-count">${colTasks.length}</span>
        </div>
        <div class="rm-col-list" role="region" aria-label="${escapeHtml(col.label)}">
          ${colTasks.map(renderCard).join('\n          ')}
          <p class="rm-empty"${colTasks.length ? ' hidden' : ''}>Nessuna attività per questo filtro.</p>
        </div>
        <button type="button" class="rm-more" hidden>Mostra altro</button>
      </section>`
    })
    .join('\n      ')

  const areaOptions = areas.map(a => '<option>'+escapeHtml(a)+'</option>').join('')
  const openCount = tasks.length
  const html = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="date" content="${escapeHtml(updated)}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Poliglotta · Roadmap &amp; Kanban</title>
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <style>${css}\n${PAGE_CSS}</style>
  <script>${themeInit}</script>
</head>
<body>
  <header>
    <a class="logo" href="../index.html">${LOGO_INNER}</a>
    <span class="crumb" aria-hidden="true">/</span>
    <span class="crumb-current" aria-current="page">Roadmap</span>
  </header>
  <div class="floating-controls">
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Cambia tema">☾</button>
  </div>
  <main>
    <section class="rm-hero">
      <h1>Kanban · ${openCount} attività aperte</h1>
      <p><a href="tasks.json">Attività JSON</a> · <a href="https://github.com/vesta-learning/poliglotta/blob/main/CONTRIBUTING.md">Dal clone alla PR</a> · <a href="#contribute">Prompt per LLM</a></p>
    </section>

    <div class="rm-filters">
      <select id="rm-area" aria-label="Area"><option value="">Tutte le aree</option>${areaOptions}</select>
      <input id="rm-search" class="rm-search" type="search" placeholder="Cerca attività…" aria-label="Cerca attività nella roadmap">
    </div>

    <div class="rm-board">
      ${boardHtml}
    </div>

    <details id="contribute" class="rm-contribute">
      <summary>Prompt per LLM e comandi</summary>
      <p>Leggi AGENTS.md e CONTRIBUTING.md. Esegui npm run -s kanban. Scegli una sola attività libera, controlla le PR aperte, implementala e aggiungi test. Aggiorna docs/kanban.json, esegui npm run tracker:sync e npm run verify. Prepara una PR in bozza con ID e risultati. Pubblica sul mio fork solo se autorizzato.</p>
      <pre><code>npm run tracker:status
npm run tracker:next -- --kind tasks --limit 10
npm run tracker:next -- --kind rich --level A2 --limit 15
npm run tracker:next -- --kind vocab --course en --limit 12</code></pre>
      <div class="rm-doc-links">
        <a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/SCORECARD.md" target="_blank" rel="noopener noreferrer">SCORECARD.md ↗</a>
        <a href="https://github.com/vesta-learning/poliglotta/blob/main/docs/NEW_LANGUAGE_GUIDE.md" target="_blank" rel="noopener noreferrer">NEW_LANGUAGE_GUIDE.md ↗</a>
        <a href="../anki-guide/index.html">Guida Anki →</a>
        <a href="../downloads/index.html">Download &amp; Dataset →</a>
      </div>
    </details>
  </main>
  ${renderFooterHtml({
    links: buildSiteFooterLinks('..'),
  })}
  <script>${PAGE_SCRIPT}</script>
</body>
</html>
`
  await writeFile(join(outDir, 'index.html'), html)
}
