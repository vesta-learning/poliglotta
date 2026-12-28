import { beforeAll, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { exportRoadmap } from '../../../scripts/dev/render-roadmap.mjs'

beforeAll(async () => {
  if (!existsSync('dist/roadmap/index.html')) {
    await exportRoadmap('.')
  }
})

describe('roadmap compaction and priority filter', () => {
  it('configures compact initial batching, collapse button, status text, and priority filter in source and HTML', () => {
    const src = readFileSync('scripts/dev/render-roadmap.mjs', 'utf8')
    const html = readFileSync('dist/roadmap/index.html', 'utf8')
    const tasks = JSON.parse(readFileSync('dist/roadmap/tasks.json', 'utf8'))

    expect(src).toContain('const pageSize = 4')
    expect(src).toContain('function readFiltersFromUrl()')
    expect(src).not.toContain('innerHTML')

    expect(html).not.toContain('innerHTML')
    expect(html).toContain(';\n(function () {')
    expect(html).toContain('const pageSize = 4')
    expect(html).toContain('id="rm-prio"')
    expect(html).toContain('class="rm-select-wrap"')
    expect(html).toContain('class="rm-select-icon"')
    expect(html).toContain('class="rm-btn-icon"')
    expect(html).toContain('data-icon="high">Alta</option>')
    expect(html).toContain('data-icon="medium">Media</option>')
    expect(html).toContain('data-icon="low">Bassa</option>')
    expect(html).toContain('class="rm-col-actions"')
    expect(html).toContain('class="rm-more"')
    expect(html).toContain('class="rm-less"')
    expect(html).toContain('class="rm-col-shown"')
    expect(html).toMatch(/<meta name="date" content="[^"]+">/)

    const prioAttrs = html.match(/<article class="rm-card" id="[^"]+" data-area="[^"]+" data-priority="[^"]+">/g)
    expect(prioAttrs).toHaveLength(tasks.length)
  })
})

describe('controls safe areas and mobile dock compaction', () => {
  it('uses env(safe-area-inset-*) and compacts floating controls below 30rem', () => {
    const css = readFileSync('scripts/ui/controls.css', 'utf8')

    expect(css).toContain('env(safe-area-inset-left)')
    expect(css).toContain('env(safe-area-inset-bottom)')
    expect(css).toContain('env(safe-area-inset-top)')
    expect(css).toContain('env(safe-area-inset-right)')
    expect(css).toContain('@media (max-width: 30rem)')
    expect(css).toMatch(/calc\(100%\s*-\s*5\.[78]rem\)/)
    expect(css).toMatch(/width:\s*2\.4rem;/)
    expect(css).toMatch(/height:\s*2\.4rem;/)
  })
})

it('links to a dedicated contribution guide and reports counts instead of readiness claims', () => {
  const html = readFileSync('dist/roadmap/index.html', 'utf8')
  expect(html).toContain('id="contribute" class="rm-contribute" href="../contribute/index.html"')
  expect(html).toContain('Voglio contribuire')
  expect(html).toContain('class="rm-track"')
  expect(html).not.toContain('Completo al 100%')
  expect(html).not.toContain('Prompt copia-incolla')
})
