import { readFileSync } from 'node:fs'
import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'

const languageJs = readFileSync('scripts/landing/language.js', 'utf8')

function runLandingScript(url: string, bodyHtml: string) {
  const win = new Window({ url })
  const doc = win.document
  doc.head.innerHTML = ''
  doc.body.innerHTML =
    bodyHtml +
    '<header><div class="header-controls"><label><select id="ui"><option value="it">Italiano</option><option value="en">English</option></select></label></div></header>' +
    '<script type="application/json" id="translations">' +
    JSON.stringify({
      it: { name: 'Italiano', study: 'Studia', english: 'Inglese', german: 'Tedesco' },
      en: { name: 'English', study: 'Study', english: 'English', german: 'German' },
    }) +
    '</script>'
  const fn = new Function(
    'window',
    'document',
    'location',
    'history',
    'navigator',
    'localStorage',
    'matchMedia',
    'CustomEvent',
    'flagShapes',
    languageJs,
  )
  fn(
    win,
    doc,
    win.location,
    win.history,
    win.navigator,
    win.localStorage,
    () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    win.CustomEvent,
    {},
  )
  return { win, doc }
}

describe('landing URL loop hardening and forced dark theme', () => {
  it('cleans nested /en/en/ paths on the root landing page and rewrites relative links', () => {
    const { win, doc } = runLandingScript(
      'https://poliglotta.org/en/a1/grammar/introductions/be-positive/en/en/en/en/index.html',
      '<nav><a id="en-link" href="en/index.html">EN</a><a id="ext" href="https://example.org/">EXT</a></nav>',
    )
    expect(win.location.pathname).toBe('/')
    expect(doc.getElementById('en-link')?.getAttribute('href')).toBe('/en/index.html')
    expect(doc.getElementById('ext')?.getAttribute('href')).toBe('https://example.org/')
    expect(doc.documentElement.dataset.theme).toBe('night')
    expect(doc.querySelector('.theme-toggle')).toBeNull()
  })

  it('normalizes course landing paths and rewrites relative and parent links', () => {
    const { win, doc } = runLandingScript(
      'https://poliglotta.org/en/en/en/index.html',
      '<nav class="volumes" data-course="en"><a id="a1" href="a1/index.html?view=hub">A1</a><a id="home" href="../index.html">Home</a></nav>',
    )
    expect(win.location.pathname).toBe('/en/')
    expect(doc.getElementById('a1')?.getAttribute('href')).toBe('/en/a1/index.html?view=hub')
    expect(doc.getElementById('home')?.getAttribute('href')).toBe('/index.html')
    expect(doc.documentElement.dataset.theme).toBe('night')
    expect(doc.querySelector('.theme-toggle')).toBeNull()
  })

  it('generates Open Graph PNG previews and per-lesson static meta pages', () => {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const homeOg = readFileSync('dist/og/home.png')
    expect(homeOg.subarray(0, 8)).toEqual(pngSig)

    const lessonOg = readFileSync('dist/og/en-a1-be-positive.png')
    expect(lessonOg.subarray(0, 8)).toEqual(pngSig)

    const lessonHtml = readFileSync('dist/en/a1/grammar/introductions/be-positive/index.html', 'utf8')
    expect(lessonHtml).toContain('property="og:image" content="https://poliglotta.org/og/en-a1-be-positive.png"')
    expect(lessonHtml).toContain('property="og:image:width" content="1200"')
    expect(lessonHtml).toContain('property="og:image:height" content="630"')
  })
})
