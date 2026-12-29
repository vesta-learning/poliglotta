// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { buildSiteFooterLinks } from '../../../scripts/ui/html.mjs'

const STATIC_PUBLIC_PAGES = [
  'dist/index.html',
  'dist/en/index.html',
  'dist/de/index.html',
  'dist/downloads/index.html',
  'dist/roadmap/index.html',
  'dist/contribute/index.html',
  'dist/licenses/index.html',
  'dist/mission/index.html',
  'dist/api/index.html',
  'dist/account/index.html',
  'dist/dashboard/index.html',
  'dist/project/index.html',
  'dist/resources/index.html',
  'dist/rules/index.html',
]

function footerHrefs(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.querySelectorAll('footer.site-footer a.footer-link')).map(
    (a) => a.getAttribute('href') || '',
  )
}

test('static public pages share consistent footer links with zero private admin leakage', () => {
  for (const page of STATIC_PUBLIC_PAGES) {
    expect(existsSync(page), `missing built page: ${page}`).toBe(true)
    const html = readFileSync(page, 'utf8')
    const hrefs = footerHrefs(html)
    expect(hrefs.length, `${page} footer link count`).toBeGreaterThanOrEqual(3)
    for (const href of hrefs) {
      expect(href, `${page} invalid href`).not.toBe('')
      expect(href, `${page} leaked admin route`).not.toMatch(/^\/admin\b|\/verdicts\b|polyglotta-editor/)
    }
    expect(
      hrefs.some((h) => h.includes('licenses')),
      `${page} missing licenses link in footer: ${hrefs.join(', ')}`,
    ).toBe(true)
    expect(
      hrefs.some((h) => h.includes('github.com/vesta-learning/poliglotta')),
      `${page} missing GitHub link in footer`,
    ).toBe(true)
  }
})

test('staff and public buildSiteFooterLinks expose matching destinations without private routes', () => {
  const publicLinks = buildSiteFooterLinks('')
  const staffLinks = buildSiteFooterLinks('https://poliglotta.org')
  expect(publicLinks.length).toBe(staffLinks.length)
  for (const link of [...publicLinks, ...staffLinks]) {
    expect(link.href).not.toMatch(/^\/admin\b|\/verdicts\b|polyglotta-editor/)
  }
  expect(staffLinks.some((l) => l.href.startsWith('https://poliglotta.org/project'))).toBe(true)
  expect(staffLinks.some((l) => l.href.startsWith('https://poliglotta.org/resources'))).toBe(true)
  expect(staffLinks.some((l) => l.href.startsWith('https://poliglotta.org/rules'))).toBe(true)
  expect(staffLinks.some((l) => l.href.startsWith('https://poliglotta.org/licenses'))).toBe(true)
  expect(staffLinks.some((l) => l.href.includes('github.com/vesta-learning/poliglotta'))).toBe(true)
})

test('studio client constructs matching footer links including German level pages', () => {
  const src = readFileSync('scripts/studio/client.js', 'utf8')
  for (const marker of ['projLink', 'resLink', 'rulesLink', 'licenseLink', 'ghLink', 'authorLink']) {
    expect(src, `missing Studio footer link: ${marker}`).toContain(marker)
  }
  expect(existsSync('dist/en/a1/index.html')).toBe(true)
  expect(existsSync('dist/de/a1/index.html')).toBe(true)
})

test('every surface consumes FOOTER_CSS from scripts/ui/footer-css.mjs with zero duplicated rules', () => {
  const footerCss = readFileSync('scripts/ui/footer-css.mjs', 'utf8')
  expect(footerCss).toContain('container-type: inline-size;')
  expect(footerCss).toContain('flex-wrap: nowrap;')
  expect(footerCss).toContain('grid-template-columns: repeat(3, minmax(0, max-content));')

  for (const consumer of [
    'scripts/ui/assets.mjs',
    'apps/site/src/layouts/Base.astro',
  ]) {
    expect(readFileSync(consumer, 'utf8'), consumer).toContain('FOOTER_CSS')
  }

  for (const forbidden of [
    'scripts/ui/shell.css',
    'scripts/ui/controls.css',
    'scripts/landing/home.css',
    'scripts/studio/portal.css',
    'scripts/studio/studio.css',
    'apps/site/src/stili/globale.css',
    'apps/admin/src/index.ts',
  ]) {
    const src = readFileSync(forbidden, 'utf8')
    expect(src, `duplicated footer CSS in ${forbidden}`).not.toMatch(/^\s*\.site-footer\s*[,{]|^\s*\.footer-links\s*[,{]/m)
  }
})
