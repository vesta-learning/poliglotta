// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { DOWNLOAD_LANGUAGE_SCRIPT } from '../../../scripts/dev/downloads-language.mjs'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'

it('localizes downloads in every locale and marks unavailable text with clickable links', () => {
  const page = new DOMParser().parseFromString(readFileSync('dist/downloads/index.html', 'utf8'), 'text/html')
  document.body.replaceChildren(...Array.from(page.body.children).filter(node => node.tagName !== 'SCRIPT'))
  window.eval(DOWNLOAD_LANGUAGE_SCRIPT)
  for (const locale of Object.keys(LANG_FLAGS)) {
    window.dispatchEvent(new CustomEvent('poliglotta:language', { detail: locale }))
    const missing = Array.from(document.querySelectorAll<HTMLAnchorElement>('.dl-translation-missing'))
    expect(missing.every(badge => badge.dataset.target?.startsWith('ui.downloads.') && badge.dataset.source)).toBe(true)
    expect(missing).toHaveLength(0)
    expect(document.querySelector('[data-copy-code] svg')).not.toBeNull()
    if (locale === 'it') expect(document.querySelector('h1')?.textContent).toBe('Inglese · Download')
    if (locale !== 'en') expect(document.querySelector('main')?.textContent).not.toMatch(/Key columns|Open with|then run|Open Dataset/)
    expect(document.querySelectorAll('.dl-card-level .dl-translation-missing')).toHaveLength(0)
    expect(document.querySelectorAll('.dl-guide-card .dl-translation-missing')).toHaveLength(0)
    expect(document.querySelector('.dl-level-counts')?.textContent?.trim().length).toBeGreaterThan(0)
    expect(document.querySelector('.dl-hero h1')?.textContent?.trim().length).toBeGreaterThan(0)
  }
  window.dispatchEvent(new CustomEvent('poliglotta:language', { detail: 'en' }))
  expect(document.querySelectorAll('.dl-translation-missing')).toHaveLength(0)
  expect(document.querySelector('.dl-hero h1')?.textContent).toBe('English · Downloads')
})
