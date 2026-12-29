import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../..')
const LOCALES = ['ja', 'pt', 'ar', 'zh'] as const
const SLUGS = ['be-positive', 'be-negative', 'be-questions'] as const
const EXPECTED_HASHES: Record<(typeof SLUGS)[number], string> = {
  'be-positive': '5ff0fa0e673ece0b',
  'be-negative': '977e76ae8acf154b',
  'be-questions': '55852362b6269abe',
}

function parseFrontmatter(md: string): Record<string, string> {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return {}
  const out: Record<string, string> = {}
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx < 0) continue
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
  }
  return out
}

function extractQuotes(md: string): string[] {
  return md
    .split(/\r?\n/)
    .filter((line) => line.startsWith('> '))
    .map((line) => line.trim())
}

describe('A1 be explanation translation drafts (ja, pt, ar, zh)', () => {
  for (const slug of SLUGS) {
    const enSource = readFileSync(
      resolve(ROOT, `content/en/in/en/taxonomy/foundations/${slug}.md`),
      'utf8',
    )
    const enQuotes = extractQuotes(enSource)

    for (const locale of LOCALES) {
      it(`${locale}/${slug}.md preserves frontmatter, source_hash, English quotes, and structure`, () => {
        const text = readFileSync(
          resolve(ROOT, `sources/en/translations/${locale}/items/${slug}.md`),
          'utf8',
        )
        const fm = parseFrontmatter(text)
        expect(fm.source_hash).toBe(EXPECTED_HASHES[slug])
        expect(fm.item).toBe(slug)
        expect(fm.status).toBe('draft')
        expect((fm.title || '').length).toBeGreaterThan(0)
        if (locale === 'ar') {
          expect(fm.dir).toBe('rtl')
        }

        // Exact English examples preserved verbatim and in order
        expect(extractQuotes(text)).toEqual(enQuotes)

        // Markdown table present
        expect(text).toMatch(/^\|.+\|$/m)
        expect(text).toMatch(/^\|(?:---\|)+$/m)

        // Standalone callouts / short answers without leading '> '
        if (slug === 'be-positive') expect(text).toMatch(/^\[!TIP\]/m)
        if (slug === 'be-negative') expect(text).toMatch(/^\[!WARNING\]/m)
        if (slug === 'be-questions') expect(text).toMatch(/^- /m)
        expect(text).not.toMatch(/^>\s*\[!/m)
      })
    }
  }
})
