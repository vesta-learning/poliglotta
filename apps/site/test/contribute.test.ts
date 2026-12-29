import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { contributeCopy, exportContribute } from '../../../scripts/dev/contribute-page.mjs'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'

describe('public contribution guide', () => {
  it('covers every UI locale with localized contributor instructions', () => {
    expect(Object.keys(contributeCopy).sort()).toEqual(Object.keys(LANG_FLAGS).sort())
    for (const labels of Object.values(contributeCopy)) {
      expect(labels).toHaveLength(29)
      expect(labels.every(label => label.length > 0)).toBe(true)
      expect(labels[25]).toContain('npm run -s kanban -- next')
      expect(labels[25]).toContain('npm run tracker:sync')
      expect(labels[25]).toContain('npm run verify')
      expect(labels[15]).toContain('POLIGLOTTA_TOKEN')
      expect(labels[23]).toContain('POLIGLOTTA_TOKEN')
    }
    expect(new Set(Object.values(contributeCopy).map(labels => labels[25])).size).toBe(15)
  })

  it('renders 4 localized cards with GitHub clone icon, token button, non-linked guide URL, and LLM card', async () => {
    await exportContribute('.')
    const html = readFileSync('dist/contribute/index.html', 'utf8')
    expect(html).toContain('data-localized-page')
    expect(html).toContain('poliglotta:language')
    expect(html.match(/class="contribute-card"/g)?.length).toBe(4)
    expect(html).toContain('id="contribute-copy"')
    expect(html).toContain('id="contribute-api-copy"')
    expect(html).toContain('id="contribute-token-input"')
    expect(html).toContain('navigator.clipboard.writeText')
    expect(html).toContain('class="code-copy-btn"')
    const mainHtml = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
    expect(mainHtml).not.toContain('class="logo-p"')
    expect(mainHtml).toContain('href="https://github.com/vesta-learning/poliglotta"')
    expect(mainHtml).toContain('12 2C6.48 2 2 6.58 2 12.23')
    expect(html).not.toContain('vesta-learning/poliglotta ↗')
    expect(html).not.toContain('GitHub · Fork')
    expect(html).toContain('Authorization: Bearer')
    expect(html).toContain('../api/index.html')
    expect(html).toContain('../account/index.html')
    expect(html).toContain('../roadmap/index.html')
    expect(html).toContain('CONTRIBUTING.md')
    expect(html).toContain('https://staff.poliglotta.org/api/contrib/guide')
    expect(html).not.toContain('<a href="https://staff.poliglotta.org/api/contrib/guide"')
  })
})
