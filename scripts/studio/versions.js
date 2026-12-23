import { imageUrl } from './review-ui.js'
import { journal, downloadJSON } from './contributions.js'
import {
  clearInvalidState,
  countBlanks,
  flashInvalidFields,
  formatBlanksDisplay,
  formatShortTimestamp,
  parseBlanksJson,
  renderBlanksPreview,
  renderErrorIdTokenPicker,
  renderMultiBlankEditor,
  renderVerdictPills,
  serializeBlanks,
  syncBlanksToCount,
} from './editor-fields.js'

const labels = {
  title: 'Titolo',
  prompt: 'Traccia',
  answer: 'Risposta corretta',
  alternative: 'Opzioni / distrattori',
  blanks: 'Spazi (multi-blank)',
  target: 'Parola errata',
  it: '🇮🇹 Italiano · Italian',
  es: '🇪🇸 Español · Spanish',
  en: '🇬🇧 English',
  example: 'Esempio',
}

const langKeys = ['it', 'en', 'es']
const langFlags = { it: '🇮🇹', en: '🇬🇧', es: '🇪🇸' }
const ALL_KEYS = Object.keys(labels)

const DEFAULT_VERDICTS = [
  'Da leggere',
  'Sembra corretto',
  'Da correggere',
  'Ambiguo',
  'Livello da verificare',
  'Sospendere',
]

function defaultVerdictTone(status) {
  if (status === DEFAULT_VERDICTS[1]) return 'is-good'
  if (status === DEFAULT_VERDICTS[2] || status === DEFAULT_VERDICTS[5]) return 'is-bad'
  if (status === DEFAULT_VERDICTS[3] || status === DEFAULT_VERDICTS[4]) return 'is-warn'
  return 'is-neutral'
}

export function fieldLabel(record, key) {
  if (key === 'prompt' && record?.type === 'Lezione') return 'Titolo'
  if (key === 'answer' && record?.type === 'Produzione') return 'Risposta modello'
  return labels[key] || key
}

function fields(record, patch = null) {
  const present = ALL_KEYS.filter((k) => {
    const val = record?.[k]
    if (typeof val === 'string' && val.trim()) return true
    if (k === 'blanks' && Array.isArray(val) && val.length >= 2) return true
    return false
  })
  if (patch && typeof patch === 'object') {
    for (const k of Object.keys(patch)) {
      if (k === 'title' && record?.type !== 'Lezione' && !present.includes('title')) {
        present.unshift('title')
      }
      if (k === 'blanks' && !present.includes('blanks')) {
        present.push('blanks')
      }
      if (k === 'alternative' && record?.type !== 'Lezione' && !present.includes('alternative')) {
        present.push('alternative')
      }
    }
  }
  return present
}

function normalizeRecordValue(val, key) {
  if (key === 'blanks' && Array.isArray(val)) return serializeBlanks(val)
  return typeof val === 'string' ? val : ''
}

function validateImages(text) {
  for (const match of String(text || '').matchAll(/!\[([^\]]*)\]\(([^)]*)\)/g)) {
    if (!match[1].trim() || !imageUrl(match[2])) return false
  }
  return true
}

/**
 * @param {number|null} restored
 * @param {{ verdict?: string, editorialNote?: string, basedOn?: number|null }|null} [meta]
 */
export function revise(log, record, base, patch, reason, restored = null, meta = null) {
  const previous = log.at(-1)
  if ((previous?.sequence || 0) !== base || !String(reason || '').trim() || String(reason).length > 300) {
    throw Error()
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error()

  const allowedKeys = fields(record, patch)
  if (Object.keys(patch).some((k) => !allowedKeys.includes(k))) throw Error()

  const before = previous?.values || record
  const values = {}
  for (const k of allowedKeys) {
    const raw = Object.hasOwn(patch, k) && patch[k] !== undefined ? patch[k] : normalizeRecordValue(before[k], k)
    values[k] = typeof raw === 'string' ? raw : normalizeRecordValue(raw, k)
  }

  const promptVal = values.prompt || ''
  const blankCount = record?.type === 'Lezione' ? 0 : countBlanks(promptVal)
  const isMultiBlank = blankCount >= 2

  if (isMultiBlank) {
    const parsedBlanks = parseBlanksJson(values.blanks || '')
    if (
      parsedBlanks.length !== blankCount ||
      parsedBlanks.some((b) => !b.accept.length || b.accept.some((a) => !a.trim()))
    ) {
      throw Error()
    }
    values.blanks = serializeBlanks(parsedBlanks)
    if (allowedKeys.includes('answer')) {
      values.answer = parsedBlanks.map((b) => b.accept.join(' / ')).join(' | ')
    }
    if (allowedKeys.includes('alternative')) {
      values.alternative = parsedBlanks
        .map((b) => (b.options || []).join(' · '))
        .filter(Boolean)
        .join(' | ')
    }
  } else if (allowedKeys.includes('blanks')) {
    values.blanks = ''
  }

  for (const k of allowedKeys) {
    const v = values[k]
    if (typeof v !== 'string' || v.length > 12000) throw Error()
    const optionalEmpty =
      (k === 'blanks' && !isMultiBlank) ||
      (k === 'alternative' && (isMultiBlank || (restored !== null && !normalizeRecordValue(before[k], k).trim())))
    if (!optionalEmpty && !v.trim()) {
      // Allow emptying `alternative` when explicitly converting an item to open gap.
      if (k === 'alternative' && Object.hasOwn(patch, 'alternative')) continue
      throw Error()
    }
    if (!validateImages(v)) throw Error()
  }

  const changes = allowedKeys.filter((k) => normalizeRecordValue(before[k], k) !== values[k])
  if (!changes.length) throw Error()

  const entry = {
    sequence: base + 1,
    record: record.id,
    revision: record.revision,
    at: new Date().toISOString(),
    values,
    changes,
    reason,
    restored,
  }
  if (meta && typeof meta === 'object') {
    if (typeof meta.verdict === 'string' && meta.verdict.trim()) entry.verdict = meta.verdict.trim()
    if (typeof meta.editorialNote === 'string' && meta.editorialNote.trim()) {
      entry.editorialNote = meta.editorialNote.trim().slice(0, 3000)
    }
    if (Number.isInteger(meta.basedOn) && meta.basedOn >= 0 && meta.basedOn <= base) {
      entry.basedOn = meta.basedOn
    }
  }
  return [...log, entry]
}

export function replay(record, doc) {
  if (
    doc?.format !== 'polyglotta-versions-1' ||
    doc.record?.revision !== record.revision ||
    doc.record.id !== record.id ||
    !Array.isArray(doc.versions) ||
    doc.versions.length > 1000 ||
    !Array.isArray(doc.working) ||
    doc.working.length > 1
  )
    throw Error()
  let rows = []
  for (const entry of doc.versions) {
    const { sequence, values, reason, at, restored } = entry
    if (
      sequence !== rows.length + 1 ||
      entry.record !== record.id ||
      entry.revision !== record.revision ||
      typeof at !== 'string' ||
      new Date(at).toISOString() !== at ||
      (restored !== null && (!Number.isInteger(restored) || restored < 0 || restored >= sequence))
    )
      throw Error()
    if (restored !== null) {
      const targetValues = rows[restored - 1]?.values || record
      const checkKeys = fields(record, values)
      if (checkKeys.some((k) => (values[k] ?? '') !== normalizeRecordValue(targetValues[k], k))) {
        throw Error()
      }
    }
    const meta = {}
    if (typeof entry.verdict === 'string' && entry.verdict.trim()) meta.verdict = entry.verdict
    if (typeof entry.editorialNote === 'string' && entry.editorialNote.trim()) meta.editorialNote = entry.editorialNote
    if (Number.isInteger(entry.basedOn)) meta.basedOn = entry.basedOn
    rows = revise(rows, record, sequence - 1, values, reason, restored, Object.keys(meta).length ? meta : null)
    rows.at(-1).at = at
  }
  const pending = doc.working[0]
  if (
    doc.working.length &&
    (!pending ||
      pending.base !== rows.length ||
      typeof pending.reason !== 'string' ||
      pending.reason.length > 300 ||
      fields(record, pending.values).some(
        (k) => typeof pending.values[k] !== 'string' || pending.values[k].length > 12000,
      ))
  )
    throw Error()
  return {
    rows,
    working: pending
      ? [
          {
            base: pending.base,
            reason: pending.reason,
            values: Object.fromEntries(fields(record, pending.values).map((k) => [k, pending.values[k]])),
          },
        ]
      : [],
  }
}

export function latestRecordView(record) {
  if (!record?.id || !record?.revision) return { record, versionCount: 0, latestEntry: null }
  const key = 'polyglotta.drafts.v1.' + record.id + '@' + record.revision
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { record, versionCount: 0, latestEntry: null }
    const log = JSON.parse(raw)
    if (!Array.isArray(log) || !log.length) return { record, versionCount: 0, latestEntry: null }
    const latest = log.at(-1)
    if (!latest?.values || typeof latest.values !== 'object') {
      return { record, versionCount: log.length, latestEntry: latest || null }
    }
    const merged = { ...record }
    for (const [k, v] of Object.entries(latest.values)) {
      if (k === 'blanks') {
        const parsed = parseBlanksJson(String(v || ''))
        merged.blanks = parsed.length >= 2 ? parsed : undefined
      } else if (typeof v === 'string') {
        merged[k] = v
      }
    }
    return { record: merged, versionCount: log.length, latestEntry: latest }
  } catch {
    return { record, versionCount: 0, latestEntry: null }
  }
}

function markdownToWysiwyg(container, md, renderRichText) {
  container.replaceChildren()
  if (typeof md === 'string' && md.trim()) {
    renderRichText(container, md)
  }
  if (!container.childNodes.length) {
    const p = document.createElement('p')
    p.className = 'review-text-line'
    p.append(document.createElement('br'))
    container.append(p)
  }
}

function serializeInline(node) {
  if (node.nodeType === 3) return node.nodeValue || ''
  if (node.nodeType !== 1) return ''
  const tag = node.tagName.toUpperCase()
  if (tag === 'BR') return '\n'
  if (tag === 'IMG') {
    const alt = node.getAttribute('alt') || ''
    const src = node.getAttribute('src') || ''
    return src ? '![' + alt + '](' + src + ')' : ''
  }
  let inner = ''
  for (const child of node.childNodes) inner += serializeInline(child)
  if (!inner) return ''
  if (tag === 'STRONG' || tag === 'B') return '**' + inner + '**'
  if (tag === 'EM' || tag === 'I') return '_' + inner + '_'
  if (tag === 'CODE') return '`' + inner + '`'
  return inner
}

function wysiwygToMarkdown(container) {
  const lines = []
  for (const node of container.childNodes) {
    if (node.nodeType === 3) {
      const txt = node.nodeValue || ''
      if (txt.trim()) lines.push(txt.trimEnd())
      continue
    }
    if (node.nodeType !== 1) continue
    const tag = node.tagName.toUpperCase()
    if (/^H[1-6]$/.test(tag)) {
      const text = serializeInline(node).trim()
      if (text) lines.push('## ' + text)
    } else if (tag === 'BLOCKQUOTE') {
      const raw = serializeInline(node)
      for (const l of raw.split('\n')) {
        const cleaned = l.replace(/^\s*>\s?/, '').trimEnd()
        if (cleaned) lines.push('> ' + cleaned)
      }
    } else if (tag === 'UL' || tag === 'OL') {
      for (const child of node.children) {
        if (child.tagName.toUpperCase() === 'LI') {
          const item = serializeInline(child).replace(/\n+/g, ' ').trim()
          if (item) lines.push('- ' + item)
        }
      }
    } else if (tag === 'BR') {
      lines.push('')
    } else if (tag === 'IMG') {
      const imgMd = serializeInline(node)
      if (imgMd) lines.push(imgMd)
    } else {
      const text = serializeInline(node)
      if (text === '\n') lines.push('')
      else lines.push(text.replace(/\n+$/, ''))
    }
  }
  return lines.join('\n').replace(/^\n+|\n+$/g, '')
}

export function versionPanel({
  parent,
  add,
  button,
  record,
  renderRichText,
  ui = 'it',
  onSaveVersion,
  onCancel,
  titleSlot = null,
  currentVerdict = '',
  currentNote = '',
  verdicts = DEFAULT_VERDICTS,
  verdictTone = defaultVerdictTone,
  showToast = null,
  openHistory = false,
}) {
  const panel = add(parent, 'details', '', 'versions')
  add(panel, 'summary', 'Editor e versioni private')
  const root = add(panel, 'div')
  const key = 'polyglotta.drafts.v1.' + record.id + '@' + record.revision
  const warning = add(panel, 'p', '', 'editor-validation-banner')
  warning.role = 'alert'
  warning.hidden = true

  const notifyWarning = (msg, isError = true) => {
    warning.textContent = msg
    warning.hidden = !msg
    if (msg && typeof showToast === 'function') {
      showToast(msg, isError ? 'is-bad' : 'is-good')
    }
  }

  const warn = () =>
    notifyWarning('Salvataggio non riuscito o altra scheda attiva. Esporta la cronologia prima di ricaricare.')

  const store = journal(key, warn)
  const draft = journal(key + '.working', warn)
  const isLesson = record.type === 'Lezione'
  const baseKeys = fields(record)
  if (!isLesson && !baseKeys.includes('title')) baseKeys.unshift('title')

  function draw() {
    root.replaceChildren()
    warning.hidden = true
    warning.textContent = ''

    const log = store.read()
    const base = log.length
    const current = log.at(-1)?.values || record
    const pending = draft.read()[0]

    const loadedBanner = add(root, 'div', '', 'version-loaded-banner')
    loadedBanner.hidden = true
    let loadedFromVersion = null

    if (pending && pending.base !== base) {
      add(
        root,
        'p',
        'Testo non registrato basato su v' + pending.base + '. Confrontalo con la cronologia prima di salvare.',
        'editor-validation-banner',
      )
    }

    const controls = {}
    const editors = {}
    const trackers = {}
    let blanksState = (() => {
      const promptInit = pending?.values?.prompt ?? current.prompt ?? ''
      const rawBlanks = pending?.values?.blanks ?? current.blanks
      const parsed = Array.isArray(rawBlanks) ? rawBlanks : parseBlanksJson(String(rawBlanks || ''))
      const count = isLesson ? 0 : countBlanks(promptInit)
      if (count >= 2) {
        return syncBlanksToCount(
          parsed,
          count,
          pending?.values?.answer ?? current.answer ?? '',
          pending?.values?.alternative ?? current.alternative ?? '',
        )
      }
      return []
    })()

    let multiBlankAcceptInputs = []
    let singleAnswerWrap = null
    let singleAltWrap = null
    let singleAltAddTrigger = null
    let multiBlankWrap = null
    let blanksPreviewEl = null
    let blankCounterEl = null
    let tokenPickerHost = null
    let setAltItemsFn = null

    const tools = add(root, 'div', '', 'actions edit-tools')
    let activeEditor = null
    let activePlain = false

    const keepSelection = (btn) => {
      btn.onmousedown = (e) => e.preventDefault()
      return btn
    }

    const syncActiveEditor = () => {
      if (!activeEditor) return
      const hidden = activeEditor._hiddenControl
      if (!hidden) return
      const nextMd = wysiwygToMarkdown(activeEditor)
      if (hidden.value !== nextMd) {
        hidden.value = nextMd
        hidden.dispatchEvent(new Event('input'))
      }
    }

    const closestInEditor = (editor, selector) => {
      const sel = window.getSelection()
      if (!sel || !sel.rangeCount) return null
      let node = sel.anchorNode
      while (node && node !== editor) {
        if (node.nodeType === 1 && node.matches(selector)) return node
        node = node.parentNode
      }
      return null
    }

    const getCurrentBlock = (editor) => {
      const sel = window.getSelection()
      if (!sel || !sel.rangeCount) return null
      let node = sel.anchorNode
      while (node && node !== editor && node.parentNode !== editor) {
        node = node.parentNode
      }
      return node && node !== editor ? node : null
    }

    const wrapTag = (tagName) => {
      if (!activeEditor || activePlain) return
      activeEditor.focus()
      const sel = window.getSelection()
      if (!sel || !sel.rangeCount) return
      const existing = closestInEditor(activeEditor, tagName)
      if (existing) {
        const frag = document.createDocumentFragment()
        while (existing.firstChild) frag.append(existing.firstChild)
        existing.replaceWith(frag)
        syncActiveEditor()
        updateToolbarState()
        return
      }
      const range = sel.getRangeAt(0)
      if (!activeEditor.contains(range.commonAncestorContainer)) return
      const el = document.createElement(tagName)
      if (range.collapsed) {
        el.textContent = 'codice'
        range.insertNode(el)
        const nextRange = document.createRange()
        nextRange.selectNodeContents(el)
        sel.removeAllRanges()
        sel.addRange(nextRange)
      } else {
        el.textContent = range.toString()
        range.deleteContents()
        range.insertNode(el)
        const nextRange = document.createRange()
        nextRange.setStartAfter(el)
        nextRange.collapse(true)
        sel.removeAllRanges()
        sel.addRange(nextRange)
      }
      syncActiveEditor()
      updateToolbarState()
    }

    const toggleBlockTag = (tagName, className, fallbackTag = 'p', fallbackClass = 'review-text-line') => {
      if (!activeEditor || activePlain) return
      activeEditor.focus()
      let block = getCurrentBlock(activeEditor)
      if (!block) {
        const created = document.createElement(tagName)
        if (className) created.className = className
        created.append(document.createElement('br'))
        activeEditor.append(created)
        const range = document.createRange()
        range.setStart(created, 0)
        range.collapse(true)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
        syncActiveEditor()
        updateToolbarState()
        return
      }
      if (block.nodeType === 3) {
        const p = document.createElement(fallbackTag)
        if (fallbackClass) p.className = fallbackClass
        block.replaceWith(p)
        p.append(block)
        block = p
      }
      const isMatch = block.tagName.toUpperCase() === tagName.toUpperCase()
      const next = document.createElement(isMatch ? fallbackTag : tagName)
      const nextCls = isMatch ? fallbackClass : className
      if (nextCls) next.className = nextCls
      while (block.firstChild) next.append(block.firstChild)
      if (!next.childNodes.length) next.append(document.createElement('br'))
      block.replaceWith(next)
      const range = document.createRange()
      range.selectNodeContents(next)
      range.collapse(false)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
      syncActiveEditor()
      updateToolbarState()
    }

    const boldBtn = keepSelection(
      button(tools, 'B', () => {
        if (!activeEditor || activePlain) return
        activeEditor.focus()
        document.execCommand('bold')
        syncActiveEditor()
        updateToolbarState()
      }),
    )
    boldBtn.title = 'Grassetto · Ctrl+B'
    boldBtn.setAttribute('aria-label', 'Grassetto · Ctrl+B')

    const italicBtn = keepSelection(
      button(tools, 'I', () => {
        if (!activeEditor || activePlain) return
        activeEditor.focus()
        document.execCommand('italic')
        syncActiveEditor()
        updateToolbarState()
      }),
    )
    italicBtn.title = 'Corsivo · Ctrl+I'
    italicBtn.setAttribute('aria-label', 'Corsivo · Ctrl+I')

    const codeBtn = keepSelection(button(tools, '</>', () => wrapTag('code')))
    codeBtn.title = 'Codice'
    codeBtn.setAttribute('aria-label', 'Codice')

    const headingBtn = keepSelection(button(tools, 'H', () => toggleBlockTag('h3', 'review-col-title')))
    headingBtn.title = 'Titolo'
    headingBtn.setAttribute('aria-label', 'Titolo')

    const listBtn = keepSelection(
      button(tools, '•', () => {
        if (!activeEditor || activePlain) return
        activeEditor.focus()
        document.execCommand('insertUnorderedList')
        syncActiveEditor()
        updateToolbarState()
      }),
    )
    listBtn.title = 'Elenco'
    listBtn.setAttribute('aria-label', 'Elenco')

    const exampleBtn = keepSelection(button(tools, '❝ Esempio', () => toggleBlockTag('blockquote', 'review-quote')))
    exampleBtn.title = 'Inserisci o rimuovi un blocco esempio'
    exampleBtn.setAttribute('aria-label', 'Blocco esempio')

    const imageBtn = keepSelection(
      button(tools, 'Immagine', () => {
        if (!activeEditor || activePlain) return
        const selText = window.getSelection()?.toString() || ''
        const alt = prompt('Descrizione accessibile', selText)?.trim()
        if (!alt) return
        const url = prompt('Indirizzo pubblico HTTPS dell’immagine')?.trim()
        if (!url) return
        if (!imageUrl(url) || /[\[\]\n]/.test(alt)) {
          notifyWarning('Verifica la descrizione e usa un indirizzo HTTPS senza spazi o parentesi.')
          return
        }
        activeEditor.focus()
        const img = document.createElement('img')
        img.alt = alt
        img.src = url
        img.referrerPolicy = 'no-referrer'
        img.loading = 'lazy'
        const sel = window.getSelection()
        if (sel && sel.rangeCount && activeEditor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          const range = sel.getRangeAt(0)
          range.deleteContents()
          range.insertNode(img)
          range.setStartAfter(img)
          range.collapse(true)
          sel.removeAllRanges()
          sel.addRange(range)
        } else {
          activeEditor.append(img)
        }
        syncActiveEditor()
      }),
    )
    imageBtn.title = 'Inserisci un’immagine da un URL HTTPS'

    const formatButtons = [boldBtn, italicBtn, codeBtn, headingBtn, listBtn, exampleBtn, imageBtn]

    function updateToolbarState() {
      for (const b of formatButtons) b.disabled = activePlain || !activeEditor
      if (!activeEditor || activePlain) {
        for (const b of formatButtons) b.setAttribute('aria-pressed', 'false')
        return
      }
      try {
        boldBtn.setAttribute('aria-pressed', String(document.queryCommandState('bold')))
        italicBtn.setAttribute('aria-pressed', String(document.queryCommandState('italic')))
        listBtn.setAttribute('aria-pressed', String(document.queryCommandState('insertUnorderedList')))
      } catch {}
      codeBtn.setAttribute('aria-pressed', String(Boolean(closestInEditor(activeEditor, 'code'))))
      headingBtn.setAttribute('aria-pressed', String(Boolean(closestInEditor(activeEditor, 'h1,h2,h3,h4,h5,h6'))))
      exampleBtn.setAttribute('aria-pressed', String(Boolean(closestInEditor(activeEditor, 'blockquote'))))
    }

    const inlineTitleKey = isLesson ? 'prompt' : 'title'
    const useInlineTitle = Boolean(titleSlot && baseKeys.includes(inlineTitleKey))
    const otherKeys = baseKeys.filter((k) => langKeys.includes(k) && k !== ui)
    const primaryKeys = baseKeys.filter(
      (k) => !otherKeys.includes(k) && k !== 'blanks' && !(useInlineTitle && k === inlineTitleKey),
    )

    const grid = add(root, 'div', '', 'editor-grid')

    const read = () => {
      const out = {}
      for (const [k, ctrl] of Object.entries(controls)) {
        out[k] = ctrl.value
      }
      if (!isLesson) {
        const promptVal = out.prompt || ''
        const blankCount = countBlanks(promptVal)
        if (blankCount >= 2) {
          const serialized = serializeBlanks(blanksState)
          out.blanks = serialized
          if (Object.hasOwn(out, 'answer')) {
            out.answer = blanksState.map((b) => (b.accept || []).join(' / ')).join(' | ')
          }
          if (Object.hasOwn(out, 'alternative')) {
            out.alternative = blanksState
              .map((b) => (b.options || []).join(' · '))
              .filter(Boolean)
              .join(' | ')
          }
        } else if (Object.hasOwn(out, 'blanks')) {
          out.blanks = ''
        }
      }
      return out
    }

    let reason = null
    let noteInput = null
    const notifyDraft = () => {
      if (!reason) return
      draft.write([{ base, reason: reason.value, values: read() }])
    }

    function attachFieldTracker({ headerEl, container, control, initialValue, isRich = false, onRestore }) {
      const pill = button(
        headerEl,
        '',
        () => {
          const nextOpen = lookback.hidden
          lookback.hidden = !nextOpen
          pill.setAttribute('aria-expanded', String(nextOpen))
        },
        'field-changed-pill',
      )
      pill.hidden = true
      pill.setAttribute('aria-expanded', 'false')
      pill.title = 'Vedi il valore originale prima della modifica corrente'
      add(pill, 'span', '', 'field-changed-dot')
      add(pill, 'span', 'Modificato · Vedi originale')

      const lookback = add(container, 'div', '', 'field-lookback')
      lookback.hidden = true
      const lbHead = add(lookback, 'div', '', 'field-lookback-head')
      add(lbHead, 'span', 'Originale (prima della modifica)', 'field-lookback-label')
      button(
        lbHead,
        '↺ Ripristina originale',
        () => {
          onRestore(initialValue)
          lookback.hidden = true
          pill.setAttribute('aria-expanded', 'false')
        },
        'field-restore-btn',
      )
      if (isRich) {
        const preview = add(lookback, 'div', '', 'field-lookback-rich')
        if (initialValue && initialValue.trim()) renderRichText(preview, initialValue)
        else add(preview, 'em', '(vuoto)')
      } else {
        add(lookback, 'div', initialValue || '(vuoto)', 'field-lookback-text')
      }

      const checkChanged = () => {
        const changed = control.value !== initialValue
        pill.hidden = !changed
        if (!changed) {
          lookback.hidden = true
          pill.setAttribute('aria-expanded', 'false')
        }
      }
      control.addEventListener('input', checkChanged)
      checkChanged()
      return checkChanged
    }

    const syncBlankDerivedFields = () => {
      if (isLesson) return
      const promptVal = controls.prompt?.value || ''
      const count = countBlanks(promptVal)
      if (blankCounterEl) {
        blankCounterEl.textContent =
          count === 0
            ? 'Nessuno spazio'
            : count === 1
              ? '1 spazio'
              : `${count} spazi · Multi-blank`
        blankCounterEl.classList.toggle('is-multi', count >= 2)
      }
      if (count >= 2) {
        blanksState = syncBlanksToCount(
          blanksState,
          count,
          controls.answer?.value || '',
          controls.alternative?.value || '',
        )
        if (singleAnswerWrap) singleAnswerWrap.hidden = true
        if (singleAltWrap) singleAltWrap.hidden = true
        if (singleAltAddTrigger) singleAltAddTrigger.hidden = true
        if (multiBlankWrap) {
          const { acceptInputs } = renderMultiBlankEditor({
            parent: multiBlankWrap,
            add,
            button,
            prompt: promptVal,
            blanks: blanksState,
            onFocusPlain: () => {
              activePlain = true
              updateToolbarState()
            },
            onChange: () => {
              if (blanksPreviewEl) renderBlanksPreview(blanksPreviewEl, promptVal, blanksState)
              if (controls.answer) {
                controls.answer.value = blanksState.map((b) => (b.accept || []).join(' / ')).join(' | ')
                trackers.answer?.()
              }
              if (controls.alternative) {
                controls.alternative.value = blanksState
                  .map((b) => (b.options || []).join(' · '))
                  .filter(Boolean)
                  .join(' | ')
                trackers.alternative?.()
              }
              notifyDraft()
            },
          })
          multiBlankAcceptInputs = acceptInputs
        }
        if (blanksPreviewEl) renderBlanksPreview(blanksPreviewEl, promptVal, blanksState)
      } else {
        // Restore blank #0 values back into single fields if user shrunk from 2 -> 1 blank.
        if (blanksState.length) {
          const first = blanksState[0]
          if (controls.answer && first?.accept?.length) {
            controls.answer.value = first.accept.join(' / ')
            trackers.answer?.()
          }
          if (controls.alternative && first?.options?.length) {
            controls.alternative.value = first.options.join(' · ')
            setAltItemsFn?.(controls.alternative.value)
            trackers.alternative?.()
          }
          blanksState = []
        }
        multiBlankAcceptInputs = []
        if (singleAnswerWrap) singleAnswerWrap.hidden = false
        if (singleAltWrap) singleAltWrap.hidden = false
        if (singleAltAddTrigger) singleAltAddTrigger.hidden = Boolean(controls.alternative)
        if (multiBlankWrap) {
          multiBlankWrap.replaceChildren()
          multiBlankWrap.hidden = true
        }
        if (blanksPreviewEl) {
          blanksPreviewEl.replaceChildren()
          blanksPreviewEl.hidden = true
        }
      }
      if (tokenPickerHost && controls.target) {
        const pickToken = (tok) => {
          controls.target.value = tok
          clearInvalidState(controls.target)
          controls.target.dispatchEvent(new Event('input'))
          renderErrorIdTokenPicker({
            parent: tokenPickerHost,
            add,
            button,
            prompt: promptVal,
            currentTarget: tok,
            onPick: pickToken,
          })
        }
        renderErrorIdTokenPicker({
          parent: tokenPickerHost,
          add,
          button,
          prompt: promptVal,
          currentTarget: controls.target.value,
          onPick: pickToken,
        })
      }
    }

    if (useInlineTitle) {
      titleSlot.replaceChildren()
      const tHead = add(titleSlot, 'div', '', 'editor-field-head editor-inline-title-head')
      const tLabel = add(tHead, 'label', 'Titolo', 'editor-inline-title-label')
      const tInput = add(titleSlot, 'input', '', 'editor-inline-title')
      tInput.type = 'text'
      tInput.maxLength = 12000
      const initialTitle = normalizeRecordValue(current[inlineTitleKey], inlineTitleKey)
      tInput.value = pending?.values?.[inlineTitleKey] ?? initialTitle
      tInput.dataset.initial = initialTitle
      tInput.dataset.lang = inlineTitleKey
      tInput.setAttribute('aria-label', 'Titolo')
      tLabel.htmlFor = tInput.id = 'editor-inline-title-' + record.id
      tInput.addEventListener('focus', () => {
        activePlain = true
        updateToolbarState()
      })
      tInput.addEventListener('input', () => clearInvalidState(tInput))
      controls[inlineTitleKey] = tInput
      trackers[inlineTitleKey] = attachFieldTracker({
        headerEl: tHead,
        container: titleSlot,
        control: tInput,
        initialValue: initialTitle,
        isRich: false,
        onRestore: (val) => {
          tInput.value = val
          clearInvalidState(tInput)
          tInput.focus()
          tInput.dispatchEvent(new Event('input'))
        },
      })
    }

    function insertBlankAtCursor(wysiwygEl, hiddenEl) {
      wysiwygEl.focus()
      const sel = window.getSelection()
      if (sel && sel.rangeCount && wysiwygEl.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        const range = sel.getRangeAt(0)
        const textNode = document.createTextNode(' ___ ')
        range.deleteContents()
        range.insertNode(textNode)
        range.setStartAfter(textNode)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      } else {
        const p = wysiwygEl.lastElementChild || wysiwygEl
        p.append(document.createTextNode(' ___ '))
      }
      const nextMd = wysiwygToMarkdown(wysiwygEl)
      hiddenEl.value = nextMd
      clearInvalidState(wysiwygEl)
      hiddenEl.dispatchEvent(new Event('input'))
      syncBlankDerivedFields()
    }

    function buildAlternativeEditor(field, initialAlt, hasExistingAlt) {
      const head = field.querySelector('.editor-field-head')
      const hidden = add(field, 'textarea')
      hidden.hidden = true
      hidden.maxLength = 12000
      hidden.value = pending?.values?.alternative ?? initialAlt
      hidden.dataset.initial = initialAlt
      hidden.dataset.lang = 'alternative'
      controls.alternative = hidden

      const list = add(field, 'div', '', 'editor-options-list')
      let items = (hidden.value || '')
        .split(' · ')
        .map((s) => s.trim())
        .filter(Boolean)
      if (!items.length && hasExistingAlt) items.push('')

      const sync = () => {
        hidden.value = items
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' · ')
        hidden.dispatchEvent(new Event('input'))
      }

      const renderOptions = () => {
        list.replaceChildren()
        items.forEach((val, idx) => {
          const row = add(list, 'div', '', 'editor-option-row')
          const inp = add(row, 'input')
          inp.type = 'text'
          inp.value = val
          inp.placeholder = 'Opzione ' + (idx + 1)
          inp.setAttribute('aria-label', 'Distrattore ' + (idx + 1))
          inp.addEventListener('focus', () => {
            activePlain = true
            updateToolbarState()
          })
          inp.oninput = () => {
            items[idx] = inp.value
            sync()
          }
          const star = button(
            row,
            '★',
            () => {
              const ansInput = controls.answer
              if (!ansInput) return
              const prevAns = ansInput.value.trim()
              const nextAns = items[idx].trim()
              if (!nextAns) return
              ansInput.value = nextAns
              items[idx] = prevAns
              ansInput.dispatchEvent(new Event('input'))
              sync()
              renderOptions()
            },
            'editor-opt-btn editor-opt-star',
          )
          star.title = 'Imposta come risposta corretta'
          star.setAttribute('aria-label', 'Imposta opzione ' + (idx + 1) + ' come risposta corretta')
          const rm = button(
            row,
            '✕',
            () => {
              if (items.length <= 1) {
                items[0] = ''
                renderOptions()
                sync()
                return
              }
              items.splice(idx, 1)
              renderOptions()
              sync()
            },
            'editor-opt-btn editor-opt-remove',
          )
          rm.title = 'Rimuovi opzione'
          rm.setAttribute('aria-label', 'Rimuovi opzione ' + (idx + 1))
          rm.disabled = items.length <= 1
        })
        button(
          list,
          '+ Aggiungi opzione',
          () => {
            items.push('')
            renderOptions()
            const inputs = list.querySelectorAll('input')
            inputs[inputs.length - 1]?.focus()
          },
          'editor-add-opt-btn',
        )
      }

      setAltItemsFn = (val) => {
        items = (val || '')
          .split(' · ')
          .map((s) => s.trim())
          .filter(Boolean)
        if (!items.length) items.push('')
        renderOptions()
      }

      renderOptions()
      trackers.alternative = attachFieldTracker({
        headerEl: head,
        container: field,
        control: hidden,
        initialValue: initialAlt,
        isRich: false,
        onRestore: (val) => {
          setAltItemsFn(val)
          sync()
        },
      })
    }

    function makeTextField(container, k) {
      const field = add(container, 'div', '', 'editor-field')
      const head = add(field, 'div', '', 'editor-field-head')
      const lbl = add(head, 'label', fieldLabel(record, k))
      const initialVal = normalizeRecordValue(current[k], k)

      if (k === 'answer') {
        singleAnswerWrap = field
        const row = add(field, 'div', '', 'editor-answer-row')
        const input = add(row, 'input')
        input.type = 'text'
        input.maxLength = 12000
        input.value = pending?.values?.[k] ?? initialVal
        input.dataset.initial = initialVal
        input.dataset.lang = k
        input.setAttribute('aria-label', fieldLabel(record, k))
        lbl.htmlFor = input.id = 'editor-field-' + k + '-' + record.id
        input.addEventListener('focus', () => {
          activePlain = true
          updateToolbarState()
        })
        input.addEventListener('input', () => clearInvalidState(input))
        const addVar = button(
          row,
          '+ Aggiungi variante',
          () => {
            const val = input.value.trimEnd()
            input.value = val ? (val.endsWith('/') ? val + ' ' : val + ' / ') : ''
            input.focus()
            input.dispatchEvent(new Event('input'))
          },
          'editor-mini-btn',
        )
        addVar.title = 'Aggiungi una risposta alternativa valida separata da " / "'
        controls[k] = input
        trackers[k] = attachFieldTracker({
          headerEl: head,
          container: field,
          control: input,
          initialValue: initialVal,
          isRich: false,
          onRestore: (val) => {
            input.value = val
            clearInvalidState(input)
            input.focus()
            input.dispatchEvent(new Event('input'))
          },
        })
        return field
      }

      if (k === 'target') {
        const input = add(field, 'input')
        input.type = 'text'
        input.maxLength = 200
        input.value = pending?.values?.[k] ?? initialVal
        input.dataset.initial = initialVal
        input.dataset.lang = k
        input.setAttribute('aria-label', fieldLabel(record, k))
        lbl.htmlFor = input.id = 'editor-field-' + k + '-' + record.id
        input.addEventListener('focus', () => {
          activePlain = true
          updateToolbarState()
        })
        input.addEventListener('input', () => clearInvalidState(input))
        controls[k] = input
        tokenPickerHost = add(field, 'div', '', 'editor-token-picker')
        trackers[k] = attachFieldTracker({
          headerEl: head,
          container: field,
          control: input,
          initialValue: initialVal,
          isRich: false,
          onRestore: (val) => {
            input.value = val
            clearInvalidState(input)
            input.focus()
            input.dispatchEvent(new Event('input'))
          },
        })
        return field
      }

      if (k === 'alternative') {
        singleAltWrap = field
        buildAlternativeEditor(field, initialVal, true)
        return field
      }

      // Rich-text Word-like WYSIWYG field backed by a hidden textarea for full compatibility.
      const hidden = add(field, 'textarea')
      hidden.hidden = true
      hidden.maxLength = 12000
      hidden.value = pending?.values?.[k] ?? initialVal
      hidden.dataset.initial = initialVal
      hidden.dataset.lang = k
      controls[k] = hidden

      if (k === 'prompt' && !isLesson) {
        const pToolbar = add(field, 'div', '', 'editor-prompt-toolbar')
        blankCounterEl = add(pToolbar, 'span', '', 'editor-blank-counter')
        const insertBlankBtn = keepSelection(
          button(
            pToolbar,
            '+ Inserisci spazio (___)',
            () => insertBlankAtCursor(wysiwyg, hidden),
            'editor-mini-btn editor-insert-blank-btn',
          ),
        )
        insertBlankBtn.title = 'Inserisci uno spazio vuoto ___ nella posizione del cursore'
      }

      const wysiwyg = add(field, 'div', '', 'wysiwyg-editor review-lang-col')
      wysiwyg.contentEditable = 'true'
      wysiwyg.setAttribute('role', 'textbox')
      wysiwyg.setAttribute('aria-multiline', 'true')
      wysiwyg.setAttribute('aria-label', fieldLabel(record, k))
      wysiwyg.dataset.lang = k
      if (langKeys.includes(k)) wysiwyg.lang = k
      wysiwyg._hiddenControl = hidden
      markdownToWysiwyg(wysiwyg, hidden.value, renderRichText)
      editors[k] = wysiwyg

      if (k === 'prompt' && !isLesson) {
        blanksPreviewEl = add(field, 'div', '', 'editor-blanks-preview')
        blanksPreviewEl.hidden = true
      }

      if (!activeEditor) activeEditor = wysiwyg
      wysiwyg.addEventListener('focus', () => {
        activeEditor = wysiwyg
        activePlain = false
        updateToolbarState()
      })
      wysiwyg.addEventListener('keyup', updateToolbarState)
      wysiwyg.addEventListener('mouseup', updateToolbarState)
      wysiwyg.addEventListener('input', () => {
        clearInvalidState(wysiwyg)
        const nextMd = wysiwygToMarkdown(wysiwyg)
        if (nextMd.length > 12000) {
          notifyWarning('Limite di 12.000 caratteri raggiunto.')
          return
        }
        hidden.value = nextMd
        hidden.dispatchEvent(new Event('input'))
        if (k === 'prompt' && !isLesson) syncBlankDerivedFields()
      })
      wysiwyg.addEventListener('paste', (e) => {
        e.preventDefault()
        const text = e.clipboardData?.getData('text/plain') || ''
        if (!text) return
        if (typeof document.execCommand === 'function') {
          document.execCommand('insertText', false, text)
        } else {
          const sel = window.getSelection()
          if (sel && sel.rangeCount) {
            const range = sel.getRangeAt(0)
            range.deleteContents()
            range.insertNode(document.createTextNode(text))
            range.collapse(false)
          }
        }
        syncActiveEditor()
      })
      wysiwyg.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && ['i', 'b'].includes(e.key.toLowerCase())) {
          e.preventDefault()
          document.execCommand(e.key.toLowerCase() === 'b' ? 'bold' : 'italic')
          syncActiveEditor()
          updateToolbarState()
        }
      })
      trackers[k] = attachFieldTracker({
        headerEl: head,
        container: field,
        control: hidden,
        initialValue: initialVal,
        isRich: true,
        onRestore: (val) => {
          markdownToWysiwyg(wysiwyg, val, renderRichText)
          clearInvalidState(wysiwyg)
          hidden.value = val
          hidden.dispatchEvent(new Event('input'))
          if (k === 'prompt' && !isLesson) syncBlankDerivedFields()
        },
      })
      return field
    }

    for (const k of primaryKeys) {
      makeTextField(grid, k)
      if (k === 'prompt' && !isLesson) {
        multiBlankWrap = add(grid, 'div', '', 'editor-blanks-wrap')
        multiBlankWrap.hidden = true
      }
    }

    if (!isLesson && !baseKeys.includes('alternative')) {
      singleAltAddTrigger = add(grid, 'div', '', 'editor-field')
      button(
        singleAltAddTrigger,
        '+ Aggiungi distrattori (Scelta multipla)',
        () => {
          const altField = add(grid, 'div', '', 'editor-field')
          const altHead = add(altField, 'div', '', 'editor-field-head')
          add(altHead, 'label', labels.alternative)
          singleAltWrap = altField
          singleAltAddTrigger.replaceWith(altField)
          singleAltAddTrigger = null
          buildAlternativeEditor(altField, '', false)
          controls.alternative.addEventListener('input', notifyDraft)
        },
        'editor-add-opt-btn',
      )
    }

    syncBlankDerivedFields()

    let otherDetails = null
    if (otherKeys.length) {
      otherDetails = add(root, 'details', '', 'editor-other-langs')
      const flagsLabel = otherKeys.map((k) => langFlags[k]).join(' · ')
      add(otherDetails, 'summary', 'Altre lingue (' + flagsLabel + ')')
      const otherGrid = add(otherDetails, 'div', '', 'editor-other-grid')
      for (const k of otherKeys) makeTextField(otherGrid, k)
    }

    const imageHint = add(
      root,
      'small',
      'Scrivi direttamente nella scheda come su Word (B, I, </>, H, •, Esempio, Immagine). Le risposte restano in testo semplice per la correzione automatica.',
      'editor-image-hint',
    )
    void imageHint

    // Unified Submission Footer Panel inside the same Editor card.
    const submitPanel = add(root, 'section', '', 'editor-submit-panel')
    const verdictField = add(submitPanel, 'div', '', 'editor-verdict-field')
    const verdictLabel = add(verdictField, 'span', 'Stato revisione ', 'editor-submit-label')
    add(verdictLabel, 'span', '*', 'editor-required-mark').setAttribute('aria-hidden', 'true')
    const initialVerdict = verdicts.slice(1).includes(currentVerdict) ? currentVerdict : ''
    let chosenVerdict = initialVerdict
    const verdictPills = renderVerdictPills({
      parent: verdictField,
      add,
      button,
      verdicts,
      verdictTone,
      selected: initialVerdict,
      showKeys: false,
      allowDeselect: false,
      ariaLabel: 'Stato revisione obbligatorio',
      cls: 'review-verdict-pills editor-verdict-group',
      onSelect(st) {
        chosenVerdict = st
        clearInvalidState(verdictPills.container)
      },
    })

    const reasonWrap = add(submitPanel, 'label', '', 'editor-reason-label')
    const reasonTitle = add(reasonWrap, 'span', 'Motivo della modifica ')
    add(reasonTitle, 'span', '*', 'editor-required-mark').setAttribute('aria-hidden', 'true')
    reason = add(reasonWrap, 'input')
    reason.maxLength = 300
    reason.required = true
    reason.setAttribute('aria-required', 'true')
    reason.placeholder = 'es. Chiarezza della regola, correzione refuso, nuovo distrattore…'
    reason.value = pending?.reason || ''
    reason.dataset.initial = reason.value
    reason.addEventListener('focus', () => {
      activePlain = true
      updateToolbarState()
    })
    reason.addEventListener('input', () => clearInvalidState(reason))

    const noteWrap = add(submitPanel, 'label', '', 'review-note-field')
    add(noteWrap, 'span', 'Nota editoriale (facoltativa)', 'review-note-label')
    noteInput = add(noteWrap, 'textarea')
    noteInput.maxLength = 3000
    noteInput.rows = 2
    noteInput.value = currentNote || ''
    noteInput.placeholder = 'Annotazioni aggiuntive per la redazione (facoltative)…'
    noteInput.addEventListener('focus', () => {
      activePlain = true
      updateToolbarState()
    })

    updateToolbarState()

    for (const input of [...Object.values(controls), reason]) {
      input.addEventListener('input', notifyDraft)
    }

    const submitActions = add(submitPanel, 'div', '', 'editor-submit-actions')

    function applyVersionValuesToForm(targetValues, sourceLabel, versionIndex) {
      loadedFromVersion = versionIndex
      const allTargetKeys = [...new Set([...Object.keys(controls), ...Object.keys(targetValues || {})])]
      for (const k of allTargetKeys) {
        const nextVal = normalizeRecordValue(targetValues?.[k], k)
        if (k === 'blanks') continue
        if (controls[k]) {
          controls[k].value = nextVal
          if (editors[k]) {
            markdownToWysiwyg(editors[k], nextVal, renderRichText)
            clearInvalidState(editors[k])
          } else {
            clearInvalidState(controls[k])
          }
          if (k === 'alternative' && setAltItemsFn) setAltItemsFn(nextVal)
          trackers[k]?.()
        }
      }
      if (!isLesson) {
        const nextPrompt = controls.prompt?.value || ''
        const nextCount = countBlanks(nextPrompt)
        if (nextCount >= 2) {
          blanksState = syncBlanksToCount(
            parseBlanksJson(normalizeRecordValue(targetValues?.blanks, 'blanks')),
            nextCount,
            normalizeRecordValue(targetValues?.answer, 'answer'),
            normalizeRecordValue(targetValues?.alternative, 'alternative'),
          )
        } else {
          blanksState = []
        }
        syncBlankDerivedFields()
      }
      loadedBanner.replaceChildren()
      loadedBanner.hidden = false
      add(
        loadedBanner,
        'span',
        `↺ Campi caricati da v${versionIndex} (${sourceLabel}) — Modifica se vuoi, inserisci il motivo e invia la nuova revisione.`,
      )
      button(
        loadedBanner,
        'Annulla caricamento',
        () => {
          applyVersionValuesToForm(current, base ? 'Attuale' : 'Originale', null)
          loadedBanner.hidden = true
          loadedFromVersion = null
        },
        'editor-mini-btn',
      )
      notifyDraft()
      reason.focus({ preventScroll: true })
      loadedBanner.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
      if (typeof showToast === 'function') {
        showToast(`↺ Campi caricati da v${versionIndex}`, 'is-good')
      }
    }

    function save() {
      const invalidEls = []
      const msgs = []
      const values = read()
      const blankCount = isLesson ? 0 : countBlanks(values.prompt || '')
      const isMulti = blankCount >= 2

      // Check required content fields
      for (const [k, ctrl] of Object.entries(controls)) {
        if (k === 'blanks') continue
        if (isMulti && (k === 'answer' || k === 'alternative')) continue
        if (k === 'alternative') continue
        const val = String(values[k] ?? '')
        if (!val.trim()) {
          invalidEls.push(editors[k] || ctrl)
          msgs.push(`Compila il campo "${fieldLabel(record, k)}".`)
        } else if (!validateImages(val)) {
          invalidEls.push(editors[k] || ctrl)
          msgs.push(`Verifica le immagini in "${fieldLabel(record, k)}".`)
        }
      }

      if (isMulti) {
        const parsed = parseBlanksJson(values.blanks || '')
        parsed.forEach((b, idx) => {
          if (!b.accept.length) {
            if (multiBlankAcceptInputs[idx]) invalidEls.push(multiBlankAcceptInputs[idx])
            msgs.push(`Inserisci almeno una risposta per lo Spazio #${idx + 1}.`)
          }
        })
      }

      if (!verdicts.slice(1).includes(chosenVerdict)) {
        invalidEls.push(verdictPills.container)
        msgs.push('Seleziona uno stato di revisione.')
      }

      const noteReason = String(reason.value || '').trim()
      if (!noteReason) {
        invalidEls.push(reason)
        msgs.push('Inserisci il motivo della modifica.')
      }

      if (invalidEls.length) {
        notifyWarning(msgs[0] || 'Controlla i campi evidenziati in rosso.')
        flashInvalidFields(invalidEls)
        return
      }

      let next
      try {
        next = revise(
          log,
          record,
          base,
          values,
          noteReason,
          null,
          {
            verdict: chosenVerdict,
            editorialNote: noteInput.value.trim(),
            basedOn: loadedFromVersion,
          },
        )
      } catch {
        notifyWarning('Modifica almeno un campo prima di salvare la revisione.')
        const highlight = editors[ui] || editors.prompt || controls[inlineTitleKey] || reason
        flashInvalidFields([highlight])
        return
      }

      if (!store.write(next)) return
      if (!draft.write([])) return

      const savedEntry = next.at(-1)
      const savedMeta = {
        verdict: chosenVerdict,
        editorialNote: noteInput.value.trim(),
        basedOn: loadedFromVersion,
      }
      reason.value = ''
      loadedFromVersion = null
      loadedBanner.hidden = true
      warning.hidden = true
      warning.textContent = ''

      if (typeof onSaveVersion === 'function') {
        onSaveVersion(savedEntry, savedMeta)
      } else {
        if (typeof showToast === 'function') {
          showToast('✓ Modifica salvata (v' + savedEntry.sequence + ')', 'is-good')
        }
        draw()
      }
    }

    button(submitActions, '✓ Salva e invia modifica', save, 'primary')
    if (typeof onCancel === 'function') {
      button(submitActions, 'Annulla', onCancel, 'portal-btn-secondary')
    }

    // Redesigned Version History Timeline (shown when at least one revision exists).
    if (!base) return
    const historyBox = add(root, 'details', '', 'version-history-box')
    historyBox.open = Boolean(openHistory)
    add(
      historyBox,
      'summary',
      `🕒 Cronologia versioni · ${base} ${base === 1 ? 'salvata' : 'salvate'}`,
    )
    const timeline = add(historyBox, 'div', '', 'version-timeline')

    for (let i = base; i >= 0; i--) {
      const row = log[i - 1]
      const prev = log[i - 2]?.values || record
      const isLatest = i === base
      const card = add(timeline, 'article', '', 'version-card' + (isLatest ? ' is-latest' : ''))

      const head = add(card, 'div', '', 'version-card-head')
      const headLeft = add(head, 'div', '', 'version-card-meta')
      add(
        headLeft,
        'span',
        i === 0 ? 'v0 · Originale' : isLatest ? `v${i} · Attuale` : `v${i}`,
        'review-pill' + (isLatest ? ' review-pill-verdict is-good' : ''),
      )
      if (row?.verdict) {
        add(headLeft, 'span', row.verdict, 'review-pill review-pill-verdict ' + verdictTone(row.verdict))
      }
      if (row && Number.isInteger(row.basedOn)) {
        add(headLeft, 'span', `Basata su v${row.basedOn}`, 'review-pill')
      }
      if (row?.at) {
        add(headLeft, 'small', formatShortTimestamp(row.at, ui), 'version-card-time')
      }

      if (row) {
        add(card, 'p', row.reason, 'version-card-reason')
        if (row.editorialNote) {
          add(card, 'p', `Nota: ${row.editorialNote}`, 'version-card-note')
        }
        const chips = add(card, 'div', '', 'version-card-fields')
        for (const f of row.changes) {
          add(chips, 'span', fieldLabel(record, f), 'review-pill')
        }
      } else {
        add(card, 'p', 'Versione iniziale del contenuto.', 'version-card-reason')
      }

      const diffDetails = add(card, 'details', '', 'version-diff-details')
      add(diffDetails, 'summary', i ? 'Mostra modifiche' : 'Mostra testo originale')
      const diffGrid = add(diffDetails, 'div', '', 'version-diff-grid')
      const displayVal = (fieldKey, val) => {
        if (fieldKey === 'blanks') return formatBlanksDisplay(val) || '(nessuno)'
        return normalizeRecordValue(val, fieldKey) || '(vuoto)'
      }
      for (const f of row?.changes || fields(record)) {
        const diffItem = add(diffGrid, 'div', '', 'version-diff-item')
        add(diffItem, 'strong', fieldLabel(record, f))
        if (row) {
          add(diffItem, 'del', displayVal(f, prev[f]), 'verbatim')
        }
        add(diffItem, 'ins', displayVal(f, row ? row.values[f] : record[f]), 'verbatim')
      }

      const cardActions = add(card, 'div', '', 'version-card-actions')
      if (i !== base) {
        button(
          cardActions,
          '↺ Riparti da questa versione',
          () =>
            applyVersionValuesToForm(
              row ? row.values : record,
              row ? row.reason : 'Originale',
              i,
            ),
          'portal-btn-secondary',
        )
      }
      if (row) {
        button(
          cardActions,
          '↓ JSON',
          () =>
            downloadJSON('poliglotta-' + record.id + '-v' + i, {
              format: 'poliglotta-content-change-1',
              record: record.id,
              revision: record.revision,
              sequence: row.sequence,
              values: row.values,
              reason: row.reason,
              changes: row.changes,
              ...(row.verdict ? { verdict: row.verdict } : {}),
              ...(row.editorialNote ? { editorialNote: row.editorialNote } : {}),
            }),
          'editor-mini-btn',
        )
      }
    }
  }
  draw()
}

export function archive(storage, byId) {
  const prefix = 'polyglotta.drafts.v1.'
  const keys = new Set()
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)
    if (name?.startsWith(prefix)) keys.add(name.replace(/\.working$/, ''))
  }
  const snapshots = []
  for (const key of [...keys].sort()) {
    const [id, revision] = key.slice(prefix.length).split('@')
    const row = byId.get(id)
    const current = row?.revision === revision
    const versions = JSON.parse(storage.getItem(key) || '[]')
    const working = JSON.parse(storage.getItem(key + '.working') || '[]')
    if (!versions.length && !working.length) continue
    snapshots.push({
      format: 'polyglotta-versions-1',
      record: current ? row : { id, revision },
      versions,
      working,
    })
  }
  return snapshots
}

export function archiveView({ main, byId, add, button, review, view }) {
  view('')
  let items
  try {
    items = archive(localStorage, byId)
  } catch {
    add(main, 'h1', 'Archivio bozze')
    add(
      main,
      'div',
      'Archivio locale non leggibile. Conserva i dati del browser e controlla le singole bozze.',
      'portal-empty',
    )
    return
  }

  const head = add(main, 'div', '', 'portal-page-head')
  const titleWrap = add(head, 'div', '', 'portal-page-title')
  const h = add(titleWrap, 'h1', 'Archivio bozze')
  h.tabIndex = -1
  h.focus({ preventScroll: true })
  add(titleWrap, 'p', 'Bozze e cronologie salvate localmente in questo browser.', 'portal-page-sub')
  if (items.length) {
    button(
      head,
      '↓ Esporta tutte (.json)',
      () => downloadJSON('drafts', { format: 'polyglotta-archive-1', items }),
      'portal-btn-secondary',
    )
  }

  if (!items.length) {
    add(
      main,
      'div',
      'Nessuna bozza locale salvata. Le modifiche create dall’editor in Revisione appariranno qui.',
      'portal-empty',
    )
    return
  }

  add(
    main,
    'span',
    items.length + (items.length === 1 ? ' cronologia locale' : ' cronologie locali'),
    'portal-count-pill',
  )
  const list = add(main, 'div', '', 'report-list')
  for (const doc of items) {
    const { id, revision } = doc.record
    const current = byId.get(id)
    const isCurrent = current?.revision === revision
    const section = add(list, 'section', '', 'portal-item-card')
    const meta = add(section, 'div', '', 'portal-item-meta')
    if (current?.level) {
      const lvlPill = add(meta, 'span', current.level, 'portal-level-pill')
      lvlPill.dataset.level = current.level
    }
    add(
      meta,
      'span',
      isCurrent ? 'Corrente' : 'Superata',
      'review-pill review-pill-verdict ' + (isCurrent ? 'is-good' : 'is-warn'),
    )
    add(meta, 'span', id + ' · ' + revision.slice(0, 8), 'portal-item-id')
    add(
      section,
      'h3',
      doc.versions.length + ' versioni' + (doc.working.length ? ' · testo in lavorazione' : ''),
      'portal-item-title',
    )
    const latest = doc.working[0] || doc.versions.at(-1)
    const details = add(section, 'details', '', 'portal-chapters-disclosure')
    add(details, 'summary', 'Ultimo testo salvato')
    const preview = add(details, 'div', '', 'portal-archive-preview')
    for (const [k, value] of Object.entries(latest.values)) {
      if (!value && k === 'blanks') continue
      add(preview, 'small', fieldLabel(current, k), 'review-field-label')
      add(preview, 'p', k === 'blanks' ? formatBlanksDisplay(value) : value, 'portal-item-note')
    }
    const nav = add(section, 'div', '', 'portal-item-actions')
    if (current) button(nav, 'Apri voce', () => review(id), 'primary')
    button(nav, '↓ Scarica backup', () => downloadJSON('versions-' + id, doc), 'portal-btn-secondary')
  }
}
