// 3-card Level Hub, Vocabulary & Frequency list, and Immersive Listening views for the Study Studio.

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

function renderAttribution(ctx, textKey) {
  const attr = ctx.data.levelModules?.attribution
  const text = ctx.state.lang === 'it' ? attr?.[`${textKey}It`] : attr?.[`${textKey}En`]
  if (!text) return
  const note = ctx.line('p', '', 'module-attribution')
  ctx.add(note, 'span', text + ' ')
  if (attr?.sourcesUrl && /^https:\/\//.test(attr.sourcesUrl)) {
    const a = ctx.add(
      note,
      'a',
      ctx.state.lang === 'it' ? 'Fonti e attribuzioni ↗' : 'Sources & attributions ↗',
    )
    a.href = attr.sourcesUrl
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
  }
}

export function renderLevelHub(ctx) {
  const {
    data, state, courseMeta, level, vocabKey, listeningKey, studyPath,
    add, line, button, go, missingBanner, placementRow, cloneRailBtn,
    btnIcon, svgIcon, u, lesson,
  } = ctx
  const it = state.lang === 'it'
  const modules = data.levelModules || { vocabulary: [], listening: [] }
  const vocabItems = Array.isArray(modules.vocabulary) ? modules.vocabulary : []
  const listenItems = Array.isArray(modules.listening) ? modules.listening : []
  const vocabMap = readFlagMap(vocabKey)
  const listenMap = readFlagMap(listeningKey)
  const vocabDone = vocabItems.filter((v) => vocabMap[v.id]).length
  const vocabPct = vocabItems.length ? Math.round((vocabDone / vocabItems.length) * 100) : 0
  const listenDone = listenItems.filter((v) => listenMap[v.id]).length
  const listenPct = listenItems.length ? Math.round((listenDone / listenItems.length) * 100) : 0

  const placement = placementRow()
  const credited = new Set(placement?.credited)
  const covered = (x) => state.scores[x.slug] || credited.has(x.slug)
  const gDone = data.path.filter(covered).length
  const gTotal = data.path.length
  const gPct = gTotal ? Math.round((gDone / gTotal) * 100) : 0
  const nextLesson = studyPath.find((x) => !covered(x)) || studyPath[0]
  const hasRun = Boolean(state.run && state.run.position < state.run.queue.length)

  const mast = line('div', '', 'map-hero')
  add(mast, 'h1', (courseMeta[state.lang] || courseMeta.native) + ' · ' + level)
  missingBanner(mast)

  const actionBar = add(mast, 'div', '', 'map-action-bar')
  const prevSlot = add(actionBar, 'div', '', 'map-rail-prev')
  const rails = document.querySelector('nav.level-rails')
  cloneRailBtn(rails?.querySelector('a[rel="prev"]'), prevSlot, false)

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
      it ? 'Cerca' : 'Search',
      () => go('search'),
    )
    searchBtn.dataset.agentAction = 'open-search'
  }
  const progBtn = btnIcon(buttons, [['path', { d: 'M18 20V10M12 20V4M6 20v-6' }]], u('myProgress'), () => go('scorecard'))
  progBtn.dataset.agentAction = 'open-progress'

  const nextSlot = add(actionBar, 'div', '', 'map-rail-next')
  cloneRailBtn(rails?.querySelector('a[rel="next"]'), nextSlot, false)

  const grid = line('div', '', 'level-hub-grid')

  const makeCard = ({ titleText, badgeText, pct, desc, btnLabel, onOpen, iconPaths, disabled = false, extraPlay = null }) => {
    const card = add(grid, 'section', '', 'hub-card' + (disabled ? ' is-disabled' : ''))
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
    add(card, 'p', desc, 'hub-card-desc')
    const meta = add(card, 'div', '', 'hub-card-meta')
    add(meta, 'span', badgeText)
    add(meta, 'strong', pct + '%')
    const track = add(card, 'div', '', 'sc-bar-track')
    const fill = add(track, 'div', '', 'sc-bar-fill')
    fill.style.width = pct + '%'
    const foot = add(card, 'div', '', 'hub-card-foot')
    const openB = button(foot, btnLabel, onOpen, 'primary')
    openB.disabled = disabled
    if (extraPlay) foot.append(extraPlay)
  }

  let gPlay = null
  if (nextLesson) {
    gPlay = button(document.createElement('div'), '▶', () => go('lesson', nextLesson.slug), 'chapter-play-btn')
    gPlay.title = u('study') + ' · ' + lesson(nextLesson.slug).title
    gPlay.setAttribute('aria-label', gPlay.title)
  }
  makeCard({
    titleText: it ? 'Grammatica' : 'Grammar',
    badgeText: gDone + ' / ' + gTotal + (it ? ' lezioni' : ' lessons'),
    pct: gPct,
    desc: it
      ? 'Regole, tabelle, esempi commentati, scenari e verifiche per capitolo.'
      : 'Rules, tables, commented examples, contexts, and chapter tests.',
    btnLabel: it ? 'Apri Grammatica' : 'Open Grammar',
    onOpen: () => go('map'),
    iconPaths: [['path', { d: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15' }]],
    extraPlay: gPlay,
  })
  makeCard({
    titleText: it ? 'Lessico & Frequenza' : 'Vocabulary & Frequency',
    badgeText: vocabDone + ' / ' + vocabItems.length + (it ? ' parole' : ' words'),
    pct: vocabPct,
    desc: it
      ? 'Parole ad alta frequenza del livello con traduzione, esempio e pronuncia.'
      : 'High-frequency words for this level with translation, examples, and audio.',
    btnLabel: it ? 'Apri Lessico' : 'Open Vocabulary',
    onOpen: () => go('vocabulary'),
    iconPaths: [['path', { d: 'M4 6h16M4 12h16M4 18h10' }]],
  })
  makeCard({
    titleText: it ? 'Ascolto immersivo' : 'Immersive Listening',
    badgeText: listenDone + ' / ' + listenItems.length + (it ? ' attività' : ' items'),
    pct: listenPct,
    desc: it
      ? 'Dialoghi brevi con audio TTS, trascrizioni e risorse gratuite selezionate.'
      : 'Short TTS dialogues, transcripts, and curated free listening resources.',
    btnLabel: it ? 'Apri Ascolto' : 'Open Listening',
    onOpen: () => go('listening'),
    iconPaths: [
      ['path', { d: 'M3 18v-6a9 9 0 0 1 18 0v6' }],
      ['path', { d: 'M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z' }],
    ],
  })
}

export function renderVocabularyView(ctx) {
  const { data, state, level, targetLang, vocabKey, add, line, button, go, render, createAudioButton } = ctx
  const it = state.lang === 'it'
  const items = data.levelModules?.vocabulary || []
  const known = readFlagMap(vocabKey)
  const done = items.filter((v) => known[v.id]).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0

  const topbar = line('div', '', 'lesson-topbar scenario-topbar')
  button(topbar, '← ' + level, () => go('hub'), 'lesson-back')
  add(topbar, 'span', done + ' / ' + items.length + ' · ' + pct + '%', 'lesson-pill')

  const head = line('div', '', 'tools-head')
  add(head, 'h1', it ? 'Lessico & Frequenza' : 'Vocabulary & Frequency')
  add(
    head,
    'p',
    it
      ? 'Parole chiave ad alta frequenza per il livello ' + level + '.'
      : 'High-frequency core words for level ' + level + '.',
  )

  if (!items.length) {
    const empty = line('section', '', 'map-empty-card')
    add(
      empty,
      'p',
      it
        ? 'La lista di frequenza per questo livello è in preparazione.'
        : 'The frequency list for this level is being prepared.',
    )
    button(empty, '← ' + level, () => go('hub'), 'lesson-back')
    return
  }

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
      if (filter === 'done' && !cur[v.id]) return false
      if (filter === 'todo' && cur[v.id]) return false
      if (!q) return true
      return [v.word, v.it, v.en, v.pos, v.example].join(' ').toLowerCase().includes(q)
    })
    if (!list.length) {
      add(grid, 'p', it ? 'Nessuna parola trovata.' : 'No matching words.', 'search-empty')
      return
    }
    for (const item of list) {
      const isKnown = !!cur[item.id]
      const card = add(grid, 'article', '', 'vocab-card' + (isKnown ? ' is-known' : ''))
      const top = add(card, 'div', '', 'vocab-card-head')
      const w = add(top, 'strong', item.word, 'vocab-word')
      w.lang = targetLang
      const audio = createAudioButton(item.word, targetLang, state.lang)
      if (audio) top.append(audio)
      add(top, 'span', item.pos, 'pg-pill')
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
          if (nextMap[item.id]) delete nextMap[item.id]
          else nextMap[item.id] = true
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
  renderAttribution(ctx, 'vocab')
}

export function renderListeningView(ctx) {
  const { data, state, level, targetLang, listeningKey, add, line, button, go, render, createAudioButton } = ctx
  const it = state.lang === 'it'
  const items = data.levelModules?.listening || []
  const doneMap = readFlagMap(listeningKey)
  const done = items.filter((v) => doneMap[v.id]).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0

  const topbar = line('div', '', 'lesson-topbar scenario-topbar')
  button(topbar, '← ' + level, () => go('hub'), 'lesson-back')
  add(topbar, 'span', done + ' / ' + items.length + ' · ' + pct + '%', 'lesson-pill')

  const head = line('div', '', 'tools-head')
  add(head, 'h1', it ? 'Ascolto immersivo' : 'Immersive Listening')
  add(
    head,
    'p',
    it
      ? 'Dialoghi brevi e risorse audio gratuite per il livello ' + level + '.'
      : 'Short dialogues and curated free listening resources for level ' + level + '.',
  )

  if (!items.length) {
    const empty = line('section', '', 'map-empty-card')
    add(
      empty,
      'p',
      it
        ? 'Le risorse di ascolto per questo livello sono in preparazione.'
        : 'Listening resources for this level are being prepared.',
    )
    button(empty, '← ' + level, () => go('hub'), 'lesson-back')
    return
  }

  const grid = line('div', '', 'listening-grid')
  for (const item of items) {
    const isDone = !!doneMap[item.id]
    const card = add(grid, 'article', '', 'listening-card' + (isDone ? ' is-done' : ''))
    const top = add(card, 'div', '', 'listening-card-head')
    add(top, 'span', item.type === 'dialogue' ? (it ? 'Dialogo TTS' : 'TTS Dialogue') : item.source || (it ? 'Risorsa' : 'Resource'), 'pg-pill')
    add(card, 'h2', it ? item.titleIt : item.titleEn)
    add(card, 'p', it ? item.descIt : item.descEn, 'hub-card-desc')

    if (item.type === 'dialogue' && Array.isArray(item.lines)) {
      const fullText = item.lines.join(' ')
      const controlsRow = add(card, 'div', '', 'actions')
      const playAudio = createAudioButton(fullText, targetLang, state.lang)
      if (playAudio) controlsRow.append(playAudio)
      const det = add(card, 'details', '', 'listening-transcript')
      add(det, 'summary', it ? 'Mostra trascrizione' : 'Show transcript')
      for (const ln of item.lines) {
        const r = add(det, 'div', '', 'sentence-row listening-line')
        const s = add(r, 'span', ln)
        s.lang = targetLang
        const a = createAudioButton(ln, targetLang, state.lang)
        if (a) r.append(a)
      }
      if (item.tipIt || item.tipEn) {
        add(card, 'small', it ? item.tipIt : item.tipEn, 'listening-tip')
      }
    } else if (item.url && /^https:\/\//.test(item.url)) {
      const link = add(card, 'a', it ? 'Apri risorsa ↗' : 'Open resource ↗', 'lesson-back')
      link.href = item.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }

    const foot = add(card, 'div', '', 'hub-card-foot')
    const toggle = button(
      foot,
      isDone ? (it ? '✓ Completato' : '✓ Completed') : it ? '○ Segna completato' : '○ Mark completed',
      () => {
        const nextMap = readFlagMap(listeningKey)
        if (nextMap[item.id]) delete nextMap[item.id]
        else nextMap[item.id] = true
        saveFlagMap(listeningKey, nextMap)
        render()
      },
      isDone ? 'vocab-toggle is-known' : 'vocab-toggle',
    )
    toggle.setAttribute('aria-pressed', String(isDone))
  }
  renderAttribution(ctx, 'listening')
}
