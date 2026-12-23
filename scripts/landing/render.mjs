import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_INNER } from '../ui/brand.mjs'
import { renderCourseSwitcherHtml } from '../ui/courses.mjs'

const paths = {
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
}
const icon = (name) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="' +
  paths[name] +
  '"/></svg>'
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

const githubSvg =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/></svg>'
const datasetSvg =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>'
const downloadSvg =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg>'

export async function landing(root, section = false, counts = null, course = 'en') {
  const courseKey = course === 'de' ? 'german' : 'english'
  const read = (file) => readFile(join(root, file), 'utf8')
  const locales = {}
  for (const file of (await readdir(join(root, 'locales'))).sort()) {
    if (/^[a-z]{2}\.json$/.test(file)) locales[file.slice(0, 2)] = JSON.parse(await read('locales/' + file))
  }
  const tr = (k) => '<span data-key="' + k + '">' + escape(locales.it[k] || '⚑ ' + k) + '</span>'
  const options = Object.entries(locales)
    .map(([code, x]) => '<option value="' + code + '">' + escape(x.name) + '</option>')
    .join('')
  const courses = counts
    ? Object.entries(counts)
        .map(([level, n]) => {
          const code = level.toLowerCase()
          const titleAttrs =
            'data-course-title' +
            (n.titleIt ? ' data-title-it="' + escape(n.titleIt) + '"' : '') +
            (n.titleEn ? ' data-title-en="' + escape(n.titleEn) + '"' : '')
          const titleText = escape(n.titleIt || n.title)
          if (n.lessons > 0) {
            return (
              '<article class="row level-card" data-level="' +
              code +
              '" data-total="' +
              n.lessons +
              '"><a class="level-open" href="' +
              code +
              '/index.html"><i class="level">' +
              level +
              '</i><span><span ' +
              titleAttrs +
              '>' +
              titleText +
              '</span></span></a><a class="level-play" href="' +
              code +
              '/index.html?start=1" data-level-play="' +
              level +
              '" aria-label="Studia ' +
              level +
              '" title="Studia ' +
              level +
              '">▶</a></article>'
            )
          }
          return (
            '<article class="row level-card is-disabled" data-level="' +
            code +
            '" data-total="0" aria-disabled="true"><div class="level-open"><i class="level">' +
            level +
            '</i><span><span ' +
            titleAttrs +
            '>' +
            titleText +
            '</span></span></div><button type="button" class="level-play" disabled aria-disabled="true" data-level-play="' +
            level +
            '" data-level-soon="1" aria-label="' +
            level +
            '" title="Prossimamente">▶</button></article>'
          )
        })
        .join('')
    : ['it', 'en']
        .map(
          (code) =>
            '<a class="row" href="/' +
            code +
            '/en/">' +
            ({ it: '🇮🇹', en: '🇬🇧' }[code] || '') +
            ' ' +
            escape(locales[code].name) +
            icon('arrow') +
            '</a>',
        )
        .join('')
  const body = section
    ? '<section><div class="placement-heading"><h1>' +
      tr(courseKey) +
      '</h1><a class="placement-link" href="placement/index.html">Placement test</a></div></section><nav class="volumes" data-course="' + course + '">' +
      courses +
      '</nav>'
    : '<section><div><h1>' +
      tr('headline') +
      ' <em>' +
      tr('flourish') +
      '</em></h1></div>' +
      (await read('scripts/landing/letters.svg')) +
      '</section><h2>' +
      tr('study') +
      '</h2><nav>' +
      '<a class="row" href="' +
      (counts ? 'en/index.html' : '/inglese/') +
      '">' +
      icon('book') +
      '<span><span class="name">' +
      '🇬🇧 ' +
      tr(courseKey) +
      '</span><small>English · ' +
      (counts ? 'A1–C2' : 'IT / EN') +
      '</small></span>' +
      icon('arrow') +
      '</a>' +
      '<a class="row" href="' +
      (counts ? 'de/index.html' : '/inglese/') +
      '">' +
      icon('book') +
      '<span><span class="name">🇩🇪 ' +
      tr('german') +
      '</span><small>Deutsch · A1 Preview</small></span>' +
      icon('arrow') +
      '</a>' +
      [
        ['italian', '🇮🇹', 'CEFR A1–C2'],
        ['spanish', '🇪🇸', 'CEFR A1–C2'],
        ['french', '🇫🇷', 'CEFR A1–C2'],
        ['portuguese', '🇵🇹', 'CEFR A1–C2'],
        ['russian', '🇷🇺', 'TRKI / ТРКИ'],
        ['japanese', '🇯🇵', 'JLPT N5–N1'],
        ['chinese', '🇨🇳', 'HSK 3.0 · 1–6'],
      ]
        .map(
          ([key, flag, framework]) =>
            '<div class="row">' +
            icon('clock') +
            '<span><span class="name">' +
            flag +
            ' ' +
            tr(key) +
            '</span><small>' +
            tr('soon') +
            ' · ' +
            framework +
            '</small></span></div>',
        )
        .join('') +
      '</nav>'

  const css = [
    await read('scripts/ui/tokens.css'),
    await read('scripts/ui/shell.css'),
    await read('scripts/ui/controls.css'),
    await read('scripts/ui/components.css'),
    await read('scripts/landing/home.css'),
  ].join('\n')
  const themeInit = '<script>' + (await read('scripts/ui/theme-init.js')).trim() + '</script>'
  const downloadsHref = counts
    ? section
      ? (course === 'de' ? '../downloads/de/index.html' : '../downloads/index.html')
      : 'downloads/index.html'
    : 'https://github.com/vesta-learning/poliglotta/tree/main/content'
  const downloadsTarget = counts ? '' : ' target="_blank" rel="noopener noreferrer"'
  const footer =
    '<footer class="site-footer">' +
    '<div class="footer-links">' +
    '<a class="footer-link" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">' +
    githubSvg +
    '<span>Poliglotta · GitHub</span></a>' +
    (counts
      ? ''
      : '<a class="footer-link" href="https://github.com/vesta-learning/poliglotta/tree/main/content' +
        (section ? '/en' : '') +
        '" target="_blank" rel="noopener noreferrer">' +
        datasetSvg +
        '<span data-dataset-label>Dataset e contenuti (GitHub)</span></a>') +
    '<a class="footer-link" href="' +
    downloadsHref +
    '"' +
    downloadsTarget +
    '>' +
    downloadSvg +
    '<span data-key="downloads">' + escape(locales.it.downloads || 'Download & Dataset') + '</span></a>' +
    '</div>' +
    '<div class="footer-actions" id="footer-actions"></div>' +
    '</footer>'

  const ogTitle = section ? 'Poliglotta · English' : 'Poliglotta'
  const ogDesc = section
    ? 'Corso gratuito e open source di grammatica inglese CEFR A1–C2 con spiegazioni bilingue e ripasso mirato.'
    : 'Impara la grammatica con spiegazioni chiare nella tua lingua. Open source, gratuito e pensato per lo studio quotidiano.'
  const ogTags =
    '<meta property="og:title" content="' +
    escape(ogTitle) +
    '"><meta property="og:description" content="' +
    escape(ogDesc) +
    '"><meta property="og:type" content="website"><meta property="og:site_name" content="Poliglotta"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' +
    escape(ogTitle) +
    '"><meta name="twitter:description" content="' +
    escape(ogDesc) +
    '">'

  return (
    '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Poliglotta</title>' +
    ogTags +
    '<link rel="icon" type="image/svg+xml" href="' +
    (section ? '../favicon.svg' : counts ? 'favicon.svg' : '/favicon.svg') +
    '"><style>' +
    css +
    '</style>' +
    themeInit +
    '</head><body><header><a class="logo" href="' +
    (section ? '../index.html' : counts ? 'index.html' : './') +
    '">' +
    LOGO_INNER +
    '</a>' +
    (section ? '<span class="crumb" aria-hidden="true">/</span><span class="crumb-current" aria-current="page">' + tr(courseKey) + '</span>' : '') +
    '<div class="header-controls">' +
    (section && counts ? renderCourseSwitcherHtml(course, '..') : '') +
    '<label>' +
    icon('globe') +
    '<select aria-label="Lingua" id="ui">' +
    options +
    '</select></label></div></header><main>' +
    body +
    '</main>' +
    footer +
    '<script type="application/json" id="translations">' +
    JSON.stringify(locales).replaceAll('<', '\\u003c') +
    '</script><script>' +
    (await read('scripts/landing/language.js')) +
    '\n' +
    (await read('scripts/landing/progress.js')) +
    (counts ? '\n' + (await read('scripts/ui/select-menu.js')) + '\n' + (await read('scripts/ui/account.js')) : '') +
    '</script></body></html>'
  )
}
