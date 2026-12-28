// @vitest-environment happy-dom
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { groupBy, installCompatPolyfills, sortedCopy } from '../../../scripts/ui/compat.js'
import { el, svgEl, trapFocus } from '../../../scripts/ui/dom.js'

describe('cross-browser compatibility, shared DOM helpers, a11y baseline, and DE stubs', () => {
  it('provides groupBy, sortedCopy, and safe non-enumerable polyfills when missing', () => {
    const grouped = groupBy(['a1', 'a2', 'b1'], (s) => s[0]!)
    expect(grouped.get('a')).toEqual(['a1', 'a2'])
    expect(grouped.get('b')).toEqual(['b1'])

    const orig = [3, 1, 2]
    const sorted = sortedCopy(orig, (a, b) => a - b)
    expect(sorted).toEqual([1, 2, 3])
    expect(orig).toEqual([3, 1, 2])

    const origGroupBy = (Map as unknown as Record<string, unknown>).groupBy
    const origToSorted = (Array.prototype as unknown as Record<string, unknown>).toSorted
    try {
      delete (Map as unknown as Record<string, unknown>).groupBy
      delete (Array.prototype as unknown as Record<string, unknown>).toSorted
      installCompatPolyfills()
      const mg = (Map as unknown as { groupBy: typeof groupBy }).groupBy([1, 2, 3, 4], (n) => (n % 2 === 0 ? 'e' : 'o'))
      expect(mg.get('e')).toEqual([2, 4])
      const ts = ([3, 1, 2] as unknown as { toSorted: (fn: (a: number, b: number) => number) => number[] }).toSorted((a, b) => a - b)
      expect(ts).toEqual([1, 2, 3])
    } finally {
      if (origGroupBy) Object.defineProperty(Map, 'groupBy', { value: origGroupBy, configurable: true, writable: true })
      else delete (Map as unknown as Record<string, unknown>).groupBy
      if (origToSorted) Object.defineProperty(Array.prototype, 'toSorted', { value: origToSorted, configurable: true, writable: true })
      else delete (Array.prototype as unknown as Record<string, unknown>).toSorted
    }
  })

  it('builds safe DOM and SVG elements without innerHTML and removes ES2023 calls from client bundles', () => {
    const wrap = document.createElement('div')
    const p = el(wrap, 'p', 'Ciao <script>', 'lead')
    expect(p.textContent).toBe('Ciao <script>')
    expect(p.className).toBe('lead')

    const icon = svgEl(['M5 12h14', ['circle', { cx: 12, cy: 12, r: 3 }]], 'ico', { width: 16, height: 16 })
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.querySelectorAll('path').length).toBe(1)
    expect(icon.querySelectorAll('circle').length).toBe(1)

    for (const file of [
      'scripts/ui/compat.js',
      'scripts/ui/dom.js',
      'scripts/studio/client.js',
      'scripts/studio/scorecard.js',
      'scripts/studio/session.js',
      'scripts/studio/assessment.js',
      'scripts/studio/contributions.js',
    ]) {
      const src = readFileSync(file, 'utf8')
      if (file === 'scripts/ui/compat.js') continue
      expect(src, `Unexpected Map.groupBy in ${file}`).not.toContain('Map.groupBy(')
      expect(src, `Unexpected .toSorted( in ${file}`).not.toContain('.toSorted(')
    }
    expect(readFileSync('scripts/ui/compat.js', 'utf8')).not.toMatch(/innerHTML/)
    expect(readFileSync('scripts/ui/dom.js', 'utf8')).not.toMatch(/innerHTML/)
  })

  it('ships skip-links, main landmarks, forced-colors rules, and lightweight DE A2-C2 stubs', () => {
    const css = readFileSync('scripts/ui/components.css', 'utf8')
    expect(css).toContain('.skip-link')
    expect(css).toContain('@media (forced-colors: active)')
    expect(css).toContain(':focus-visible')

    for (const page of [
      'dist/index.html',
      'dist/en/index.html',
      'dist/en/a1/index.html',
      'dist/account/index.html',
    ]) {
      const html = readFileSync(page, 'utf8')
      expect(html, `Missing skip-link in ${page}`).toContain('class="skip-link"')
      expect(html, `Missing main-content landmark in ${page}`).toContain('id="main-content"')
    }

    for (const lvl of ['a2', 'b1', 'b2', 'c1', 'c2']) {
      const stubPath = `dist/de/${lvl}/index.html`
      expect(existsSync(stubPath), `Missing DE stub ${stubPath}`).toBe(true)
      const size = statSync(stubPath).size
      expect(size, `DE stub ${stubPath} should be lightweight (< 150 KB)`).toBeLessThan(150_000)
      expect(readFileSync(stubPath, 'utf8')).not.toContain('id="data"')
    }
  })

  it('traps modal focus, externalizes hashed Studio assets, ships noscript/schemas/baseline migration', async () => {
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()

    const dialog = document.createElement('div')
    const b1 = el(dialog, 'button', 'One')
    const b2 = el(dialog, 'button', 'Two')
    document.body.append(dialog)
    const release = trapFocus(dialog, trigger)
    b2.focus()
    const tabEvt = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    dialog.dispatchEvent(tabEvt)
    expect(tabEvt.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(b1)

    const shiftTabEvt = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    dialog.dispatchEvent(shiftTabEvt)
    expect(shiftTabEvt.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(b2)
    release()
    expect(document.activeElement).toBe(trigger)

    const assets = readdirSync('dist/assets')
    const cssFile = assets.find((f) => /^studio\.[a-f0-9]{12}\.css$/.test(f))
    const jsFile = assets.find((f) => /^studio-client\.[a-f0-9]{12}\.js$/.test(f))
    expect(cssFile, 'missing hashed studio CSS').toBeTruthy()
    expect(jsFile, 'missing hashed studio JS').toBeTruthy()

    const enA1 = readFileSync('dist/en/a1/index.html', 'utf8')
    const deA1 = readFileSync('dist/de/a1/index.html', 'utf8')
    expect(enA1).toContain(`/assets/${cssFile}`)
    expect(enA1).toContain(`/assets/${jsFile}`)
    expect(enA1).toContain('<noscript class="pg-noscript">')
    expect(deA1).toContain(`/assets/${cssFile}`)
    expect(deA1).toContain(`/assets/${jsFile}`)
    expect(statSync('dist/de/a1/index.html').size).toBeLessThan(150_000)

    const headers = readFileSync('dist/_headers', 'utf8')
    expect(headers).toContain('/downloads/review-index.json')
    expect(headers).toContain('/downloads/exercise-index.json')
    expect(headers).toContain('/assets/*')
    expect(headers).toContain('immutable')

    for (const s of ['assessment-bank.schema.json', 'level-modules.schema.json', 'progress-backup.schema.json']) {
      expect(existsSync(`schemas/${s}`), `missing schemas/${s}`).toBe(true)
    }
    expect(existsSync('apps/admin/migrations/0001_initial_schema.sql')).toBe(true)
    expect(existsSync('apps/admin/migrations/0002_user_xp_snapshots.sql')).toBe(true)
    expect(readFileSync('apps/admin/schema.sql', 'utf8')).toContain('user_xp_snapshots')
    expect(existsSync('SECURITY.md')).toBe(true)
    const secTxt = readFileSync('dist/.well-known/security.txt', 'utf8')
    expect(secTxt).toContain('https://github.com/vesta-learning/poliglotta/security/advisories/new')
    expect(secTxt).toContain('Canonical: https://poliglotta.org/.well-known/security.txt')

    const govHtml = readFileSync('dist/governance/index.html', 'utf8')
    expect(govHtml).toContain('Trasparenza in tempo reale')
    expect(govHtml).toContain('study_xp')
    expect(govHtml).toContain('180')

    const { SKIP_LINK_I18N } = await import('../../../scripts/ui/locales-meta.js')
    expect(Object.keys(SKIP_LINK_I18N).length).toBe(15)

    expect(existsSync('dist/leaderboard/index.html')).toBe(true)
    const lbHtml = readFileSync('dist/leaderboard/index.html', 'utf8')
    expect(lbHtml).toContain('id="leaderboard-root"')
    expect(lbHtml).toContain('lb-podium')
    expect(readFileSync('scripts/studio/admin-server.mjs', 'utf8')).toContain("path === '/pierspad.webp'")
  })

  it('meets WCAG 2.2 AA (>= 4.5:1) contrast across light, paper, and night themes and CEFR accents', () => {
    const tokensCss = readFileSync('scripts/ui/tokens.css', 'utf8')
    const parseVars = (selector: string): Record<string, string> => {
      const idx = tokensCss.indexOf(selector)
      expect(idx, `Missing theme block ${selector}`).toBeGreaterThanOrEqual(0)
      const open = tokensCss.indexOf('{', idx)
      const close = tokensCss.indexOf('}', open)
      const block = tokensCss.slice(open + 1, close)
      const vars: Record<string, string> = {}
      for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
        vars[m[1]!] = m[2]!
      }
      return vars
    }
    const luminance = (hex: string): number => {
      const h = hex.replace('#', '')
      const [r, g, b] = [0, 2, 4].map((i) => {
        const c = parseInt(h.slice(i, i + 2), 16) / 255
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const contrast = (a: string, b: string): number => {
      const la = luminance(a)
      const lb = luminance(b)
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
    }

    const fgTokens = [
      '--ink',
      '--brand',
      '--accent',
      '--muted',
      '--good',
      '--bad',
      '--cefr-a1',
      '--cefr-a2',
      '--cefr-b1',
      '--cefr-b2',
      '--cefr-c1',
      '--cefr-c2',
    ]
    for (const theme of ['light', 'paper', 'night']) {
      const vars = parseVars(`:root[data-theme='${theme}']`)
      for (const bg of ['--paper', '--card']) {
        for (const fg of fgTokens) {
          const ratio = contrast(vars[fg]!, vars[bg]!)
          expect(ratio, `${theme} ${fg} (${vars[fg]}) on ${bg} (${vars[bg]})`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('supports prefers-reduced-transparency and clean CC BY 4.0 @media print stylesheets', () => {
    for (const file of [
      'scripts/ui/shell.css',
      'scripts/ui/controls.css',
      'scripts/ui/components.css',
      'scripts/studio/portal.css',
      'apps/site/src/stili/globale.css',
    ]) {
      expect(readFileSync(file, 'utf8'), `Missing prefers-reduced-transparency in ${file}`).toContain(
        '@media (prefers-reduced-transparency: reduce)',
      )
    }

    const shellCss = readFileSync('scripts/ui/shell.css', 'utf8')
    expect(shellCss).toContain('@media print')
    expect(shellCss).toContain('.reading-dock')
    expect(shellCss).toContain('.account-drawer')
    expect(shellCss).toContain('.site-footer')

    const studioCss = readFileSync('scripts/studio/studio.css', 'utf8')
    expect(studioCss).toContain('@media print')
    expect(studioCss).toContain('.vocab-table')
    expect(studioCss).toContain('.grammar-table')
    expect(studioCss).toContain('.study-search')
    expect(studioCss).toContain('break-inside: avoid')
    expect(studioCss).toContain('CC BY 4.0')
  })
})
