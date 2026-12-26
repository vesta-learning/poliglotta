// Shared level hub, assessment list, vocabulary and external listening resources.
import { UI_STRINGS } from "./ui-strings.js"
import { renderProvenancePill, renderStatusPill } from "./question-ui.js"
import { buildLevelAssessmentPool } from "./assessment.js"

const DAY_MS = 24 * 60 * 60 * 1000
const TEN_MIN_MS = 10 * 60 * 1000
const INTERVAL_STEPS = [3, 7, 14, 30, 60, 120, 180]

export function isVocabKnown(entry) {
  if (entry === true) return true
  if (entry && typeof entry === 'object') return entry.known === true
  return false
}

export function isVocabDue(entry, now = Date.now()) {
  if (!entry || typeof entry !== 'object') return false
  return typeof entry.dueAt === 'number' && Number.isFinite(entry.dueAt) && entry.dueAt <= now
}

export function nextVocabSchedule(entry, rating, now = Date.now()) {
  if (rating === 'again') {
    return { known: false, dueAt: now + TEN_MIN_MS, intervalDays: 0 }
  }
  if (rating === 'review') {
    return { known: false, dueAt: now + DAY_MS, intervalDays: 1 }
  }
  let prevDays = 0
  if (entry === true) {
    prevDays = 1
  } else if (
    entry &&
    typeof entry === 'object' &&
    typeof entry.intervalDays === 'number' &&
    Number.isFinite(entry.intervalDays) &&
    entry.intervalDays > 0
  ) {
    prevDays = entry.intervalDays
  }
  let nextIntervalDays
  if (prevDays < 3) nextIntervalDays = 3
  else if (prevDays < 7) nextIntervalDays = 7
  else if (prevDays < 14) nextIntervalDays = 14
  else if (prevDays < 30) nextIntervalDays = 30
  else {
    const step = INTERVAL_STEPS.find((d) => d > prevDays)
    nextIntervalDays = step ?? Math.round(prevDays * 2)
  }
  return {
    known: true,
    dueAt: now + nextIntervalDays * DAY_MS,
    intervalDays: nextIntervalDays,
  }
}

export function readFlagMap(storageKey) {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function saveFlagMap(storageKey, map) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(map))
    window.dispatchEvent(new Event('poliglotta:progress'))
  } catch {}
}

let vocabMode = 'study'
let vocabSession = null
let activeVocabKeyHandler = null

function clearVocabKeyHandler() {
  if (activeVocabKeyHandler) {
    document.removeEventListener('keydown', activeVocabKeyHandler)
    activeVocabKeyHandler = null
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('poliglotta:viewchange', clearVocabKeyHandler)
}

function shuffleList(items) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function buildVocabQueue(items, knownMap, includeAll = false, doShuffle = false, now = Date.now()) {
  const map = knownMap && typeof knownMap === 'object' ? knownMap : {}
  const due = []
  const unseen = []
  const future = []

  for (const v of items) {
    const entry = map[v.id]
    if (isVocabDue(entry, now)) {
      due.push({ id: v.id, dueAt: entry.dueAt })
    } else if (entry === undefined || entry === null || entry === false) {
      unseen.push(v.id)
    } else {
      const dueAt =
        entry && typeof entry === 'object' && typeof entry.dueAt === 'number' && Number.isFinite(entry.dueAt)
          ? entry.dueAt
          : Number.POSITIVE_INFINITY
      future.push({ id: v.id, dueAt })
    }
  }

  due.sort((a, b) => a.dueAt - b.dueAt)
  future.sort((a, b) => a.dueAt - b.dueAt)

  const dueIds = due.map((x) => x.id)
  const unseenIds = doShuffle ? shuffleList(unseen) : unseen
  const futureIds = includeAll
    ? (doShuffle ? shuffleList(future.map((x) => x.id)) : future.map((x) => x.id))
    : []

  return [...dueIds, ...unseenIds, ...futureIds]
}

function moduleLabel(ctx, key) {
  return ctx.u ? ctx.u(key) : UI_STRINGS[ctx.state.lang]?.[key] || key
}

function renderAttribution(ctx) {
  const attr = ctx.data.levelModules?.attribution
  if (!attr?.sourcesUrl || !/^https:\/\//.test(attr.sourcesUrl)) return
  const note = ctx.line('p', '', 'module-attribution')
  const a = ctx.add(note, 'a', moduleLabel(ctx, 'moduleSources'))
  a.href = attr.sourcesUrl
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
}

function downloadVocabTsv(ctx, items) {
  const { courseCode = 'en', courseMeta, level, state, exportFile } = ctx
  if (!items.length || typeof exportFile !== 'function') return
  const courseLabel = courseMeta?.en || courseMeta?.native || courseCode.toUpperCase()
  const lines = ['#separator:tab', '#html:false', '#tags column:4']
  for (const item of items) {
    const front = `${item.word} (${item.pos})`
    const meaning = state.lang === 'it' ? item.it : item.en
    const back = item.example ? `${meaning} — ${item.example}` : meaning
    const tag = `Poliglotta::${courseLabel}::${level}::Vocabulary`
    const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim()
    lines.push([clean(item.id), clean(front), clean(back), clean(tag)].join('\t'))
  }
  const filename = `polyglotta-${courseCode === 'en' ? '' : courseCode + '-'}${level.toLowerCase()}-vocab-${state.lang}.tsv`
  exportFile(filename, lines.join('\n') + '\n', 'text/tab-separated-values')
}

export function renderLevelHub(ctx) {
  const {
    data, state, courseDisplayName, level, vocabKey, listeningKey, studyPath,
    add, line, button, go, missingBanner, placementRow,
    btnIcon, svgIcon, u, lesson,
  } = ctx
  const modules = data.levelModules || { vocabulary: [], listening: [] }
  const vocabItems = Array.isArray(modules.vocabulary) ? modules.vocabulary : []
  const listenItems = Array.isArray(modules.listening) ? modules.listening : []
  const vocabMap = readFlagMap(vocabKey)
  const listenMap = readFlagMap(listeningKey)
  const vocabDone = vocabItems.filter((v) => isVocabKnown(vocabMap[v.id])).length
  const vocabPct = vocabItems.length ? Math.round((vocabDone / vocabItems.length) * 100) : 0
  const listenDone = listenItems.filter((v) => Boolean(listenMap[v.id])).length
  const listenPct = listenItems.length ? Math.round((listenDone / listenItems.length) * 100) : 0

  const placement = placementRow()
  const credited = new Set(placement?.credited)
  const covered = (x) => state.scores[x.slug] || credited.has(x.slug)
  const gDone = data.path.filter(covered).length
  const gTotal = data.path.length
  const gPct = gTotal ? Math.round((gDone / gTotal) * 100) : 0
  const nextLesson = studyPath.find((x) => !covered(x)) || studyPath[0]
  const hasRun = Boolean(state.run && state.run.position < state.run.queue.length)

  const tests = ctx.assessmentItems()
  const testsDone = tests.filter(item => Object.hasOwn(state.tests, item.scope)).length
  const total = gTotal + vocabItems.length + listenItems.length + tests.length
  const done = gDone + vocabDone + listenDone + testsDone
  const overall = total ? Math.floor(done / total * 100) : 0

  const mast = line('div', '', 'map-hero')
  add(mast, 'h1', courseDisplayName() + ' · ' + level)
  missingBanner(mast)

  const actionBar = add(mast, 'div', '', 'map-action-bar')

  const buttons = add(actionBar, 'div', '', 'actions map-actions-center')
  const studyBtn = btnIcon(
    buttons,
    [['polygon', { points: '6 4 20 12 6 20 6 4' }]],
    u('study'),
    () => (hasRun ? go('quiz') : nextLesson ? go('lesson', nextLesson.slug) : go('map')),
    'primary',
  )
  studyBtn.dataset.agentAction = 'study-next'
  studyBtn.disabled = !hasRun && !nextLesson
  if (data.curriculum.length) {
    const searchBtn = btnIcon(
      buttons,
      [['circle', { cx: '11', cy: '11', r: '7' }], ['line', { x1: '16.5', y1: '16.5', x2: '21', y2: '21' }]],
      u('search'),
      () => go('search'),
    )
    searchBtn.dataset.agentAction = 'open-search'
  }
  const progBtn = btnIcon(buttons, [['path', { d: 'M18 20V10M12 20V4M6 20v-6' }]], u('myProgress'), () => go('scorecard'))
  progBtn.dataset.agentAction = 'open-progress'


  const progress = add(mast, 'div', '', 'hub-overall')
  const progressLabel = add(progress, 'div', '', 'hub-card-meta')
  add(progressLabel, 'span', u('overallProgress') + ' · ' + done + ' / ' + total)
  add(progressLabel, 'strong', overall + '%')
  const progressTrack = add(progress, 'progress', '', 'hub-overall-track')
  progressTrack.max = total || 1
  progressTrack.value = done
  progressTrack.setAttribute('aria-label', u('overallProgress'))
  const grid = line('div', '', 'level-hub-grid')

  const makeCard = ({
    titleText, badgeText, pct, desc, btnLabel, onOpen, iconPaths,
    disabled = false, extraPlay = null, showBar = true, isSoon = false, status = 'draft',
  }) => {
    const card = add(grid, 'section', '', 'hub-card' + (disabled ? ' is-disabled' : '') + (isSoon ? ' is-soon' : ''))
    if (!disabled) {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button, a')) return
        onOpen()
      })
    }
    const head = add(card, 'div', '', 'hub-card-head')
    const iconWrap = add(head, 'span', '', 'hub-card-icon')
    iconWrap.append(
      svgIcon(
        'svg',
        {
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.9',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
        },
        iconPaths,
      ),
    )
    add(head, 'h2', titleText)
    if (!isSoon && status !== 'reviewed' && status !== 'verified') {
      head.append(renderStatusPill(status, 0, ctx.selectedUi || ctx.state.lang))
    }
    add(card, 'p', desc, 'hub-card-desc')
    const meta = add(card, 'div', '', 'hub-card-meta')
    if (isSoon) {
      add(meta, 'span', badgeText, 'hub-card-badge-soon')
    } else {
      add(meta, 'span', badgeText)
      add(meta, 'strong', pct + '%')
    }
    if (showBar) {
      const track = add(card, 'div', '', 'sc-bar-track')
      const fill = add(track, 'div', '', 'sc-bar-fill')
      fill.style.width = pct + '%'
    }
    const foot = add(card, 'div', '', 'hub-card-foot')
    const openB = button(foot, btnLabel, onOpen, isSoon ? '' : 'primary')
    openB.disabled = disabled
    if (extraPlay) foot.append(extraPlay)
  }

  const allGrammarReviewed = gTotal > 0 && data.path.every((x) => {
    const st = data.en?.[x.slug]?.status || data.it?.[x.slug]?.status
    return st === 'reviewed' || st === 'verified'
  })
  makeCard({
    titleText: u('grammar'),
    badgeText: gDone + ' / ' + gTotal + ' ' + u('lessonsUnit'),
    pct: gPct,
    desc: u('grammarDesc'),
    btnLabel: u('openGrammar'),
    onOpen: () => go('map'),
    iconPaths: [['path', { d: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15' }]],
    status: allGrammarReviewed ? 'verified' : 'draft',
  })
  makeCard({
    titleText: u('vocabulary'),
    badgeText: vocabDone + ' / ' + vocabItems.length + ' ' + u('wordsUnit'),
    pct: vocabPct,
    desc: u('vocabDesc'),
    btnLabel: u('studyVocab'),
    onOpen: () => go('vocabulary'),
    iconPaths: [['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }], ['path', { d: 'M7 10h10M7 14h6' }]],
  })
  const hasListening = listenItems.length > 0
  makeCard({
    titleText: u('listening'),
    badgeText: hasListening
      ? listenDone + ' / ' + listenItems.length
      : u('comingSoon'),
    pct: listenPct,
    desc: hasListening ? u('listeningActiveDesc') : u('listeningSoonDesc'),
    btnLabel: hasListening ? u('openListening') : u('details'),
    onOpen: () => go('listening'),
    iconPaths: [
      ['path', { d: 'M3 18v-6a9 9 0 0 1 18 0v6' }],
      ['path', { d: 'M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z' }],
    ],
    showBar: hasListening,
    isSoon: !hasListening,
  })
  makeCard({
    titleText: u('assessments'),
    badgeText: testsDone + ' / ' + tests.length + ' · ' + u('testsAttempted'),
    pct: tests.length ? Math.round(testsDone / tests.length * 100) : 0,
    desc: u('assessmentsDesc'),
    btnLabel: u('assessments'),
    onOpen: () => go('assessments'),
    iconPaths: [['rect', { x: '4', y: '3', width: '16', height: '18', rx: '2' }], ['path', { d: 'm8 10 2 2 5-5M8 16h8' }]],
  })
}

export function renderAssessmentsView(ctx) {
  const {
    data, state, level, add, line, button, u, assessmentItems, openAssessment,
    startReadiness, coursePrefix, isHttp,
  } = ctx
  const isIt = state.lang === 'it'
  const items = assessmentItems()
  const head = line('div', '', 'tools-head assessments-head')
  add(head, 'h1', u('assessments'))
  add(head, 'p', u('assessmentsDesc'))

  if (!items.length && !(data?.assessmentBank?.length)) {
    add(head, 'p', u('comingSoon'))
    return
  }

  // Provenance summary & Readiness Hero (shown whenever we have a level pool)
  const pool = typeof buildLevelAssessmentPool === 'function' ? buildLevelAssessmentPool(data) : []
  const unseenCount = pool.filter((e) => !state.attempts?.[e.id]).length
  const meta = data?.assessmentMeta || {
    poliglottaCount: (data?.assessmentBank || []).filter((x) => x?.provenance?.source !== 'universalcefr').length,
    universalcefrCount: (data?.assessmentBank || []).filter((x) => x?.provenance?.source === 'universalcefr').length,
    universalcefrStatus: 'awaiting_author_permission',
  }
  const readinessHistory = Array.isArray(state.readiness) ? state.readiness : []
  const latest = readinessHistory.at(-1) || null

  if (typeof startReadiness === 'function' && pool.length >= 10) {
    const hero = line('section', '', 'readiness-hero')
    const heroTop = add(hero, 'div', '', 'readiness-hero-top')
    const heroText = add(heroTop, 'div', '', 'readiness-hero-text')
    add(heroText, 'h2', u('readinessTitle').replace('{level}', level))
    add(heroText, 'p', u('unseenCount').replace('{n}', String(unseenCount)), 'readiness-unseen')

    if (latest) {
      const statusLabel = latest.status === 'ready'
        ? u('statusReady')
        : latest.status === 'borderline'
          ? u('statusBorderline')
          : u('statusNeedsWork')
      const badge = add(heroTop, 'span', `${latest.pct}% · ${statusLabel}`, `report-verdict-pill is-${latest.status}`)
      badge.title = `${latest.score} (${latest.form})`
    }

    // Provenance inventory strip
    const provBar = add(hero, 'div', '', 'readiness-provenance-strip')
    add(provBar, 'span', u('provenanceTitle') + ':', 'readiness-provenance-label')
    const pgWrap = add(provBar, 'span', '', 'readiness-prov-chip')
    pgWrap.append(renderProvenancePill({ source: 'poliglotta' }, state.lang))
    add(pgWrap, 'span', String(meta.poliglottaCount || pool.length) + ' item', 'readiness-prov-count')
    if (meta.universalcefrCount > 0) {
      const ucWrap = add(provBar, 'span', '', 'readiness-prov-chip is-separate')
      ucWrap.append(renderProvenancePill({ source: 'universalcefr' }, state.lang))
      add(ucWrap, 'span', String(meta.universalcefrCount) + ' item', 'readiness-prov-count')
    }

    // Subset selector state
    let selectedForm = 'fresh'
    const formCounts = new Map()
    for (const r of readinessHistory) {
      formCounts.set(r.form, (formCounts.get(r.form) || 0) + 1)
    }
    const subsetRow = add(hero, 'div', '', 'readiness-subsets')
    const subsets = [
      { id: 'fresh', label: u('subsetFresh') },
      { id: 'set-a', label: u('subsetSetA') },
      { id: 'set-b', label: u('subsetSetB') },
      { id: 'set-c', label: u('subsetSetC') },
    ]
    const subsetBtns = subsets.map((s) => {
      const count = formCounts.get(s.id) || 0
      const btn = button(
        subsetRow,
        count > 0 ? `${s.label} ✓` : s.label,
        () => {
          selectedForm = s.id
          subsetBtns.forEach(({ el, id }) => {
            const active = id === selectedForm
            el.classList.toggle('is-active', active)
            el.setAttribute('aria-pressed', String(active))
          })
        },
        'readiness-subset-pill' + (s.id === selectedForm ? ' is-active' : ''),
      )
      btn.setAttribute('aria-pressed', String(s.id === selectedForm))
      return { el: btn, id: s.id }
    })

    // 3 Mode cards: Quick (25), Level exam (50 · Recommended), Full final (100)
    const modeGrid = add(hero, 'div', '', 'readiness-modes')
    const quickSize = Math.min(25, pool.length)
    const stdSize = Math.min(50, pool.length)
    const fullItem = items.find((it) => it.mode === 'final')
    const modes = [
      {
        mode: 'quick',
        size: quickSize,
        title: u('readinessQuick'),
        desc: isIt
          ? 'Controllo veloce multi-formato su tutti i capitoli.'
          : 'Fast multi-format check across all chapters.',
        badge: `${quickSize} ${u('questionsUnit')}`,
        recommended: false,
      },
      {
        mode: 'standard',
        size: stdSize,
        title: u('readinessStandard'),
        desc: isIt
          ? 'Mix equilibrato di scelta multipla, multi-blank, gap e correzione errori.'
          : 'Balanced mix of MCQ, multi-blank, typed gaps, and error spotting.',
        badge: `${stdSize} ${u('questionsUnit')}`,
        recommended: true,
      },
    ]
    if (fullItem) {
      modes.push({
        mode: 'final',
        size: fullItem.size,
        title: u('readinessFull'),
        desc: isIt
          ? 'Copre l’intero livello con le domande dedicate finali.'
          : 'Covers the entire level including dedicated final-only items.',
        badge: `${fullItem.size} ${u('questionsUnit')}`,
        recommended: false,
        fullItem,
      })
    }

    for (const m of modes) {
      const card = add(modeGrid, 'article', '', 'readiness-mode-card' + (m.recommended ? ' is-recommended' : ''))
      const mHead = add(card, 'div', '', 'readiness-mode-head')
      add(mHead, 'strong', m.title)
      if (m.recommended) add(mHead, 'span', u('recommended'), 'readiness-rec-pill')
      add(card, 'span', m.badge, 'readiness-mode-count')
      add(card, 'p', m.desc, 'readiness-mode-desc')

      const resumeScope = m.mode === 'final' ? 'final' : `readiness-${m.size}-${selectedForm}`
      const isPaused = m.mode === 'final'
        ? state.run?.mode === 'final' && state.run.position < state.run.queue.length
        : state.run?.mode === 'readiness' && state.run.meta?.size === m.size && state.run.position < state.run.queue.length
      void resumeScope

      const launch = () => {
        if (m.fullItem) openAssessment(m.fullItem)
        else startReadiness({ mode: m.mode, size: m.size, form: selectedForm })
      }
      const foot = add(card, 'div', '', 'readiness-mode-foot')
      button(foot, isPaused ? u('resume') : u('startTest'), launch, m.recommended ? 'primary' : '')
    }

    if (readinessHistory.length > 0) {
      const hist = add(hero, 'div', '', 'readiness-history')
      add(hist, 'span', u('recentAttempts') + ':', 'readiness-history-label')
      for (const entry of readinessHistory.slice(-5).reverse()) {
        const pill = add(
          hist,
          'span',
          `${entry.form.toUpperCase()} · ${entry.total} ${u('questionsUnit')} · ${entry.pct}%`,
          `readiness-history-pill is-${entry.status}`,
        )
        pill.title = entry.score
      }
    }
  }

  // Chapter checks grid
  const chapterItems = items.filter((item) => item.mode === 'chapter')
  if (chapterItems.length > 0) {
    add(line('div', '', 'sc-section-head'), 'h2', u('chapterChecksHeading'))
    const list = line('div', '', 'assessment-chapters-grid')
    chapterItems.forEach((item, idx) => {
      const row = add(list, 'section', '', 'assessment-row')
      const info = add(row, 'div', '', 'assessment-row-info')
      const top = add(info, 'div', '', 'assessment-row-head')
      add(top, 'span', String(idx + 1).padStart(2, '0'), 'chapter-num')
      add(top, 'h3', item.label)
      const metaRow = add(info, 'div', '', 'assessment-row-meta')
      add(metaRow, 'span', `${item.size} ${u('questionsUnit')}`, 'sc-badge')
      if (state.tests[item.scope]) {
        add(metaRow, 'span', state.tests[item.scope], 'sc-badge sc-badge-good')
      }
      const resume = state.run?.mode === item.mode && state.run.scope === item.scope && state.run.position < state.run.queue.length
      button(row, resume ? u('resume') : u('startTest'), () => openAssessment(item), resume ? 'primary' : '')
    })
  }

  // Cross-level placement shortcut
  if (data?.course === 'en' || !data?.course) {
    const banner = line('section', '', 'placement-shortcut-card')
    const bText = add(banner, 'div', '', 'placement-shortcut-text')
    add(bText, 'strong', u('placementShortcut'))
    add(bText, 'p', u('placementShortcutDesc'))
    const link = add(banner, 'a', u('startTest') + ' →', 'lesson-back placement-shortcut-btn')
    link.href = isHttp ? (coursePrefix || '../') + 'placement/' : '../placement/index.html'
  }
}

export function renderVocabularyView(ctx) {
  const { data, state, level, targetLang, vocabKey, add, line, button, go, render, createAudioButton, svgIcon } = ctx
  const it = state.lang === 'it'
  const items = data.levelModules?.vocabulary || []
  const byId = new Map(items.map((v) => [v.id, v]))
  const known = readFlagMap(vocabKey)
  const done = items.filter((v) => isVocabKnown(known[v.id])).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0
  let focusedCardId = null
  const requestedCardId = ctx.focusVocabCardId || null
  if (requestedCardId && byId.has(requestedCardId)) {
    focusedCardId = requestedCardId
    ctx.clearFocusVocabCard?.()
    vocabMode = 'study'
    const baseQueue =
      vocabSession && vocabSession.key === vocabKey && Array.isArray(vocabSession.queue)
        ? vocabSession.queue.filter((id) => id !== requestedCardId)
        : buildVocabQueue(items, known, true, false).filter((id) => id !== requestedCardId)
    vocabSession = {
      key: vocabKey,
      queue: [requestedCardId, ...baseQueue],
      index: 0,
      flipped: false,
      showAll: true,
      focusedId: requestedCardId,
    }
  }

  const head = line('div', '', 'tools-head')
  add(head, 'h1', it ? 'Lessico & Frequenza' : 'Vocabulary & Frequency')

  if (!items.length) {
    const empty = line('section', '', 'map-empty-card')
    add(
      empty,
      'p',
      it
        ? 'La lista di frequenza per questo livello è in preparazione.'
        : 'The frequency list for this level is being prepared.',
    )
    return
  }

  // Study/List toggle
  const toolbar = line('div', '', 'vocab-toolbar')
  const modeTabs = add(toolbar, 'div', '', 'vocab-mode-tabs')
  modeTabs.setAttribute('role', 'tablist')
  const studyTab = button(
    modeTabs,
    it ? 'Studia (Flashcard)' : 'Study (Flashcards)',
    () => {
      vocabMode = 'study'
      render()
    },
    'vocab-tab' + (vocabMode === 'study' ? ' is-active' : ''),
  )
  studyTab.setAttribute('role', 'tab')
  studyTab.setAttribute('aria-selected', String(vocabMode === 'study'))
  const listTab = button(
    modeTabs,
    it ? 'Lista completa (' + items.length + ')' : 'Full list (' + items.length + ')',
    () => {
      vocabMode = 'list'
      render()
    },
    'vocab-tab' + (vocabMode === 'list' ? ' is-active' : ''),
  )
  listTab.setAttribute('role', 'tab')
  listTab.setAttribute('aria-selected', String(vocabMode === 'list'))

  const renderAnkiActions = () => {
    const ankiActions = line('div', '', 'vocab-anki-actions')
    const dlBtn = button(ankiActions, '', () => downloadVocabTsv(ctx, items), 'vocab-anki-btn')
    dlBtn.append(
      svgIcon('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'btn-icon' }, [
        ['path', { d: 'M12 3v12m-5-5 5 5 5-5M4 19h16' }],
      ]),
    )
    add(dlBtn, 'span', it ? 'Scarica per Anki (TSV)' : 'Download for Anki (TSV)')
    const guideLink = add(ankiActions, 'a', it ? 'Guida configurazione Anki →' : 'Anki setup guide →', 'vocab-guide-link')
    guideLink.href = (ctx.sitePrefix || '../../') + 'anki-guide/index.html'
  }

  if (vocabMode === 'study') {
    if (!vocabSession || vocabSession.key !== vocabKey) {
      const todo = buildVocabQueue(items, known, false, false)
      vocabSession = {
        key: vocabKey,
        queue: todo.length ? todo : buildVocabQueue(items, known, true, false),
        index: 0,
        flipped: false,
        showAll: todo.length === 0,
      }
    }

    const session = vocabSession
    const remaining = Math.max(0, session.queue.length - session.index)
    const currentId = session.queue[session.index]
    const currentItem = currentId ? byId.get(currentId) : null

    const progressWrap = line('div', '', 'vocab-study-meta')
    const statusText = currentItem
      ? (it
          ? 'Carta ' + (session.index + 1) + ' di ' + session.queue.length + ' · ' + done + ' conosciute'
          : 'Card ' + (session.index + 1) + ' of ' + session.queue.length + ' · ' + done + ' known')
      : (it ? 'Sessione completata · ' + done + ' / ' + items.length : 'Session complete · ' + done + ' / ' + items.length)
    add(progressWrap, 'span', statusText, 'vocab-progress-text')

    const sessionBtns = add(progressWrap, 'div', '', 'vocab-session-btns')
    const shuffleBtn = button(sessionBtns, it ? 'Mescola' : 'Shuffle', () => {
      const rest = shuffleList(session.queue.slice(session.index))
      session.queue = [...session.queue.slice(0, session.index), ...rest]
      session.flipped = false
      render()
    }, 'vocab-mini-btn')
    const reviewBtn = button(
      sessionBtns,
      session.showAll ? (it ? 'Solo da imparare' : 'Unlearned only') : (it ? 'Ripassa tutte' : 'Review all'),
      () => {
        const nextAll = !session.showAll
        const nextQueue = buildVocabQueue(items, readFlagMap(vocabKey), nextAll, false)
        session.showAll = nextAll
        session.queue = nextQueue
        session.index = 0
        session.flipped = false
        render()
      },
      'vocab-mini-btn',
    )

    for (const [control, path] of [
      [shuffleBtn, 'M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 6-6m2-3c2-3 3-3 4-3h3m-4-4 4 4-4 4'],
      [reviewBtn, 'M20 11a8 8 0 1 1-3-6M20 4v7h-7'],
    ]) {
      control.prepend(svgIcon('svg', {
        viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        'aria-hidden': 'true', class: 'btn-icon',
      }, [['path', { d: path }]]))
    }

    const bar = line('div', '', 'sc-bar-track vocab-bar-track')
    const fill = add(bar, 'div', '', 'sc-bar-fill')
    fill.style.width = pct + '%'

    if (!currentItem) {
      const complete = line('section', '', 'vocab-complete-card')
      add(complete, 'h2', it ? 'Ottimo lavoro! Mazzo completato' : 'Great job! Session complete')
      add(
        complete,
        'p',
        it
          ? 'Hai completato le carte in coda. Hai segnato come conosciute ' + done + ' parole su ' + items.length + '.'
          : 'You finished the queue. You have marked ' + done + ' of ' + items.length + ' words as known.',
      )
      const cActions = add(complete, 'div', '', 'actions')
      button(cActions, it ? 'Ricomincia sessione' : 'Restart session', () => {
        const cur = readFlagMap(vocabKey)
        const todo = buildVocabQueue(items, cur, false, true)
        session.queue = todo.length ? todo : buildVocabQueue(items, cur, true, true)
        session.showAll = todo.length === 0
        session.index = 0
        session.flipped = false
        render()
      }, 'primary')
      button(cActions, it ? 'Vedi lista completa' : 'View full list', () => {
        vocabMode = 'list'
        render()
      })
      renderAnkiActions()
      renderAttribution(ctx)
      return
    }

    const stage = line('div', '', 'vocab-stage')
    const isFocused = Boolean(focusedCardId === currentItem.id || session.focusedId === currentItem.id)
    const card = add(stage, 'div', '', 'vocab-flashcard' + (isFocused ? ' is-focused' : ''))
    card.dataset.vocabId = currentItem.id
    if (session.focusedId === currentItem.id && !focusedCardId) session.focusedId = null
    const inner = add(card, 'div', '', 'vocab-flashcard-inner')
    const front = add(inner, 'article', '', 'vocab-face vocab-face-front')
    const back = add(inner, 'article', '', 'vocab-face vocab-face-back')

    const fHead = add(front, 'div', '', 'vocab-face-head')
    add(fHead, 'span', currentItem.pos, 'pg-pill')
    const fFlip = button(fHead, it ? 'Mostra risposta ↻' : 'Show answer ↻', (e) => {
      e.stopPropagation()
      setFlipped(true)
    }, 'anki-flip-btn')
    fFlip.setAttribute('aria-expanded', 'false')

    const fCenter = add(front, 'div', '', 'vocab-face-center')
    const wordEl = add(fCenter, 'strong', currentItem.word, 'vocab-flash-word')
    wordEl.lang = targetLang
    const wordAudio = createAudioButton(currentItem.word, targetLang, state.lang)
    if (wordAudio) fCenter.append(wordAudio)

    const fHint = add(front, 'small', it ? 'Clicca la carta o premi Spazio per girare' : 'Click the card or press Space to flip', 'vocab-face-hint')
    fHint.setAttribute('aria-hidden', 'true')

    const bHead = add(back, 'div', '', 'vocab-face-head')
    add(bHead, 'span', currentItem.word + ' · ' + currentItem.pos, 'pg-pill')
    const bFlip = button(bHead, it ? '← Fronte ↻' : '← Front ↻', (e) => {
      e.stopPropagation()
      setFlipped(false)
    }, 'anki-flip-btn')
    bFlip.setAttribute('aria-expanded', 'true')

    const bCenter = add(back, 'div', '', 'vocab-face-center')
    add(bCenter, 'div', it ? currentItem.it : currentItem.en, 'vocab-flash-meaning')
    if (currentItem.example) {
      const exRow = add(bCenter, 'div', '', 'sentence-row vocab-flash-example')
      const exSpan = add(exRow, 'span', currentItem.example)
      exSpan.lang = targetLang
      const exAudio = createAudioButton(currentItem.example, targetLang, state.lang)
      if (exAudio) exRow.append(exAudio)
    }

    const bHint = add(back, 'small', it ? 'Scorciatoie: 1 Di nuovo · 2 Ripassa · 3 Conosciuta' : 'Shortcuts: 1 Again · 2 Review · 3 Known', 'vocab-face-hint')
    bHint.setAttribute('aria-hidden', 'true')

    const rateRow = line('div', '', 'vocab-rating-row')
    const setFlipped = (next) => {
      session.flipped = next
      card.classList.toggle('is-flipped', next)
      front.inert = next
      back.inert = !next
      front.setAttribute('aria-hidden', String(next))
      back.setAttribute('aria-hidden', String(!next))
      fFlip.setAttribute('aria-expanded', String(next))
      bFlip.setAttribute('aria-expanded', String(next))
      rateRow.classList.toggle('is-ready', next)
    }
    setFlipped(session.flipped)

    card.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) return
      if (window.getSelection && window.getSelection().toString()) return
      setFlipped(!session.flipped)
    })

    const rateAgain = () => {
      const nextMap = readFlagMap(vocabKey)
      nextMap[currentItem.id] = nextVocabSchedule(nextMap[currentItem.id], 'again')
      saveFlagMap(vocabKey, nextMap)
      const insertAt = Math.min(session.queue.length, session.index + 4)
      session.queue.splice(insertAt, 0, currentItem.id)
      session.index++
      session.flipped = false
      render()
    }
    const rateReview = () => {
      const nextMap = readFlagMap(vocabKey)
      nextMap[currentItem.id] = nextVocabSchedule(nextMap[currentItem.id], 'review')
      saveFlagMap(vocabKey, nextMap)
      session.index++
      session.flipped = false
      render()
    }
    const rateKnown = () => {
      const nextMap = readFlagMap(vocabKey)
      nextMap[currentItem.id] = nextVocabSchedule(nextMap[currentItem.id], 'known')
      saveFlagMap(vocabKey, nextMap)
      session.index++
      session.flipped = false
      render()
    }

    if (!session.flipped) {
      const revealBtn = button(rateRow, it ? 'Mostra risposta' : 'Show answer', () => {
        setFlipped(true)
        render()
      }, 'primary vocab-reveal-btn')
      revealBtn.setAttribute('aria-keyshortcuts', 'Space')
    } else {
      button(rateRow, it ? '1 · Di nuovo' : '1 · Again', rateAgain, 'vocab-rate-btn is-again')
      button(rateRow, it ? '2 · Ripassa' : '2 · Review', rateReview, 'vocab-rate-btn is-review')
      button(rateRow, it ? '3 · Conosciuta ✓' : '3 · Known ✓', rateKnown, 'vocab-rate-btn is-known')
    }

    clearVocabKeyHandler()
    activeVocabKeyHandler = (e) => {
      const tag = (e.target && e.target.tagName) || ''
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return
      if (e.code === 'Space') {
        e.preventDefault()
        session.flipped = !session.flipped
        render()
        return
      }
      if (!session.flipped) return
      if (e.key === '1') { e.preventDefault(); rateAgain() }
      else if (e.key === '2') { e.preventDefault(); rateReview() }
      else if (e.key === '3') { e.preventDefault(); rateKnown() }
    }
    document.addEventListener('keydown', activeVocabKeyHandler)

    add(stage, 'small', remaining + (it ? ' carte in coda' : ' cards left in queue'), 'vocab-queue-note')
    renderAnkiActions()
    renderAttribution(ctx)
    return
  }

  // Full reference list mode
  const bar = line('div', '', 'search-bar vocab-filter-bar')
  const search = add(bar, 'input')
  search.type = 'search'
  search.placeholder = it ? 'Filtra parole o traduzioni…' : 'Filter words or meanings…'
  search.setAttribute('aria-label', search.placeholder)
  const mode = add(bar, 'select')
  mode.setAttribute('aria-label', it ? 'Stato' : 'Status')
  add(mode, 'option', it ? 'Tutte' : 'All').value = 'all'
  add(mode, 'option', it ? 'Da imparare' : 'To learn').value = 'todo'
  add(mode, 'option', it ? 'Conosciute' : 'Known').value = 'done'

  const grid = line('div', '', 'vocab-grid')
  function draw() {
    const q = search.value.trim().toLowerCase()
    const filter = mode.value
    const cur = readFlagMap(vocabKey)
    grid.replaceChildren()
    const list = items.filter((v) => {
      const knownItem = isVocabKnown(cur[v.id])
      if (filter === 'done' && !knownItem) return false
      if (filter === 'todo' && knownItem) return false
      if (!q) return true
      return [v.word, v.it, v.en, v.pos, v.example].join(' ').toLowerCase().includes(q)
    })
    if (!list.length) {
      add(grid, 'p', it ? 'Nessuna parola trovata.' : 'No matching words.', 'search-empty')
      return
    }
    for (const item of list) {
      const entry = cur[item.id]
      const isKnown = isVocabKnown(entry)
      const isDue = isVocabDue(entry)
      const card = add(grid, 'article', '', 'vocab-card' + (isKnown ? ' is-known' : ''))
      card.dataset.vocabId = item.id
      const top = add(card, 'div', '', 'vocab-card-head')
      const w = add(top, 'strong', item.word, 'vocab-word')
      w.lang = targetLang
      const audio = createAudioButton(item.word, targetLang, state.lang)
      if (audio) top.append(audio)
      add(top, 'span', item.pos, 'pg-pill')
      if (isDue) add(top, 'span', it ? 'Da ripassare' : 'Due', 'pg-pill is-warn')
      add(card, 'div', it ? item.it : item.en, 'vocab-meaning')
      if (item.example) {
        const exRow = add(card, 'div', '', 'sentence-row vocab-example-row')
        const ex = add(exRow, 'span', item.example, 'vocab-example')
        ex.lang = targetLang
        const exAudio = createAudioButton(item.example, targetLang, state.lang)
        if (exAudio) exRow.append(exAudio)
      }
      const toggle = button(
        card,
        isKnown ? (it ? '✓ Conosciuta' : '✓ Known') : it ? '○ Segna conosciuta' : '○ Mark known',
        () => {
          const nextMap = readFlagMap(vocabKey)
          if (isVocabKnown(nextMap[item.id])) delete nextMap[item.id]
          else nextMap[item.id] = nextVocabSchedule(nextMap[item.id], 'known')
          saveFlagMap(vocabKey, nextMap)
          render()
        },
        isKnown ? 'vocab-toggle is-known' : 'vocab-toggle',
      )
      toggle.setAttribute('aria-pressed', String(isKnown))
    }
  }
  search.oninput = mode.onchange = draw
  draw()
  renderAnkiActions()
  renderAttribution(ctx)
}

const listeningFilters = new Map()

export function renderListeningView(ctx) {
  const { data, state, level, listeningKey, add, line, button, render } = ctx
  const u = (key) => moduleLabel(ctx, key)
  const it = state.lang === 'it'
  const items = data.levelModules?.listening || []
  const doneMap = readFlagMap(listeningKey)
  const head = line('div', '', 'tools-head')
  add(head, 'h1', u('listening'))

  if (!items.length) {
    const empty = line('section', '', 'map-empty-card listening-empty-card')
    add(empty, 'span', u('comingSoon'), 'pg-pill is-warn')
    const actions = add(empty, 'div', '', 'actions')
    const rm = add(actions, 'a', u('mediaRoadmap'), 'lesson-back')
    rm.href = (ctx.sitePrefix || '../../') + 'roadmap/index.html'
    renderAttribution(ctx)
    return
  }

  const categoryKeys = { all: 'mediaAll', audio: 'mediaAudio', video: 'mediaVideo', film: 'mediaFilm' }
  const filters = ['all', ...['audio', 'video', 'film'].filter(category => items.some(item => item.category === category))]
  const savedFilter = listeningFilters.get(listeningKey)
  const activeFilter = filters.includes(savedFilter) ? savedFilter : 'all'
  const controls = line('div', '', 'listening-filters')
  controls.setAttribute('role', 'group')
  controls.setAttribute('aria-label', u('mediaFilter'))
  for (const category of filters) {
    const active = category === activeFilter
    const chip = button(controls, u(categoryKeys[category]), () => {
      listeningFilters.set(listeningKey, category)
      render()
    }, 'vocab-tab' + (active ? ' is-active' : ''))
    chip.setAttribute('aria-pressed', String(active))
  }

  const grid = line('div', '', 'listening-grid')
  for (const item of items) {
    if (activeFilter !== 'all' && item.category !== activeFilter) continue
    const isDone = Boolean(doneMap[item.id])
    const card = add(grid, 'article', '', 'listening-card' + (isDone ? ' is-done' : ''))
    const top = add(card, 'div', '', 'listening-card-head')
    const lvlBadge = add(top, 'span', level, 'pg-pill')
    lvlBadge.dataset.level = String(level || '').toLowerCase()
    const category = item.category || 'audio'
    const categoryLabel = u(categoryKeys[category])
    add(top, 'span', categoryLabel, 'pg-pill listening-category')
    const provider = item.provider || item.source
    if (provider) add(top, 'span', provider, 'listening-tip')

    add(card, 'h2', item.title || (it ? item.titleIt : item.titleEn) || '')
    const desc = it ? (item.it || item.descIt) : (item.en || item.descEn)
    if (desc) add(card, 'p', desc, 'hub-card-desc')

    const foot = add(card, 'div', '', 'hub-card-foot')
    if (item.url && /^https:\/\//.test(item.url)) {
      const link = add(foot, 'a', u('mediaOpen'), 'lesson-back')
      link.href = item.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }

    const watched = category !== 'audio'
    const completedLabel = u(watched ? 'mediaWatched' : 'mediaListened')
    const markLabel = u(watched ? 'mediaMarkWatched' : 'mediaMarkListened')
    const toggle = button(
      foot,
      isDone ? '✓ ' + completedLabel : markLabel,
      () => {
        const nextMap = readFlagMap(listeningKey)
        if (nextMap[item.id]) delete nextMap[item.id]
        else nextMap[item.id] = true
        saveFlagMap(listeningKey, nextMap)
        render()
      },
      isDone ? 'listening-toggle is-completed' : 'listening-toggle',
    )
    toggle.setAttribute('aria-pressed', String(isDone))
  }
  renderAttribution(ctx)
}
