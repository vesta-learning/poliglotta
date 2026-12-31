// Safe DOM-based rich content renderer + optional Web Speech pronunciation button.
// Uses only createElement and createTextNode (never raw HTML string injection).

export const SPEECH_LOCALE = {
  en: 'en-GB',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
  pt: 'pt-PT',
  ru: 'ru-RU',
  ja: 'ja-JP',
  zh: 'zh-CN',
}

const CALLOUT_LABELS = {
  tip: {
    it: 'Consiglio', en: 'Tip', de: 'Tipp', es: 'Consejo', fr: 'Conseil',
    pt: 'Dica', nl: 'Tip', pl: 'Wskazówka', ru: 'Совет', tr: 'İpucu',
    ar: 'نصيحة', hi: 'सुझाव', ja: 'ヒント', ko: '팁', zh: '提示',
  },
  note: {
    it: 'Nota', en: 'Note', de: 'Hinweis', es: 'Nota', fr: 'Note',
    pt: 'Nota', nl: 'Opmerking', pl: 'Uwaga', ru: 'Примечание', tr: 'Not',
    ar: 'ملاحظة', hi: 'नोट', ja: 'メモ', ko: '참고', zh: '注意',
  },
  warning: {
    it: 'Attenzione', en: 'Warning', de: 'Achtung', es: 'Atención', fr: 'Attention',
    pt: 'Atenção', nl: 'Let op', pl: 'Uwaga!', ru: 'Внимание', tr: 'Dikkat',
    ar: 'تنبيه', hi: 'सावधानी', ja: '注意', ko: '주의', zh: '警告',
  },
  compare: {
    it: 'Confronto', en: 'Comparison', de: 'Vergleich', es: 'Comparación', fr: 'Comparaison',
    pt: 'Comparação', nl: 'Vergelijking', pl: 'Porównanie', ru: 'Сравнение', tr: 'Karşılaştırma',
    ar: 'مقارنة', hi: 'तुलना', ja: '比較', ko: '비교', zh: '对比',
  },
}

export function isSafeMediaUrl(url) {
  if (typeof url !== 'string') return false
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('https://')) return true
  if (trimmed.startsWith('./') || trimmed.startsWith('../')) return true
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true
  return false
}

export function renderInline(parent, text) {
  const input = String(text ?? '')
  const pattern = /(\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g
  let last = 0
  let match
  while ((match = pattern.exec(input)) !== null) {
    if (match.index > last) {
      parent.append(document.createTextNode(input.slice(last, match.index)))
    }
    const token = match[0]
    let el
    if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(token)
      if (linkMatch && isSafeMediaUrl(linkMatch[2])) {
        el = document.createElement('a')
        el.className = 'pg-inline-link'
        el.href = linkMatch[2].trim()
        el.textContent = linkMatch[1]
        if (el.href.startsWith('https://')) {
          el.target = '_blank'
          el.rel = 'noopener noreferrer'
        }
      } else {
        el = document.createTextNode(token)
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      el = document.createElement('strong')
      el.textContent = token.slice(2, -2)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      el = document.createElement('em')
      el.textContent = token.slice(1, -1)
    } else {
      el = document.createElement('code')
      el.dir = 'ltr'
      el.style.unicodeBidi = 'isolate'
      el.textContent = token.slice(1, -1)
    }
    parent.append(el)
    last = pattern.lastIndex
  }
  if (last < input.length) {
    parent.append(document.createTextNode(input.slice(last)))
  }
}

export function canSpeak() {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof SpeechSynthesisUtterance === 'function'
  )
}

function pickVoice(targetLocale) {
  try {
    const voices = window.speechSynthesis.getVoices()
    if (!voices.length) return null
    const lower = targetLocale.toLowerCase()
    const prefix = lower.split('-')[0]
    return (
      voices.find((v) => v.lang && v.lang.toLowerCase() === lower) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix)) ||
      null
    )
  } catch {
    return null
  }
}

const AUDIO_RATE_KEY = 'polyglotta.audioRate.v1'
let audioRate = 1
let audioRateLoaded = false
const rateListeners = new Set()

function loadAudioRate() {
  if (audioRateLoaded) return audioRate
  audioRateLoaded = true
  try {
    const saved = Number(globalThis.localStorage?.getItem(AUDIO_RATE_KEY))
    if (saved === 0.75 || saved === 1) audioRate = saved
  } catch {}
  return audioRate
}

export function getAudioRate() {
  return loadAudioRate()
}

export function setAudioRate(rate) {
  const next = Number(rate) === 0.75 ? 0.75 : 1
  audioRate = next
  audioRateLoaded = true
  try {
    globalThis.localStorage?.setItem(AUDIO_RATE_KEY, String(next))
  } catch {}
  for (const listener of rateListeners) {
    try {
      listener(next)
    } catch {}
  }
  return next
}

let clips = new Map()
let stopSpeech
export function setPronunciations(index) {
  clips = new Map(Object.entries(index || {}))
}

export function speakText(text, lang, onEnd) {
  stopSpeech?.()
  const locale = SPEECH_LOCALE[lang] || lang
  const voice = canSpeak() && pickVoice(locale)
  const src = clips.get(text)
  const rate = getAudioRate()
  let audio, timer, finished = false
  function finish(ok) {
    if (finished) return
    finished = true
    clearTimeout(timer)
    stopSpeech = null
    onEnd?.(ok)
  }
  stopSpeech = () => {
    finish(true)
    audio?.pause?.()
    if (canSpeak()) window.speechSynthesis.cancel()
  }
  function speakWithBrowser() {
    if (finished || !canSpeak() || !voice) return finish(false)
    try {
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = locale
      utter.voice = voice
      utter.rate = rate === 1 ? 0.96 : rate
      utter.onend = () => finish(true)
      utter.onerror = () => finish(false)
      utter.onstart = () => clearTimeout(timer)
      timer = setTimeout(() => {
        window.speechSynthesis.cancel()
        finish(false)
      }, 2500)
      window.speechSynthesis.speak(utter)
    } catch {
      finish(false)
    }
  }
  // Always prefer pre-generated local MP3/WAV clips first (reliable across Linux/Firefox/Chromium).
  if (src) {
    try {
      audio = new Audio(src)
      try {
        audio.playbackRate = rate
      } catch {}
      audio.onended = () => finish(true)
      audio.onerror = () => {
        audio = null
        speakWithBrowser()
      }
      const playPromise = audio.play()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          audio = null
          speakWithBrowser()
        })
      }
      return
    } catch {
      audio = null
      return speakWithBrowser()
    }
  }
  speakWithBrowser()
}

function makeSpeakerSvg() {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const poly = document.createElementNS(ns, 'polygon')
  poly.setAttribute('points', '11 5 6 9 2 9 2 15 6 15 11 19 11 5')
  const p1 = document.createElementNS(ns, 'path')
  p1.setAttribute('d', 'M15.54 8.46a5 5 0 0 1 0 7.07')
  const p2 = document.createElementNS(ns, 'path')
  p2.setAttribute('d', 'M19.07 4.93a10 10 0 0 1 0 14.14')
  svg.append(poly, p1, p2)
  return svg
}

export function createAudioRateToggle(uiLang = 'it') {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'audio-rate-btn'
  const sync = (rate) => {
    const slow = rate === 0.75
    btn.textContent = slow ? '0.75×' : '1×'
    btn.classList.toggle('is-slow', slow)
    btn.setAttribute('aria-pressed', String(slow))
    const label = slow
      ? (uiLang === 'it'
          ? 'Velocità audio lenta (0.75×). Torna a 1×.'
          : 'Slow audio speed (0.75×). Switch back to 1×.')
      : (uiLang === 'it'
          ? 'Velocità audio normale (1×). Rallenta a 0.75×.'
          : 'Normal audio speed (1×). Slow down to 0.75×.')
    btn.title = label
    btn.setAttribute('aria-label', label)
  }
  sync(getAudioRate())
  rateListeners.add(sync)
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    setAudioRate(getAudioRate() === 0.75 ? 1 : 0.75)
  })
  return btn
}

export function createAudioButton(text, lang, uiLang = 'it') {
  const clean = String(text ?? '').trim()
  if (!clean) return null
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'audio-btn'
  const label = uiLang === 'it' ? 'Ascolta pronuncia' : 'Listen'
  btn.title = label
  btn.setAttribute('aria-label', label)
  btn.append(makeSpeakerSvg())
  btn.onclick = (e) => {
    e.stopPropagation()
    if (btn.nextElementSibling?.matches('[role=status]')) btn.nextElementSibling.remove()
    speakText(clean, lang, ok => {
      btn.classList.remove('is-speaking')
      if (ok) return
      const msg = document.createElement('span')
      msg.setAttribute('role','status')
      msg.textContent = uiLang === 'it' ? 'Audio non disponibile. Riprova o attiva una voce di sistema.' : 'Audio unavailable. Retry or enable a system voice.'
      btn.after(msg)
      setTimeout(() => msg.remove(), 6000)
    })
    btn.classList.toggle('is-speaking', Boolean(stopSpeech))
  }
  return btn
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function isTableSeparator(line) {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim())
}

function appendCallout(container, type, bodyLines, uiLang) {
  const safeType = Object.hasOwn(CALLOUT_LABELS, type) ? type : 'note'
  const aside = document.createElement('aside')
  aside.className = 'rich-callout rich-callout-' + safeType
  const title = document.createElement('strong')
  title.className = 'rich-callout-title'
  title.textContent = CALLOUT_LABELS[safeType][uiLang === 'it' ? 'it' : 'en']
  aside.append(title)
  for (const line of bodyLines) {
    if (!line.trim()) continue
    const p = document.createElement('p')
    renderInline(p, line)
    aside.append(p)
  }
  container.append(aside)
}

function appendTable(container, headerLine, bodyLines) {
  const wrap = document.createElement('div')
  wrap.className = 'rich-table-wrap'
  const table = document.createElement('table')
  table.className = 'rich-table'
  const thead = document.createElement('thead')
  const hRow = document.createElement('tr')
  for (const cell of splitTableRow(headerLine)) {
    const th = document.createElement('th')
    th.setAttribute('scope', 'col')
    renderInline(th, cell)
    hRow.append(th)
  }
  thead.append(hRow)
  table.append(thead)
  const tbody = document.createElement('tbody')
  for (const line of bodyLines) {
    if (!line.trim()) continue
    const tr = document.createElement('tr')
    for (const cell of splitTableRow(line)) {
      const td = document.createElement('td')
      renderInline(td, cell)
      tr.append(td)
    }
    tbody.append(tr)
  }
  table.append(tbody)
  wrap.append(table)
  container.append(wrap)
}

function appendList(container, lines, ordered) {
  const list = document.createElement(ordered ? 'ol' : 'ul')
  list.className = 'rich-list'
  const strip = ordered ? /^\d+\.\s+/ : /^[-*+]\s+/
  for (const line of lines) {
    const li = document.createElement('li')
    renderInline(li, line.trim().replace(strip, ''))
    list.append(li)
  }
  container.append(list)
}

function isPlainParagraphBlock(block) {
  if (!block) return false
  const first = block.split('\n')[0].trim()
  if (!first) return false
  if (/^>\s?/.test(first)) return false
  if (/^\[!(TIP|NOTE|WARNING|COMPARE)\]/i.test(first)) return false
  if (/^#{1,3}\s+/.test(first)) return false
  if (/^[-*+]\s+/.test(first)) return false
  if (/^\d+\.\s+/.test(first)) return false
  if (/^!\[[^\]]*\]\([^)]+\)$/.test(first)) return false
  const lines = block.split('\n')
  if (lines.length >= 2 && lines[0].includes('|') && isTableSeparator(lines[1])) return false
  return true
}

export function renderRichBlocks(container, markdown, options = {}) {
  const { targetLang = 'en', uiLang = 'it', isLesson = true, enableAudio = false } = options
  const raw = String(markdown ?? '').trim()
  if (!raw) return
  const blocks = raw.split(/\n\n+/).map((b) => b.trim()).filter(Boolean)
  let sawLead = false
  let sawExampleHeading = false
  let activeExampleGrid = null
  let anchorIdx = 0
  const tagAnchor = (el) => {
    if (isLesson && el && el.dataset) {
      el.dataset.lessonAnchor = 'b-' + anchorIdx++
    }
    return el
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const lines = block.split(/\r?\n/)
    const first = lines[0].trim()
    const beforeLen = container.children.length
    const isQuoteBlock = lines.every((l) => /^\s*>\s?/.test(l))
    const isCalloutBlock = /^(?:>\s*)?\[!(TIP|NOTE|WARNING|COMPARE)\]\s*/i.test(first)
    if (!isQuoteBlock || isCalloutBlock) activeExampleGrid = null

    // 1. Callout block: > [!TIP|NOTE|WARNING|COMPARE] or standalone [!TIP|NOTE|WARNING|COMPARE]
    const calloutMatch = first.match(/^(?:>\s*)?\[!(TIP|NOTE|WARNING|COMPARE)\]\s*(.*)$/i)
    if (calloutMatch) {
      const type = calloutMatch[1].toLowerCase()
      const rest = []
      if (calloutMatch[2]) rest.push(calloutMatch[2])
      for (const l of lines.slice(1)) rest.push(l.replace(/^\s*>\s?/, ''))
      appendCallout(container, type, rest, uiLang)
      tagAnchor(container.children[beforeLen])
      continue
    }

    // 2. Markdown table
    if (lines.length >= 2 && lines[0].includes('|') && isTableSeparator(lines[1])) {
      appendTable(container, lines[0], lines.slice(2))
      tagAnchor(container.children[beforeLen])
      continue
    }

    // 3. Heading
    const headingMatch = first.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch && lines.length === 1) {
      const level = headingMatch[1].length
      const h = document.createElement(level === 3 ? 'h3' : 'h2')
      h.className = level === 3 ? 'rich-subheading' : 'rich-heading'
      renderInline(h, headingMatch[2])
      container.append(h)
      tagAnchor(h)
      continue
    }

    // 4. Image / Figure
    const imgMatch = first.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (imgMatch && lines.length === 1) {
      const alt = imgMatch[1]
      const url = imgMatch[2].trim()
      if (isSafeMediaUrl(url)) {
        const fig = document.createElement('figure')
        fig.className = 'rich-figure'
        const img = document.createElement('img')
        img.src = url
        img.alt = alt
        img.loading = 'lazy'
        fig.append(img)
        if (alt) {
          const cap = document.createElement('figcaption')
          cap.textContent = alt
          fig.append(cap)
        }
        container.append(fig)
        tagAnchor(fig)
      } else {
        const p = document.createElement('p')
        p.className = isLesson ? 'lesson-paragraph' : 'review-text-line'
        p.textContent = alt || url
        container.append(p)
        tagAnchor(p)
      }
      continue
    }

    // 5. Lists
    if (lines.every((l) => /^[-*+]\s+/.test(l.trim()))) {
      appendList(container, lines, false)
      tagAnchor(container.children[beforeLen])
      continue
    }
    if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
      appendList(container, lines, true)
      tagAnchor(container.children[beforeLen])
      continue
    }

    // 6. Quote / Target-language Example card
    if (lines.every((l) => /^\s*>\s?/.test(l))) {
      const quoteText = lines.map((l) => l.replace(/^\s*>\s?/, '')).join('\n')
      if (isLesson) {
        if (!sawExampleHeading) {
          const h = document.createElement('div')
          h.className = 'lesson-examples-heading'
          h.textContent = uiLang === 'it' ? 'Esempi commentati' : 'Examples'
          container.append(h)
          sawExampleHeading = true
        }
        if (!activeExampleGrid) {
          activeExampleGrid = document.createElement('div')
          activeExampleGrid.className = 'lesson-examples-grid'
          container.append(activeExampleGrid)
        }
        const card = document.createElement('div')
        card.className = 'example-card'
        const row = document.createElement('div')
        row.className = 'example-card-en'
        const sentence = document.createElement('span')
        sentence.textContent = quoteText
        sentence.lang = targetLang
        sentence.dir = targetLang === 'ar' ? 'rtl' : 'ltr'
        sentence.style.unicodeBidi = 'isolate'
        row.append(sentence)
        if (enableAudio) {
          const audioBtn = createAudioButton(quoteText, targetLang, uiLang)
          if (audioBtn) row.append(audioBtn)
        }
        const badge = document.createElement('span')
        badge.className = 'example-card-badge'
        badge.textContent = targetLang.toUpperCase()
        row.append(badge)
        card.append(row)
        if (blocks[i + 1] && isPlainParagraphBlock(blocks[i + 1])) {
          const note = document.createElement('p')
          note.className = 'example-card-note'
          renderInline(note, blocks[i + 1])
          card.append(note)
          i++
        }
        activeExampleGrid.append(card)
        tagAnchor(card)
      } else {
        const bq = document.createElement('blockquote')
        bq.className = 'review-quote'
        bq.dir = targetLang === 'ar' ? 'rtl' : 'ltr'
        bq.style.unicodeBidi = 'isolate'
        renderInline(bq, quoteText)
        container.append(bq)
      }
      continue
    }

    // 7. Plain paragraph
    const p = document.createElement('p')
    if (isLesson) {
      p.className = !sawLead ? 'lesson-lead' : 'lesson-paragraph'
      sawLead = true
    } else {
      p.className = 'review-text-line'
    }
    renderInline(p, block)
    container.append(p)
    tagAnchor(p)
  }
}

/**
 * Extracts structured references from a `## Fonti` or `## References` Markdown section.
 */
export function extractMarkdownSources(body) {
  const text = String(body || '')
  if (!text) return []
  const lines = text.split(/\r?\n/)
  let inSources = false
  const out = []
  for (const raw of lines) {
    const line = raw.trim()
    if (/^#{2,3}\s+(fonti|references|sources|riferimenti|quellen|fuentes|fontes|bronnen|źródła|источники|kaynaklar|المصادر|स्रोत|出典|출처|来源)(?:\s|$)/i.test(line)) {
      inSources = true
      continue
    }
    if (inSources && /^#{1,3}\s+/.test(line)) break
    if (!inSources) continue
    const bullet = /^[-*]\s+(.+)$/.exec(line)
    if (!bullet) continue
    const content = bullet[1].trim()
    const mdLink = /^\[([^\]]+)\]\(([^)\s]+)\)(?:\s*[—–-]\s*(.+))?$/.exec(content)
    if (mdLink) {
      const url = isSafeMediaUrl(mdLink[2]) ? mdLink[2].trim() : ''
      out.push({ title: mdLink[1].trim(), url, note: (mdLink[3] || '').trim() })
      continue
    }
    const parenUrl = /^(.+?)\s*\((https:\/\/[^)\s]+)\)(?:\s*[—–-]\s*(.+))?$/.exec(content)
    if (parenUrl) {
      out.push({ title: parenUrl[1].trim(), url: parenUrl[2].trim(), note: (parenUrl[3] || '').trim() })
      continue
    }
    out.push({ title: content, url: '', note: '' })
  }
  return out
}

/**
 * Renders a Wikipedia-style "Fonti e riferimenti" card using safe DOM APIs only.
 * @param {HTMLElement} parent
 * @param {{ sources?: Array<Record<string, unknown>>, body?: string, lang?: string, onPropose?: () => void }} [opts]
 */
export function renderSourcesBlock(parent, { sources = [], body = '', lang = 'it', onPropose } = {}) {
  if (!parent) return null
  const isIt = lang === 'it'
  const merged = []
  const seen = new Set()
  const addEntry = (raw) => {
    if (!raw || typeof raw !== 'object') return
    const title = String(raw.title || raw.label || '').trim()
    const rawUrl = String(raw.url || '').trim()
    const url = isSafeMediaUrl(rawUrl) ? rawUrl : ''
    const note = String(raw.note || raw.section || '').trim()
    const license = String(raw.license || '').trim()
    if (!title && !url) return
    const dedup = (url || title).toLowerCase()
    if (seen.has(dedup)) return
    seen.add(dedup)
    merged.push({ title: title || url, url, note, license })
  }
  if (Array.isArray(sources)) sources.forEach(addEntry)
  extractMarkdownSources(body).forEach(addEntry)

  const section = document.createElement('section')
  section.className = 'pg-sources-card'
  section.setAttribute('aria-label', isIt ? 'Fonti e riferimenti' : 'Sources and references')

  const head = document.createElement('div')
  head.className = 'pg-sources-head'
  const h2 = document.createElement('h2')
  h2.textContent = isIt ? 'Fonti e riferimenti' : 'Sources & references'
  head.append(h2)

  const countBadge = document.createElement('span')
  countBadge.className = 'pg-sources-count' + (merged.length ? ' is-sourced' : ' is-empty')
  countBadge.textContent = merged.length
    ? (isIt ? `${merged.length} ${merged.length === 1 ? 'fonte' : 'fonti'}` : `${merged.length} ${merged.length === 1 ? 'source' : 'sources'}`)
    : (isIt ? '0 fonti · Da verificare' : '0 sources · Needs verification')
  head.append(countBadge)
  section.append(head)

  if (merged.length) {
    const list = document.createElement('ol')
    list.className = 'pg-sources-list'
    for (const item of merged) {
      const li = document.createElement('li')
      if (item.url) {
        const a = document.createElement('a')
        a.href = item.url
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        a.textContent = item.title
        li.append(a)
      } else {
        const strong = document.createElement('strong')
        strong.textContent = item.title
        li.append(strong)
      }
      if (item.license) {
        const lic = document.createElement('span')
        lic.className = 'pg-sources-license'
        lic.textContent = item.license
        li.append(lic)
      }
      if (item.note) {
        const span = document.createElement('span')
        span.className = 'pg-sources-note'
        span.textContent = ` — ${item.note}`
        li.append(span)
      }
      list.append(li)
    }
    section.append(list)
  } else {
    const empty = document.createElement('p')
    empty.className = 'pg-sources-empty'
    empty.textContent = isIt
      ? 'Nessuna fonte verificata collegata a questa voce. Puoi renderla affidabile proponendo una fonte linguistica controllabile (grammatiche open, descrittori CEFR, corpora).'
      : 'No verified sources linked to this entry yet. Help verify it by proposing an authoritative reference (open grammars, CEFR descriptors, corpora).'
    section.append(empty)
  }

  if (typeof onPropose === 'function') {
    const foot = document.createElement('div')
    foot.className = 'pg-sources-foot'
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pg-sources-btn'
    btn.textContent = isIt ? '+ Proponi una fonte / correzione' : '+ Propose a source / edit'
    btn.onclick = onPropose
    foot.append(btn)
    section.append(foot)
  }

  parent.append(section)
  return section
}
