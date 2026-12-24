// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createAudioButton, setPronunciations, isSafeMediaUrl, renderInline, renderRichBlocks } from '../../../scripts/studio/rich-content.js'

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
