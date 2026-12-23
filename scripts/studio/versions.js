import {imageUrl} from './review-ui.js'
import { journal, downloadJSON } from './contributions.js'

const labels = {
  prompt: 'Consegna o titolo',
  answer: 'Risposta corretta',
  alternative: 'Opzioni / distrattori',
  target: 'Parola errata',
  it: '🇮🇹 Italiano · Italian',
  es: '🇪🇸 Español · Spanish',
  en: '🇬🇧 English',
  example: 'Esempio',
}
const langKeys = ['it', 'en', 'es']
const langFlags = { it: '🇮🇹', en: '🇬🇧', es: '🇪🇸' }
function fields(record) {
  return Object.keys(labels).filter((k) => typeof record[k] === 'string' && record[k].trim())
}
/** @param {number|null} restored */
export function revise(log, record, base, patch, reason, restored = null) {
  const previous = log.at(-1)
  if ((previous?.sequence || 0) !== base || !reason.trim() || reason.length > 300) throw Error()
  const keys = fields(record)
  const before = previous?.values || record
  const values = Object.fromEntries(keys.map((k) => [k, patch[k] ?? before[k]]))
  if (
    Object.keys(patch).some((k) => !keys.includes(k)) ||
    keys.some((k) => typeof values[k] !== 'string' || !values[k].trim() || values[k].length > 12000)
  )
    throw Error()
  for(const text of Object.values(values)){
    for(const match of text.matchAll(/!\[([^\]]*)\]\(([^)]*)\)/g))
      if(!match[1].trim()||!imageUrl(match[2]))throw Error()
  }
  const changes = keys.filter((k) => before[k] !== values[k])
  if (!changes.length) throw Error()
  return [
    ...log,
    {
      sequence: base + 1,
      record: record.id,
      revision: record.revision,
      at: new Date().toISOString(),
      values,
      changes,
      reason,
      restored,
    },
  ]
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
    if (
      restored !== null &&
      fields(record).some((k) => values[k] !== (rows[restored - 1]?.values || record)[k])
    )
      throw Error()
    rows = revise(rows, record, sequence - 1, values, reason, restored)
    rows.at(-1).at = at
  }
  const pending = doc.working[0]
  if (
    doc.working.length &&
    (!pending ||
      pending.base !== rows.length ||
      typeof pending.reason !== 'string' ||
      pending.reason.length > 300 ||
      fields(record).some((k) => typeof pending.values[k] !== 'string' || pending.values[k].length > 12000))
  )
    throw Error()
  return {
    rows,
    working: pending
      ? [
          {
            base: pending.base,
            reason: pending.reason,
            values: Object.fromEntries(fields(record).map((k) => [k, pending.values[k]])),
          },
        ]
      : [],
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

export function versionPanel({ parent, add, button, record, renderRichText, ui = 'it', onSaveVersion, titleSlot = null }) {
  const panel = add(parent, 'details', '', 'versions')
  add(panel, 'summary', 'Editor e versioni private')
  const root = add(panel, 'div')
  const key = 'polyglotta.drafts.v1.' + record.id + '@' + record.revision
  const warning = add(panel, 'p')
  warning.role = 'status'
  const warn = () =>
    (warning.textContent =
      'Salvataggio non riuscito o altra scheda attiva. Esporta la cronologia prima di ricaricare.')
  const store = journal(key, warn)
  const draft = journal(key + '.working', warn)
  const keys = fields(record)
  function draw() {
    root.replaceChildren()
    const log = store.read()
    const base = log.length
    const current = log.at(-1)?.values || record
    const pending = draft.read()[0]
    if (pending && pending.base !== base)
      add(
        root,
        'p',
        'Testo non registrato basato su v' +
          pending.base +
          '. Confrontalo con la cronologia prima di salvare.',
      )
    const controls = {}
    const editors = {}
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
        const text = range.toString()
        el.textContent = text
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

    const boldBtn = keepSelection(button(tools, 'B', () => {
      if (!activeEditor || activePlain) return
      activeEditor.focus()
      document.execCommand('bold')
      syncActiveEditor()
      updateToolbarState()
    }))
    boldBtn.title = 'Grassetto · Ctrl+B'
    boldBtn.setAttribute('aria-label', 'Grassetto · Ctrl+B')

    const italicBtn = keepSelection(button(tools, 'I', () => {
      if (!activeEditor || activePlain) return
      activeEditor.focus()
      document.execCommand('italic')
      syncActiveEditor()
      updateToolbarState()
    }))
    italicBtn.title = 'Corsivo · Ctrl+I'
    italicBtn.setAttribute('aria-label', 'Corsivo · Ctrl+I')

    const codeBtn = keepSelection(button(tools, '</>', () => wrapTag('code')))
    codeBtn.title = 'Codice'
    codeBtn.setAttribute('aria-label', 'Codice')

    const headingBtn = keepSelection(button(tools, 'H', () => toggleBlockTag('h3', 'review-col-title')))
    headingBtn.title = 'Titolo'
    headingBtn.setAttribute('aria-label', 'Titolo')

    const listBtn = keepSelection(button(tools, '•', () => {
      if (!activeEditor || activePlain) return
      activeEditor.focus()
      document.execCommand('insertUnorderedList')
      syncActiveEditor()
      updateToolbarState()
    }))
    listBtn.title = 'Elenco'
    listBtn.setAttribute('aria-label', 'Elenco')

    const exampleBtn = keepSelection(button(tools, '❝ Esempio', () => toggleBlockTag('blockquote', 'review-quote')))
    exampleBtn.title = 'Inserisci o rimuovi un blocco esempio'
    exampleBtn.setAttribute('aria-label', 'Blocco esempio')

    const imageBtn = keepSelection(button(tools, 'Immagine', () => {
      if (!activeEditor || activePlain) return
      const selText = window.getSelection()?.toString() || ''
      const alt = prompt('Descrizione accessibile', selText)?.trim()
      if (!alt) return
      const url = prompt('Indirizzo pubblico HTTPS dell’immagine')?.trim()
      if (!url) return
      if (!imageUrl(url) || /[\[\]\n]/.test(alt)) {
        warning.textContent = 'Verifica la descrizione e usa un indirizzo HTTPS senza spazi o parentesi.'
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
    }))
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

    const grid = add(root, 'div', '', 'editor-grid')
    const otherKeys = keys.filter((k) => langKeys.includes(k) && k !== ui)
    const useInlineTitle = Boolean(titleSlot && keys.includes('prompt'))
    const primaryKeys = keys.filter((k) => !otherKeys.includes(k) && !(useInlineTitle && k === 'prompt'))
    const notifyDraft = () => draft.write([{ base, reason: reason.value, values: read() }])

    function attachFieldTracker({ headerEl, container, control, initialValue, isRich = false, onRestore }) {
      const pill = button(headerEl, '', () => {
        const nextOpen = lookback.hidden
        lookback.hidden = !nextOpen
        pill.setAttribute('aria-expanded', String(nextOpen))
      }, 'field-changed-pill')
      pill.hidden = true
      pill.setAttribute('aria-expanded', 'false')
      pill.title = 'Vedi il valore originale prima della modifica corrente'
      add(pill, 'span', '', 'field-changed-dot')
      add(pill, 'span', 'Modificato · Vedi originale')

      const lookback = add(container, 'div', '', 'field-lookback')
      lookback.hidden = true
      const lbHead = add(lookback, 'div', '', 'field-lookback-head')
      add(lbHead, 'span', 'Originale (prima della modifica)', 'field-lookback-label')
      button(lbHead, '↺ Ripristina originale', () => {
        onRestore(initialValue)
        lookback.hidden = true
        pill.setAttribute('aria-expanded', 'false')
      }, 'field-restore-btn')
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
    }

    if (useInlineTitle) {
      titleSlot.replaceChildren()
      const tHead = add(titleSlot, 'div', '', 'editor-field-head editor-inline-title-head')
      const tLabel = add(tHead, 'label', labels.prompt, 'editor-inline-title-label')
      const tInput = add(titleSlot, 'input', '', 'editor-inline-title')
      tInput.type = 'text'
      tInput.maxLength = 12000
      tInput.value = pending?.values?.prompt ?? current.prompt
      tInput.dataset.initial = current.prompt
      tInput.dataset.lang = 'prompt'
      tInput.setAttribute('aria-label', labels.prompt)
      tLabel.htmlFor = tInput.id = 'editor-inline-title-' + record.id
      tInput.addEventListener('focus', () => { activePlain = true; updateToolbarState() })
      controls.prompt = tInput
      attachFieldTracker({
        headerEl: tHead,
        container: titleSlot,
        control: tInput,
        initialValue: current.prompt,
        isRich: false,
        onRestore: (val) => {
          tInput.value = val
          tInput.focus()
          tInput.dispatchEvent(new Event('input'))
        },
      })
    }

    function makeTextField(container, k) {
      const field = add(container, 'div', '', 'editor-field')
      const head = add(field, 'div', '', 'editor-field-head')
      const label = add(head, 'label', labels[k])
      if (k === 'answer') {
        const row = add(field, 'div', '', 'editor-answer-row')
        const input = add(row, 'input')
        input.type = 'text'
        input.maxLength = 12000
        input.value = pending?.values?.[k] ?? current[k]
        input.dataset.initial = current[k]
        input.dataset.lang = k
        input.setAttribute('aria-label', labels[k])
        input.addEventListener('focus', () => { activePlain = true; updateToolbarState() })
        const addVar = button(row, '+ Aggiungi variante', () => {
          const val = input.value.trimEnd()
          input.value = val ? (val.endsWith('/') ? val + ' ' : val + ' / ') : ''
          input.focus()
          input.dispatchEvent(new Event('input'))
        }, 'editor-mini-btn')
        addVar.title = 'Aggiungi una risposta alternativa valida separata da " / "'
        controls[k] = input
        attachFieldTracker({
          headerEl: head,
          container: field,
          control: input,
          initialValue: current[k],
          isRich: false,
          onRestore: (val) => {
            input.value = val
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
        input.value = pending?.values?.[k] ?? current[k]
        input.dataset.initial = current[k]
        input.dataset.lang = k
        input.setAttribute('aria-label', labels[k])
        input.addEventListener('focus', () => { activePlain = true; updateToolbarState() })
        controls[k] = input
        attachFieldTracker({
          headerEl: head,
          container: field,
          control: input,
          initialValue: current[k],
          isRich: false,
          onRestore: (val) => {
            input.value = val
            input.focus()
            input.dispatchEvent(new Event('input'))
          },
        })
        return field
      }
      if (k === 'alternative') {
        const hidden = add(field, 'textarea')
        hidden.hidden = true
        hidden.maxLength = 12000
        hidden.value = pending?.values?.[k] ?? current[k]
        hidden.dataset.initial = current[k]
        hidden.dataset.lang = k
        controls[k] = hidden
        const list = add(field, 'div', '', 'editor-options-list')
        let items = (hidden.value || '').split(' · ').map((s) => s.trim()).filter(Boolean)
        if (!items.length) items.push('')
        const sync = () => {
          hidden.value = items.map((s) => s.trim()).filter(Boolean).join(' · ')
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
            inp.addEventListener('focus', () => { activePlain = true; updateToolbarState() })
            inp.oninput = () => {
              items[idx] = inp.value
              sync()
            }
            const star = button(row, '★', () => {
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
            }, 'editor-opt-btn editor-opt-star')
            star.title = 'Imposta come risposta corretta'
            star.setAttribute('aria-label', 'Imposta opzione ' + (idx + 1) + ' come risposta corretta')
            const rm = button(row, '✕', () => {
              if (items.length <= 1) { items[0] = ''; renderOptions(); sync(); return }
              items.splice(idx, 1)
              renderOptions()
              sync()
            }, 'editor-opt-btn editor-opt-remove')
            rm.title = 'Rimuovi opzione'
            rm.setAttribute('aria-label', 'Rimuovi opzione ' + (idx + 1))
            rm.disabled = items.length <= 1
          })
          button(list, '+ Aggiungi opzione', () => {
            items.push('')
            renderOptions()
            const inputs = list.querySelectorAll('input')
            inputs[inputs.length - 1]?.focus()
          }, 'editor-add-opt-btn')
        }
        renderOptions()
        attachFieldTracker({
          headerEl: head,
          container: field,
          control: hidden,
          initialValue: current[k],
          isRich: false,
          onRestore: (val) => {
            items = (val || '').split(' · ').map((s) => s.trim()).filter(Boolean)
            if (!items.length) items.push('')
            renderOptions()
            sync()
          },
        })
        return field
      }

      // Rich-text Word-like WYSIWYG field backed by a hidden textarea for full compatibility.
      const hidden = add(field, 'textarea')
      hidden.hidden = true
      hidden.maxLength = 12000
      hidden.value = pending?.values?.[k] ?? current[k]
      hidden.dataset.initial = current[k]
      hidden.dataset.lang = k
      controls[k] = hidden

      const wysiwyg = add(field, 'div', '', 'wysiwyg-editor review-lang-col')
      wysiwyg.contentEditable = 'true'
      wysiwyg.setAttribute('role', 'textbox')
      wysiwyg.setAttribute('aria-multiline', 'true')
      wysiwyg.setAttribute('aria-label', labels[k])
      wysiwyg.dataset.lang = k
      if (langKeys.includes(k)) wysiwyg.lang = k
      wysiwyg._hiddenControl = hidden
      markdownToWysiwyg(wysiwyg, hidden.value, renderRichText)
      editors[k] = wysiwyg

      if (!activeEditor) activeEditor = wysiwyg
      wysiwyg.addEventListener('focus', () => {
        activeEditor = wysiwyg
        activePlain = false
        updateToolbarState()
      })
      wysiwyg.addEventListener('keyup', updateToolbarState)
      wysiwyg.addEventListener('mouseup', updateToolbarState)
      wysiwyg.addEventListener('input', () => {
        const nextMd = wysiwygToMarkdown(wysiwyg)
        if (nextMd.length > 12000) {
          warning.textContent = 'Limite di 12.000 caratteri raggiunto.'
          return
        }
        hidden.value = nextMd
        hidden.dispatchEvent(new Event('input'))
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
      attachFieldTracker({
        headerEl: head,
        container: field,
        control: hidden,
        initialValue: current[k],
        isRich: true,
        onRestore: (val) => {
          markdownToWysiwyg(wysiwyg, val, renderRichText)
          hidden.value = val
          hidden.dispatchEvent(new Event('input'))
        },
      })
      return field
    }

    for (const k of primaryKeys) makeTextField(grid, k)
    let otherDetails = null
    if (otherKeys.length) {
      otherDetails = add(root, 'details', '', 'editor-other-langs')
      const flagsLabel = otherKeys.map((k) => langFlags[k]).join(' · ')
      add(otherDetails, 'summary', 'Altre lingue (' + flagsLabel + ')')
      const otherGrid = add(otherDetails, 'div', '', 'editor-other-grid')
      for (const k of otherKeys) makeTextField(otherGrid, k)
    }
    const reasonWrap = add(root, 'label', '', 'editor-reason-label')
    const reasonTitle = add(reasonWrap, 'span', 'Motivo della modifica ')
    add(reasonTitle, 'span', '*', 'editor-required-mark').setAttribute('aria-hidden', 'true')
    const reason = add(reasonWrap, 'input')
    reason.maxLength = 300
    reason.required = true
    reason.setAttribute('aria-required', 'true')
    reason.placeholder = 'es. Chiarezza della regola, correzione refuso, nuovo distrattore…'
    reason.value = pending?.reason || ''
    reason.dataset.initial = reason.value
    reason.addEventListener('focus', () => { activePlain = true; updateToolbarState() })
    reason.addEventListener('input', () => reason.classList.remove('is-invalid'))
    updateToolbarState()

    const imageHint = add(root, 'small', 'Scrivi direttamente nella scheda come su Word (B, I, </>, H, •, Esempio, Immagine). Le risposte restano in testo semplice per la correzione automatica.')
    imageHint.className = 'editor-image-hint'
    const read = () => Object.fromEntries(keys.map((k) => [k, controls[k].value]))
    for (const input of [...Object.values(controls), reason])
      input.addEventListener('input', notifyDraft)
    const bar = add(root, 'div', '', 'actions')
    function save(values, note, restored) {
      if (!String(note || '').trim()) {
        reason.classList.add('is-invalid')
        reason.focus()
        warning.textContent = 'Inserisci il motivo della modifica prima di salvare.'
        return
      }
      let next
      try {
        next = revise(log, record, base, values, note, restored)
      } catch {
        warning.textContent = 'Modifica almeno un campo e compila tutti i testi e il motivo.'
        return
      }
      if (!store.write(next)) return
      if (!draft.write([])) return
      warning.textContent = 'Registrata v' + next.length
      if (typeof onSaveVersion === 'function') {
        try { onSaveVersion(next.at(-1)) } catch {}
      }
      draw()
    }
    button(bar, '✓ Salva revisione', () => save(read(), reason.value, null), 'primary')
    if (!base) return
    const history = add(root, 'details')
    add(history, 'summary', 'Cronologia · ' + base + ' versioni salvate')
    for (let i = base; i >= 0; i--) {
      const row = log[i - 1]
      const prev = log[i - 2]?.values || record
      const group = add(history, 'details')
      group.open=i===base
      add(group, 'summary', i ? 'v' + i + ' · ' + row.reason + ' · ' + row.at : 'v0 · Originale')
      if(row)button(group,'↓ Scarica proposta per la redazione',()=>downloadJSON('poliglotta-'+record.id+'-v'+i,{
        format:'poliglotta-content-change-1',record:record.id,revision:record.revision,
        sequence:row.sequence,values:row.values,reason:row.reason,changes:row.changes,
      }))
      for (const field of row?.changes || keys) {
        add(group, 'strong', labels[field])
        if (row) add(group, 'del', prev[field], 'verbatim')
        add(group, 'ins', row ? row.values[field] : record[field], 'verbatim')
      }
      if (i !== base)
        button(group, 'Ripristina v' + i, () => {
          if (!confirm('Sostituire anche il testo non registrato e creare una nuova versione da v' + i + '?'))
            return
          save(Object.fromEntries(keys.map((k) => [k, (row?.values || record)[k]])), 'Ripristino di v' + i, i)
        })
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
  view('Archivio delle bozze')
  let items
  try {
    items = archive(localStorage, byId)
  } catch {
    add(main, 'p', 'Archivio locale non leggibile. Conserva i dati del browser e controlla le singole bozze.')
    return
  }
  add(
    main,
    'p',
    items.length +
      ' cronologie locali. Per una revisione superata puoi recuperare i testi salvati e confrontarli manualmente con il corso attuale.',
  )
  if (!items.length) return
  button(main, 'Esporta tutte le bozze', () =>
    downloadJSON('drafts', { format: 'polyglotta-archive-1', items }),
  )
  for (const doc of items) {
    const { id, revision } = doc.record
    const current = byId.get(id)
    const section = add(main, 'section')
    add(
      section,
      'small',
      id + ' · ' + revision + ' · ' + (current?.revision === revision ? 'corrente' : 'superata'),
    )
    add(
      section,
      'h2',
      doc.versions.length + ' versioni' + (doc.working.length ? ' · testo in lavorazione' : ''),
    )
    const latest = doc.working[0] || doc.versions.at(-1)
    const details = add(section, 'details')
    add(details, 'summary', 'Ultimo testo salvato')
    for (const [key, value] of Object.entries(latest.values)) {
      add(details, 'small', labels[key])
      add(details, 'p', value, 'verbatim')
    }
    const nav = add(section, 'div', '', 'actions')
    button(nav, '↓ Scarica backup completo (.json)', () => downloadJSON('versions-' + id, doc))
    if (current) button(nav, 'Apri voce corrente', () => review(id))
  }
}
