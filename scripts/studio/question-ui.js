// Reusable DOM-only interactive question & structured didactic feedback renderer.
// Shared between Study Studio (scripts/studio/client.js) and Placement (scripts/landing/placement.js).
// DOM-only rendering: uses createElement, textContent, and replaceChildren exclusively.

import { el } from '../ui/dom.js'
import { chunks } from './session.js'

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F']

function svgDot(kind) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('width', '12')
  svg.setAttribute('height', '12')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'provenance-pill-icon')
  if (kind === 'universalcefr') {
    const poly = document.createElementNS(ns, 'polygon')
    poly.setAttribute('points', '8,1 15,8 8,15 1,8')
    poly.setAttribute('fill', 'currentColor')
    svg.append(poly)
  } else {
    const circle = document.createElementNS(ns, 'circle')
    circle.setAttribute('cx', '8')
    circle.setAttribute('cy', '8')
    circle.setAttribute('r', '5')
    circle.setAttribute('fill', 'currentColor')
    svg.append(circle)
  }
  return svg
}

/**
 * Renders a compact provenance capsule badge in the corner of a question/feedback card.
 * Distinguishes original Poliglotta items (CC BY 4.0) from UniversalCEFR-derived items.
 */
export function renderProvenancePill(provenance, lang = 'it') {
  const isIt = lang === 'it'
  const source = provenance?.source === 'universalcefr' ? 'universalcefr' : 'poliglotta'
  const pill = document.createElement('span')
  pill.className = `provenance-pill provenance-pill--${source}`
  pill.dataset.source = source
  pill.append(svgDot(source))
  const label = document.createElement('span')
  if (source === 'universalcefr') {
    const ref = provenance?.datasetId || 'Imperial et al., EMNLP 2025'
    label.textContent = 'UniversalCEFR'
    const tip = isIt
      ? `Item derivato/calibrato UniversalCEFR · ${ref}`
      : `UniversalCEFR item · ${ref}`
    pill.title = tip
    pill.setAttribute('aria-label', tip)
  } else {
    label.textContent = 'Poliglotta'
    const tip = isIt
      ? 'Item originale Poliglotta (CC BY 4.0)'
      : 'Original Poliglotta item (CC BY 4.0)'
    pill.title = tip
    pill.setAttribute('aria-label', tip)
  }
  pill.append(label)
  return pill
}

const STATUS_LABELS_I18N = {
  it: { draft: 'Bozza', sourced: 'Fonti', verified: 'Verificato' },
  en: { draft: 'Draft', sourced: 'Sources', verified: 'Verified' },
  de: { draft: 'Entwurf', sourced: 'Quellen', verified: 'Geprüft' },
  es: { draft: 'Borrador', sourced: 'Fuentes', verified: 'Verificado' },
  fr: { draft: 'Brouillon', sourced: 'Sources', verified: 'Vérifié' },
  pt: { draft: 'Rascunho', sourced: 'Fontes', verified: 'Verificado' },
  nl: { draft: 'Concept', sourced: 'Bronnen', verified: 'Gecontroleerd' },
  pl: { draft: 'Szkic', sourced: 'Źródła', verified: 'Zweryfikowano' },
  ru: { draft: 'Черновик', sourced: 'Источники', verified: 'Проверено' },
  tr: { draft: 'Taslak', sourced: 'Kaynaklar', verified: 'Doğrulandı' },
  ar: { draft: 'مسودة', sourced: 'مصادر', verified: 'موثق' },
  hi: { draft: 'ड्राफ्ट', sourced: 'स्रोत', verified: 'सत्यापित' },
  ja: { draft: '下書き', sourced: '出典', verified: '確認済み' },
  ko: { draft: '초안', sourced: '출처', verified: '검증됨' },
  zh: { draft: '草稿', sourced: '来源', verified: '已审核' },
}

/**
 * Renders an editorial verification status pill (Draft / Sources / Verified)
 * localized to a single native term across all 15 UI locales.
 */
export function renderStatusPill(status, sourcesCount = 0, lang = 'it') {
  const code = String(lang || 'en').slice(0, 2).toLowerCase()
  const labels = STATUS_LABELS_I18N[code] || STATUS_LABELS_I18N.en
  const isIt = code === 'it'
  const norm = String(status || 'draft').toLowerCase()
  const count = Math.max(0, Number(sourcesCount) || 0)
  const pill = document.createElement('span')
  if (norm === 'reviewed' || norm === 'verified') {
    pill.className = 'pg-status-pill pg-status-pill--verified'
    pill.dataset.status = 'verified'
    pill.textContent = labels.verified
    const tip = isIt
      ? 'Contenuto verificato da revisori umani.'
      : 'Content verified by human reviewers.'
    pill.title = tip
    pill.setAttribute('aria-label', tip)
  } else if (norm === 'sourced') {
    pill.className = 'pg-status-pill pg-status-pill--sourced'
    pill.dataset.status = 'sourced'
    pill.textContent = `${labels.verified} · ${labels.sourced} (${count})`
    const tip = isIt
      ? 'Contenuto supportato da fonti verificabili.'
      : 'Content supported by verifiable sources.'
    pill.title = tip
    pill.setAttribute('aria-label', tip)
  } else {
    pill.className = 'pg-status-pill pg-status-pill--draft'
    pill.dataset.status = 'draft'
    pill.textContent = labels.draft
    const tip = isIt
      ? 'Bozza non ancora revisionata: aperta a verifica umana e citazione di fonti.'
      : 'Unreviewed draft: open to human review and verifiable source citations.'
    pill.title = tip
    pill.setAttribute('aria-label', tip)
  }
  return pill
}

function resolveMultiGapMode(q) {
  if (q.mode) return q.mode
  if (Array.isArray(q.bank) && q.bank.length > 0) return 'bank'
  if (Array.isArray(q.blanks) && q.blanks.every((b) => Array.isArray(b.options) && b.options.length > 0)) {
    return 'select'
  }
  return 'type'
}

export function getTaskKind(q) {
  if (!q) return 'mcq'
  if (q.type === 'multi-gap') return 'multi-gap-' + resolveMultiGapMode(q)
  if (q.type === 'order' || (q.type === 'gap' && q.task === 'order')) return 'order'
  if (q.type === 'gap' && q.task === 'transform') return 'transform'
  return q.type || 'mcq'
}

/**
 * Renders a clear task-type pill identifying what interaction the learner must perform.
 */
export function renderTaskTypePill(q, lang = 'it') {
  const isIt = lang === 'it'
  const kind = getTaskKind(q)
  const labels = {
    mcq: isIt ? 'Scelta multipla' : 'Multiple choice',
    gap: isIt ? 'Completa lo spazio' : 'Fill in the blank',
    transform: isIt ? 'Trasforma' : 'Transform',
    order: isIt ? 'Riordina la frase' : 'Order the sentence',
    'multi-gap-bank': isIt ? 'Trascina negli spazi' : 'Drag into blanks',
    'multi-gap-select': isIt ? 'Scegli negli spazi' : 'Choose in blanks',
    'multi-gap-type': isIt ? 'Completa gli spazi' : 'Fill in the blanks',
    'error-id': isIt ? 'Correggi l’errore' : 'Fix the error',
  }
  const pill = document.createElement('span')
  pill.className = 'quiz-type-badge'
  pill.dataset.kind = kind
  pill.textContent = labels[kind] || labels.mcq
  return pill
}

function instructionText(q, lang, fixedWrongToken) {
  const isIt = lang === 'it'
  const kind = getTaskKind(q)
  switch (kind) {
    case 'mcq':
      return isIt
        ? 'Scegli l’unica opzione corretta per completare la frase.'
        : 'Select the single best option to complete the sentence.'
    case 'gap':
      return isIt
        ? 'Scrivi la forma corretta nello spazio vuoto.'
        : 'Type the correct form directly in the blank.'
    case 'transform':
      return isIt
        ? 'Trasforma l’indicazione tra parentesi nella forma corretta.'
        : 'Transform the cue in brackets into the correct form.'
    case 'order':
      return isIt
        ? 'Componi la frase cliccando i blocchi nell’ordine corretto.'
        : 'Build the sentence by clicking the chunks in the right order.'
    case 'multi-gap-bank':
      return isIt
        ? 'Trascina le parole negli spazi oppure clicca una parola per inserirla nello spazio attivo.'
        : 'Drag words into the blanks or click a word to place it in the active blank.'
    case 'multi-gap-select':
      return isIt
        ? 'Apri ogni menu a tendina e scegli l’opzione corretta per ciascuno spazio.'
        : 'Choose the right option from each inline dropdown.'
    case 'multi-gap-type':
      return isIt
        ? 'Completa tutti gli spazi vuoti nella frase.'
        : 'Fill in every blank in the sentence.'
    case 'error-id':
      return fixedWrongToken
        ? (isIt ? 'Scrivi la correzione per la parola evidenziata.' : 'Type the correction for the highlighted word.')
        : (isIt ? 'Clicca la parola errata nella frase e scrivi la forma corretta.' : 'Click the wrong word in the sentence, then type its correction.')
    default:
      return ''
  }
}

function splitPromptCue(prompt) {
  const trimmed = String(prompt ?? '').trim()
  const match = /^(.*?)(\s*\([^()]{1,40}\))\s*$/.exec(trimmed)
  if (!match) return { body: trimmed, cue: '' }
  return { body: match[1].trimEnd(), cue: match[2].trim().slice(1, -1) }
}

function makeAudioNode(audioFactory, text, targetLang, lang) {
  if (typeof audioFactory !== 'function') return null
  const clean = String(text ?? '').replace(/___/g, '…').trim()
  if (!clean) return null
  return audioFactory(clean, targetLang, lang) || null
}

function appendCardHead(host, q, lang) {
  const head = el(host, 'div', '', 'quiz-card-head')
  head.append(renderTaskTypePill(q, lang))
  const badges = el(head, 'div', '', 'quiz-card-badges')
  badges.append(renderStatusPill(q.status, Array.isArray(q.sources) ? q.sources.length : 0, lang))
  badges.append(renderProvenancePill(q.provenance, lang))
  return head
}

function renderMcq(host, q, { lang, targetLang, onSubmit, audioFactory }) {
  const sentenceWrap = el(host, 'div', '', 'quiz-sentence-wrap')
  const sentence = el(sentenceWrap, 'p', '', 'quiz-sentence')
  sentence.lang = targetLang
  const parts = String(q.prompt || '').split('___')
  parts.forEach((part, idx) => {
    if (part) sentence.append(document.createTextNode(part))
    if (idx < parts.length - 1) {
      const slot = el(sentence, 'span', '___', 'quiz-blank-slot')
      slot.setAttribute('aria-label', lang === 'it' ? 'spazio vuoto' : 'blank')
    }
  })
  const audio = makeAudioNode(audioFactory, q.prompt, targetLang, lang)
  if (audio) sentenceWrap.append(audio)

  const opts = Array.isArray(q.options) ? q.options : []
  const maxLen = opts.reduce((m, s) => Math.max(m, String(s || '').length), 0)
  const useTwoCol = opts.length >= 4 && maxLen <= 28
  const grid = el(host, 'div', '', 'quiz-options-grid' + (useTwoCol ? ' is-two-col' : ''))
  opts.forEach((text, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'option quiz-option-card'
    btn.dataset.optionIndex = String(i)
    el(btn, 'span', OPTION_KEYS[i] || String(i + 1), 'quiz-option-key')
    const txt = el(btn, 'span', String(text), 'quiz-option-text')
    txt.lang = targetLang
    btn.onclick = () => onSubmit(i)
    grid.append(btn)
  })
}

function renderSingleGap(host, q, { lang, targetLang, draft, onDraft, onSubmit, audioFactory }) {
  const isIt = lang === 'it'
  const form = el(host, 'form', '', 'quiz-gap-form')
  const { body, cue } = splitPromptCue(q.prompt)

  const row = el(form, 'div', '', 'quiz-sentence-wrap')
  const hasInlineBlank = body.includes('___')
  const input = document.createElement('input')
  input.type = 'text'
  input.className = hasInlineBlank ? 'quiz-inline-input' : 'quiz-full-input'
  input.required = true
  input.maxLength = 80
  input.autocomplete = 'off'
  input.autocapitalize = 'off'
  input.spellcheck = false
  input.lang = targetLang
  input.placeholder = isIt ? 'Scrivi qui…' : 'Type here…'
  input.setAttribute('aria-label', isIt ? 'Risposta per lo spazio vuoto' : 'Answer for blank')
  input.value = draft?.text || ''

  if (hasInlineBlank) {
    const sentence = el(row, 'p', '', 'quiz-sentence')
    sentence.lang = targetLang
    const parts = body.split('___')
    sentence.append(document.createTextNode(parts[0]))
    sentence.append(input)
    if (parts.length > 1) sentence.append(document.createTextNode(parts.slice(1).join('___')))
    if (cue) {
      el(sentence, 'span', cue, 'quiz-cue')
    }
  } else {
    const sentence = el(row, 'p', q.prompt, 'quiz-sentence')
    sentence.lang = targetLang
    form.append(input)
  }

  const audio = makeAudioNode(audioFactory, body, targetLang, lang)
  if (audio) row.append(audio)

  const checkBtn = el(el(form, 'div', '', 'actions quiz-submit-row'), 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'submit'

  input.oninput = () => {
    onDraft?.({ ...(draft || {}), text: input.value })
    checkBtn.disabled = !input.value.trim()
  }
  checkBtn.disabled = !input.value.trim()
  input.addEventListener('focus', () => {
    setTimeout(() => form.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 120)
  })
  form.onsubmit = (e) => {
    e.preventDefault()
    if (input.value.trim()) onSubmit(input.value.trim())
  }
}

function renderMultiGapBank(host, q, { lang, targetLang, draft, onDraft, onSubmit, audioFactory }) {
  const isIt = lang === 'it'
  const parts = String(q.prompt || '').split('___')
  const blankCount = q.blanks.length
  const bankItems = Array.isArray(q.bank) ? q.bank.slice() : []

  // Track which bank chip index occupies each blank slot (-1 = empty)
  const slots = Array.isArray(draft?.slots) && draft.slots.length === blankCount
    ? draft.slots.map((v) => (Number.isInteger(v) && v >= -1 && v < bankItems.length ? v : -1))
    : Array(blankCount).fill(-1)
  let activeSlot = Math.max(0, slots.indexOf(-1))
  let draggedChipIdx = null
  let draggedFromSlot = -1

  const sentenceWrap = el(host, 'div', '', 'quiz-sentence-wrap')
  const sentence = el(sentenceWrap, 'p', '', 'mg-sentence')
  sentence.lang = targetLang
  const slotButtons = []

  const persistDraft = () => {
    onDraft?.({ ...(draft || {}), slots: slots.slice() })
  }

  const sync = () => {
    const usedChips = new Set(slots.filter((i) => i >= 0))
    slotButtons.forEach((btn, idx) => {
      const chipIdx = slots[idx]
      const filled = chipIdx >= 0
      btn.replaceChildren()
      btn.classList.toggle('is-filled', filled)
      btn.classList.toggle('is-active', idx === activeSlot)
      btn.draggable = filled
      el(btn, 'span', String(idx + 1), 'mg-slot-num')
      if (filled) {
        el(btn, 'span', bankItems[chipIdx], 'mg-slot-text')
        btn.setAttribute('aria-label', `${isIt ? 'Spazio' : 'Blank'} ${idx + 1}: ${bankItems[chipIdx]}. ${isIt ? 'Clicca per rimuovere' : 'Click to remove'}`)
      } else {
        el(btn, 'span', isIt ? '…' : '…', 'mg-slot-placeholder')
        btn.setAttribute('aria-label', `${isIt ? 'Spazio vuoto' : 'Empty blank'} ${idx + 1}`)
      }
    })
    chipButtons.forEach((btn, chipIdx) => {
      const isUsed = usedChips.has(chipIdx)
      btn.classList.toggle('is-used', isUsed)
      btn.disabled = isUsed
      btn.draggable = !isUsed
      btn.setAttribute('aria-pressed', String(isUsed))
    })
    const allFilled = slots.every((i) => i >= 0)
    checkBtn.disabled = !allFilled
    clearBtn.disabled = slots.every((i) => i < 0)
    persistDraft()
  }

  const placeChipInSlot = (chipIdx, slotIdx, fromSlot = -1) => {
    if (chipIdx < 0 || chipIdx >= bankItems.length || slotIdx < 0 || slotIdx >= blankCount) return
    const existing = slots[slotIdx]
    // If dragging from another slot, swap cleanly
    if (fromSlot >= 0 && fromSlot !== slotIdx) {
      slots[fromSlot] = existing
    } else {
      const prevLoc = slots.indexOf(chipIdx)
      if (prevLoc >= 0) slots[prevLoc] = -1
    }
    slots[slotIdx] = chipIdx
    const nextEmpty = slots.indexOf(-1)
    activeSlot = nextEmpty >= 0 ? nextEmpty : slotIdx
    sync()
    announceBank(
      isIt
        ? `Inserito "${bankItems[chipIdx]}" nello spazio ${slotIdx + 1}.`
        : `Placed "${bankItems[chipIdx]}" in blank ${slotIdx + 1}.`,
    )
  }

  parts.forEach((part, idx) => {
    if (part) sentence.append(document.createTextNode(part))
    if (idx < blankCount) {
      const slotBtn = document.createElement('button')
      slotBtn.type = 'button'
      slotBtn.className = 'mg-drop-slot'
      slotBtn.dataset.slotIndex = String(idx)
      slotBtn.onclick = () => {
        if (slots[idx] >= 0) {
          const removed = bankItems[slots[idx]]
          slots[idx] = -1
          activeSlot = idx
          sync()
          announceBank(isIt ? `Rimosso "${removed}" dallo spazio ${idx + 1}.` : `Removed "${removed}" from blank ${idx + 1}.`)
        } else {
          activeSlot = idx
          sync()
          announceBank(isIt ? `Spazio ${idx + 1} selezionato.` : `Blank ${idx + 1} selected.`)
        }
      }
      slotBtn.addEventListener('dragstart', (e) => {
        if (slots[idx] < 0) { e.preventDefault(); return }
        draggedChipIdx = slots[idx]
        draggedFromSlot = idx
        slotBtn.classList.add('is-dragging')
        try {
          e.dataTransfer?.setData('text/plain', String(draggedChipIdx))
          e.dataTransfer.effectAllowed = 'move'
        } catch {}
      })
      slotBtn.addEventListener('dragend', () => {
        slotBtn.classList.remove('is-dragging')
        draggedChipIdx = null
        draggedFromSlot = -1
      })
      slotBtn.addEventListener('dragover', (e) => {
        e.preventDefault()
        slotBtn.classList.add('is-dragover')
      })
      slotBtn.addEventListener('dragleave', () => {
        slotBtn.classList.remove('is-dragover')
      })
      slotBtn.addEventListener('drop', (e) => {
        e.preventDefault()
        slotBtn.classList.remove('is-dragover')
        const raw = e.dataTransfer?.getData?.('text/plain')
        const chipIdx = draggedChipIdx !== null ? draggedChipIdx : Number.parseInt(raw || '', 10)
        if (Number.isInteger(chipIdx)) {
          placeChipInSlot(chipIdx, idx, draggedFromSlot)
        }
        draggedChipIdx = null
        draggedFromSlot = -1
      })
      slotButtons.push(slotBtn)
      sentence.append(slotBtn)
    }
  })

  const audio = makeAudioNode(audioFactory, q.prompt, targetLang, lang)
  if (audio) sentenceWrap.append(audio)

  // Word bank
  const bankStatus = el(host, 'div', '', 'sr-only')
  bankStatus.setAttribute('role', 'status')
  bankStatus.setAttribute('aria-live', 'polite')
  bankStatus.setAttribute('aria-atomic', 'true')
  const announceBank = (msg) => {
    bankStatus.textContent = msg
  }

  const bankWrap = el(host, 'div', '', 'mg-bank')
  bankWrap.setAttribute('role', 'group')
  bankWrap.setAttribute('aria-label', isIt ? 'Banca parole' : 'Word bank')
  bankWrap.addEventListener('dragover', (e) => {
    if (draggedFromSlot >= 0) e.preventDefault()
  })
  bankWrap.addEventListener('drop', (e) => {
    if (draggedFromSlot >= 0) {
      e.preventDefault()
      slots[draggedFromSlot] = -1
      activeSlot = draggedFromSlot
      draggedChipIdx = null
      draggedFromSlot = -1
      sync()
    }
  })

  const chipButtons = bankItems.map((word, chipIdx) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'mg-chip'
    chip.dataset.chipIndex = String(chipIdx)
    chip.textContent = word
    chip.lang = targetLang
    chip.draggable = true
    chip.onclick = () => {
      if (chip.disabled) return
      const target = slots[activeSlot] < 0 ? activeSlot : slots.indexOf(-1)
      if (target >= 0) placeChipInSlot(chipIdx, target)
    }
    chip.addEventListener('dragstart', (e) => {
      draggedChipIdx = chipIdx
      draggedFromSlot = -1
      chip.classList.add('is-dragging')
      try {
        e.dataTransfer?.setData('text/plain', String(chipIdx))
        e.dataTransfer.effectAllowed = 'move'
      } catch {}
    })
    chip.addEventListener('dragend', () => {
      chip.classList.remove('is-dragging')
      draggedChipIdx = null
      draggedFromSlot = -1
    })
    bankWrap.append(chip)
    return chip
  })

  const bar = el(host, 'div', '', 'actions quiz-submit-row')
  const clearBtn = el(bar, 'button', isIt ? 'Svuota' : 'Clear', 'mg-clear-btn')
  clearBtn.type = 'button'
  clearBtn.onclick = () => {
    for (let i = 0; i < slots.length; i++) slots[i] = -1
    activeSlot = 0
    sync()
  }
  const checkBtn = el(bar, 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'button'
  checkBtn.onclick = () => {
    if (slots.every((i) => i >= 0)) {
      onSubmit(slots.map((i) => bankItems[i]))
    }
  }
  sync()
}

function renderMultiGapSelect(host, q, { lang, targetLang, draft, onDraft, onSubmit, audioFactory }) {
  const isIt = lang === 'it'
  const form = el(host, 'form', '', 'mg-form')
  const parts = String(q.prompt || '').split('___')
  const blankCount = q.blanks.length
  const values = Array.isArray(draft?.values) && draft.values.length === blankCount
    ? draft.values.slice()
    : Array(blankCount).fill('')

  const sentenceWrap = el(form, 'div', '', 'quiz-sentence-wrap')
  const sentence = el(sentenceWrap, 'p', '', 'mg-sentence')
  sentence.lang = targetLang
  const selects = []

  const sync = () => {
    checkBtn.disabled = selects.some((s) => !s.value)
    onDraft?.({ ...(draft || {}), values: selects.map((s) => s.value) })
  }

  parts.forEach((part, idx) => {
    if (part) sentence.append(document.createTextNode(part))
    if (idx < blankCount) {
      const wrap = el(sentence, 'span', '', 'mg-select-wrap')
      el(wrap, 'span', String(idx + 1), 'mg-slot-num')
      const sel = document.createElement('select')
      sel.className = 'mg-select'
      sel.dataset.slotIndex = String(idx)
      sel.required = true
      sel.lang = targetLang
      sel.setAttribute('aria-label', `${isIt ? 'Scelta per spazio' : 'Choice for blank'} ${idx + 1}`)
      const ph = document.createElement('option')
      ph.value = ''
      ph.textContent = '—'
      sel.append(ph)
      for (const optVal of q.blanks[idx].options || []) {
        const opt = document.createElement('option')
        opt.value = optVal
        opt.textContent = optVal
        sel.append(opt)
      }
      if (values[idx]) sel.value = values[idx]
      sel.onchange = sync
      selects.push(sel)
      wrap.append(sel)
    }
  })

  const audio = makeAudioNode(audioFactory, q.prompt, targetLang, lang)
  if (audio) sentenceWrap.append(audio)

  const checkBtn = el(el(form, 'div', '', 'actions quiz-submit-row'), 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'submit'
  sync()

  form.onsubmit = (e) => {
    e.preventDefault()
    if (selects.every((s) => s.value)) {
      onSubmit(selects.map((s) => s.value))
    }
  }
}

function renderMultiGapType(host, q, { lang, targetLang, draft, onDraft, onSubmit, audioFactory }) {
  const isIt = lang === 'it'
  const form = el(host, 'form', '', 'mg-form')
  const parts = String(q.prompt || '').split('___')
  const blankCount = q.blanks.length
  const values = Array.isArray(draft?.values) && draft.values.length === blankCount
    ? draft.values.slice()
    : Array(blankCount).fill('')

  const sentenceWrap = el(form, 'div', '', 'quiz-sentence-wrap')
  const sentence = el(sentenceWrap, 'p', '', 'mg-sentence')
  sentence.lang = targetLang
  const inputs = []

  const sync = () => {
    checkBtn.disabled = inputs.some((inp) => !inp.value.trim())
    onDraft?.({ ...(draft || {}), values: inputs.map((inp) => inp.value) })
  }

  parts.forEach((part, idx) => {
    if (part) sentence.append(document.createTextNode(part))
    if (idx < blankCount) {
      const inp = document.createElement('input')
      inp.type = 'text'
      inp.className = 'mg-input'
      inp.dataset.slotIndex = String(idx)
      inp.required = true
      inp.maxLength = 60
      inp.autocomplete = 'off'
      inp.autocapitalize = 'off'
      inp.spellcheck = false
      inp.lang = targetLang
      inp.placeholder = String(idx + 1)
      inp.setAttribute('aria-label', `${isIt ? 'Risposta per spazio' : 'Answer for blank'} ${idx + 1}`)
      inp.value = values[idx] || ''
      inp.oninput = sync
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && idx < inputs.length - 1) {
          e.preventDefault()
          inputs[idx + 1].focus()
        }
      })
      inputs.push(inp)
      sentence.append(inp)
      if (q.blanks[idx].cue) {
        el(sentence, 'span', q.blanks[idx].cue, 'quiz-cue')
      }
    }
  })

  const audio = makeAudioNode(audioFactory, q.prompt, targetLang, lang)
  if (audio) sentenceWrap.append(audio)

  const checkBtn = el(el(form, 'div', '', 'actions quiz-submit-row'), 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'submit'
  sync()

  form.onsubmit = (e) => {
    e.preventDefault()
    if (inputs.every((inp) => inp.value.trim())) {
      onSubmit(inputs.map((inp) => inp.value.trim()))
    }
  }
}

function renderErrorId(host, q, { lang, targetLang, draft, onDraft, onSubmit, audioFactory, fixedWrongToken = false }) {
  const isIt = lang === 'it'
  const words = String(q.prompt || '').trim().split(/\s+/)
  let selectedIdx = fixedWrongToken
    ? q.wrong_token
    : (draft?.token !== undefined && draft?.token !== '' ? Number.parseInt(String(draft.token), 10) : -1)
  if (!Number.isInteger(selectedIdx) || selectedIdx < 0 || selectedIdx >= words.length) selectedIdx = -1

  const form = el(host, 'form', '', 'error-form')
  const sentenceWrap = el(form, 'div', '', 'quiz-sentence-wrap')
  const sentence = el(sentenceWrap, 'p', '', 'error-sentence')
  sentence.lang = targetLang

  const tokenBtns = []
  words.forEach((word, idx) => {
    if (idx > 0) sentence.append(' ')
    if (fixedWrongToken) {
      if (idx === q.wrong_token) el(sentence, 'mark', word, 'error-fixed-mark')
      else sentence.append(document.createTextNode(word))
    } else {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'error-token-btn' + (idx === selectedIdx ? ' is-selected' : '')
      btn.dataset.tokenIndex = String(idx)
      btn.setAttribute('aria-pressed', String(idx === selectedIdx))
      btn.textContent = word
      btn.onclick = () => {
        selectedIdx = idx
        tokenBtns.forEach((b, bi) => {
          const active = bi === idx
          b.classList.toggle('is-selected', active)
          b.setAttribute('aria-pressed', String(active))
        })
        sync()
        input.focus()
      }
      tokenBtns.push(btn)
      sentence.append(btn)
    }
  })

  const audio = makeAudioNode(audioFactory, q.prompt, targetLang, lang)
  if (audio) sentenceWrap.append(audio)

  const controlRow = el(form, 'div', '', 'error-input-row')
  const label = el(controlRow, 'label', '', 'error-label')
  const labelText = el(label, 'span', '', 'error-label-text')
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'error-correction-input'
  input.required = true
  input.maxLength = 80
  input.autocomplete = 'off'
  input.autocapitalize = 'off'
  input.spellcheck = false
  input.lang = targetLang
  input.placeholder = isIt ? 'Scrivi la parola corretta…' : 'Type the corrected word…'
  input.value = draft?.text || ''
  label.append(input)

  const checkBtn = el(el(form, 'div', '', 'actions quiz-submit-row'), 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'submit'

  const sync = () => {
    if (selectedIdx >= 0) {
      labelText.textContent = isIt
        ? `Correggi «${words[selectedIdx]}» con:`
        : `Replace “${words[selectedIdx]}” with:`
    } else {
      labelText.textContent = isIt
        ? 'Prima seleziona la parola errata nella frase qui sopra'
        : 'First click the wrong word in the sentence above'
    }
    checkBtn.disabled = selectedIdx < 0 || !input.value.trim()
    onDraft?.({ ...(draft || {}), token: selectedIdx >= 0 ? String(selectedIdx) : '', text: input.value })
  }

  input.oninput = sync
  sync()

  form.onsubmit = (e) => {
    e.preventDefault()
    if (selectedIdx >= 0 && input.value.trim()) {
      onSubmit(`${selectedIdx}:${input.value.trim()}`)
    }
  }
}

function renderOrder(host, q, { lang, targetLang, draft, onDraft, onSubmit }) {
  const isIt = lang === 'it'
  const parts = chunks(q.prompt)
  const history = []

  const tray = el(host, 'div', '', 'order-tray')
  tray.setAttribute('role', 'status')
  tray.setAttribute('aria-live', 'polite')
  tray.setAttribute('aria-atomic', 'true')
  tray.setAttribute('aria-label', isIt ? 'Frase in costruzione' : 'Assembled sentence')

  const bankWrap = el(host, 'div', '', 'mg-bank order-bank')
  const chunkButtons = parts.map((chunk, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mg-chip'
    btn.dataset.chunkIndex = String(idx)
    btn.textContent = chunk
    btn.lang = targetLang
    btn.onclick = () => {
      if (btn.disabled) return
      history.push(idx)
      sync()
    }
    bankWrap.append(btn)
    return btn
  })

  const bar = el(host, 'div', '', 'actions quiz-submit-row')
  const undoBtn = el(bar, 'button', isIt ? 'Annulla ultimo' : 'Undo last')
  undoBtn.type = 'button'
  undoBtn.onclick = () => {
    const idx = history.pop()
    if (idx !== undefined) {
      sync()
      chunkButtons[idx]?.focus()
    }
  }
  const clearBtn = el(bar, 'button', isIt ? 'Svuota' : 'Clear')
  clearBtn.type = 'button'
  clearBtn.onclick = () => {
    history.length = 0
    sync()
  }
  const checkBtn = el(bar, 'button', isIt ? 'Controlla' : 'Check', 'primary')
  checkBtn.type = 'button'
  checkBtn.onclick = () => {
    if (history.length === parts.length) {
      onSubmit(history.map((i) => parts[i]).join(' '))
    }
  }

  const sync = () => {
    tray.replaceChildren()
    if (history.length === 0) {
      el(tray, 'span', isIt ? 'Clicca i blocchi qui sotto per comporre la frase…' : 'Click the chunks below to build the sentence…', 'order-tray-placeholder')
    } else {
      history.forEach((idx, pos) => {
        const pill = document.createElement('button')
        pill.type = 'button'
        pill.className = 'order-placed-chip'
        pill.textContent = parts[idx]
        pill.lang = targetLang
        pill.title = isIt ? 'Clicca per rimuovere' : 'Click to remove'
        pill.onclick = () => {
          history.splice(pos, 1)
          sync()
        }
        tray.append(pill)
      })
    }
    chunkButtons.forEach((btn, idx) => {
      const used = history.includes(idx)
      btn.disabled = used
      btn.classList.toggle('is-used', used)
    })
    undoBtn.disabled = history.length === 0
    clearBtn.disabled = history.length === 0
    checkBtn.disabled = history.length !== parts.length
    onDraft?.({ ...(draft || {}), order: history.slice() })
  }

  if (Array.isArray(draft?.order)) {
    for (const i of draft.order) {
      if (Number.isInteger(i) && i >= 0 && i < parts.length && !history.includes(i)) {
        history.push(i)
      }
    }
  }
  sync()
}

/**
 * Renders the full interactive question body into `host` inside a `.quiz-card`.
 */
export function renderInteractiveQuestion(host, q, opts = {}) {
  const { lang = 'it', targetLang = 'en', fixedWrongToken = false } = opts
  const card = el(host, 'article', '', 'quiz-card')
  appendCardHead(card, q, lang)

  const instr = instructionText(q, lang, fixedWrongToken)
  if (instr) el(card, 'p', instr, 'quiz-instruction')

  const kind = getTaskKind(q)
  if (kind === 'mcq') renderMcq(card, q, opts)
  else if (kind === 'order') renderOrder(card, q, opts)
  else if (kind === 'multi-gap-bank') renderMultiGapBank(card, q, opts)
  else if (kind === 'multi-gap-select') renderMultiGapSelect(card, q, opts)
  else if (kind === 'multi-gap-type') renderMultiGapType(card, q, opts)
  else if (kind === 'error-id') renderErrorId(card, q, opts)
  else renderSingleGap(card, q, opts)

  card.dataset.lang = targetLang
  return card
}

function appendHighlightedModel(parent, q, targetLang) {
  const p = el(parent, 'p', '', 'didactic-model-sentence')
  p.lang = targetLang
  if (q.type === 'mcq' && Array.isArray(q.options) && Number.isInteger(q.answer)) {
    const ans = String(q.options[q.answer] || '')
    const parts = String(q.prompt || '').split('___')
    if (parts.length > 1) {
      parts.forEach((part, idx) => {
        if (part) p.append(document.createTextNode(part))
        if (idx < parts.length - 1) el(p, 'mark', ans, 'didactic-highlight')
      })
      return { node: p, plain: String(q.prompt || '').replace(/___/g, ans) }
    }
    p.textContent = ans
    return { node: p, plain: ans }
  }
  if (q.type === 'multi-gap' && Array.isArray(q.blanks)) {
    const parts = String(q.prompt || '').split('___')
    let plain = ''
    parts.forEach((part, idx) => {
      if (part) {
        p.append(document.createTextNode(part))
        plain += part
      }
      if (idx < q.blanks.length) {
        const ans = String(q.blanks[idx].accept?.[0] || '')
        el(p, 'mark', ans, 'didactic-highlight')
        plain += ans
      }
    })
    return { node: p, plain }
  }
  if (q.type === 'gap' && Array.isArray(q.accept)) {
    const ans = String(q.accept[0] || '')
    if (q.task === 'order') {
      el(p, 'mark', ans, 'didactic-highlight')
      return { node: p, plain: ans }
    }
    const { body } = splitPromptCue(q.prompt)
    const parts = body.split('___')
    if (parts.length > 1) {
      parts.forEach((part, idx) => {
        if (part) p.append(document.createTextNode(part))
        if (idx < parts.length - 1) el(p, 'mark', ans, 'didactic-highlight')
      })
      return { node: p, plain: body.replace(/___/g, ans) }
    }
    el(p, 'mark', ans, 'didactic-highlight')
    return { node: p, plain: ans }
  }
  if (q.type === 'error-id' && Array.isArray(q.accept) && Number.isInteger(q.wrong_token)) {
    const words = String(q.prompt || '').trim().split(/\s+/)
    const ans = String(q.accept[0] || '')
    const plainWords = words.slice()
    words.forEach((w, idx) => {
      if (idx > 0) p.append(' ')
      if (idx === q.wrong_token) {
        el(p, 'mark', ans, 'didactic-highlight')
        plainWords[idx] = ans
      } else {
        p.append(document.createTextNode(w))
      }
    })
    return { node: p, plain: plainWords.join(' ') }
  }
  p.textContent = String(q.prompt || '')
  return { node: p, plain: String(q.prompt || '') }
}

/**
 * Normalizes both rich new `q.didactic[lang]` items and legacy `explanation` strings
 * into a unified 4-part pedagogical breakdown without duplicating identical prose.
 */
export function buildDidacticBreakdown(q, response, lesson, lang = 'it') {
  const isIt = lang === 'it'
  const direct = q?.didactic?.[lang] || q?.didactic?.en
  if (direct && typeof direct === 'object') {
    let contrast = String(direct.contrast || '').trim()
    if (!response?.ok && q?.type === 'mcq' && q?.distractors && response?.value !== undefined) {
      const specific = String(q.distractors[String(response.value)] || '').trim()
      if (specific && !contrast.includes(specific)) {
        contrast = contrast ? `${specific}\n${contrast}` : specific
      }
    }
    return {
      why: String(direct.why || '').trim(),
      contrast,
      rule: String(direct.rule || '').trim(),
      tip: String(direct.tip || '').trim(),
    }
  }

  const rawExp = String(q?.explanation || '').trim()
  const sepIdx = rawExp.indexOf(' — ')
  const why = sepIdx >= 0 ? rawExp.slice(sepIdx + 3).trim() : rawExp
  let contrast = ''
  if (!response?.ok && q?.type === 'mcq' && q?.distractors && response?.value !== undefined) {
    const d = String(q.distractors[String(response.value)] || '').trim()
    if (d && !why.includes(d)) contrast = d
  }
  const lead = lesson?.corpo ? String(lesson.corpo).split(/\n\n+/)[0].trim() : ''
  const rule = lead && !why.includes(lead) && lead !== why ? lead : ''
  const tip = isIt
    ? (q?.type === 'error-id'
        ? 'Rileggi soggetto, verbo e tempo uno alla volta prima di confermare.'
        : '')
    : (q?.type === 'error-id'
        ? 'Scan subject, verb, and tense one at a time before submitting.'
        : '')
  return { why, contrast, rule, tip }
}

function formatUserAnswer(q, value, lang) {
  const isIt = lang === 'it'
  if (value === undefined || value === null || value === -1) {
    return isIt ? 'Nessuna risposta' : 'No answer'
  }
  if (q.type === 'mcq') {
    return q.options?.[value] ?? String(value)
  }
  if (q.type === 'multi-gap') {
    return Array.isArray(value) ? value.join(' · ') : String(value)
  }
  if (q.type === 'error-id') {
    return String(value).replace(/^\d+:/, '')
  }
  return String(value)
}

/**
 * Renders structured 4-step didactic feedback inside a `.didactic-card`.
 */
export function renderDidacticFeedback(host, q, response, opts = {}) {
  const { lang = 'it', targetLang = 'en', lesson, audioFactory, onOpenLesson } = opts
  const isIt = lang === 'it'
  const ok = Boolean(response?.ok)
  const card = el(host, 'section', '', 'didactic-card ' + (ok ? 'is-good' : 'is-bad'))
  card.setAttribute('role', 'status')
  card.setAttribute('aria-live', 'polite')
  card.setAttribute('aria-atomic', 'true')

  // 1. Verdict header + provenance capsule
  const header = el(card, 'div', '', 'didactic-verdict ' + (ok ? 'is-good' : 'is-bad'))
  const verdictLeft = el(header, 'div', '', 'didactic-verdict-main')
  el(
    verdictLeft,
    'span',
    ok ? (isIt ? '✓ Corretto' : '✓ Correct') : (isIt ? '✕ Da rivedere' : '✕ Review this item'),
    'didactic-status-badge ' + (ok ? 'is-good' : 'is-bad'),
  )
  const userAns = formatUserAnswer(q, response?.value, lang)
  el(
    verdictLeft,
    'span',
    `${isIt ? 'Tua risposta:' : 'Your answer:'} ${userAns}`,
    'didactic-user-answer',
  )
  header.append(renderProvenancePill(q.provenance, lang))

  // Per-blank chip feedback for multi-gap items
  if (q.type === 'multi-gap' && Array.isArray(q.blanks) && Array.isArray(response?.esitiSpazi)) {
    const strip = el(card, 'div', '', 'didactic-blanks-strip')
    const userParts = Array.isArray(response?.value) ? response.value : []
    q.blanks.forEach((blank, i) => {
      const right = Boolean(response.esitiSpazi[i])
      const expected = blank.accept?.[0] || ''
      const given = userParts[i] || '—'
      const chip = el(
        strip,
        'span',
        right ? `${i + 1}. ✓ ${expected}` : `${i + 1}. ✕ ${given} → ${expected}`,
        'didactic-blank-chip ' + (right ? 'is-good' : 'is-bad'),
      )
      chip.lang = targetLang
    })
  }

  // 2. Complete model sentence with highlighted target + audio
  const modelWrap = el(card, 'div', '', 'didactic-model')
  const modelLabel = el(modelWrap, 'span', isIt ? 'Frase corretta' : 'Model sentence', 'didactic-section-label')
  void modelLabel
  const modelRow = el(modelWrap, 'div', '', 'didactic-model-row')
  const { plain } = appendHighlightedModel(modelRow, q, targetLang)
  const audio = makeAudioNode(audioFactory, plain, targetLang, lang)
  if (audio) modelRow.append(audio)

  // 3. Structured pedagogical grid
  const breakdown = buildDidacticBreakdown(q, response, lesson, lang)
  const grid = el(card, 'div', '', 'didactic-sections')
  const addBlock = (cls, label, body) => {
    if (!body) return
    const block = el(grid, 'div', '', 'didactic-block ' + cls)
    el(block, 'strong', label, 'didactic-block-title')
    for (const line of body.split('\n')) {
      if (line.trim()) el(block, 'p', line.trim())
    }
  }
  addBlock('didactic-why', isIt ? 'Perché funziona' : 'Why it works', breakdown.why)
  addBlock('didactic-contrast', isIt ? 'Attenzione all’errore' : 'Common trap', breakdown.contrast)
  addBlock('didactic-rule', isIt ? 'Regola chiave' : 'Key rule', breakdown.rule)
  addBlock('didactic-tip', isIt ? 'Strategia' : 'Quick tip', breakdown.tip)

  // 4. Optional lesson recap drawer
  if (lesson && lesson.title) {
    const recap = el(card, 'details', '', 'didactic-recap')
    recap.open = !ok && !breakdown.rule
    el(recap, 'summary', (isIt ? 'Ripassa la lezione · ' : 'Review lesson · ') + lesson.title)
    const blocks = String(lesson.corpo || '').split(/\n\n+/)
    if (blocks[0] && blocks[0] !== breakdown.rule) el(recap, 'p', blocks[0])
    const exIdx = blocks.findIndex((b) => b.startsWith('> '))
    if (exIdx >= 0) {
      el(recap, 'blockquote', blocks[exIdx].slice(2)).lang = targetLang
      if (blocks[exIdx + 1] && !blocks[exIdx + 1].startsWith('> ')) el(recap, 'p', blocks[exIdx + 1])
    }
    if (typeof onOpenLesson === 'function') {
      const btn = el(recap, 'button', (isIt ? 'Apri lezione completa →' : 'Open full lesson →'), 'link')
      btn.type = 'button'
      btn.onclick = onOpenLesson
    }
  }

  return card
}
