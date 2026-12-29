import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SLUGS = [
  { slug: 'be-positive', hash: '5ff0fa0e673ece0b' },
  { slug: 'be-negative', hash: '977e76ae8acf154b' },
  { slug: 'be-questions', hash: '55852362b6269abe' },
]
const LOCALES = ['nl', 'pl'] as const

const quoteLines = (md: string) => md.split(/\r?\n/).filter((line) => line.startsWith('> '))

describe('Dutch (nl) and Polish (pl) A1 be explanation drafts', () => {
  it('preserves frontmatter hashes, draft status, exact English > examples, and LTR safety', () => {
    for (const locale of LOCALES) {
      for (const { slug, hash } of SLUGS) {
        const srcPath = `content/en/in/en/taxonomy/foundations/${slug}.md`
        const dstPath = `sources/en/translations/${locale}/items/${slug}.md`
        expect(existsSync(dstPath), `missing ${dstPath}`).toBe(true)

        const src = readFileSync(srcPath, 'utf8')
        const dst = readFileSync(dstPath, 'utf8')

        expect(dst).toMatch(new RegExp(`^source_hash: ${hash}$`, 'm'))
        expect(dst).toMatch(new RegExp(`^item: ${slug}$`, 'm'))
        expect(dst).toMatch(/^status: draft$/m)
        expect(dst).toMatch(/^title: .+$/m)
        expect(dst).not.toMatch(/^>\s*\[!/m)
        expect(dst).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/)

        expect(quoteLines(dst), `${dstPath} quotes drift`).toEqual(quoteLines(src))
      }
    }
  })

  it('records Dutch and Polish draft attribution in sources/en/SOURCES.md', () => {
    const sourcesMd = readFileSync('sources/en/SOURCES.md', 'utf8')
    expect(sourcesMd).toContain('Dutch')
    expect(sourcesMd).toContain('Polish')
    expect(sourcesMd).toContain('CC BY 4.0')
    expect(sourcesMd).toContain('source_hash')
  })
})
