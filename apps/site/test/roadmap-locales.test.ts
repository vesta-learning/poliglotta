// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { roadmapLabels } from '../../../scripts/dev/roadmap-labels.mjs'

it('puts filters and open work first and translates the collapsed summary and board', () => {
  const page = new DOMParser().parseFromString(readFileSync('dist/roadmap/index.html','utf8'),'text/html')
  document.body.replaceChildren(...Array.from(page.body.children).filter(el => el.tagName !== 'SCRIPT'))
  const script = Array.from(page.querySelectorAll('script')).at(-1)!.textContent!
  const start = script.lastIndexOf('  const labels = ', script.indexOf('const pageSize'))
  expect(start).toBeGreaterThan(0)
  window.eval('(function () {\n' + script.slice(start))
  expect(document.querySelector('a[href="tasks.json"]')).toBeNull()
  expect(document.querySelector('.rm-board + details.rm-stats:not([open]) .rm-progress')).not.toBeNull()
  for (const [locale, words] of Object.entries(roadmapLabels)) {
    window.dispatchEvent(new CustomEvent('poliglotta:language',{detail:locale}))
    expect(document.querySelector('main')?.lang).toBe(locale)
    expect(document.querySelector('#rm-area option')?.textContent).toBe(words[7])
    expect(document.querySelector('#rm-prio option')?.textContent).toBe(words[8])
    expect(document.querySelector('.rm-stats summary')?.textContent).toBe(words[6])
    expect(document.querySelector('.rm-col h2')?.textContent).toBe(words[13])
    expect(document.querySelector<HTMLElement>('.rm-missing')?.hidden).toBe(locale === 'en')
  }
}, 15000)
