import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { contributeCopy, exportContribute } from '../../../scripts/dev/contribute-page.mjs'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'

describe('public contribution guide', () => {
  it('covers every UI locale with localized contributor instructions', () => {
    expect(Object.keys(contributeCopy).sort()).toEqual(Object.keys(LANG_FLAGS).sort())
    for (const labels of Object.values(contributeCopy)) {
      expect(labels).toHaveLength(22)
      expect(labels.every(label => label.length > 0)).toBe(true)
      expect(labels[7]).toContain('npm run -s kanban -- next')
      expect(labels[7]).toContain('npm run tracker:sync')
      expect(labels[7]).toContain('npm run verify')
      expect(labels[6]).toContain('POLIGLOTTA_TOKEN')
      expect(labels[17]).toContain('POLIGLOTTA_TOKEN')
    }
    expect(new Set(Object.values(contributeCopy).map(labels => labels[7])).size).toBe(15)
  })

  it('renders the localized guide with copyable prompt, API setup, and working page links', async () => {
    await exportContribute('.')
    const html = readFileSync('dist/contribute/index.html', 'utf8')
    expect(html).toContain('data-localized-page')
    expect(html).toContain('poliglotta:language')
    expect(html).toContain('id="contribute-copy"')
    expect(html).toContain('id="contribute-api-copy"')
    expect(html).toContain('id="contribute-token-input"')
    expect(html).toContain('navigator.clipboard.writeText')
    expect(html).toContain('class="code-copy-btn"')
    expect(html).toContain('class="logo-p"')
    expect(html).not.toContain('vesta-learning/poliglotta ↗')
    expect(html).not.toContain('GitHub · Fork')
    expect(html).toContain('Authorization: Bearer')
    expect(html).toContain('../api/index.html')
    expect(html).toContain('CONTRIBUTING.md')
  })
})
