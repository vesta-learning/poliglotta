// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  createAudioButton,
  createAudioRateToggle,
  getAudioRate,
  isSafeMediaUrl,
  renderInline,
  renderRichBlocks,
  setAudioRate,
  setPronunciations,
  speakText,
} from '../../../scripts/studio/rich-content.js'

describe('rich-content renderer', () => {
  it('renders inline bold, italic, and code safely without interpreting HTML tags', () => {
    const p = document.createElement('p')
    renderInline(p, 'Use **must** and *can* with `to be` — <script>alert(1)</script>')
    expect(p.querySelector('strong')?.textContent).toBe('must')
    expect(p.querySelector('em')?.textContent).toBe('can')
    expect(p.querySelector('code')?.textContent).toBe('to be')
    expect(p.querySelector('script')).toBeNull()
    expect(p.textContent).toContain('<script>alert(1)</script>')
  })

  it('renders safe Markdown links and leaves unsafe schemes as plain text', () => {
    const p = document.createElement('p')
    renderInline(p, 'See [CEFR](https://www.coe.int/) and [Bad](javascript:alert(1)) here.')
    const links = p.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0]?.getAttribute('href')).toBe('https://www.coe.int/')
    expect(links[0]?.getAttribute('target')).toBe('_blank')
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(links[0]?.className).toBe('pg-inline-link')
    expect(links[0]?.textContent).toBe('CEFR')
    expect(p.textContent).toContain('[Bad](javascript:alert(1))')
  })

  it('validates media URLs strictly', () => {
    expect(isSafeMediaUrl('https://poliglotta.org/img/demo.png')).toBe(true)
    expect(isSafeMediaUrl('../assets/chart.svg')).toBe(true)
    expect(isSafeMediaUrl('/assets/chart.svg')).toBe(true)
    expect(isSafeMediaUrl('//evil.example.com/x.png')).toBe(false)
    expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeMediaUrl('data:image/svg+xml;base64,abc')).toBe(false)
    expect(isSafeMediaUrl('http://insecure.example.com/a.png')).toBe(false)
  })

  it('renders tables, lists, callouts, safe figures, and annotated example cards', () => {
    const root = document.createElement('div')
    const md = [
      'Intro with **key** rule.',
      '> She studies every day.',
      'Third person singular adds *-s*.',
      '### Conjugation',
      '| Pronoun | Form |\n|---|---|\n| ich | **bin** |\n| du | **bist** |',
      '- First item\n- Second `code` item',
      '1. Step one\n2. Step two',
      '> [!TIP] Remember the **article** with every noun.',
      '[!WARNING] Standalone callout without quote prefix.',
      '![Safe diagram](https://poliglotta.org/assets/diagram.png)',
      '![Blocked image](javascript:alert(1))',
    ].join('\n\n')

    renderRichBlocks(root, md, { targetLang: 'de', uiLang: 'it', isLesson: true })

    expect(root.querySelector('.lesson-lead')?.textContent).toContain('Intro with key rule.')
    expect(root.querySelector('.example-card-en span')?.getAttribute('lang')).toBe('de')
    expect(root.querySelector('.example-card-badge')?.textContent).toBe('DE')
    expect(root.querySelector('.example-card-note')?.textContent).toContain('Third person singular')
    expect(root.querySelector('.rich-subheading')?.textContent).toBe('Conjugation')
    expect(root.querySelectorAll('.rich-table thead th')).toHaveLength(2)
    for (const header of root.querySelectorAll('.rich-table thead th')) {
      expect(header.getAttribute('scope')).toBe('col')
    }
    expect(root.querySelectorAll('.rich-table tbody tr')).toHaveLength(2)
    expect(root.querySelectorAll('ul.rich-list li')).toHaveLength(2)
    expect(root.querySelectorAll('ol.rich-list li')).toHaveLength(2)
    expect(root.querySelector('.rich-callout-tip .rich-callout-title')?.textContent).toBe('Consiglio')
    expect(root.querySelector('.rich-callout-warning .rich-callout-title')?.textContent).toBe('Attenzione')
    const imgs = root.querySelectorAll('img')
    expect(imgs).toHaveLength(1)
    expect(imgs[0]?.getAttribute('src')).toBe('https://poliglotta.org/assets/diagram.png')
    expect(root.textContent).toContain('Blocked image')
  })
})

it('plays a local clip without voices and allows retry after failure', async () => {
  const play = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined)
  vi.stubGlobal('Audio', class {
    play = play
    constructor(public src: string) { expect(src).toBe('voice.mp3') }
  })
  try {
    setPronunciations({hello:'voice.mp3'})
    const button = createAudioButton('hello','en')!
    const parent = document.createElement('div')
    parent.append(button)
    button.click()
    await Promise.resolve()
    expect(parent.querySelector('[role=status]')?.textContent).toContain('Riprova')
    expect(button.disabled).toBe(false)
    button.click()
    expect(play).toHaveBeenCalledTimes(2)
    expect(parent.querySelector('[role=status]')).toBeNull()
  } finally {
    setPronunciations({})
    vi.unstubAllGlobals()
  }
})

it('prefers pre-generated local MP3 clip even when browser speechSynthesis is available', () => {
  const play = vi.fn().mockResolvedValue(undefined)
  const speak = vi.fn()
  vi.stubGlobal('Audio', class {
    play = play
    pause = vi.fn()
    constructor(public src: string) { expect(src).toBe('http://127.0.0.1:4173/audio/demo.mp3') }
  })
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices: () => [{ lang: 'en-GB' }] })
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  try {
    setPronunciations({ 'We are ready.': 'http://127.0.0.1:4173/audio/demo.mp3' })
    const btn = createAudioButton('We are ready.', 'en')!
    btn.click()
    expect(play).toHaveBeenCalledTimes(1)
    expect(speak).not.toHaveBeenCalled()
  } finally {
    setPronunciations({})
    vi.unstubAllGlobals()
  }
})

it('applies playback rate to both MP3 clips and SpeechSynthesisUtterance', () => {
  const createdAudios: Array<{ src: string; playbackRate?: number }> = []
  const spokenUtterances: Array<{ text: string; rate?: number }> = []
  vi.stubGlobal('Audio', class {
    playbackRate = 1
    play = vi.fn().mockResolvedValue(undefined)
    pause = vi.fn()
    constructor(public src: string) {
      createdAudios.push(this)
    }
  })
  vi.stubGlobal('speechSynthesis', {
    speak: (utter: { text: string; rate?: number }) => spokenUtterances.push(utter),
    cancel: vi.fn(),
    getVoices: () => [{ lang: 'en-GB' }],
  })
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    rate?: number
    constructor(public text: string) {}
  })
  try {
    setPronunciations({ 'Slow clip': 'slow.mp3' })

    expect(setAudioRate(0.75)).toBe(0.75)
    expect(getAudioRate()).toBe(0.75)
    speakText('Slow clip', 'en')
    expect(createdAudios.at(-1)?.playbackRate).toBe(0.75)
    speakText('Browser only', 'en')
    expect(spokenUtterances.at(-1)?.rate).toBe(0.75)

    expect(setAudioRate(1)).toBe(1)
    expect(getAudioRate()).toBe(1)
    speakText('Slow clip', 'en')
    expect(createdAudios.at(-1)?.playbackRate).toBe(1)
    speakText('Browser only', 'en')
    expect(spokenUtterances.at(-1)?.rate).toBe(0.96)
  } finally {
    setAudioRate(1)
    setPronunciations({})
    vi.unstubAllGlobals()
  }
})

it('toggles audio rate and syncs multiple createAudioRateToggle buttons', () => {
  setAudioRate(1)
  const first = createAudioRateToggle('it')
  const second = createAudioRateToggle('en')
  try {
    expect(first.className).toBe('audio-rate-btn')
    expect(first.textContent).toBe('1×')
    expect(second.textContent).toBe('1×')
    expect(first.getAttribute('aria-pressed')).toBe('false')
    expect(first.getAttribute('aria-label')).toBeTruthy()
    expect(first.title).toBeTruthy()

    first.click()
    expect(getAudioRate()).toBe(0.75)
    expect(first.textContent).toBe('0.75×')
    expect(second.textContent).toBe('0.75×')
    expect(first.getAttribute('aria-pressed')).toBe('true')
    expect(second.getAttribute('aria-pressed')).toBe('true')

    second.click()
    expect(getAudioRate()).toBe(1)
    expect(first.textContent).toBe('1×')
    expect(second.textContent).toBe('1×')
    expect(first.getAttribute('aria-pressed')).toBe('false')
    expect(second.getAttribute('aria-pressed')).toBe('false')
  } finally {
    setAudioRate(1)
  }
})

it('keeps reduced-motion flashcard rule, responsive table wrap, and print styles in studio.css', () => {
  const css = readFileSync('scripts/studio/studio.css', 'utf8')
  const reducedMotionMatch = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/)
  expect(reducedMotionMatch).not.toBeNull()
  expect(reducedMotionMatch?.[0]).toContain('.anki-flip-inner')
  expect(reducedMotionMatch?.[0]).toContain('.vocab-flashcard')
  expect(reducedMotionMatch?.[0]).toContain('.vocab-flashcard-inner')
  expect(css).toMatch(/\.rich-table-wrap\s*\{[^}]*max-width:\s*100%[^}]*overflow-x:\s*auto/s)
  expect(css).toContain('@media print')
  const printBlock = css.slice(css.indexOf('@media print'))
  for (const selector of ['header', 'footer', '.floating-controls', '.audio-btn', '.audio-rate-btn', '.studio-actions']) {
    expect(printBlock).toContain(selector)
  }
  expect(printBlock).toContain('break-inside: avoid')
})
