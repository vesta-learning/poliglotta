// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { MISSION_COPY } from '../../../scripts/ui/mission-copy.mjs'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'
import { STATIC_LANGUAGE_SCRIPT } from '../../../scripts/ui/static-language.mjs'

it('provides complete Manifesto copy for every supported locale', () => {
  expect(Object.keys(MISSION_COPY).sort()).toEqual(Object.keys(LANG_FLAGS).sort())
  for (const copy of Object.values(MISSION_COPY)) {
    expect(Object.keys(copy)).toEqual(Object.keys(MISSION_COPY.it))
    for (const value of Object.values(copy)) expect(value.trim()).not.toBe('')
  }
})

it.each(['mission', 'licenses'])('switches all of %s, persists UI language and supports RTL and keyboard dismissal', (page) => {
  vi.useFakeTimers()
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) || null,
    setItem: (key: string, value: string) => stored.set(key, value),
  })
  const html = readFileSync('dist/' + page + '/index.html', 'utf8')
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...Array.from(parsed.body.childNodes))
  const script = Array.from(document.querySelectorAll('script')).at(-1)!.textContent!
  const listenerStart = script.indexOf("window.addEventListener('poliglotta:language'")
  window.eval(script.slice(listenerStart))
  window.eval(STATIC_LANGUAGE_SCRIPT)
  vi.runOnlyPendingTimers()
  const picker = document.querySelector('.language-picker') as HTMLDetailsElement
  expect(picker).not.toBeNull()
  for (const [locale, copy] of Object.entries(MISSION_COPY)) {
    (picker.querySelector('button[lang="' + locale + '"]') as HTMLButtonElement).click()
    expect(window.localStorage.getItem('polyglotta.ui')).toBe(locale)
    expect(document.documentElement.lang).toBe(locale)
    expect(document.documentElement.dir).toBe(locale === 'ar' ? 'rtl' : 'ltr')
    for (const node of document.querySelectorAll<HTMLElement>('[data-mission]')) {
      expect(node.textContent).toBe(copy[node.dataset.mission!])
    }
    expect(document.title).toBe(page === 'mission' ? copy.title : copy.licenses)
    expect(document.querySelector('a[href="../licenses/index.html"] span')?.textContent).toBe(copy.licenseCrumb)
  }
  picker.open = true
  picker.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(picker.open).toBe(false)
  expect(document.activeElement).toBe(picker.querySelector('summary'))
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps language picker and forced dark theme in every generated informational page', () => {
  for (const page of ['mission', 'licenses', 'contribute', 'api', 'roadmap', 'anki-guide', 'downloads']) {
    const html = readFileSync('dist/' + page + '/index.html', 'utf8')
    expect(html, page).not.toContain('id="theme-toggle"')
    expect(html, page).toContain('data-theme="night"')
    expect(html, page).toContain("picker.className = 'language-picker'")
    expect(html, page).toContain('polyglotta.ui')
  }
})
