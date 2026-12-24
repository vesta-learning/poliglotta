// Shared pure & DOM helpers for Poliglotta Editorial Review & Authoring Studio.
// Strict invariant: never use innerHTML — build every node with createElement / textContent / replaceChildren.

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩']

export function blankBadge(index) {
  return CIRCLED_NUMS[index] || `(${index + 1})`
}

export function countBlanks(prompt) {
  if (typeof prompt !== 'string' || !prompt) return 0
  return Math.max(0, prompt.split('___').length - 1)
}

export function parseBlanksJson(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((entry) => ({
      accept: Array.isArray(entry?.accept)
        ? entry.accept.map((s) => String(s ?? '').trim()).filter(Boolean)
        : [],
      options: Array.isArray(entry?.options)
        ? entry.options.map((s) => String(s ?? '').trim()).filter(Boolean)
        : [],
    }))
  } catch {
    return []
  }
}

export function serializeBlanks(blanks) {
  const clean = (Array.isArray(blanks) ? blanks : []).map((entry) => {
    const accept = (Array.isArray(entry?.accept) ? entry.accept : [])
      .map((s) => String(s ?? '').trim())
      .filter(Boolean)
    const options = (Array.isArray(entry?.options) ? entry.options : [])
      .map((s) => String(s ?? '').trim())
      .filter(Boolean)
    return options.length ? { accept, options } : { accept }
  })
  return JSON.stringify(clean)
}

export function syncBlanksToCount(prevBlanks, count, fallbackAnswer = '', fallbackAlternative = '') {
  const safeCount = Number.isInteger(count) && count > 0 ? count : 0
  if (safeCount < 2) return []
  const existing = Array.isArray(prevBlanks) ? prevBlanks : []
  const seededAccept = String(fallbackAnswer || '')
    .split(' / ')
    .map((s) => s.trim())
    .filter(Boolean)
  const seededOptions = String(fallbackAlternative || '')
    .split(' · ')
    .map((s) => s.trim())
    .filter(Boolean)

  const out = []
  for (let i = 0; i < safeCount; i++) {
    if (existing[i]) {
      out.push({
        accept: Array.isArray(existing[i].accept) ? [...existing[i].accept] : [''],
        options: Array.isArray(existing[i].options) ? [...existing[i].options] : [],
      })
    } else if (i === 0 && !existing.length && (seededAccept.length || seededOptions.length)) {
      out.push({
        accept: seededAccept.length ? seededAccept : [''],
        options: seededOptions,
      })
    } else {
      out.push({ accept: [''], options: [] })
    }
  }
  return out
}

// Keep unchanged slots before and after the changed text attached to their choices.
export function reconcilePromptBlanks(previous, next, blanks, removed = []) {
  let prefix = 0
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++
  let suffix = 0
  while (suffix < previous.length - prefix && suffix < next.length - prefix &&
    previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix++
  // A shared fragment of a marker must not count as an unchanged blank.
  const before = countBlanks(previous.slice(0, prefix))
  const after = countBlanks(previous.slice(previous.length - suffix))
  const oldCount = countBlanks(previous)
  const nextCount = countBlanks(next)
  const unchangedBefore = blanks.slice(0, before)
  const unchangedAfter = after ? blanks.slice(oldCount - after) : []
  const changed = blanks.slice(before, oldCount - after)
  const slots = Math.max(0, nextCount - before - after)
  const middle = changed.slice(0, slots)
  const available = [...changed.slice(slots), ...removed]
  while (middle.length < slots) middle.push(available.shift() || { accept: [''], options: [] })
  return { blanks: [...unchangedBefore, ...middle, ...unchangedAfter], removed: available }
}

export function formatBlanksDisplay(blanks) {
  const list = typeof blanks === 'string' ? parseBlanksJson(blanks) : Array.isArray(blanks) ? blanks : []
  if (!list.length) return ''
  return list
    .map((b, i) => {
      const ans = (b.accept || []).join(' / ') || '—'
      const opts = b.options?.length ? ` [distrattori: ${b.options.join(' · ')}]` : ''
      return `#${i + 1}: ${ans}${opts}`
    })
    .join('\n')
}

export function formatShortTimestamp(iso, locale = 'it') {
  if (!iso) return ''
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return String(iso)
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

export function extractBlankSnippet(prompt, blankIndex) {
  const parts = String(prompt || '').split('___')
  if (blankIndex < 0 || blankIndex >= parts.length - 1) return ''
  const left = parts[blankIndex].slice(-26).trimStart()
  const right = parts[blankIndex + 1].slice(0, 26).trimEnd()
  const pre = parts[blankIndex].length > 26 ? '…' : ''
  const post = parts[blankIndex + 1].length > 26 ? '…' : ''
  return `${pre}${left} [ ${blankBadge(blankIndex)} ] ${right}${post}`.replace(/\s+/g, ' ').trim()
}

export function flashInvalidFields(elements) {
  const targets = (elements || []).filter(Boolean)
  if (!targets.length) return
  for (const el of targets) {
    el.classList.remove('is-flash-error')
    el.classList.add('is-invalid')
    // Force reflow so repeated submits re-trigger the red flash animation.
    void el.offsetWidth
    el.classList.add('is-flash-error')
  }
  const first = targets[0]
  try {
    first.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  } catch {}
  const focusTarget =
    first.matches?.('input, textarea, select, button, [contenteditable="true"]')
      ? first
      : first.querySelector?.('input, textarea, select, button, [contenteditable="true"]')
  try {
    focusTarget?.focus?.({ preventScroll: true })
  } catch {}
}

export function clearInvalidState(el) {
  if (!el) return
  el.classList.remove('is-invalid', 'is-flash-error')
}

export function makeSvgIcon(paths, cls = '', opts = {}) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', opts.viewBox || '0 0 24 24')
  svg.setAttribute('fill', opts.fill || 'none')
  svg.setAttribute('stroke', opts.stroke || 'currentColor')
  svg.setAttribute('stroke-width', String(opts.strokeWidth || '2'))
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  if (cls) svg.setAttribute('class', cls)
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path')
    p.setAttribute('d', d)
    svg.append(p)
  }
  return svg
}

export function renderVerdictPills({
  parent,
  add,
  button,
  verdicts,
  verdictTone,
  selected = '',
  onSelect,
  showKeys = false,
  ariaLabel = 'Stato revisione',
  allowDeselect = true,
  cls = 'review-verdict-pills',
}) {
  const container = add(parent, 'div', '', cls)
  container.setAttribute('role', 'group')
  container.setAttribute('aria-label', ariaLabel)
  let current = selected || ''
  const pillButtons = []

  const sync = () => {
    for (const [val, btn] of pillButtons) {
      btn.setAttribute('aria-pressed', String(val === current))
    }
  }

  verdicts.slice(1).forEach((st, i) => {
    const pb = button(
      container,
      '',
      () => {
        const next = allowDeselect && current === st ? verdicts[0] : st
        current = next
        sync()
        clearInvalidState(container)
        if (typeof onSelect === 'function') onSelect(next)
      },
      'review-verdict-pill ' + verdictTone(st),
    )
    if (showKeys) add(pb, 'kbd', String(i + 1))
    add(pb, 'span', st)
    pillButtons.push([st, pb])
  })
  sync()

  return {
    container,
    setSelected(status) {
      current = status || ''
      sync()
    },
    getSelected() {
      return current
    },
    setDisabled(disabled) {
      const flag = Boolean(disabled)
      for (const [, btn] of pillButtons) {
        btn.disabled = flag
      }
    },
  }
}

export function renderBlanksPreview(container, prompt, blanks) {
  container.replaceChildren()
  const parts = String(prompt || '').split('___')
  const count = parts.length - 1
  if (count < 2) {
    container.hidden = true
    return
  }
  container.hidden = false
  const label = document.createElement('span')
  label.className = 'editor-blanks-preview-label'
  label.textContent = 'Anteprima spazi:'
  container.append(label)

  const line = document.createElement('p')
  line.className = 'editor-blanks-preview-line'
  const list = Array.isArray(blanks) ? blanks : []
  for (let i = 0; i < parts.length; i++) {
    if (parts[i]) line.append(document.createTextNode(parts[i]))
    if (i < count) {
      const slot = document.createElement('span')
      slot.className = 'editor-blank-slot-badge'
      const firstAns = list[i]?.accept?.find((s) => s && s.trim())
      slot.textContent = firstAns ? `${blankBadge(i)} ${firstAns}` : `${blankBadge(i)} ___`
      if (!firstAns) slot.classList.add('is-empty')
      line.append(slot)
    }
  }
  container.append(line)
}

export function renderErrorIdTokenPicker({ parent, add, button, prompt, currentTarget, onPick }) {
  parent.replaceChildren()
  const tokens = String(prompt || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!tokens.length) return
  const head = add(parent, 'span', 'Clicca la parola errata nella traccia:', 'editor-token-picker-label')
  void head
  const row = add(parent, 'div', '', 'editor-token-picker-row')
  for (const tok of tokens) {
    const active = currentTarget && tok === currentTarget.trim()
    const chip = button(
      row,
      tok,
      () => {
        if (typeof onPick === 'function') onPick(tok)
      },
      'editor-token-chip' + (active ? ' is-selected' : ''),
    )
    chip.setAttribute('aria-pressed', String(Boolean(active)))
  }
}

export function renderMultiBlankEditor({
  parent,
  add,
  button,
  prompt,
  blanks,
  onChange,
  onFocusPlain,
}) {
  parent.replaceChildren()
  const count = countBlanks(prompt)
  if (count < 2) {
    parent.hidden = true
    return { acceptInputs: [] }
  }
  parent.hidden = false
  const acceptInputs = []

  const grid = add(parent, 'div', '', 'editor-blanks-grid')
  for (let i = 0; i < count; i++) {
    const entry = blanks[i] || { accept: [''], options: [] }
    if (!Array.isArray(entry.accept) || !entry.accept.length) entry.accept = ['']
    if (!Array.isArray(entry.options)) entry.options = []

    const card = add(grid, 'div', '', 'editor-blank-card')
    const cardHead = add(card, 'div', '', 'editor-blank-card-head')
    add(cardHead, 'span', `${blankBadge(i)} Spazio #${i + 1}`, 'editor-blank-card-title')
    const snippet = extractBlankSnippet(prompt, i)
    if (snippet) add(card, 'small', snippet, 'editor-blank-context')

    const ansLabel = add(card, 'label', '', 'editor-blank-field')
    const ansTitle = add(ansLabel, 'span', `Risposta corretta #${i + 1} `)
    add(ansTitle, 'span', '*', 'editor-required-mark').setAttribute('aria-hidden', 'true')
    const ansRow = add(card, 'div', '', 'editor-answer-row')
    const ansInput = add(ansRow, 'input')
    ansInput.type = 'text'
    ansInput.maxLength = 2000
    ansInput.value = entry.accept.join(' / ')
    ansInput.placeholder = 'es. went (o variante1 / variante2)'
    ansInput.setAttribute('aria-label', `Risposta corretta spazio ${i + 1}`)
    ansInput.addEventListener('focus', () => onFocusPlain?.())
    ansInput.addEventListener('input', () => {
      clearInvalidState(ansInput)
      entry.accept = ansInput.value
        .split(' / ')
        .map((s) => s.trim())
        .filter(Boolean)
      onChange?.()
    })
    const addVar = button(
      ansRow,
      '+ Variante',
      () => {
        const val = ansInput.value.trimEnd()
        ansInput.value = val ? (val.endsWith('/') ? val + ' ' : val + ' / ') : ''
        ansInput.focus()
        ansInput.dispatchEvent(new Event('input'))
      },
      'editor-mini-btn',
    )
    addVar.title = 'Aggiungi una risposta alternativa valida separata da " / "'
    acceptInputs.push(ansInput)

    const optSection = add(card, 'div', '', 'editor-blank-options')
    const optList = add(optSection, 'div', '', 'editor-options-list')

    const renderOpts = () => {
      optList.replaceChildren()
      if (entry.options.length > 0) {
        add(optList, 'span', 'Distrattori (opzionale)', 'editor-blank-sublabel')
      }
      entry.options.forEach((optVal, oi) => {
        const row = add(optList, 'div', '', 'editor-option-row')
        const inp = add(row, 'input')
        inp.type = 'text'
        inp.value = optVal
        inp.placeholder = `Distrattore ${oi + 1}`
        inp.setAttribute('aria-label', `Spazio ${i + 1} distrattore ${oi + 1}`)
        inp.addEventListener('focus', () => onFocusPlain?.())
        inp.oninput = () => {
          entry.options[oi] = inp.value
          onChange?.()
        }
        const rm = button(
          row,
          '✕',
          () => {
            entry.options.splice(oi, 1)
            renderOpts()
            onChange?.()
          },
          'editor-opt-btn editor-opt-remove',
        )
        rm.title = 'Rimuovi distrattore'
        rm.setAttribute('aria-label', `Rimuovi distrattore ${oi + 1} spazio ${i + 1}`)
      })
      button(
        optList,
        entry.options.length ? '+ Aggiungi distrattore' : '+ Aggiungi distrattori (opzionale)',
        () => {
          entry.options.push('')
          renderOpts()
          const inputs = optList.querySelectorAll('input')
          inputs[inputs.length - 1]?.focus()
        },
        'editor-add-opt-btn',
      )
    }
    renderOpts()
  }

  return { acceptInputs }
}
