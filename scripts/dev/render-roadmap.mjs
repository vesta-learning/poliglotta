// Generates the public Contributor Kanban Roadmap (dist/roadmap/index.html) from docs/tracker.sqlite.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { escapeHtml } from '../ui/html.mjs'
import { renderStaticPage } from '../ui/page-shell.mjs'

import {roadmapLabels} from './roadmap-labels.mjs'
import {MISSING_LABEL_I18N} from '../ui/locales-meta.js'
const PAGE_CSS = `
.rm-progress {width:100%;border-collapse:collapse;margin-block:1.25rem}
.rm-progress td,.rm-progress th {padding:.6rem .3rem;text-align:start;border-bottom:1px solid var(--border);overflow-wrap:anywhere}
.rm-progress th {max-width:9rem}
.rm-missing {display:block;margin-block:.6rem;font-weight:700;color:var(--accent)}
.rm-contribute p {margin-block:.65rem 1rem}

main {max-width: min(94rem, 100%)}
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
.rm-filters > * {flex:1 1 12rem;min-width:0;max-width:100%}
.rm-col-shown {
  margin: 0;
  font: 500 0.76rem/1.2 var(--font-mono);
  color: var(--muted);
}
.rm-col-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.rm-more,.rm-less {
  flex: 1 1 auto;
  min-height: 44px;
  padding: 0.45rem 0.85rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--card);
  color: var(--ink);
  font: 600 0.84rem/1.2 var(--font-sans);
  cursor: pointer;
}
.rm-more:hover,.rm-less:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface);
}
.rm-col-actions[hidden],.rm-col-shown[hidden],.rm-more[hidden],.rm-less[hidden],.rm-empty[hidden] {display:none}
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
.rm-overview {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.1rem;
  margin-bottom: 1.5rem;
}
.rm-ov-card {
  min-width: 0;
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.85rem;
  padding: 1.15rem 1.3rem;
  display: grid;
  gap: 0.7rem;
  align-content: start;
}
.rm-ov-card h2 {
  margin: 0;
  font: normal 1.28rem/1.2 var(--font-serif);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}
.rm-ov-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.55rem;
}
.rm-ov-done-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.88rem;
  line-height: 1.4;
  color: var(--ink);
}
.rm-ov-done-item span.rm-check {
  color: var(--good);
  font-weight: 800;
  flex-shrink: 0;
}
.rm-ov-done-item small {
  display: block;
  color: var(--muted);
  font-size: 0.8rem;
}
.rm-focus-row {
  display: grid;
  gap: 0.28rem;
}
.rm-focus-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink);
}
.rm-focus-head span:last-child {
  font: 600 0.78rem/1 var(--font-mono);
  color: var(--muted);
  white-space: nowrap;
}
.rm-focus-bar {
  height: 0.45rem;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--rule);
  overflow: hidden;
}
.rm-focus-bar > div {
  height: 100%;
  background: var(--accent);
}
.rm-focus-bar.is-good > div {
  background: var(--good);
}
.rm-focus-note {
  margin: 0;
  font-size: 0.78rem;
  color: var(--muted);
}
@media (max-width: 56rem) {
  .rm-overview {
    grid-template-columns: minmax(0, 1fr);
  }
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
  const labels = ${JSON.stringify(roadmapLabels)}
  const missing = ${JSON.stringify(MISSING_LABEL_I18N)}
  let words = labels.it
  const area = document.getElementById('rm-area')
  const prio = document.getElementById('rm-prio')
  const search = document.getElementById('rm-search')
  const initialBatch = 2
  const step = 4
  const lists = Array.from(document.querySelectorAll('.rm-col'), col => {
    const cards = Array.from(col.querySelectorAll('.rm-card'))
    const actions = col.querySelector('.rm-col-actions')
    const more = col.querySelector('.rm-more')
    const less = col.querySelector('.rm-less')
    const shown = col.querySelector('.rm-col-shown')
    const count = col.querySelector('.rm-col-count')
    let limit = initialBatch
    let pinned
    function update(reset, target) {
      if (reset) {
        limit = initialBatch
        pinned = target
      }
      const query = search.value.trim().toLowerCase()
      const matches = cards.filter(card =>
        (!area.value || area.value === card.dataset.area) &&
        (!prio.value || prio.value === card.dataset.priority) &&
        (card.id + ' ' + card.textContent).toLowerCase().includes(query))
      const targetIndex = matches.indexOf(pinned)
      if (targetIndex >= 0) {
        if (targetIndex >= initialBatch) matches.splice(initialBatch-1,0,...matches.splice(targetIndex,1))
        if (target) target.querySelector('details').open = true
      }
      cards.forEach(card => { card.hidden = true })
      const visibleCount = Math.min(limit, matches.length)
      matches.slice(0,visibleCount).forEach(card => { card.hidden = false })
      count.textContent = String(matches.length)
      shown.hidden = matches.length === 0
      shown.textContent = visibleCount + ' / ' + matches.length
      col.querySelector('.rm-empty').hidden = matches.length > 0
      more.hidden = limit >= matches.length
      more.textContent = words[17] + ' (' + Math.max(0,matches.length-limit) + ')'
      less.hidden = limit <= initialBatch || matches.length <= initialBatch
      actions.hidden = more.hidden && less.hidden
      return matches
    }
    more.onclick = () => {
      const first = limit
      limit += step
      update(false)[first]?.querySelector('h3 a').focus({preventScroll:true})
    }
    less.onclick = () => {
      limit = initialBatch
      update(false)
      if (!more.hidden) more.focus({preventScroll:true})
      else col.querySelector('h2')?.focus({preventScroll:true})
    }
    return update
  })
  const filter = () => lists.forEach(update => update(true))
  area.onchange = filter
  prio.onchange = filter
  search.oninput = filter
  function reveal() {
    const target = document.getElementById(location.hash.slice(1))
    if (target?.matches('.rm-card')) {
      search.value = area.value = prio.value = ''
      lists.forEach(update => update(true,target))
      target.scrollIntoView({block:'center'})
    } else if (target?.id === 'contribute') target.open = true
  }
  function localize(locale) {
    if (!labels[locale]) return
    words=labels[locale]
    document.querySelector('main').lang=locale
    document.querySelectorAll('[data-rm]').forEach(el=>{el.textContent=words[Number(el.dataset.rm)]})
    const bind=(selector,index)=>document.querySelectorAll(selector).forEach(el=>{el.textContent=words[index]})
    bind('#rm-area option:first-child',7)
    bind('#rm-prio option:first-child',8)
    ;['high','medium','low'].forEach((value,i)=>bind('#rm-prio option[value="'+value+'"],[data-priority="'+value+'"] .rm-prio',9+i))
    ;['todo','in_progress','blocked'].forEach((value,i)=>{
      bind('[data-status="'+value+'"] h2',13+i)
      document.querySelector('[data-status="'+value+'"] .rm-col-list')?.setAttribute('aria-label',words[13+i])
    })
    bind('.rm-card summary',16)
    bind('.rm-less',18)
    bind('.rm-empty',19)
    bind('.rm-card-link',29)
    area.setAttribute('aria-label',words[3])
    prio.setAttribute('aria-label',words[8])
    search.placeholder=words[12]
    search.setAttribute('aria-label',words[12])
    document.querySelectorAll('.rm-missing').forEach(el=>{el.hidden=locale==='en';el.textContent='⚠ '+missing[locale]+' · '+locale.toUpperCase()+' · '+words[30]+' (EN)'})
    filter()
    reveal()
  }
  window.addEventListener('poliglotta:language',event=>localize(event.detail))
  localize(document.documentElement.lang || 'it')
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
    const meta = Object.fromEntries(db.prepare('SELECT key, value FROM meta').all().map((r) => [r.key, r.value]))
    const updated = meta.updated_at || ''
    const doneRow = db.prepare("SELECT COUNT(*) AS n FROM roadmap_tasks WHERE status = 'done'").get()
    const num = (k, fallback = 0) => Number(meta[k] ?? fallback)
    const richA1 = num('en_a1_rich_done', 34)
    const richA1Total = num('en_a1_rich_total', 34)
    const richAll = num('en_all_rich_done', 70)
    const richAllTotal = num('en_all_rich_total', 180)
    return {
      tasks,
      areasDone:db.prepare("SELECT area, count(*) AS total, sum(status='done') AS closed FROM roadmap_tasks GROUP BY area ORDER BY area").all(),
      updated,
      stats: {
        doneCount: Number(doneRow?.n || 0),
        richA1,
        richA1Total,
        richRest: Math.max(0, richAll - richA1),
        richRestTotal: Math.max(0, richAllTotal - richA1Total),
        transDone: num('content_translations_complete', 0),
        transTotal: num('content_translations_total', 2700),
        vocabTotal: num('vocab_total', 0),
        listeningTotal: num('listening_total', 0),
        a1Reviewed: num('a1_taxonomy_reviewed', 0),
        a1Total: num('a1_taxonomy_total', 38),
      },
    }
  } finally {
    db.close()
  }
}

export async function exportRoadmap(root = '.') {
  const baseDir = resolve(root)
  const outDir = join(baseDir, 'dist', 'roadmap')
  await mkdir(outDir, { recursive: true })
  const {tasks,updated,stats,areasDone} = loadTrackerSnapshot(baseDir)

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
    return `<article class="rm-card" id="${escapeHtml(t.id)}" data-area="${escapeHtml(t.area)}" data-priority="${escapeHtml(t.priority)}">
      <div class="rm-card-meta">
        <span class="pg-pill">${escapeHtml(t.area)}</span>
        <span class="${prioCls}">${escapeHtml(prioLabel[t.priority] || t.priority)}</span>
      </div>
      <a class="rm-missing" href="https://github.com/vesta-learning/poliglotta/issues/new?title=${encodeURIComponent(t.id)}">⚠ Traduzione mancante · IT</a><h3 lang="en"><a href="#${escapeHtml(t.id)}">${escapeHtml(t.title)}</a></h3>
      <details><summary>Dettagli</summary>
      <code>npm run -s kanban -- ${escapeHtml(t.id)}</code>
      <p lang="en">${escapeHtml(t.notes)}</p>
      ${actionLink}</details>
    </article>`
  }

  const boardHtml = columns
    .map((col) => {
      const colTasks = tasks.filter((t) => t.status === col.key)
      const shownCount = Math.min(2, colTasks.length)
      return `<section class="rm-col" data-status="${escapeHtml(col.key)}">
        <div class="rm-col-head">
          <h2 tabindex="-1">${escapeHtml(col.label)}</h2>
          <span class="rm-col-count">${colTasks.length}</span>
        </div>
        <div class="rm-col-list" role="region" aria-label="${escapeHtml(col.label)}">
          ${colTasks.map(renderCard).join('\n          ')}
          <p class="rm-empty"${colTasks.length ? ' hidden' : ''}>Nessuna attività per questo filtro.</p>
        </div>
        <p class="rm-col-shown" aria-live="polite"${colTasks.length ? '' : ' hidden'}>Mostrate ${shownCount} di ${colTasks.length}</p>
        <div class="rm-col-actions" hidden>
          <button type="button" class="rm-more" hidden>Mostra altro</button>
          <button type="button" class="rm-less" hidden>Mostra meno</button>
        </div>
      </section>`
    })
    .join('\n      ')

  const areaOptions = areas.map(a => '<option>'+escapeHtml(a)+'</option>').join('')
  const openCount = tasks.length
  const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0)
  const restPct = pct(stats.richRest, stats.richRestTotal)
  const transPct = pct(stats.transDone, stats.transTotal)
  const a1RevPct = pct(stats.a1Reviewed, stats.a1Total)
  const label=i=>`<span data-rm="${i}">${escapeHtml(roadmapLabels.it[i])}</span>`
  const row=(title,n,total)=>`<tr><th scope="row">${title}</th><td>${n}</td><td>${total}</td><td>${total?(n===total?100:Math.floor(n*100/total))+'%':'—'}</td></tr>`
  const bodyHtml = `<section class="rm-hero" data-localized-page>
      <h1>${label(0)} &amp; Kanban</h1>
      <p>${label(1)} · ${openCount} &nbsp; ${label(2)} · ${stats.doneCount} &nbsp; <a href="tasks.json">${label(28)}</a></p>
    </section>
    <table class="rm-progress"><caption>${label(6)}</caption>
      <thead><tr><th>${label(3)}</th><th>${label(4)}</th><th>${label(5)}</th><th>%</th></tr></thead>
      <tbody>${areasDone.map(r=>row('<code>'+escapeHtml(r.area)+'</code>',r.closed,r.total)).join('')}</tbody>
    </table>
    <section class="rm-overview">
      <p>${label(25)} · A1 ${stats.richA1}/${stats.richA1Total} · A2–C2 ${stats.richRest}/${stats.richRestTotal} (${restPct}%)</p>
      <p>${label(26)} · ${stats.transDone}/${stats.transTotal} (${transPct}%)</p>
      <p>${label(27)} · A1 ${stats.a1Reviewed}/${stats.a1Total} (${a1RevPct}%)</p>
    </section>
    <div class="rm-filters">
      <select id="rm-area" aria-label="Area"><option value="">Tutte le aree</option>${areaOptions}</select>
      <select id="rm-prio" aria-label="Priorità"><option value="">Tutte le priorità</option><option value="high">Alta</option><option value="medium">Media</option><option value="low">Bassa</option></select>
      <input id="rm-search" class="rm-search" type="search" placeholder="Cerca attività…" aria-label="Cerca attività nella roadmap">
    </div>

    <div class="rm-board">
      ${boardHtml}
    </div>

    <details id="contribute" class="rm-contribute">
      <summary>${label(20)}</summary>
      <h3>${label(21)}</h3><p>${label(22)}</p>
      <h3>${label(23)}</h3><p>${label(24)}</p>
      <pre><code>git clone https://github.com/vesta-learning/poliglotta.git
cd poliglotta
npm ci
npm run -s kanban -- next
npm run tracker:sync
npm run verify</code></pre>
      <div class="rm-doc-links"><a href="https://github.com/vesta-learning/poliglotta/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a><a href="../api/index.html">API</a></div>
    </details>`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Roadmap & Kanban',
    crumb: 'Roadmap',
    rootPrefix: '..',
    headMeta: `<meta name="date" content="${escapeHtml(updated)}">`,
    pageCss: PAGE_CSS,
    bodyHtml,
    extraScript: PAGE_SCRIPT,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
