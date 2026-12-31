import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extractMarkdownSources } from '../../../scripts/studio/rich-content.js'

describe('SEO artifacts, landing isolation, GDPR notice, and 15-locale rich content', () => {
  it('generates robots.txt, sitemap.xml, and branded 404.html in dist/', () => {
    expect(existsSync('dist/robots.txt')).toBe(true)
    const robots = readFileSync('dist/robots.txt', 'utf8')
    expect(robots).toContain('Sitemap: https://poliglotta.org/sitemap.xml')
    expect(robots).toContain('Disallow: /dashboard/')

    expect(existsSync('dist/sitemap.xml')).toBe(true)
    const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    for (const url of [
      'https://poliglotta.org/',
      'https://poliglotta.org/en/a1/',
      'https://poliglotta.org/governance/',
      'https://poliglotta.org/rules/',
      'https://poliglotta.org/downloads/',
    ]) {
      expect(sitemap, url).toContain(`<loc>${url}</loc>`)
    }

    expect(existsSync('dist/404.html')).toBe(true)
    expect(readFileSync('dist/404.html', 'utf8')).toContain('404')
  })

  it('includes meta description, canonical link, and JSON-LD without leaking admin strings on landing', () => {
    const home = readFileSync('dist/index.html', 'utf8')
    expect(home).toContain('<meta name="description"')
    expect(home).toContain('<link rel="canonical" href="https://poliglotta.org/">')
    expect(home).toContain('application/ld+json')
    expect(home).toContain('"@type":"WebSite"')
    expect(home).toContain('class="hero-summary"')
    expect(home).toContain('class="planned-courses"')
    expect(home).not.toMatch(/Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i)

    const enCourse = readFileSync('dist/en/index.html', 'utf8')
    expect(enCourse).toContain('<link rel="canonical" href="https://poliglotta.org/en/">')
    expect(enCourse).toContain('"@type":"Course"')

    const deCourse = readFileSync('dist/de/index.html', 'utf8')
    expect(deCourse).toContain('<link rel="canonical" href="https://poliglotta.org/de/">')
    expect(deCourse).toContain('"@type":"Course"')
  })

  it('ships GDPR controller, legal bases, retention, subprocessors, and age details on /rules/', () => {
    const rules = readFileSync('dist/rules/index.html', 'utf8')
    expect(rules).toContain('Pierpaolo Spadafora')
    expect(rules).toContain('mailto:privacy@poliglotta.org')
    expect(rules).not.toContain('security/advisories/new')
    expect(rules).toContain('Art. 6(1)(b)')
    expect(rules).toContain('Cloudflare')
    expect(rules).toContain('DPA')
    expect(rules).toContain('14+')

    const teachers = readFileSync('dist/teachers/index.html', 'utf8')
    expect(teachers).toContain('mailto:teachers@poliglotta.org')
    expect(teachers).toContain('CC BY 4.0')
    expect(teachers).toContain('../dashboard/index.html')
  })

  it('externalizes account.js into a hashed asset on landing and course catalog pages', () => {
    for (const [page, expectedPrefix] of [
      ['dist/index.html', 'assets/account.'],
      ['dist/en/index.html', '../assets/account.'],
      ['dist/de/index.html', '../assets/account.'],
    ]) {
      const html = readFileSync(page, 'utf8')
      expect(html, page).toMatch(new RegExp(`src="${expectedPrefix.replaceAll('.', '\\.')}[a-f0-9]{12}\\.js" defer`))
    }
  })

  it('extracts Markdown Sources headings across non-IT/EN locales', () => {
    expect(extractMarkdownSources('## Quellen\n- [DW](https://learngerman.dw.com) — A1')).toHaveLength(1)
    expect(extractMarkdownSources('## المصادر\n- [CEFR](https://www.coe.int) — A1')).toHaveLength(1)
    expect(extractMarkdownSources('## 出典\n- [CEFR](https://www.coe.int) — A1')).toHaveLength(1)
    expect(extractMarkdownSources('## 来源\n- [CEFR](https://www.coe.int) — A1')).toHaveLength(1)
  })
})
