import { imageUrl } from './review-ui.js'
import { journal, downloadJSON } from './contributions.js'
import {
  blankBadge,
  clearInvalidState,
  countBlanks,
  flashInvalidFields,
  formatBlanksDisplay,
  formatShortTimestamp,
  parseBlanksJson,
  renderBlanksPreview,
  renderErrorIdTokenPicker,
  renderMultiBlankEditor,
  serializeBlanks,
  syncBlanksToCount,
  reconcilePromptBlanks,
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

const DIFF_TOKEN_RE = /\p{L}[\p{L}\p{M}\p{N}]*|\p{N}+|\s+|[^\p{L}\p{N}\s]+/gu

export function diffWords(oldText, newText) {
  const oldStr = String(oldText ?? '')
  const newStr = String(newText ?? '')
  if (oldStr === newStr) return oldStr ? [{ type: 'same', text: oldStr }] : []
  if (!oldStr) return [{ type: 'ins', text: newStr }]
  if (!newStr) return [{ type: 'del', text: oldStr }]

  const a = oldStr.match(DIFF_TOKEN_RE) || []
  const b = newStr.match(DIFF_TOKEN_RE) || []
  if (a.length * b.length > 60000) {
    return [
      { type: 'del', text: oldStr },
      { type: 'ins', text: newStr },
    ]
  }

  const m = a.length
  const n = b.length
  const stride = n + 1
  const dp = new Uint32Array((m + 1) * stride)
  for (let i = m - 1; i >= 0; i--) {
    const ai = a[i]
    const row = i * stride
    const nextRow = (i + 1) * stride
    for (let j = n - 1; j >= 0; j--) {
      if (ai === b[j]) dp[row + j] = dp[nextRow + j + 1] + 1
      else dp[row + j] = dp[nextRow + j] >= dp[row + j + 1] ? dp[nextRow + j] : dp[row + j + 1]
    }
  }

  const ops = []
  const push = (type, text) => {
    if (!text) return
    const prev = ops[ops.length - 1]
    if (prev && prev.type === type) prev.text += text
    else ops.push({ type, text })
  }

  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      push('same', a[i++])
      j++
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
      push('del', a[i++])
    } else {
      push('ins', b[j++])
    }
  }
  while (i < m) push('del', a[i++])
  while (j < n) push('ins', b[j++])
  return ops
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

  const before = previous?.values ? { ...record, ...previous.values } : record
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
    if (merged.type !== 'Lezione' && !String(merged.title || '').trim() && String(record.title || '').trim()) {
      merged.title = record.title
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
  titleSlot = /** @type {HTMLElement|null} */ (null),
  verdictTone = defaultVerdictTone,
  showToast = null,
  openHistory = false,
  onLiveChange = null,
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

  let submitRevision = () => {}
  function draw() {
    root.replaceChildren()
    warning.hidden = true
    warning.textContent = ''

    const log = store.read()
    const base = log.length
    const latestValues = log.at(-1)?.values
    const current = latestValues ? { ...record, ...latestValues } : { ...record }
    if (!isLesson && !String(current.title || '').trim() && String(record.title || '').trim()) {
      current.title = record.title
    }
    const pending = draft.read()[0]
    const pendingVal = (k, fallback) =>
      pending?.values && Object.hasOwn(pending.values, k) ? pending.values[k] : fallback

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
    const mdSyncers = {}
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

    let previousBlankPrompt = pending?.values?.prompt ?? current.prompt ?? ''
    let removedBlanks = []
    let multiBlankAcceptInputs = []
    let singleAnswerWrap = null
    let singleAltWrap = null
    let singleAltAddTrigger = null
    let multiBlankWrap = null
    let blanksPreviewEl = null
    let blankCounterEl = null
    let blankActionsEl = null
    let tokenPickerHost = null
    let setAltItemsFn = null
    let setAnswerItemsFn = null
    let updateChoiceDiagnosticsFn = null

    const parseVariants = (raw) =>
      String(raw || '')
        .split(' / ')
        .map((s) => s.trim())
        .filter(Boolean)

    const parseOptions = (raw) =>
      String(raw || '')
        .split(' · ')
        .map((s) => s.trim())
        .filter(Boolean)

    // Undo / Redo history stack for the entire editor form (fixes Ctrl+Z across WYSIWYG, toolbar, variants & options).
    const MAX_HISTORY = 80
    let historyStack = []
    let historyIndex = -1
    let historyTimer = null
    let isRestoringHistory = false
    let undoBtn = null
    let redoBtn = null

    const cloneBlanks = (list) =>
      Array.isArray(list)
        ? list.map((b) => ({
            accept: Array.isArray(b?.accept) ? [...b.accept] : [],
            options: Array.isArray(b?.options) ? [...b.options] : [],
          }))
        : []

    const updateHistoryButtons = () => {
      if (undoBtn) {
        const steps = Math.max(0, historyIndex)
        undoBtn.disabled = steps === 0
        undoBtn.title = steps ? `Annulla · Ctrl+Z (${steps})` : 'Annulla · Ctrl+Z'
      }
      if (redoBtn) {
        const steps = Math.max(0, historyStack.length - 1 - historyIndex)
        redoBtn.disabled = steps === 0
        redoBtn.title = steps ? `Ripeti · Ctrl+Shift+Z / Ctrl+Y (${steps})` : 'Ripeti · Ctrl+Shift+Z / Ctrl+Y'
      }
    }

    const captureSnapshot = () => {
      const values = {}
      for (const [k, ctrl] of Object.entries(controls)) {
        values[k] = ctrl.value
      }
      return {
        values,
        blanks: cloneBlanks(blanksState),
        key: JSON.stringify(values),
      }
    }

    const commitHistory = () => {
      if (isRestoringHistory || !Object.keys(controls).length) return
      clearTimeout(historyTimer)
      historyTimer = null
      const snap = captureSnapshot()
      if (historyIndex >= 0 && historyStack[historyIndex]?.key === snap.key) return
      if (historyIndex < historyStack.length - 1) {
        historyStack = historyStack.slice(0, historyIndex + 1)
      }
      historyStack.push(snap)
      if (historyStack.length > MAX_HISTORY) {
        historyStack.shift()
      }
      historyIndex = historyStack.length - 1
      updateHistoryButtons()
    }

    const scheduleHistory = () => {
      if (isRestoringHistory) return
      clearTimeout(historyTimer)
      historyTimer = setTimeout(() => commitHistory(), 420)
    }

    const flushHistory = () => {
      if (historyTimer) {
        clearTimeout(historyTimer)
        historyTimer = null
        commitHistory()
      }
    }

    const restoreSnapshot = (snap) => {
      if (!snap) return
      isRestoringHistory = true
      try {
        for (const [k, val] of Object.entries(snap.values)) {
          if (k === 'blanks') continue
          const ctrl = controls[k]
          if (!ctrl) continue
          ctrl.value = val
          if (editors[k]) {
            markdownToWysiwyg(editors[k], val, renderRichText)
            clearInvalidState(editors[k])
          } else {
            clearInvalidState(ctrl)
          }
          if (k === 'answer' && setAnswerItemsFn) setAnswerItemsFn(val)
          if (k === 'alternative' && setAltItemsFn) setAltItemsFn(val)
          trackers[k]?.()
        }
        if (!isLesson) {
          blanksState = cloneBlanks(snap.blanks)
          previousBlankPrompt = controls.prompt?.value || ''
          removedBlanks = []
          syncBlankDerivedFields()
        }
        updateChoiceDiagnosticsFn?.()
        notifyDraft()
      } finally {
        isRestoringHistory = false
        updateHistoryButtons()
      }
    }

    const performUndo = () => {
      flushHistory()
      if (historyIndex <= 0) return false
      historyIndex -= 1
      restoreSnapshot(historyStack[historyIndex])
      if (typeof showToast === 'function') showToast('↶ Annullato', 'is-good')
      return true
    }

    const performRedo = () => {
      flushHistory()
      if (historyIndex >= historyStack.length - 1) return false
      historyIndex += 1
      restoreSnapshot(historyStack[historyIndex])
      if (typeof showToast === 'function') showToast('↷ Ripristinato', 'is-good')
      return true
    }

    const handleHistoryShortcut = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const key = String(e.key || '').toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        e.stopPropagation()
        performUndo()
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault()
        e.stopPropagation()
        performRedo()
      }
    }

    const tools = add(root, 'div', '', 'actions edit-tools')
    let activeEditor = null
    let activePlain = false

    const keepSelection = (btn) => {
      btn.onmousedown = (e) => e.preventDefault()
      return btn
    }

    undoBtn = keepSelection(
      button(tools, '↶', () => performUndo(), 'edit-tool-history'),
    )
    undoBtn.setAttribute('aria-label', 'Annulla modifica (Ctrl+Z)')
    undoBtn.disabled = true

    redoBtn = keepSelection(
      button(tools, '↷', () => performRedo(), 'edit-tool-history'),
    )
    redoBtn.setAttribute('aria-label', 'Ripeti modifica (Ctrl+Shift+Z)')
    redoBtn.disabled = true

    const histSep = add(tools, 'span', '', 'edit-tools-sep')
    histSep.setAttribute('aria-hidden', 'true')

    const syncActiveEditor = () => {
      if (!activeEditor) return
      const hidden = activeEditor._hiddenControl
      if (!hidden) return
      const nextMd = wysiwygToMarkdown(activeEditor)
      if (hidden.value !== nextMd) {
        hidden.value = nextMd
        if (hidden === controls.prompt && !isLesson) syncBlankDerivedFields()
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
        flushHistory()
        const frag = document.createDocumentFragment()
        while (existing.firstChild) frag.append(existing.firstChild)
        existing.replaceWith(frag)
        syncActiveEditor()
        commitHistory()
        updateToolbarState()
        return
      }
      const range = sel.getRangeAt(0)
      if (!activeEditor.contains(range.commonAncestorContainer)) return
      flushHistory()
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
      commitHistory()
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
      flushHistory()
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
      commitHistory()
      updateToolbarState()
    }

    const boldBtn = keepSelection(
      button(tools, 'B', () => {
        if (!activeEditor || activePlain) return
        flushHistory()
        activeEditor.focus()
        document.execCommand('bold')
        syncActiveEditor()
        commitHistory()
        updateToolbarState()
      }),
    )
    boldBtn.title = 'Grassetto · Ctrl+B'
    boldBtn.setAttribute('aria-label', 'Grassetto · Ctrl+B')

    const italicBtn = keepSelection(
      button(tools, 'I', () => {
        if (!activeEditor || activePlain) return
        flushHistory()
        activeEditor.focus()
        document.execCommand('italic')
        syncActiveEditor()
        commitHistory()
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
        flushHistory()
        activeEditor.focus()
        document.execCommand('insertUnorderedList')
        syncActiveEditor()
        commitHistory()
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
        flushHistory()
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
        commitHistory()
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
    const emitLiveChange = () => {
      if (typeof onLiveChange !== 'function') return
      try {
        onLiveChange({ ...record, ...read(), blanks: cloneBlanks(blanksState) })
      } catch {}
    }
    const notifyDraft = () => {
      if (!reason) return
      draft.write([{ base, reason: reason.value, values: read() }])
      emitLiveChange()
    }

    function attachFieldTracker({ headerEl, container, control, initialValue, isRich = false, onRestore }) {
      const pill = button(headerEl, '↺ Ripristina originale', () => onRestore(initialValue), 'field-changed-pill')
      pill.title = 'Ripristina il valore precedente alla modifica'
      const checkChanged = () => {
        pill.hidden = control.value === initialValue
      }
      control.addEventListener('input', checkChanged)
      checkChanged()
      return checkChanged
    }

    const syncBlankDerivedFields = () => {
      if (isLesson) return
      const promptVal = controls.prompt?.value || ''
      const count = countBlanks(promptVal)
      if (promptVal !== previousBlankPrompt) {
        const previousCount = countBlanks(previousBlankPrompt)
        const previousSlots = previousCount === 1
          ? [{ accept: parseVariants(controls.answer?.value), options: parseOptions(controls.alternative?.value) }]
          : blanksState
        const reconciled = reconcilePromptBlanks(previousBlankPrompt, promptVal, previousSlots, removedBlanks)
        blanksState = reconciled.blanks
        removedBlanks = reconciled.removed
        previousBlankPrompt = promptVal
      }
      if (blankCounterEl) {
        blankCounterEl.textContent =
          count === 0
            ? 'Nessuno spazio'
            : count === 1
              ? '1 spazio'
              : `${count} spazi · Multi-blank`
        blankCounterEl.classList.toggle('is-multi', count >= 2)
      }
      if (blankActionsEl) {
        blankActionsEl.replaceChildren()
        const markers = [...promptVal.matchAll(/___/g)]
        const changeMarker = (index, direction) => {
          flushHistory()
          const offset = markers[index].index
          const left = promptVal.slice(0, offset)
          const right = promptVal.slice(offset + 3)
          let next
          if (!direction) next = left + right
          else if (direction < 0) {
            const word = left.match(/\S+\s*$/)
            if (!word || word[0].includes('___')) return
            next = left.slice(0, word.index) + '___ ' + word[0].trimEnd() + right
          } else {
            const word = right.match(/^\s*\S+/)
            if (!word || word[0].includes('___')) return
            next = left + word[0].trimStart() + ' ___' + right.slice(word[0].length)
          }
          // A move leaves each blank in its original relative order.
          if (direction) previousBlankPrompt = next
          controls.prompt.value = next
          markdownToWysiwyg(editors.prompt, next, renderRichText)
          syncBlankDerivedFields()
          controls.prompt.dispatchEvent(new Event('input'))
          commitHistory()
        }
        markers.forEach((marker, index) => {
          const actions = add(blankActionsEl, 'div', '', 'editor-prompt-toolbar')
          add(actions, 'span', blankBadge(index) + ' Spazio ' + (index + 1))
          const previous = button(actions, '← Sposta', () => changeMarker(index, -1), 'editor-mini-btn')
          previous.disabled = !promptVal.slice(0, marker.index).trim() || /___\s*$/.test(promptVal.slice(0, marker.index))
          const next = button(actions, 'Sposta →', () => changeMarker(index, 1), 'editor-mini-btn')
          next.disabled = !promptVal.slice(marker.index + 3).trim() || /^\s*___/.test(promptVal.slice(marker.index + 3))
          button(actions, 'Rimuovi', () => changeMarker(index, 0), 'editor-mini-btn')
        })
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
          if (controls.answer && first) {
            controls.answer.value = first.accept.join(' / ')
            setAnswerItemsFn?.(controls.answer.value)
            trackers.answer?.()
          }
          if (controls.alternative && first) {
            controls.alternative.value = (first.options || []).join(' · ')
            setAltItemsFn?.(controls.alternative.value)
            trackers.alternative?.()
          }
          blanksState = []
          updateChoiceDiagnosticsFn?.()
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
      const rawPendingTitle = pendingVal(inlineTitleKey, initialTitle)
      tInput.value =
        !isLesson && !String(rawPendingTitle || '').trim() && initialTitle.trim()
          ? initialTitle
          : rawPendingTitle
      tInput.dataset.initial = initialTitle
      tInput.dataset.lang = inlineTitleKey
      tInput.setAttribute('aria-label', 'Titolo')
      tLabel.htmlFor = tInput.id = 'editor-inline-title-' + record.id
      tInput.addEventListener('focus', () => {
        activePlain = true
        updateToolbarState()
      })
      tInput.addEventListener('input', () => {
        clearInvalidState(tInput)
        scheduleHistory()
      })
      tInput.addEventListener('blur', () => flushHistory())
      controls[inlineTitleKey] = tInput
      trackers[inlineTitleKey] = attachFieldTracker({
        headerEl: tHead,
        container: titleSlot,
        control: tInput,
        initialValue: initialTitle,
        isRich: false,
        onRestore: (val) => {
          flushHistory()
          tInput.value = val
          clearInvalidState(tInput)
          tInput.focus()
          tInput.dispatchEvent(new Event('input'))
          commitHistory()
        },
      })
    }

    function insertBlankAtCursor(wysiwygEl, hiddenEl) {
      flushHistory()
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
      syncBlankDerivedFields()
      hiddenEl.dispatchEvent(new Event('input'))
      commitHistory()
    }

    function buildAnswerEditor(field, initialAns) {
      const head = field.querySelector('.editor-field-head')
      const hidden = add(field, 'input')
      hidden.type = 'hidden'
      hidden.maxLength = 12000
      hidden.value = pendingVal('answer', initialAns)
      hidden.dataset.initial = initialAns
      hidden.dataset.lang = 'answer'
      controls.answer = hidden

      const list = add(field, 'div', '', 'editor-options-list editor-variants-list')
      const diag = add(field, 'small', '', 'editor-conflict-hint')
      diag.hidden = true

      let items = parseVariants(hidden.value)
      if (!items.length) items.push('')

      const sync = (immediateHistory = false) => {
        hidden.value = items
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' / ')
        clearInvalidState(list)
        hidden.dispatchEvent(new Event('input'))
        updateChoiceDiagnosticsFn?.()
        if (immediateHistory) commitHistory()
        else scheduleHistory()
      }

      const renderVariants = () => {
        list.replaceChildren()
        items.forEach((val, idx) => {
          const row = add(list, 'div', '', 'editor-option-row editor-variant-row')
          const badge = add(
            row,
            'span',
            idx === 0 ? '✓' : '=',
            'editor-variant-badge' + (idx === 0 ? ' is-primary' : ''),
          )
          badge.title = idx === 0 ? 'Risposta principale' : 'Variante accettata #' + (idx + 1)
          badge.setAttribute('aria-hidden', 'true')
          const inp = add(row, 'input')
          inp.type = 'text'
          inp.maxLength = 2000
          inp.value = val
          inp.placeholder = idx === 0 ? 'Risposta corretta principale' : 'Variante accettata ' + (idx + 1)
          inp.setAttribute(
            'aria-label',
            idx === 0 ? 'Risposta corretta principale' : 'Variante risposta ' + (idx + 1),
          )
          inp.addEventListener('focus', () => {
            activePlain = true
            updateToolbarState()
          })
          inp.addEventListener('blur', () => flushHistory())
          inp.oninput = () => {
            items[idx] = inp.value
            sync(false)
          }
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
              e.preventDefault()
              if (idx === items.length - 1 && inp.value.trim()) {
                flushHistory()
                items.push('')
                renderVariants()
                const inputs = list.querySelectorAll('input')
                inputs[inputs.length - 1]?.focus()
              }
            }
          })
          const rm = button(
            row,
            '✕',
            () => {
              flushHistory()
              if (items.length <= 1) {
                items[0] = ''
                renderVariants()
                sync(true)
                return
              }
              items.splice(idx, 1)
              renderVariants()
              sync(true)
            },
            'editor-opt-btn editor-opt-remove',
          )
          rm.title = 'Rimuovi variante'
          rm.setAttribute('aria-label', 'Rimuovi variante ' + (idx + 1))
          rm.disabled = items.length <= 1
        })
        const addBtn = button(
          list,
          '+ Aggiungi variante',
          () => {
            flushHistory()
            items.push('')
            renderVariants()
            const inputs = list.querySelectorAll('input')
            inputs[inputs.length - 1]?.focus()
          },
          'editor-add-opt-btn',
        )
        addBtn.title = 'Aggiungi una risposta alternativa valida (salvata separata da " / ")'
      }

      setAnswerItemsFn = (val) => {
        items = parseVariants(val)
        if (!items.length) items.push('')
        renderVariants()
      }

      renderVariants()
      trackers.answer = attachFieldTracker({
        headerEl: head,
        container: field,
        control: hidden,
        initialValue: initialAns,
        isRich: false,
        onRestore: (val) => {
          flushHistory()
          setAnswerItemsFn(val)
          sync(true)
        },
      })
      return diag
    }

    function buildAlternativeEditor(field, initialAlt, hasExistingAlt) {
      const head = field.querySelector('.editor-field-head')
      const hidden = add(field, 'textarea')
      hidden.hidden = true
      hidden.maxLength = 12000
      hidden.value = pendingVal('alternative', initialAlt)
      hidden.dataset.initial = initialAlt
      hidden.dataset.lang = 'alternative'
      controls.alternative = hidden

      const list = add(field, 'div', '', 'editor-options-list')
      const diag = add(field, 'small', '', 'editor-conflict-hint')
      diag.hidden = true
      const preview = add(field, 'div', '', 'editor-options-preview')
      preview.hidden = true

      let items = parseOptions(hidden.value)
      if (!items.length && hasExistingAlt) items.push('')

      const sync = (immediateHistory = false) => {
        hidden.value = items
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' · ')
        hidden.dispatchEvent(new Event('input'))
        updateChoiceDiagnosticsFn?.()
        if (immediateHistory) commitHistory()
        else scheduleHistory()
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
          inp.addEventListener('blur', () => flushHistory())
          inp.oninput = () => {
            items[idx] = inp.value
            sync(false)
          }
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
              e.preventDefault()
              if (idx === items.length - 1 && inp.value.trim()) {
                flushHistory()
                items.push('')
                renderOptions()
                const inputs = list.querySelectorAll('input')
                inputs[inputs.length - 1]?.focus()
              }
            }
          })
          const star = button(
            row,
            '★',
            () => {
              const ansInput = controls.answer
              if (!ansInput) return
              const nextPrimary = items[idx].trim()
              if (!nextPrimary) return
              flushHistory()
              const currentVariants = parseVariants(ansInput.value)
              const prevPrimary = currentVariants[0] || ''
              const nextVariants = [nextPrimary, ...currentVariants.slice(1)]
              ansInput.value = nextVariants.filter(Boolean).join(' / ')
              setAnswerItemsFn?.(ansInput.value)
              items[idx] = prevPrimary
              ansInput.dispatchEvent(new Event('input'))
              sync(true)
              renderOptions()
              if (typeof showToast === 'function') {
                showToast(`★ "${nextPrimary}" impostata come risposta corretta`, 'is-good')
              }
            },
            'editor-opt-btn editor-opt-star',
          )
          star.title = 'Scambia con la risposta corretta principale'
          star.setAttribute('aria-label', 'Imposta opzione ' + (idx + 1) + ' come risposta corretta')
          const rm = button(
            row,
            '✕',
            () => {
              flushHistory()
              if (items.length <= 1) {
                items[0] = ''
                renderOptions()
                sync(true)
                return
              }
              items.splice(idx, 1)
              renderOptions()
              sync(true)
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
            flushHistory()
            items.push('')
            renderOptions()
            const inputs = list.querySelectorAll('input')
            inputs[inputs.length - 1]?.focus()
          },
          'editor-add-opt-btn',
        )
      }

      setAltItemsFn = (val) => {
        items = parseOptions(val)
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
          flushHistory()
          setAltItemsFn(val)
          sync(true)
        },
      })
      return { diag, preview }
    }

    let ansDiagEl = null
    let altDiagEl = null
    let altPreviewEl = null

    updateChoiceDiagnosticsFn = () => {
      const variants = parseVariants(controls.answer?.value || '')
      const options = parseOptions(controls.alternative?.value || '')
      const lowerVars = variants.map((v) => v.toLowerCase())
      const lowerOpts = options.map((o) => o.toLowerCase())

      // Check duplicate variants
      if (ansDiagEl) {
        const dupVars = new Set()
        const seen = new Set()
        for (const v of lowerVars) {
          if (seen.has(v)) dupVars.add(v)
          seen.add(v)
        }
        if (dupVars.size) {
          ansDiagEl.textContent = '⚠ Variante duplicata: ' + [...dupVars].join(', ')
          ansDiagEl.hidden = false
        } else {
          ansDiagEl.hidden = true
          ansDiagEl.textContent = ''
        }
      }

      // Check distractor conflicts with answer variants and duplicate distractors
      if (altDiagEl) {
        const warnings = []
        const conflicts = options.filter((o) => lowerVars.includes(o.toLowerCase()))
        if (conflicts.length) {
          warnings.push('Uguale alla risposta corretta: ' + [...new Set(conflicts)].join(', '))
        }
        const dupOpts = new Set()
        const seenOpt = new Set()
        for (const o of lowerOpts) {
          if (seenOpt.has(o)) dupOpts.add(o)
          seenOpt.add(o)
        }
        if (dupOpts.size) {
          warnings.push('Distrattore duplicato: ' + [...dupOpts].join(', '))
        }
        if (warnings.length) {
          altDiagEl.textContent = '⚠ ' + warnings.join(' · ')
          altDiagEl.hidden = false
        } else {
          altDiagEl.hidden = true
          altDiagEl.textContent = ''
        }
      }

      // Live student options preview
      if (altPreviewEl) {
        altPreviewEl.replaceChildren()
        if (!variants.length && !options.length) {
          altPreviewEl.hidden = true
        } else {
          altPreviewEl.hidden = false
          add(altPreviewEl, 'span', 'Anteprima opzioni:', 'editor-options-preview-label')
          const chips = add(altPreviewEl, 'div', '', 'editor-options-preview-chips')
          const combined = [
            ...variants.map((text, idx) => ({ text, correct: true, isPrimary: idx === 0 })),
            ...options.map((text) => ({
              text,
              correct: false,
              conflict: lowerVars.includes(text.toLowerCase()),
            })),
          ].sort((a, b) => a.text.localeCompare(b.text))
          for (const item of combined) {
            const cls =
              'editor-preview-chip' +
              (item.correct ? ' is-correct' : item.conflict ? ' is-conflict' : ' is-distractor')
            const chip = add(chips, 'span', (item.correct ? '✓ ' : '') + item.text, cls)
            if (item.correct && !item.isPrimary) chip.title = 'Variante accettata'
            else if (item.conflict) chip.title = 'Conflitto: uguale alla risposta corretta'
          }
        }
      }
    }

    function makeTextField(container, k) {
      const field = add(container, 'div', '', 'editor-field')
      const head = add(field, 'div', '', 'editor-field-head')
      const lbl = add(head, 'label', fieldLabel(record, k))
      const initialVal = normalizeRecordValue(current[k], k)

      if (k === 'answer') {
        singleAnswerWrap = field
        ansDiagEl = buildAnswerEditor(field, initialVal)
        return field
      }

      if (k === 'target') {
        const input = add(field, 'input')
        input.type = 'text'
        input.maxLength = 200
        input.value = pendingVal(k, initialVal)
        input.dataset.initial = initialVal
        input.dataset.lang = k
        input.setAttribute('aria-label', fieldLabel(record, k))
        lbl.htmlFor = input.id = 'editor-field-' + k + '-' + record.id
        input.addEventListener('focus', () => {
          activePlain = true
          updateToolbarState()
        })
        input.addEventListener('blur', () => flushHistory())
        input.addEventListener('input', () => {
          clearInvalidState(input)
          scheduleHistory()
        })
        controls[k] = input
        tokenPickerHost = add(field, 'div', '', 'editor-token-picker')
        trackers[k] = attachFieldTracker({
          headerEl: head,
          container: field,
          control: input,
          initialValue: initialVal,
          isRich: false,
          onRestore: (val) => {
            flushHistory()
            input.value = val
            clearInvalidState(input)
            input.focus()
            input.dispatchEvent(new Event('input'))
            commitHistory()
          },
        })
        return field
      }

      if (k === 'alternative') {
        singleAltWrap = field
        const built = buildAlternativeEditor(field, initialVal, true)
        altDiagEl = built.diag
        altPreviewEl = built.preview
        return field
      }

      // Rich-text Word-like WYSIWYG field backed by a hidden textarea for full compatibility.
      const hidden = add(field, 'textarea')
      hidden.hidden = true
      hidden.maxLength = 12000
      hidden.value = pendingVal(k, initialVal)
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
        blankActionsEl = add(field, 'div', '', 'editor-blank-actions')
        blanksPreviewEl = add(field, 'div', '', 'editor-blanks-preview')
        blanksPreviewEl.hidden = true
      }

      // Wikipedia-style Markdown + Live Preview editor (default mode) synchronized with hidden & WYSIWYG.
      const wikiWrap = add(field, 'div', '', 'wiki-editor-wrap')
      const mdToolbar = add(wikiWrap, 'div', '', 'wiki-md-toolbar')
      mdToolbar.setAttribute('role', 'toolbar')
      mdToolbar.setAttribute('aria-label', 'Tag Markdown rapidi')
      const wikiSplit = add(wikiWrap, 'div', '', 'wiki-editor-split')
      const mdPane = add(wikiSplit, 'div', '', 'wiki-md-pane')
      const mdArea = add(mdPane, 'textarea', '', 'wiki-md-input')
      mdArea.rows = isLesson ? 10 : 5
      mdArea.maxLength = 12000
      mdArea.value = hidden.value
      mdArea.setAttribute('aria-label', fieldLabel(record, k) + ' (Markdown)')
      if (langKeys.includes(k)) mdArea.lang = k
      const previewPane = add(wikiSplit, 'div', '', 'wiki-md-preview-pane')
      add(previewPane, 'span', 'Anteprima live', 'wiki-md-preview-label')
      const livePreview = add(previewPane, 'div', '', 'wiki-md-preview')
      if (langKeys.includes(k)) livePreview.lang = k

      const refreshLivePreview = () => {
        livePreview.replaceChildren()
        if (typeof renderRichText === 'function') {
          renderRichText(livePreview, mdArea.value)
        } else {
          livePreview.textContent = mdArea.value
        }
      }
      refreshLivePreview()

      const applyMdValue = (nextVal) => {
        const clamped = String(nextVal || '').slice(0, 12000)
        if (mdArea.value !== clamped) mdArea.value = clamped
        hidden.value = clamped
        markdownToWysiwyg(wysiwyg, clamped, renderRichText)
        refreshLivePreview()
        clearInvalidState(wysiwyg)
        clearInvalidState(mdArea)
        if (k === 'prompt' && !isLesson) syncBlankDerivedFields()
      }
      mdSyncers[k] = (val) => {
        mdArea.value = val
        refreshLivePreview()
      }

      const wrapMdSelection = (before, after, placeholder) => {
        const start = mdArea.selectionStart ?? mdArea.value.length
        const end = mdArea.selectionEnd ?? start
        const selected = mdArea.value.slice(start, end) || placeholder
        const next = mdArea.value.slice(0, start) + before + selected + after + mdArea.value.slice(end)
        applyMdValue(next)
        mdArea.focus()
        const cursorStart = start + before.length
        mdArea.setSelectionRange?.(cursorStart, cursorStart + selected.length)
        hidden.dispatchEvent(new Event('input'))
        commitHistory()
      }

      const insertMdBlock = (snippet) => {
        const start = mdArea.selectionStart ?? mdArea.value.length
        const end = mdArea.selectionEnd ?? start
        const prefix = start > 0 && mdArea.value[start - 1] !== '\n' ? '\n' : ''
        const inserted = prefix + snippet
        const next = mdArea.value.slice(0, start) + inserted + mdArea.value.slice(end)
        applyMdValue(next)
        mdArea.focus()
        const pos = start + inserted.length
        mdArea.setSelectionRange?.(pos, pos)
        hidden.dispatchEvent(new Event('input'))
        commitHistory()
      }

      const mdButtons = [
        { label: 'B', title: 'Grassetto (**testo**)', cls: 'is-bold', run: () => wrapMdSelection('**', '**', 'testo') },
        { label: 'I', title: 'Corsivo (*testo*)', cls: 'is-italic', run: () => wrapMdSelection('*', '*', 'testo') },
        { label: 'Codice', title: 'Codice inline (`esempio`)', run: () => wrapMdSelection('`', '`', 'esempio') },
        { label: 'H2', title: 'Titolo di sezione (##)', run: () => insertMdBlock('## Sottotitolo\n') },
        {
          label: 'Tabella',
          title: 'Inserisci tabella Markdown',
          run: () => insertMdBlock('| Forma | Esempio | Nota |\n| --- | --- | --- |\n| ... | ... | ... |\n'),
        },
        { label: 'Callout', title: 'Inserisci riquadro consiglio [!TIP]', run: () => insertMdBlock('[!TIP] Consiglio pratico…\n') },
        { label: 'Lista', title: 'Inserisci elenco puntato', run: () => insertMdBlock('- Punto 1\n- Punto 2\n') },
        { label: 'Esempio', title: 'Inserisci esempio quotato (>)', run: () => insertMdBlock('> Esempio nella lingua studiata.\n') },
        {
          label: '+ Fonte',
          title: 'Inserisci sezione fonti verificabili',
          run: () => insertMdBlock('## Fonti\n- [Titolo fonte](https://example.org) — sezione / nota\n'),
        },
      ]
      for (const spec of mdButtons) {
        const b = keepSelection(button(mdToolbar, spec.label, spec.run, 'wiki-md-btn' + (spec.cls ? ' ' + spec.cls : '')))
        b.title = spec.title
      }

      mdArea.addEventListener('focus', () => {
        activePlain = true
        updateToolbarState()
      })
      mdArea.addEventListener('blur', () => flushHistory())
      mdArea.addEventListener('input', () => {
        clearInvalidState(mdArea)
        clearInvalidState(wysiwyg)
        hidden.value = mdArea.value
        markdownToWysiwyg(wysiwyg, mdArea.value, renderRichText)
        refreshLivePreview()
        if (k === 'prompt' && !isLesson) syncBlankDerivedFields()
        hidden.dispatchEvent(new Event('input'))
        scheduleHistory()
      })

      // Compact mode switch in field header (default: Markdown + live preview).
      const modeToggle = add(head, 'div', '', 'wiki-mode-toggle')
      let editorMode = 'md'
      const mdModeBtn = button(modeToggle, 'Markdown + Anteprima', () => setMode('md'), 'wiki-mode-btn is-active')
      const visModeBtn = button(modeToggle, 'Visuale', () => setMode('visual'), 'wiki-mode-btn')
      const setMode = (mode) => {
        editorMode = mode
        const isMd = mode === 'md'
        if (isMd) {
          mdArea.value = hidden.value
          refreshLivePreview()
        } else {
          markdownToWysiwyg(wysiwyg, hidden.value, renderRichText)
        }
        wikiWrap.hidden = !isMd
        wysiwyg.hidden = isMd
        mdModeBtn.classList.toggle('is-active', isMd)
        visModeBtn.classList.toggle('is-active', !isMd)
        mdModeBtn.setAttribute('aria-pressed', String(isMd))
        visModeBtn.setAttribute('aria-pressed', String(!isMd))
      }
      setMode('md')

      if (!activeEditor) activeEditor = wysiwyg
      wysiwyg.addEventListener('focus', () => {
        activeEditor = wysiwyg
        activePlain = false
        updateToolbarState()
      })
      wysiwyg.addEventListener('keyup', updateToolbarState)
      wysiwyg.addEventListener('mouseup', updateToolbarState)
      wysiwyg.addEventListener('blur', () => flushHistory())
      wysiwyg.addEventListener('input', () => {
        clearInvalidState(wysiwyg)
        const nextMd = wysiwygToMarkdown(wysiwyg)
        if (nextMd.length > 12000) {
          notifyWarning('Limite di 12.000 caratteri raggiunto.')
          return
        }
        hidden.value = nextMd
        if (editorMode === 'md' || mdArea.value !== nextMd) {
          mdArea.value = nextMd
          refreshLivePreview()
        }
        if (k === 'prompt' && !isLesson) syncBlankDerivedFields()
        hidden.dispatchEvent(new Event('input'))
        scheduleHistory()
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
          mdArea.value = val
          refreshLivePreview()
          clearInvalidState(wysiwyg)
          clearInvalidState(mdArea)
          hidden.value = val
          if (k === 'prompt' && !isLesson) {
            previousBlankPrompt = val
            removedBlanks = []
            blanksState = countBlanks(val) >= 2
              ? syncBlanksToCount(Array.isArray(current.blanks) ? current.blanks : parseBlanksJson(current.blanks),
                countBlanks(val), current.answer, current.alternative)
              : [{ accept: parseVariants(current.answer), options: parseOptions(current.alternative) }]
            syncBlankDerivedFields()
          }
          hidden.dispatchEvent(new Event('input'))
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
          const built = buildAlternativeEditor(altField, '', false)
          altDiagEl = built.diag
          altPreviewEl = built.preview
          controls.alternative.addEventListener('input', notifyDraft)
          updateChoiceDiagnosticsFn?.()
          commitHistory()
        },
        'editor-add-opt-btn',
      )
    }

    syncBlankDerivedFields()
    updateChoiceDiagnosticsFn?.()
    root.onkeydown = handleHistoryShortcut
    if (useInlineTitle) controls[inlineTitleKey].onkeydown = handleHistoryShortcut
    // Preserve translations outside the active editorial language.
    for (const k of otherKeys) {
      const input = add(root, 'input')
      input.type = 'hidden'
      input.value = pendingVal(k, normalizeRecordValue(current[k], k))
      controls[k] = input
    }
    commitHistory()

    const submitPanel = add(root, 'section', '', 'editor-submit-panel')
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

    updateToolbarState()

    for (const input of [...Object.values(controls), reason]) {
      input.addEventListener('input', notifyDraft)
    }
    emitLiveChange()


    function applyVersionValuesToForm(targetValues, sourceLabel, versionIndex) {
      flushHistory()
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
            mdSyncers[k]?.(nextVal)
          } else {
            clearInvalidState(controls[k])
          }
          if (k === 'answer' && setAnswerItemsFn) setAnswerItemsFn(nextVal)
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
        previousBlankPrompt = nextPrompt
        removedBlanks = []
        syncBlankDerivedFields()
      }
      updateChoiceDiagnosticsFn?.()
      commitHistory()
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
          const targetEl =
            k === 'answer' && singleAnswerWrap
              ? singleAnswerWrap.querySelector('.editor-variants-list') || ctrl
              : editors[k] || ctrl
          invalidEls.push(targetEl)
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
      reason.value = ''
      loadedFromVersion = null
      loadedBanner.hidden = true
      warning.hidden = true
      warning.textContent = ''

      if (typeof onSaveVersion === 'function') {
        onSaveVersion(savedEntry)
      } else {
        if (typeof showToast === 'function') {
          showToast('✓ Modifica salvata (v' + savedEntry.sequence + ')', 'is-good')
        }
        draw()
      }
    }

    submitRevision = save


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
        const diffBox = add(diffItem, 'div', '', 'verbatim')
        const bdi = add(diffBox, 'bdi')
        bdi.dir = 'auto'
        if (row) {
          const parts = diffWords(displayVal(f, prev[f]), displayVal(f, row.values[f]))
          for (const part of parts) {
            if (part.type === 'del') add(bdi, 'del', part.text)
            else if (part.type === 'ins') add(bdi, 'ins', part.text)
            else add(bdi, 'span', part.text)
          }
        } else {
          add(bdi, 'ins', displayVal(f, record[f]))
        }
      }

      const cardActions = add(card, 'div', '', 'version-card-actions')
      if (i !== base) {
        button(
          cardActions,
          '↺ Riparti da questa versione',
          () =>
            applyVersionValuesToForm(
              row ? { ...record, ...row.values } : record,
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
  return { discard: () => draft.write([]), save: () => submitRevision() }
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
