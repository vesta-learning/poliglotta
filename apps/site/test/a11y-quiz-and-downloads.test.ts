// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  renderDidacticFeedback,
  renderInteractiveQuestion,
} from '../../../scripts/studio/question-ui.js'

describe('quiz screen-reader live regions (question-ui.js)', () => {
  it('exposes role="status" and aria-live="polite" on didactic feedback cards', () => {
    const host = document.createElement('div')
    const q = {
      id: 'a11y-mcq-1',
      type: 'mcq',
      prompt: 'She ___ at home.',
      options: ['is', 'are'],
      answer: 0,
      explanation: 'She is at home. — Singular third-person takes is.',
    }
    renderDidacticFeedback(host, q, { ok: true, value: 0 }, { lang: 'en', targetLang: 'en' })
    const card = host.querySelector('.didactic-card')
    expect(card).not.toBeNull()
    expect(card?.getAttribute('role')).toBe('status')
    expect(card?.getAttribute('aria-live')).toBe('polite')
    expect(card?.getAttribute('aria-atomic')).toBe('true')
    expect(card?.textContent).toContain('Correct')
  })

  it('announces multi-gap word bank placement and removal via a polite status region', () => {
    const host = document.createElement('div')
    const q = {
      id: 'a11y-mg-1',
      type: 'multi-gap',
      mode: 'bank',
      prompt: 'I ___ ready and she ___ here.',
      blanks: [{ accept: ['am'] }, { accept: ['is'] }],
      bank: ['am', 'is'],
    }
    renderInteractiveQuestion(host, q, { lang: 'en', targetLang: 'en', onSubmit: vi.fn() })
    const status = host.querySelector('[role="status"][aria-live="polite"]')
    expect(status).not.toBeNull()
    expect(status?.getAttribute('aria-atomic')).toBe('true')

    const chips = [...host.querySelectorAll('.mg-chip')] as HTMLButtonElement[]
    const slots = [...host.querySelectorAll('.mg-drop-slot')] as HTMLButtonElement[]

    chips[0]!.click()
    expect(status?.textContent).toContain('Placed "am" in blank 1')

    slots[0]!.click()
    expect(status?.textContent).toContain('Removed "am" from blank 1')
  })

  it('exposes role="status" and aria-live="polite" on sentence order tray', () => {
    const host = document.createElement('div')
    const q = {
      id: 'a11y-order-1',
      type: 'order',
      prompt: 'She / reads / books.',
      accept: ['She reads books.'],
    }
    renderInteractiveQuestion(host, q, { lang: 'en', targetLang: 'en', onSubmit: vi.fn() })
    const tray = host.querySelector('.order-tray')
    expect(tray?.getAttribute('role')).toBe('status')
    expect(tray?.getAttribute('aria-live')).toBe('polite')
    expect(tray?.getAttribute('aria-atomic')).toBe('true')
  })

  it('keeps question-ui.js and assessment.js strictly free of innerHTML', () => {
    expect(readFileSync('scripts/studio/question-ui.js', 'utf8')).not.toMatch(/\binnerHTML\b/)
    expect(readFileSync('scripts/studio/assessment.js', 'utf8')).not.toMatch(/\binnerHTML\b/)
  })
})

describe('downloads schema card keyboard flipping and copy failure fallback', () => {
  const downloadsPath = resolve('dist/downloads/index.html')

  function mountDownloadsPage() {
    expect(existsSync(downloadsPath)).toBe(true)
    const html = readFileSync(downloadsPath, 'utf8')
    document.open()
    document.write(html)
    document.close()

    // Execute inline scripts that handle flip toggling and copy-code fallback
    const scripts = [...document.querySelectorAll('script')]
    for (const s of scripts) {
      const code = s.textContent || ''
      if (code.includes('[data-flip-card]') || code.includes('[data-copy-code]')) {
        new Function(code)()
      }
    }
  }

  it('flips schema card with Enter and Space keys and updates inert/aria attributes', () => {
    mountDownloadsPage()
    const card = document.querySelector('[data-flip-card]') as HTMLElement
    const front = card.querySelector('.dl-flip-front') as HTMLElement
    const back = card.querySelector('.dl-flip-back') as HTMLElement
    const frontToggle = front.querySelector('[data-flip-toggle]') as HTMLButtonElement
    const backToggle = back.querySelector('[data-flip-toggle]') as HTMLButtonElement

    expect(card.classList.contains('is-flipped')).toBe(false)
    expect(frontToggle.getAttribute('aria-expanded')).toBe('false')
    expect(back.getAttribute('aria-hidden')).toBe('true')

    // Flip open with Enter
    frontToggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    expect(card.classList.contains('is-flipped')).toBe(true)
    expect(front.getAttribute('aria-hidden')).toBe('true')
    expect(back.getAttribute('aria-hidden')).toBe('false')
    expect(backToggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(backToggle)

    // Flip back with Space
    backToggle.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
    expect(card.classList.contains('is-flipped')).toBe(false)
    expect(front.getAttribute('aria-hidden')).toBe('false')
    expect(back.getAttribute('aria-hidden')).toBe('true')
    expect(frontToggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(frontToggle)
  })

  it('shows graceful fallback status message when clipboard copy fails', async () => {
    mountDownloadsPage()
    const originalClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    })

    try {
      const card = document.querySelector('[data-flip-card]') as HTMLElement
      const copyBtn = document.querySelector('[data-copy-code]') as HTMLButtonElement
      expect(copyBtn).not.toBeNull()

      const wasFlipped = card.classList.contains('is-flipped')
      copyBtn.click()
      await new Promise((r) => setTimeout(r, 0))

      const wrap = copyBtn.closest('.code-copy-wrap') as HTMLElement
      const status = wrap.querySelector('[data-copy-status]') as HTMLElement
      expect(status).not.toBeNull()
      expect(status.getAttribute('role')).toBe('status')
      expect(status.getAttribute('aria-live')).toBe('polite')
      expect(status.textContent).toMatch(/Copy failed/i)
      expect(copyBtn.classList.contains('is-copy-error')).toBe(true)
      // Clicking copy must not flip the card
      expect(card.classList.contains('is-flipped')).toBe(wasFlipped)
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: originalClipboard,
      })
    }
  })

  it('shows graceful fallback status message when clipboard API is unavailable', () => {
    mountDownloadsPage()
    const originalClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })

    try {
      const copyBtn = document.querySelector('[data-copy-code]') as HTMLButtonElement
      expect(copyBtn).not.toBeNull()
      copyBtn.click()

      const wrap = copyBtn.closest('.code-copy-wrap') as HTMLElement
      const status = wrap.querySelector('[data-copy-status]') as HTMLElement
      expect(status).not.toBeNull()
      expect(status.getAttribute('role')).toBe('status')
      expect(status.textContent).toMatch(/Copy failed/i)
      expect(copyBtn.classList.contains('is-copy-error')).toBe(true)
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: originalClipboard,
      })
    }
  })
})
