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
.rm-progress {width:100%;border-spacing:0;border:1px solid var(--rule);border-radius:.85rem;overflow:hidden;background:var(--card);margin-block:0 2rem;font-variant-numeric:tabular-nums}
.rm-stats summary {cursor:pointer;font-weight:600;padding:1rem;background:var(--surface);border:1px solid var(--rule);border-radius:.75rem}
.rm-stats[open] summary {margin-bottom:1rem}
.rm-progress td,.rm-progress th {padding:.52rem clamp(.35rem,1.4vw,1.1rem);text-align:end;overflow-wrap:anywhere;font-size:.88rem}
.rm-progress th:first-child {text-align:start;width:34%}
.rm-progress thead {background:var(--surface);color:var(--muted)}
.rm-progress tbody tr+tr > * {border-top:1px solid color-mix(in srgb,var(--rule) 44%,transparent)}
.rm-progress tbody tr:hover {background:var(--hover)}
.rm-progress td:last-child {width:38%}
.rm-bar {display:flex;align-items:center;gap:1rem}
.rm-bar b {min-width:4ch}
.rm-track {flex:1;background:var(--surface);height:.43rem;border-radius:1rem;overflow:hidden}
.rm-track i {display:block;background:var(--accent);height:100%;border-radius:inherit}
.rm-summary {display:flex;flex-wrap:wrap;gap:.75rem 1.4rem;align-items:center;color:var(--muted)}
.rm-ov-card strong {font:normal 1.85rem var(--font-serif)}
.rm-ov-card small {color:var(--muted);font-variant-numeric:tabular-nums}
@media(max-width:36rem){
  .rm-progress {table-layout:fixed}
  .rm-progress th:first-child {width:31%}
  .rm-progress th:last-child {width:25%}
  .rm-bar {gap:.35rem}
}
.rm-missing {display:block;margin-block:.6rem;font-weight:700;color:var(--accent)}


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
  align-items: stretch;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1.35rem;
}
.rm-filters > * {min-height:44px;flex:1 1 12rem;min-width:0;max-width:100%}
.rm-select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.rm-select-wrap select {
  width: 100%;
  min-height: 44px;
  padding-inline-start: 2.35rem;
}
.rm-select-icon {
  position: absolute;
  inset-inline-start: 0.78rem;
  width: 1rem;
  height: 1rem;
  color: var(--muted);
  pointer-events: none;
  flex-shrink: 0;
}
.rm-btn-icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}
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
.rm-more,.rm-less,#item-prev,#item-next {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 44px;
  padding: 0.45rem 0.85rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--card);
  color: var(--ink);
  font: 600 0.84rem/1.2 var(--font-sans);
  cursor: pointer;
}
.rm-more:hover:not(:disabled),.rm-less:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface);
}
.rm-more:disabled,.rm-less:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
[dir=rtl] .rm-col-actions .rm-btn-icon { transform: scaleX(-1); }
.rm-col-actions[hidden],.rm-col-shown[hidden],.rm-more[hidden],.rm-less[hidden],.rm-empty[hidden] {display:none}
.rm-card summary {cursor:pointer;font-weight:600}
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
  grid-auto-rows: 1fr;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 1.1rem;
  align-items: stretch;
  margin-bottom: 2.25rem;
}
.rm-overview {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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
  flex: 1;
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
.rm-contribute {display:flex;align-items:center;justify-content:center;gap:.7rem;width:fit-content;margin:1.75rem auto;padding:.85rem 1.4rem;min-height:44px;background:var(--accent);color:var(--paper);border-radius:.65rem;text-decoration:none;font-weight:700}
.rm-contribute:hover {box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 25%,transparent)}
[dir=rtl] .rm-contribute b {transform:scaleX(-1)}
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
  const validAreas = new Set(Array.from(area.options, o => o.value).filter(Boolean))
  const validPrios = new Set(['high', 'medium', 'low'])
  const pageSize = 4
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:'
  const isTestOrigin = location.hostname === 'localhost' && location.port === '3000'
  const staticIds = new Set(Array.from(document.querySelectorAll('.rm-card'), c => c.id))
  let dynamicItems = []
  let dynamicLoaded = false
  function makeDynamicCard(row) {
    const card = document.createElement('article')
    card.className = 'rm-card is-dynamic'
    card.id = row.id
    card.dataset.area = row.area
    card.dataset.priority = 'medium'
    const meta = document.createElement('div')
    meta.className = 'rm-card-meta'
    const areaPill = document.createElement('span')
    areaPill.className = 'pg-pill'
    areaPill.textContent = row.area
    const prioPill = document.createElement('span')
    prioPill.className = 'rm-prio rm-prio-medium'
    prioPill.textContent = words[10]
    meta.append(areaPill, prioPill)
    const h3 = document.createElement('h3')
    h3.lang = 'en'
    const a = document.createElement('a')
    a.href = '#' + row.id
    const prefix = [row.language.toUpperCase(), row.level, row.slug, row.locale].filter(Boolean).join(' · ')
    a.textContent = row.id.startsWith('propagate-') ? 'Review · ' + row.id : row.area === 'translation' ? 'Translate ' + prefix : row.area === 'mcq' ? 'Expand 2-option quiz · ' + prefix : 'Add sources · ' + prefix
    h3.append(a)
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = words[16]
    const code = document.createElement('code')
    code.textContent = 'npm run -s kanban -- ' + row.id
    const p = document.createElement('p')
    p.lang = 'en'
    p.textContent = row.file
    details.append(summary, code, p)
    card.append(meta, h3, details)
    return card
  }
  function buildUrl(includeHash = true) {
    const params = new URLSearchParams(location.search)
    if (area.value) params.set('area', area.value)
    else params.delete('area')
    if (prio.value) params.set('priority', prio.value)
    else params.delete('priority')
    const q = search.value.trim()
    if (q) params.set('q', q)
    else params.delete('q')
    const qs = params.toString()
    return location.pathname + (qs ? '?' + qs : '') + (includeHash ? location.hash : '')
  }
  function syncUrl(mode = 'replace') {
    if (!mode || typeof history === 'undefined') return
    const next = buildUrl(true)
    const cur = location.pathname + location.search + location.hash
    if (next === cur) return
    if (mode === 'push') history.pushState(null, '', next)
    else history.replaceState(null, '', next)
  }
  function readFiltersFromUrl() {
    const params = new URLSearchParams(location.search)
    let hadInvalid = false
    if (params.has('area')) {
      const raw = params.get('area') || ''
      if (raw && validAreas.has(raw)) area.value = raw
      else { area.value = ''; hadInvalid = true }
    } else area.value = ''
    if (params.has('priority')) {
      const raw = params.get('priority') || ''
      if (raw && validPrios.has(raw)) prio.value = raw
      else { prio.value = ''; hadInvalid = true }
    } else prio.value = ''
    if (params.has('q')) {
      const raw = (params.get('q') || '').trim()
      search.value = raw
      if (!raw) hadInvalid = true
    } else search.value = ''
    if (hadInvalid && typeof history !== 'undefined') {
      history.replaceState(null, '', buildUrl(true))
    }
  }
  let currentLocale = 'it'
  function localizeCard(card) {
    const badge = card.querySelector('.rm-missing')
    badge.hidden = currentLocale === 'en'
    badge.textContent = '⚠ '+missing[currentLocale]+' · '+currentLocale.toUpperCase()+' · '+words[26]+' (EN)'
    card.querySelector('summary').textContent = words[16]
    const link = card.querySelector('.rm-card-link')
    if (link) link.textContent = words[25]
    card.querySelector('.rm-prio').textContent = words[9+['high','medium','low'].indexOf(card.dataset.priority)]
  }
  const lists = Array.from(document.querySelectorAll('.rm-col'), col => {
    const cards = Array.from(col.querySelectorAll('.rm-card'))
    const isTodo = col.dataset.status === 'todo'
    const listHost = col.querySelector('.rm-col-list')
    const actions = col.querySelector('.rm-col-actions')
    const more = col.querySelector('.rm-more')
    const less = col.querySelector('.rm-less')
    const shown = col.querySelector('.rm-col-shown')
    const count = col.querySelector('.rm-col-count')
    const extraCount = Number(count.dataset.extraCount || '0')
    const index = new Map(cards.map(card=>[card, (card.id+' '+card.dataset.area+' '+card.dataset.priority+' '+card.querySelector('h3').textContent+' '+card.querySelector('p').textContent).toLowerCase()]))
    let visible = cards
    let renderedDyn = []
    let page = 0
    function update(reset, target) {
      if (reset) page = 0
      const query = search.value.trim().toLowerCase()
      const staticMatches = cards.filter(card =>
        (!area.value || area.value === card.dataset.area) &&
        (!prio.value || prio.value === card.dataset.priority) &&
        (!query || index.get(card).includes(query)))
      const dynMatches = (isTodo && dynamicLoaded) ? dynamicItems.filter(row =>
        (!area.value || area.value === row.area) &&
        (!prio.value || prio.value === 'medium') &&
        (!query || row.haystack.includes(query))) : []
      const matches = staticMatches.concat(dynMatches)
      const totalPages = Math.max(1, Math.ceil(matches.length / pageSize))
      const targetIndex = target ? staticMatches.indexOf(target) : -1
      if (targetIndex >= 0) {
        page = Math.floor(targetIndex / pageSize)
        const details = target.querySelector('details')
        if (details) details.open = true
      }
      if (page < 0) page = 0
      if (page >= totalPages) page = totalPages - 1
      visible.forEach(card => { card.hidden = true })
      renderedDyn.forEach(node => node.remove())
      renderedDyn = []
      const start = page * pageSize
      const end = Math.min(start + pageSize, matches.length)
      const slice = matches.slice(start, end)
      visible = []
      const emptyEl = col.querySelector('.rm-empty')
      slice.forEach(entry => {
        if (entry instanceof Element) {
          localizeCard(entry)
          entry.hidden = false
          visible.push(entry)
        } else {
          const node = makeDynamicCard(entry)
          listHost.insertBefore(node, emptyEl)
          renderedDyn.push(node)
        }
      })
      const badgeTotal = (isTodo && !dynamicLoaded && !area.value && !prio.value && !query) ? (matches.length + extraCount) : matches.length
      count.textContent = String(badgeTotal)
      shown.hidden = matches.length === 0
      shown.textContent = matches.length ? ((start + 1) + '–' + end + ' / ' + badgeTotal + ' · ' + (page + 1) + '/' + totalPages) : ''
      emptyEl.hidden = matches.length > 0
      more.hidden = totalPages <= 1
      less.hidden = totalPages <= 1
      more.disabled = page >= totalPages - 1
      less.disabled = page <= 0
      const moreLbl = more.querySelector('.rm-btn-label') || more
      const lessLbl = less.querySelector('.rm-btn-label') || less
      moreLbl.textContent = words[17] + (totalPages > 1 ? ' (' + (page + 1) + '/' + totalPages + ')' : '')
      lessLbl.textContent = words[18]
      actions.hidden = totalPages <= 1
      return staticMatches
    }
    more.onclick = () => {
      page += 1
      const next = update(false)
      next[page * pageSize]?.querySelector('h3 a')?.focus({ preventScroll: true })
    }
    less.onclick = () => {
      page -= 1
      const next = update(false)
      next[page * pageSize]?.querySelector('h3 a')?.focus({ preventScroll: true })
    }
    return update
  })
  const filter = (mode = 'replace') => {
    lists.forEach(update => update(true))
    if (mode) syncUrl(mode)
  }
  area.onchange = () => filter('push')
  prio.onchange = () => filter('push')
  search.oninput = () => filter('replace')
  search.onchange = () => filter('push')
  function reveal() {
    const target = document.getElementById(location.hash.slice(1))
    if (target?.matches('.rm-card')) {
      if (area.value && area.value !== target.dataset.area) area.value = ''
      if (prio.value && prio.value !== target.dataset.priority) prio.value = ''
      const q = search.value.trim().toLowerCase()
      if (q && !(target.id + ' ' + target.textContent).toLowerCase().includes(q)) search.value = ''
      lists.forEach(update => update(true, target))
      const details = target.querySelector('details')
      if (details) details.open = true
      target.scrollIntoView?.({ block: 'center' })
      target.querySelector('h3 a')?.focus({ preventScroll: true })
    }
  }
  function localize(locale) {
    if (!labels[locale]) return
    currentLocale=locale
    words=labels[locale]
    document.querySelector('main').lang=locale
    document.querySelectorAll('[data-rm]').forEach(el=>{el.textContent=words[Number(el.dataset.rm)]})
    const bind=(selector,index)=>document.querySelectorAll(selector).forEach(el=>{el.textContent=words[index]})
    bind('#rm-area option:first-child',7)
    bind('#rm-prio option:first-child',8)
    ;['high','medium','low'].forEach((value,i)=>bind('#rm-prio option[value="'+value+'"]',9+i))
    ;['todo','in_progress','blocked'].forEach((value,i)=>{
      bind('[data-status="'+value+'"] h2',13+i)
      document.querySelector('[data-status="'+value+'"] .rm-col-list')?.setAttribute('aria-label',words[13+i])
    })
    document.querySelectorAll('.rm-less').forEach(el=>{const lbl=el.querySelector('.rm-btn-label')||el;lbl.textContent=words[18]})
    bind('.rm-empty',19)
    area.setAttribute('aria-label',words[3])
    prio.setAttribute('aria-label',words[8])
    search.placeholder=words[12]
    search.setAttribute('aria-label',words[12])
    filter(null)
    if (location.hash) reveal()
  }
  readFiltersFromUrl()
  window.addEventListener('poliglotta:language',event=>localize(event.detail))
  localize(document.documentElement.lang || 'it')
  window.addEventListener('hashchange',reveal)
  window.addEventListener('popstate',()=>{
    readFiltersFromUrl()
    lists.forEach(update=>update(true))
    reveal()
  })
  if (isHttp && !isTestOrigin && typeof fetch === 'function') {
    Promise.all(['translation', 'mcq', 'source'].map(k =>
      fetch(k + '.json').then(r => (r.ok ? r.json() : [])).catch(() => []),
    )).then(groups => {
      const merged = []
      groups.forEach(arr => {
        if (!Array.isArray(arr)) return
        arr.forEach(row => {
          if (!row || !row.id || staticIds.has(row.id)) return
          merged.push({
            id: row.id,
            area: row.area,
            language: row.language || '',
            level: row.level || '',
            slug: row.slug || '',
            locale: row.locale || '',
            file: row.file || '',
            haystack: [row.id, row.area, row.language, row.level, row.slug, row.locale, row.file].join(' ').toLowerCase(),
          })
        })
      })
      dynamicItems = merged
      dynamicLoaded = true
      lists.forEach(update => update(false))
    }).catch(() => {})
  }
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
      items:db.prepare('SELECT id,area,language,level,slug,locale,file,status FROM item_kanban ORDER BY area,level,language,locale,slug,id').all(),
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
  const {tasks,updated,stats,areasDone,items} = loadTrackerSnapshot(baseDir)

  await writeFile(join(outDir, 'tasks.json'), JSON.stringify(tasks, null, 2))
  const itemGroups = Object.groupBy(items,row=>row.area)
  for(const kind of ['translation','mcq','source']){
    await writeFile(join(outDir,kind+'.json'),JSON.stringify(itemGroups[kind]||[]))
  }
  const areas = [...new Set([...tasks.map((t) => t.area), 'translation', 'mcq', 'source'])].sort()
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
      <a class="rm-missing" href="../contribute/index.html" aria-haspopup="dialog">⚠ Traduzione mancante · IT</a><h3 lang="en"><a href="#${escapeHtml(t.id)}">${escapeHtml(t.title)}</a></h3>
      <details><summary>Dettagli</summary>
      <code>npm run -s kanban -- ${escapeHtml(t.id)}</code>
      <p lang="en">${escapeHtml(t.notes)}</p>
      ${actionLink}</details>
    </article>`
  }

  const taskIds = new Set(tasks.map(t => t.id))
  const todoExtraItems = items.filter(row => !taskIds.has(row.id))

  const boardHtml = columns
    .map((col) => {
      const colTasks = tasks.filter((t) => t.status === col.key)
      const shownCount = Math.min(4, colTasks.length)
      const totalPages = Math.max(1, Math.ceil(colTasks.length / 4))
      const extraAttr = col.key === 'todo' ? ` data-extra-count="${todoExtraItems.length}"` : ''
      const displayCount = col.key === 'todo' ? colTasks.length + todoExtraItems.length : colTasks.length
      return `<section class="rm-col" data-status="${escapeHtml(col.key)}">
        <div class="rm-col-head">
          <h2 tabindex="-1">${escapeHtml(col.label)}</h2>
          <span class="rm-col-count"${extraAttr}>${displayCount}</span>
        </div>
        <div class="rm-col-list" role="region" aria-label="${escapeHtml(col.label)}">
          ${colTasks.map(renderCard).join('\n          ')}
          <p class="rm-empty"${colTasks.length ? ' hidden' : ''}>Nessuna attività per questo filtro.</p>
        </div>
        <p class="rm-col-shown" aria-live="polite"${colTasks.length ? '' : ' hidden'}>1–${shownCount} / ${displayCount} · 1/${totalPages}</p>
        <div class="rm-col-actions"${totalPages <= 1 ? ' hidden' : ''}>
          <button type="button" class="rm-less" disabled><svg class="rm-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg><span class="rm-btn-label">Mostra meno</span></button>
          <button type="button" class="rm-more"${totalPages <= 1 ? ' disabled' : ''}><span class="rm-btn-label">Mostra altro</span><svg class="rm-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg></button>
        </div>
      </section>`
    })
    .join('\n      ')

  const areaIconMap = {
    accessibility: 'eye', admin: 'shield', api: 'code', assessment: 'award',
    audio: 'volume', content: 'book', curriculum: 'compass', data: 'database',
    docs: 'file', editorial: 'file', i18n: 'globe', infra: 'sliders',
    listening: 'headphones', mcq: 'check', performance: 'zap', practice: 'check',
    privacy: 'lock', quality: 'award', release: 'tag', research: 'compass',
    security: 'shield', source: 'file', study: 'book', translation: 'globe', ui: 'layout',
  }
  const areaOptions = areas.map(a => `<option data-icon="${areaIconMap[a] || 'tag'}">${escapeHtml(a)}</option>`).join('')
  const openCount = tasks.length + todoExtraItems.length
  const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0)
  const label=i=>`<span data-rm="${i}">${escapeHtml(roadmapLabels.it[i])}</span>`
  const track=value=>`<span class="rm-track" aria-hidden="true"><i style="width:${value}%"></i></span>`
  const row=({area,closed,total})=>{
    const value=Math.floor(100*closed/total)
    return `<tr><th scope="row">${escapeHtml(area)}</th><td>${closed}</td><td>${total}</td><td><span class="rm-bar">${track(value)}<b>${value}%</b></span></td></tr>`
  }
  const metric=(title,n,total,scope='')=>`<article class="rm-ov-card">
    <strong>${pct(n,total)}%</strong><div>${label(title)}</div>
    <small>${scope}${n} / ${total}</small></article>`
  const bodyHtml = `<section class="rm-hero" data-localized-page>
      <h1>${label(0)} &amp; Kanban</h1>
      <div class="rm-summary"><span>${label(1)} · <b>${openCount}</b></span><span>${label(2)} · <b>${stats.doneCount}</b></span>
      </div>
    </section>
    <div class="rm-filters">
      <div class="rm-select-wrap">
        <svg class="rm-select-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
        <select id="rm-area" aria-label="Area"><option value="" data-icon="layers">Tutte le aree</option>${areaOptions}</select>
      </div>
      <div class="rm-select-wrap">
        <svg class="rm-select-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
        <select id="rm-prio" aria-label="Priorità"><option value="" data-icon="flag">Tutte le priorità</option><option value="high" data-icon="high">Alta</option><option value="medium" data-icon="medium">Media</option><option value="low" data-icon="low">Bassa</option></select>
      </div>
      <input id="rm-search" class="rm-search" type="search" placeholder="Cerca attività…" aria-label="Cerca attività nella roadmap">
    </div>

    <div class="rm-board">
      ${boardHtml}
    </div>

    <details class="rm-stats">
      <summary>${label(6)}</summary>
    <section class="rm-overview">
      ${metric(21,stats.richA1+stats.richRest,stats.richA1Total+stats.richRestTotal,'A1–C2 · ')}
      ${metric(22,stats.transDone,stats.transTotal)}
      ${metric(23,stats.a1Reviewed,stats.a1Total,'A1 · ')}
    </section>
    <table class="rm-progress">
      <thead><tr><th>${label(3)}</th><th>${label(4)}</th><th>${label(5)}</th><th>%</th></tr></thead>
      <tbody>${areasDone.map(row).join('')}</tbody>
    </table>
    </details>
    <a id="contribute" class="rm-contribute" href="../contribute/index.html">${label(20)} <b aria-hidden="true">→</b></a>`
  const html = await renderStaticPage({
    baseDir,
    title: 'Poliglotta · Roadmap & Kanban',
    description: 'Roadmap pubblica e bacheca Kanban di Poliglotta: stato dei corsi, revisione editoriale, traduzioni e priorità infrastrutturali.',
    canonicalPath: '/roadmap/',
    crumb: 'Roadmap',
    rootPrefix: '..',
    headMeta: `<meta name="date" content="${escapeHtml(updated)}">`,
    pageCss: PAGE_CSS,
    bodyHtml,
    extraScript: PAGE_SCRIPT,
  })
  await writeFile(join(outDir, 'index.html'), html)
}
