// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'

function loadRoadmapHtml() {
  return readFileSync('dist/roadmap/index.html', 'utf8')
}

function extractInlineScript(html: string) {
  const matches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  const candidate = matches.map((m) => m[1]!).find((src) => src.includes("getElementById('rm-area')"))
  if (!candidate) throw new Error('Roadmap inline filter script not found in dist/roadmap/index.html')
  return candidate
}

function extractMainBody(html: string) {
  const match = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)
  if (!match) throw new Error('Roadmap <main> not found in dist/roadmap/index.html')
  return match[0]
}

const cleanups: Array<() => void> = []

afterEach(() => {
  while (cleanups.length) cleanups.pop()!()
  document.body.replaceChildren()
  window.history.replaceState(null, '', '/roadmap/index.html')
})

function bootRoadmap(url: string) {
  const html = loadRoadmapHtml()
  const scriptSrc = extractInlineScript(html)
  const mainHtml = extractMainBody(html)
  document.documentElement.lang = 'it'
  document.body.innerHTML = mainHtml
  window.history.replaceState(null, '', url)

  const added: Array<[string, EventListenerOrEventListenerObject]> = []
  const origAdd = window.addEventListener.bind(window)
  const origRemove = window.removeEventListener.bind(window)
  window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    if (type === 'hashchange' || type === 'popstate' || type === 'poliglotta:language') {
      added.push([type, listener])
    }
    return origAdd(type, listener, options)
  }) as typeof window.addEventListener

  cleanups.push(() => {
    window.addEventListener = origAdd
    for (const [type, listener] of added) origRemove(type, listener)
  })

  // eslint-disable-next-line no-new-func
  new Function(scriptSrc)()

  const area = document.getElementById('rm-area') as HTMLSelectElement
  const prio = document.getElementById('rm-prio') as HTMLSelectElement
  const search = document.getElementById('rm-search') as HTMLInputElement
  const cards = Array.from(document.querySelectorAll<HTMLElement>('.rm-card'))
  return { area, prio, search, cards }
}

describe('roadmap URL filter state', () => {
  it('restores valid area, priority, and search query from a copied URL', () => {
    const html = loadRoadmapHtml()
    const match = html.match(/<article class="rm-card" id="([^"]+)" data-area="([^"]+)" data-priority="([^"]+)"/)
    expect(match, 'Expected at least one open .rm-card in dist/roadmap/index.html').not.toBeNull()
    const [, sampleId, sampleArea, samplePrio] = match!
    const { area, prio, search, cards } = bootRoadmap(
      `/roadmap/index.html?area=${encodeURIComponent(sampleArea!)}&priority=${encodeURIComponent(samplePrio!)}&q=${encodeURIComponent(sampleId!)}`,
    )
    expect(area.value).toBe(sampleArea)
    expect(prio.value).toBe(samplePrio)
    expect(search.value).toBe(sampleId)
    const visible = cards.filter((c) => !c.hidden)
    expect(visible.length).toBeGreaterThan(0)
    for (const card of visible) {
      expect(card.dataset.area).toBe(sampleArea)
      expect(card.dataset.priority).toBe(samplePrio)
    }
  })

  it('resets invalid area and priority parameters and cleans location.search', () => {
    const { area, prio, search } = bootRoadmap('/roadmap/index.html?area=bogus&priority=urgent&q=%20%20')
    expect(area.value).toBe('')
    expect(prio.value).toBe('')
    expect(search.value).toBe('')
    expect(window.location.search).toBe('')
  })

  it('syncs filter changes to URL, restores on popstate, and reveals out-of-filter hash targets', () => {
    const { area, prio, search, cards } = bootRoadmap('/roadmap/index.html')
    const targetCard = cards.find((c) => c.dataset.area && c.dataset.area !== 'ui')!
    expect(targetCard).toBeTruthy()

    // Select a filter that excludes targetCard
    area.value = 'ui'
    area.dispatchEvent(new Event('change'))
    expect(window.location.search).toContain('area=ui')

    prio.value = 'high'
    prio.dispatchEvent(new Event('change'))
    expect(window.location.search).toContain('priority=high')

    search.value = 'nonexistent-xyz'
    search.dispatchEvent(new Event('input'))
    expect(window.location.search).toContain('q=nonexistent-xyz')

    // Direct hash navigation to a filtered-out card reveals and opens it
    window.history.pushState(null, '', `/roadmap/index.html#${targetCard.id}`)
    window.dispatchEvent(new Event('hashchange'))
    expect(targetCard.hidden).toBe(false)
    expect(targetCard.querySelector('details')!.open).toBe(true)
    expect(document.activeElement).toBe(targetCard.querySelector('h3 a'))

    // Back / popstate restores URL filters cleanly
    window.history.replaceState(null, '', '/roadmap/index.html?area=ui&priority=medium')
    window.dispatchEvent(new Event('popstate'))
    expect(area.value).toBe('ui')
    expect(prio.value).toBe('medium')
    expect(search.value).toBe('')
  })

  it('preserves monochrome SVG icons on filter selects and Show more/less buttons across localize()', () => {
    bootRoadmap('/roadmap/index.html')
    const selectIcons = document.querySelectorAll('.rm-select-wrap svg.rm-select-icon')
    expect(selectIcons.length).toBe(2)
    expect(document.querySelectorAll('#rm-area option[data-icon]').length).toBeGreaterThan(1)
    expect(document.querySelectorAll('#rm-prio option[data-icon]').length).toBe(4)

    window.dispatchEvent(new CustomEvent('poliglotta:language', { detail: 'en' }))
    const moreBtn = document.querySelector('.rm-more') as HTMLButtonElement
    const lessBtn = document.querySelector('.rm-less') as HTMLButtonElement
    expect(moreBtn.querySelector('svg.rm-btn-icon')).not.toBeNull()
    expect(lessBtn.querySelector('svg.rm-btn-icon')).not.toBeNull()
    expect(moreBtn.querySelector('.rm-btn-label')?.textContent).toMatch(/Show more|more/i)
    expect(lessBtn.querySelector('.rm-btn-label')?.textContent).toMatch(/Show less|less/i)

    // Tabular fixed-size pagination: page 1 starts with less disabled and shows at most 4 cards
    const todoCol = document.querySelector('.rm-col[data-status="todo"]')!
    const todoCards = Array.from(todoCol.querySelectorAll<HTMLElement>('.rm-card'))
    const todoMore = todoCol.querySelector('.rm-more') as HTMLButtonElement
    const todoLess = todoCol.querySelector('.rm-less') as HTMLButtonElement
    if (todoCards.length > 4) {
      expect(todoCards.filter((c) => !c.hidden)).toHaveLength(4)
      expect(todoLess.disabled).toBe(true)
      expect(todoMore.disabled).toBe(false)
      todoMore.click()
      expect(todoLess.disabled).toBe(false)
      expect(todoCards.slice(0, 4).every((c) => c.hidden)).toBe(true)
      expect(todoCards.slice(4, 8).some((c) => !c.hidden)).toBe(true)
      expect(todoCol.querySelector('.rm-col-shown')?.textContent).toContain('2/')
    }
  })
})
