// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCESSIBILITY_COPY, ACCESSIBILITY_LOCALES } from '../../../scripts/dev/i18n/accessibility-i18n.mjs'
import { exportAccessibilityPage } from '../../../scripts/dev/accessibility-page.mjs'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'
import { readingDock } from '../../../scripts/ui/reading-dock.js'

afterEach(() => {
  document.body.replaceChildren()
  document.head.querySelector('#pg-reading-ergonomics-style')?.remove()
  delete document.documentElement.dataset.readingLine
  delete document.documentElement.dataset.readingLetter
  delete document.documentElement.dataset.readingFont
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.size
  document.documentElement.classList.remove('quiet')
  vi.unstubAllGlobals()
})

describe('accessibility statement page and reading ergonomics', () => {
  it('provides complete copy for all 15 supported UI locales', () => {
    const expected = Object.keys(LANG_FLAGS).sort()
    expect(ACCESSIBILITY_LOCALES.length).toBe(15)
    expect([...ACCESSIBILITY_LOCALES].sort()).toEqual(expected)
    expect(Object.keys(ACCESSIBILITY_COPY).sort()).toEqual(expected)

    const baseKeys = Object.keys(ACCESSIBILITY_COPY.it).sort()
    for (const locale of expected) {
      const copy = ACCESSIBILITY_COPY[locale as keyof typeof ACCESSIBILITY_COPY]
      expect(Object.keys(copy).sort(), `key mismatch for ${locale}`).toEqual(baseKeys)
      for (const [key, value] of Object.entries(copy)) {
        expect(value.trim(), `empty string for ${locale}.${key}`).not.toBe('')
      }
    }
  })

  it('uses zero innerHTML in accessibility page modules and reading-dock.js', () => {
    for (const file of [
      'scripts/dev/i18n/accessibility-i18n.mjs',
      'scripts/dev/accessibility-page.mjs',
      'scripts/ui/reading-dock.js',
    ]) {
      expect(readFileSync(file, 'utf8'), `Forbidden innerHTML in ${file}`).not.toMatch(/innerHTML/)
    }
  })

  it('generates a localized static accessibility page with data-localized-page and WCAG 2.2 AA summary', async () => {
    await exportAccessibilityPage('.')
    const html = readFileSync('dist/accessibility/index.html', 'utf8')
    expect(html).toContain('data-localized-page')
    expect(html).toContain('WCAG 2.2 AA')
    expect(html).toContain('id="main-content"')
    expect(html).toContain('class="skip-link"')
    expect(html).not.toContain('id="theme-toggle"')
    expect(html).toContain('data-theme="night"')
    expect(html).toContain('poliglotta:language')
    expect(html).toContain('https://github.com/vesta-learning/poliglotta/issues/new?labels=accessibility')

    const parsed = new DOMParser().parseFromString(html, 'text/html')
    const nodes = parsed.querySelectorAll('[data-a11y]')
    expect(nodes.length).toBeGreaterThanOrEqual(20)
  })

  it('adds opt-in reading ergonomics toggles persisted in polyglotta.reading.v1', () => {
    const stored = new Map<string, string>()
    stored.set('polyglotta.reading.v1', JSON.stringify({ theme: 'paper', size: 112 }))
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => {
        stored.set(key, value)
      },
    })
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))

    const settings: Record<string, unknown> = { theme: 'paper', size: 112 }
    const persistSettings = vi.fn(() => {
      stored.set('polyglotta.reading.v1', JSON.stringify(settings))
    })

    const dock = readingDock({
      allLocales: { it: 'Italiano', en: 'English' },
      selected: () => 'en',
      explainReady: new Set(['it', 'en']),
      choose: () => {},
      onOpen: () => {},
      add: (parent: HTMLElement, tag: string, text?: string, cls?: string) => {
        const node = document.createElement(tag)
        if (text) node.textContent = text
        if (cls) node.className = cls
        parent.append(node)
        return node
      },
      settings,
      persistSettings,
      appearance: () => {},
      language: () => 'en',
    })

    dock.applyThemeUI()
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(dock.readingPanel).toBeInstanceOf(HTMLDetailsElement)

    const lineToggle = dock.readingPanel.querySelector('input[data-ergonomics="lineSpacing"]') as HTMLInputElement
    const letterToggle = dock.readingPanel.querySelector('input[data-ergonomics="letterSpacing"]') as HTMLInputElement
    const fontToggle = dock.readingPanel.querySelector('input[data-ergonomics="legibleFont"]') as HTMLInputElement
    const futureToggles = dock.readingPanel.querySelectorAll('input[data-ergonomics-future]')
    const resetBtn = dock.readingPanel.querySelector('.reading-ergo-reset') as HTMLButtonElement

    expect(lineToggle).not.toBeNull()
    expect(letterToggle).not.toBeNull()
    expect(fontToggle).not.toBeNull()
    expect(futureToggles.length).toBe(4)
    for (const el of futureToggles) {
      expect((el as HTMLInputElement).disabled).toBe(true)
    }
    expect(resetBtn.querySelector('svg')).not.toBeNull()

    lineToggle.checked = true
    lineToggle.dispatchEvent(new Event('change'))
    expect(document.documentElement.dataset.readingLine).toBe('wide')

    letterToggle.checked = true
    letterToggle.dispatchEvent(new Event('change'))
    expect(document.documentElement.dataset.readingLetter).toBe('wide')

    fontToggle.checked = true
    fontToggle.dispatchEvent(new Event('change'))
    expect(document.documentElement.dataset.readingFont).toBe('sans')

    const saved = JSON.parse(stored.get('polyglotta.reading.v1')!)
    expect(saved).toEqual({
      theme: 'paper',
      size: 112,
      lineSpacing: true,
      letterSpacing: true,
      legibleFont: true,
    })
    expect(persistSettings).toHaveBeenCalledTimes(3)

    resetBtn.click()
    expect(document.documentElement.dataset.readingLine).toBeUndefined()
    expect(document.documentElement.dataset.readingLetter).toBeUndefined()
    expect(document.documentElement.dataset.readingFont).toBeUndefined()
    const resetSaved = JSON.parse(stored.get('polyglotta.reading.v1')!)
    expect(resetSaved.lineSpacing).toBe(false)
    expect(resetSaved.letterSpacing).toBe(false)
    expect(resetSaved.legibleFont).toBe(false)
    expect(resetSaved.theme).toBe('paper')

    // Escape closes the panel and restores focus to its summary.
    dock.readingPanel.open = true
    dock.readingPanel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(dock.readingPanel.open).toBe(false)
    expect(document.activeElement).toBe(dock.readingPanel.querySelector('summary'))
  })
})
