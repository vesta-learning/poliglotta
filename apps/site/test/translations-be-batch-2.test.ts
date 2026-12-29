import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '../../..')

const BE_LOCALES = ['hi', 'ko', 'ru', 'tr'] as const
const BE_SLUGS = ['be-positive', 'be-negative', 'be-questions'] as const
const BE_HASHES: Record<(typeof BE_SLUGS)[number], string> = {
  'be-positive': '251bc823124954f7',
  'be-negative': '6bf1a32299f19b37',
  'be-questions': '1db7c57d3d4bec20',
}

const PT_BATCH_2_SLUGS = ['articles-basic', 'adjectives', 'basic-linkers'] as const
const PT_BATCH_2_HASHES: Record<(typeof PT_BATCH_2_SLUGS)[number], string> = {
  'articles-basic': 'cef7cc81d6cebb90',
  adjectives: '61edad5c0d68b226',
  'basic-linkers': '363fdcd7bbe662f7',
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

describe('A1 be explanation translation drafts (hi, ko, ru, tr)', () => {
  for (const slug of BE_SLUGS) {
    const enSource = readFileSync(
      resolve(ROOT, `content/en/in/en/taxonomy/foundations/${slug}.md`),
      'utf8',
    )
    const enQuotes = extractQuotes(enSource)

    for (const locale of BE_LOCALES) {
      it(`${locale}/${slug}.md preserves frontmatter, source_hash, English quotes, and structure`, () => {
        const text = readFileSync(
          resolve(ROOT, `sources/en/translations/${locale}/items/${slug}.md`),
          'utf8',
        )
        const fm = parseFrontmatter(text)
        expect(fm.source_hash).toBe(BE_HASHES[slug])
        expect(fm.item).toBe(slug)
        expect(fm.status).toBe('draft')
        expect((fm.title || '').length).toBeGreaterThan(0)

        expect(extractQuotes(text)).toEqual(enQuotes)
        expect(text).toMatch(/^\|.+\|$/m)
        expect(text).toMatch(/^\|---\|/m)

        if (slug === 'be-positive') expect(text).toMatch(/^\[!TIP\]/m)
        if (slug === 'be-negative') expect(text).toMatch(/^\[!WARNING\]/m)
        if (slug === 'be-questions') expect(text).toMatch(/^- /m)
        expect(text).not.toMatch(/^>\s*\[!/m)
      })
    }
  }
})

describe('A1 multilingual batch 2 explanation drafts (articles-basic, adjectives, basic-linkers)', () => {
  for (const slug of PT_BATCH_2_SLUGS) {
    const enSource = readFileSync(
      resolve(ROOT, `content/en/in/en/taxonomy/foundations/${slug}.md`),
      'utf8',
    )
    const enQuotes = extractQuotes(enSource)

    for (const locale of ['pt','ar','hi','ja','ko','nl','pl','ru','tr','zh']) it(`${locale}/${slug}.md preserves frontmatter, source_hash, English quotes, and structure`, () => {
      const text = readFileSync(
        resolve(ROOT, `sources/en/translations/${locale}/items/${slug}.md`),
        'utf8',
      )
      const fm = parseFrontmatter(text)
      expect(fm.source_hash).toBe(PT_BATCH_2_HASHES[slug])
      expect(fm.item).toBe(slug)
      expect(fm.status).toBe('draft')
      expect((fm.title || '').length).toBeGreaterThan(0)

      expect(extractQuotes(text)).toEqual(enQuotes)
      expect(text).toMatch(/^\|.+\|$/m)
      expect(text).toMatch(/^\|---\|/m)
      expect(text).toMatch(/^- /m)

      if (slug === 'articles-basic') {
        expect(text).toMatch(/^\[!WARNING\]/m)
        expect(text).toMatch(/^\[!COMPARE\]/m)
      }
      if (slug === 'adjectives') {
        expect(text).toMatch(/^\[!WARNING\]/m)
      }
      if (slug === 'basic-linkers') {
        expect(text).toMatch(/^\[!COMPARE\]/m)
      }
      expect(text).not.toMatch(/^>\s*\[!/m)
    })
  }
})
