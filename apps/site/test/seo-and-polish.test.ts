import { existsSync, readdirSync, readFileSync } from 'node:fs'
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

  it('ships universal SEO metadata, noindex gates, externalized heavy bundles, and clean Permissions-Policy', () => {
    for (const [page, canonical] of [
      ['dist/teachers/index.html', 'https://poliglotta.org/teachers/'],
      ['dist/governance/index.html', 'https://poliglotta.org/governance/'],
      ['dist/mission/index.html', 'https://poliglotta.org/mission/'],
      ['dist/rules/index.html', 'https://poliglotta.org/rules/'],
      ['dist/downloads/index.html', 'https://poliglotta.org/downloads/'],
      ['dist/contribute/index.html', 'https://poliglotta.org/contribute/'],
      ['dist/accessibility/index.html', 'https://poliglotta.org/accessibility/'],
      ['dist/roadmap/index.html', 'https://poliglotta.org/roadmap/'],
      ['dist/anki-guide/index.html', 'https://poliglotta.org/anki-guide/'],
      ['dist/api/index.html', 'https://poliglotta.org/api/'],
      ['dist/leaderboard/index.html', 'https://poliglotta.org/leaderboard/'],
      ['dist/leagues/index.html', 'https://poliglotta.org/leagues/'],
    ]) {
      const html = readFileSync(page, 'utf8')
      expect(html, `${page} description`).toContain('<meta name="description"')
      expect(html, `${page} canonical`).toContain(`<link rel="canonical" href="${canonical}">`)
    }

    for (const page of ['dist/account/index.html', 'dist/dashboard/index.html', 'dist/404.html']) {
      expect(readFileSync(page, 'utf8'), `${page} noindex`).toContain('<meta name="robots" content="noindex">')
    }

    expect(readFileSync('dist/account/index.html', 'utf8')).toMatch(/src="\.\.\/assets\/account-page\.[a-f0-9]{12}\.js" defer/)
    expect(readFileSync('dist/dashboard/index.html', 'utf8')).toMatch(/src="\.\.\/assets\/staff-page\.[a-f0-9]{12}\.js" defer/)
    expect(readFileSync('dist/leaderboard/index.html', 'utf8')).toMatch(/src="\.\.\/assets\/leaderboard-page\.[a-f0-9]{12}\.js" defer/)
    expect(readFileSync('dist/en/placement/index.html', 'utf8')).toMatch(/src="\.\.\/\.\.\/assets\/placement-client\.[a-f0-9]{12}\.js" defer/)

    for (const page of [
      'dist/index.html',
      'dist/en/index.html',
      'dist/de/index.html',
      'dist/teachers/index.html',
      'dist/account/index.html',
      'dist/dashboard/index.html',
      'dist/downloads/index.html',
    ]) {
      expect(readFileSync(page, 'utf8'), `${page} shared-ui CSS`).toMatch(/href="[^"]*assets\/shared-ui\.[a-f0-9]{12}\.css"/)
    }

    const assetEntries = readdirSync('dist/assets')
    expect(assetEntries.filter((f) => /^account\.[a-f0-9]{12}\.js$/.test(f))).toHaveLength(1)
    expect(assetEntries.filter((f) => /^shared-ui\.[a-f0-9]{12}\.css$/.test(f))).toHaveLength(1)

    expect(readFileSync('dist/index.html', 'utf8').length).toBeLessThan(90_000)
    expect(readFileSync('dist/account/index.html', 'utf8').length).toBeLessThan(80_000)
    expect(readFileSync('dist/dashboard/index.html', 'utf8').length).toBeLessThan(75_000)
    expect(readFileSync('dist/leaderboard/index.html', 'utf8').length).toBeLessThan(65_000)
    expect(readFileSync('dist/en/placement/index.html', 'utf8').length).toBeLessThan(560_000)

    const headers = readFileSync('dist/_headers', 'utf8')
    expect(headers).not.toContain('interest-cohort=()')
    expect(headers).toContain('Permissions-Policy: camera=(), microphone=(), geolocation=()')
    expect(headers).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains')
    expect(headers).toContain("form-action 'self'")
  })
})
