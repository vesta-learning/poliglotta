import { correggi } from '@poliglotta/core'
import { el as add } from '../ui/dom.js'
import { assess, evaluateLevelReadiness, filterSupportedItems, sample } from '../studio/assessment.js'
import { renderDidacticFeedback, renderInteractiveQuestion, renderProvenancePill } from '../studio/question-ui.js'

const { course, bank, size, revision, written, rules, titles } = JSON.parse(
  document.getElementById('data').textContent,
)
const levels = Object.keys(bank)
const key = 'polyglotta.placement.' + course + '.v1'
const root = document.querySelector('main')
let it = navigator.language.startsWith('it')
let run, result
try {
  it = (localStorage.getItem('polyglotta.ui') || navigator.language).startsWith('it')
  result = JSON.parse(localStorage.getItem(key))
  const saved = JSON.parse(localStorage.getItem(key + '.run'))
  if (saved?.revision === revision) run = saved
} catch {}
document.documentElement.lang = it ? 'it' : 'en'
const lang = it ? 'it' : 'en'
const t = (a, b) => (it ? a : b)
const label = course === 'de' ? t('Diagnosi A1', 'A1 diagnostic') : t('Test di livello', 'Placement test')
document.title = label + ' · Poliglotta'

function action(parent, text, fn, cls = 'primary') {
  const b = add(parent, 'button', text, cls)
  b.type = 'button'
  b.onclick = fn
  return b
}

function shuffle(items) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function persist() {
  try {
    if (run) localStorage.setItem(key + '.run', JSON.stringify(run))
    else {
      localStorage.setItem(key, JSON.stringify(result))
      localStorage.removeItem(key + '.run')
    }
  } catch {
    const warn = document.getElementById('warning')
    if (warn) warn.textContent = t('Salvataggio locale non disponibile', 'Local saving unavailable')
  }
}

function itemTypeOf(q) {
  if (q.type) return q.type
  if (Array.isArray(q.blanks)) return 'multi-gap'
  if (q.accept && Number.isInteger(q.wrong_token)) return 'error-id'
  if (q.accept) return 'gap'
  return 'mcq'
}

function normalizeForUi(q, optionOrder) {
  const type = itemTypeOf(q)
  if (type === 'mcq') {
    const rawOpts = Array.isArray(q.options) ? q.options : []
    const order = Array.isArray(optionOrder) && optionOrder.length === rawOpts.length
      ? optionOrder
      : rawOpts.map((_, i) => i)
    const mappedOpts = order.map((idx) => rawOpts[idx])
    const mappedAnswer = order.indexOf(q.answer)
    const mappedDistractors = {}
    if (q.distractors && typeof q.distractors === 'object') {
      order.forEach((origIdx, newIdx) => {
        if (q.distractors[String(origIdx)]) mappedDistractors[String(newIdx)] = q.distractors[String(origIdx)]
      })
    }
    return {
      ...q,
      type: 'mcq',
      options: mappedOpts,
      answer: mappedAnswer >= 0 ? mappedAnswer : 0,
      distractors: mappedDistractors,
      provenance: q.provenance || { source: 'poliglotta', license: 'CC-BY-4.0', bank: 'curriculum-practice-v1' },
    }
  }
  if (type === 'multi-gap') {
    const blanks = (q.blanks || []).map((b) =>
      b.options ? { ...b, options: b.options.slice() } : { ...b },
    )
    return {
      ...q,
      type: 'multi-gap',
      blanks,
      provenance: q.provenance || { source: 'poliglotta', license: 'CC-BY-4.0', bank: 'poliglotta-en-v1' },
    }
  }
  return {
    ...q,
    type,
    provenance: q.provenance || { source: 'poliglotta', license: 'CC-BY-4.0', bank: 'curriculum-practice-v1' },
  }
}

function pickMultiFormatForLevel(level, count) {
  const rawList = filterSupportedItems((bank[level] || []).map((q) => ({ ...q, type: itemTypeOf(q) })))
  // Prefer rich poliglotta-en-v1 items first (multi-format, 4-option MCQ, didactic notes)
  const rich = shuffle(rawList.filter((q) => q.provenance?.bank === 'poliglotta-en-v1'))
  const others = shuffle(rawList.filter((q) => q.provenance?.bank !== 'poliglotta-en-v1'))
  const selected = []
  const usedIds = new Set()

  for (const q of [...rich, ...others]) {
    if (selected.length >= count) break
    if (usedIds.has(q.id)) continue
    usedIds.add(q.id)
    const optionOrder = q.type === 'mcq' ? shuffle(q.options.map((_, i) => i)) : undefined
    selected.push([level, q.id, optionOrder])
  }
  return selected
}

function startEnglish({ mode = 'standard', perLevel = 20, targetLevel = null } = {}) {
  let queue = []
  const activeLevels = targetLevel ? [targetLevel] : levels
  for (const lvl of activeLevels) {
    queue = queue.concat(pickMultiFormatForLevel(lvl, perLevel))
  }
  queue = shuffle(queue)
  run = {
    revision,
    mode,
    perLevel,
    targetLevel,
    levels: activeLevels,
    answers: [],
    reviewLog: [],
    queue,
  }
  persist()
  play()
}

function startGerman() {
  const questions = sample(bank, size, shuffle, written)
  run = {
    revision,
    mode: 'legacy',
    levels,
    answers: [],
    reviewLog: [],
    queue: questions.map((q) => [q.level, q.id, q.options]),
  }
  persist()
  play()
}

function findItem(lvl, id) {
  return (bank[lvl] || []).find((row) => row.id === id)
}

function play() {
  root.replaceChildren()
  if (!run) return home()
  const i = run.answers.length
  if (i === run.queue.length) {
    const activeLevels = run.levels || levels
    const resolved = run.queue.map(([lvl, id, optOrder]) => {
      const raw = findItem(lvl, id)
      return { ...normalizeForUi(raw, optOrder), level: lvl }
    })
    if (course === 'de') {
      const legacyQs = run.queue.map(([lvl, id]) => ({ ...findItem(lvl, id), level: lvl }))
      result = assess(activeLevels, legacyQs, run.answers)
    } else {
      const perLevelResults = activeLevels.map((lvl) => {
        const items = []
        const ans = []
        resolved.forEach((q, idx) => {
          if (q.level !== lvl) return
          items.push(q)
          ans.push(run.reviewLog[idx])
        })
        const evalRes = evaluateLevelReadiness(items, ans)
        return {
          level: lvl,
          correct: evalRes.correct,
          total: evalRes.total,
          pct: evalRes.pct,
          passed: evalRes.status === 'ready',
          status: evalRes.status,
          categories: evalRes.categories,
          bySource: evalRes.bySource,
          review: evalRes.weakSlugs,
          credited: [],
          breakdown: [
            { total: evalRes.categories.recognition.total, correct: evalRes.categories.recognition.correct },
            { total: evalRes.categories.controlled.total + evalRes.categories.production.total, correct: evalRes.categories.controlled.correct + evalRes.categories.production.correct },
          ],
        }
      })
      result = {
        mode: run.mode,
        targetLevel: run.targetLevel || null,
        results: perLevelResults,
        next: perLevelResults.find((row) => !row.passed)?.level ?? null,
        log: run.queue.map(([lvl, id, optOrder], idx) => ({
          level: lvl,
          id,
          optOrder,
          ...run.reviewLog[idx],
        })),
      }
    }
    run = null
    persist()
    return home()
  }

  const [lvl, id, optOrder] = run.queue[i]
  const raw = findItem(lvl, id)
  const uiItem = normalizeForUi(raw, optOrder)

  const topbar = add(root, 'div', '', 'lesson-topbar quiz-topbar')
  action(topbar, t('← Riepilogo', '← Summary'), home, 'lesson-back')
  add(topbar, 'span', `${label} · ${lvl}`, 'lesson-pill')

  const progressRow = add(root, 'div', '', 'quiz-progress-row')
  add(progressRow, 'span', id, 'meta')
  add(progressRow, 'strong', `${i + 1} / ${run.queue.length}`, 'quiz-progress-counter')
  const bar = add(root, 'progress', '')
  bar.max = run.queue.length
  bar.value = i
  bar.setAttribute('aria-label', label)

  const submitValue = (value) => {
    let ok = false
    let esitiSpazi
    if (value === -1) {
      ok = false
    } else if (course === 'de') {
      ok = value === raw.answer
    } else {
      const grade = correggi(
        uiItem,
        { ...uiItem, distractors: uiItem.distractors || {} },
        value,
        rules,
      )
      ok = grade.corretto
      esitiSpazi = grade.esitiSpazi
    }
    run.answers.push(course === 'de' ? value : ok)
    run.reviewLog.push({ ok, value, ...(esitiSpazi ? { esitiSpazi } : {}) })
    persist()
    play()
  }

  renderInteractiveQuestion(root, uiItem, {
    lang,
    targetLang: course,
    onSubmit: submitValue,
    fixedWrongToken: uiItem.type === 'error-id' && uiItem.provenance?.bank !== 'poliglotta-en-v1',
  })

  const foot = add(root, 'div', '', 'actions placement-skip-row')
  action(foot, t('Non lo so', 'I don’t know'), () => submitValue(-1), 'link')
  action(foot, t('Pausa', 'Pause'), home, 'link')
}

function renderResults() {
  if (!result?.results) return
  const next = levels.includes(result.next) ? result.next : null
  const hero = add(root, 'section', '', 'report-hero')
  add(hero, 'div', t('RISULTATO ORIENTATIVO', 'DIAGNOSTIC RESULT'), 'meta')
  if (course === 'en') {
    const recText = result.targetLevel
      ? (result.results[0]?.passed
          ? t(`Sei pronto per andare oltre ${result.targetLevel}!`, `You look ready to move past ${result.targetLevel}!`)
          : t(`Consolida ancora ${result.targetLevel} prima di passare oltre.`, `Keep consolidating ${result.targetLevel} before moving up.`))
      : (next
          ? t('Livello consigliato da cui partire: ', 'Recommended starting level: ') + next
          : t('Tutte le soglie superate · Approfondisci C2', 'All thresholds met · Explore C2'))
    add(hero, 'h2', recText)
    const link = add(
      hero,
      'a',
      next ? t('Apri ', 'Open ') + next + ' →' : t('Esplora C2 →', 'Explore C2 →'),
      'lesson-back placement-link' + (!next || result.results[0]?.passed ? ' is-promoted' : ''),
    )
    link.href = '../' + (next || 'C2').toLowerCase() + '/index.html?view=hub'
  }

  const grid = add(root, 'div', '', 'placement-results-grid')
  for (const row of result.results) {
    if (!levels.includes(row.level)) continue
    const card = add(grid, 'section', '', 'placement-result-card')
    card.dataset.level = row.level.toLowerCase()
    const head = add(card, 'div', '', 'placement-result-head')
    add(head, 'span', row.level, 'search-level-badge').dataset.level = row.level.toLowerCase()
    const pct = row.pct ?? Math.round((100 * row.correct) / row.total)
    add(head, 'strong', `${pct}% · ${row.correct} / ${row.total}`)
    const status = row.status || (row.passed ? 'ready' : pct >= 70 ? 'borderline' : 'needs-work')
    const sLbl = status === 'ready'
      ? t('Pronto', 'Ready')
      : status === 'borderline'
        ? t('Quasi pronto', 'Almost ready')
        : t('Da consolidare', 'Needs practice')
    add(head, 'span', sLbl, `report-verdict-pill is-${status}`)

    const track = add(card, 'div', '', 'sc-bar-track')
    const fill = add(track, 'div', '', 'sc-bar-fill')
    fill.style.width = pct + '%'

    if (row.categories) {
      const bits = []
      if (row.categories.recognition.total) {
        bits.push(`${t('Riconoscimento', 'Recognition')} ${row.categories.recognition.correct}/${row.categories.recognition.total}`)
      }
      if (row.categories.controlled.total) {
        bits.push(`${t('Controllato', 'Controlled')} ${row.categories.controlled.correct}/${row.categories.controlled.total}`)
      }
      if (row.categories.production.total) {
        bits.push(`${t('Produzione', 'Production')} ${row.categories.production.correct}/${row.categories.production.total}`)
      }
      if (bits.length) add(card, 'p', bits.join(' · '), 'placement-breakdown-line')
    } else if (row.breakdown?.[1]?.total) {
      const [choice, typed] = row.breakdown
      add(card, 'p', `${t('Scelte', 'Choices')} ${choice.correct}/${choice.total} · ${t('Correzioni', 'Corrections')} ${typed.correct}/${typed.total}`)
    }

    if (row.review?.length) {
      const revWrap = add(card, 'div', '', 'placement-review-topics')
      add(revWrap, 'small', t('Da ripassare:', 'Review:'))
      for (const slug of row.review) {
        const qTitle = titles[slug]
        if (!qTitle || !Object.hasOwn(titles, slug)) continue
        const link = add(revWrap, 'a', qTitle[lang], 'placement-topic')
        link.href = course === 'de'
          ? '../a1/index.html#' + slug
          : '../' + row.level.toLowerCase() + '/index.html#' + slug
      }
    }
  }

  // Expandable didactic item-by-item review
  if (Array.isArray(result.log) && result.log.length > 0) {
    const missedEntries = result.log.filter((e) => !e.ok)
    const correctEntries = result.log.filter((e) => e.ok)
    if (missedEntries.length > 0) {
      add(root, 'h2', t(`Spiegazione degli errori (${missedEntries.length})`, `Review mistakes (${missedEntries.length})`))
      for (const entry of missedEntries) {
        const raw = findItem(entry.level, entry.id)
        if (!raw) continue
        const uiItem = normalizeForUi(raw, entry.optOrder)
        if (!uiItem.didactic && (raw.explanationIt || raw.explanation)) {
          uiItem.explanation = (it ? raw.explanationIt : raw.explanation) || raw.explanation || ''
        }
        renderDidacticFeedback(root, uiItem, entry, { lang, targetLang: course })
      }
    }
    if (correctEntries.length > 0) {
      const drawer = add(root, 'details', '', 'report-solved-drawer')
      add(drawer, 'summary', t(`Rivedi anche le risposte corrette (${correctEntries.length})`, `Review correct answers (${correctEntries.length})`))
      for (const entry of correctEntries) {
        const raw = findItem(entry.level, entry.id)
        if (!raw) continue
        const uiItem = normalizeForUi(raw, entry.optOrder)
        if (!uiItem.didactic && (raw.explanationIt || raw.explanation)) {
          uiItem.explanation = (it ? raw.explanationIt : raw.explanation) || raw.explanation || ''
        }
        renderDidacticFeedback(drawer, uiItem, entry, { lang, targetLang: course })
      }
    }
  }
}

function home() {
  root.replaceChildren()
  const hero = add(root, 'div', '', 'placement-hero')
  add(hero, 'h1', label)
  add(
    hero,
    'p',
    course === 'de'
      ? t('Prova breve sulle sole lezioni A1 disponibili.', 'Short check covering only the available A1 lessons.')
      : t(
          'Valutazione multi-formato con scelta multipla a 4 opzioni, multi-blank (trascina/scegli), completamento scritto e correzione errori.',
          'Multi-format assessment with 4-option MCQs, drag/select multi-blanks, typed gaps, and error spotting.',
        ),
  )

  if (course === 'en') {
    const provBar = add(hero, 'div', '', 'readiness-provenance-strip')
    add(provBar, 'span', t('Provenienza item:', 'Item sources:'), 'readiness-provenance-label')
    const pgWrap = add(provBar, 'span', '', 'readiness-prov-chip')
    pgWrap.append(renderProvenancePill({ source: 'poliglotta' }, lang))
    const totalRich = levels.reduce((n, l) => n + (bank[l] || []).filter((x) => x.provenance?.bank === 'poliglotta-en-v1').length, 0)
    add(pgWrap, 'span', `${totalRich}${t(' item multi-formato', ' multi-format items')}`, 'readiness-prov-count')
    const totalUniversal = levels.reduce((n, l) => n + (bank[l] || []).filter((x) => x.provenance?.source === 'universalcefr').length, 0)
    if (totalUniversal > 0) {
      const ucWrap = add(provBar, 'span', '', 'readiness-prov-chip is-separate')
      ucWrap.append(renderProvenancePill({ source: 'universalcefr' }, lang))
      add(ucWrap, 'span', `${totalUniversal} item`, 'readiness-prov-count')
    }
  }

  if (run) {
    const resumeBar = add(root, 'div', '', 'session-banner')
    add(resumeBar, 'span', `${t('Test in corso', 'Test in progress')} · ${run.answers.length} / ${run.queue.length}`)
    const acts = add(resumeBar, 'div', '', 'session-banner-actions')
    action(acts, t('Riprendi', 'Resume'), play, 'primary')
    action(acts, t('Annulla', 'Discard'), () => {
      if (confirm(t('Scartare il test in corso?', 'Discard your current test?'))) {
        run = null
        persist()
        home()
      }
    })
  }

  if (course === 'en') {
    add(root, 'h2', t('Placement completo A1–C2', 'Full placement A1–C2'))
    const grid = add(root, 'div', '', 'placement-mode-grid')
    const modes = [
      { mode: 'quick', perLevel: 10, title: t('Rapido', 'Quick'), badge: '60 ' + t('domande', 'items'), desc: t('10 domande multi-formato per livello.', '10 multi-format items per level.') },
      { mode: 'standard', perLevel: 20, title: t('Standard', 'Standard'), badge: '120 ' + t('domande', 'items'), desc: t('20 domande per livello (equilibrio ideale).', '20 items per level (best balance).'), rec: true },
      { mode: 'full', perLevel: 30, title: t('Completo', 'Full'), badge: '180 ' + t('domande', 'items'), desc: t('Tutti i 30 nuovi item per ciascun livello.', 'All 30 new items for every level.') },
    ]
    for (const m of modes) {
      const card = add(grid, 'article', '', 'readiness-mode-card' + (m.rec ? ' is-recommended' : ''))
      const mHead = add(card, 'div', '', 'readiness-mode-head')
      add(mHead, 'strong', m.title)
      if (m.rec) add(mHead, 'span', t('Consigliato', 'Recommended'), 'readiness-rec-pill')
      add(card, 'span', m.badge, 'readiness-mode-count')
      add(card, 'p', m.desc, 'readiness-mode-desc')
      const foot = add(card, 'div', '', 'readiness-mode-foot')
      action(foot, t('Inizia', 'Start'), () => {
        if (!run || confirm(t('Sostituire il test in corso?', 'Replace your current test?'))) startEnglish(m)
      }, m.rec ? 'primary' : '')
    }

    add(root, 'h2', t('Verifica singolo livello (30 domande)', 'Single-level check (30 items)'))
    const pillRow = add(root, 'div', '', 'placement-level-pills')
    for (const lvl of levels) {
      const btn = action(pillRow, `${lvl} · 30`, () => {
        if (!run || confirm(t('Sostituire il test in corso?', 'Replace your current test?'))) {
          startEnglish({ mode: 'level', perLevel: 30, targetLevel: lvl })
        }
      }, 'search-pill placement-level-pill')
      btn.dataset.level = lvl.toLowerCase()
    }
  } else {
    add(root, 'p', `${size * levels.length}${t(' domande · Puoi mettere in pausa e riprendere qui.', ' questions · Pause and resume here.')}`)
    action(root, result || run ? t('Nuovo test', 'New test') : t('Inizia', 'Start'), () => {
      if (!run || confirm(t('Sostituire il test in corso?', 'Replace your current test?'))) startGerman()
    }, run ? 'link' : 'primary')
  }

  renderResults()
}

home()
