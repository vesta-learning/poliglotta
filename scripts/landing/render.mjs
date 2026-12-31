import { readFile, readdir } from 'node:fs/promises'
import { PLACEMENT_STRINGS } from './placement-i18n.js'
import { join } from 'node:path'
import { LOGO_INNER } from '../ui/brand.mjs'
import { FLAG_SHAPES } from '../ui/flag-icons.js'
import { COURSE_CATALOG, renderCourseSwitcherHtml } from '../ui/courses.mjs'
import { buildSiteFooterLinks, escapeHtml, ICONS, renderFooterHtml } from '../ui/html.mjs'
import { API_LABELS, CONTRIBUTE_LABELS, LICENSE_LABELS, PROJECT_LABELS, RESOURCES_LABELS, RULES_LABELS } from '../ui/footer-copy.mjs'
import { emitMinifiedCssAsset, minifyCssInline, readSharedUiCss } from '../ui/assets.mjs'

const icon = (name) => ICONS[name] || ''
const escape = escapeHtml

export async function landing(root, section = false, counts = null, course = 'en', accountAsset = null) {
  const courseKey = course === 'de' ? 'german' : 'english'
  const read = (file) => readFile(join(root, file), 'utf8')
  const locales = {}
  for (const file of (await readdir(join(root, 'locales'))).sort()) {
    if (/^[a-z]{2}\.json$/.test(file)) locales[file.slice(0, 2)] = JSON.parse(await read('locales/' + file))
  }
  for (const [code, copy] of Object.entries(locales)) {
    Object.assign(copy, {
      licenses: LICENSE_LABELS[code],
      contributeLink: CONTRIBUTE_LABELS[code],
      apiLink: API_LABELS[code],
      projectLink: PROJECT_LABELS[code],
      resourcesLink: RESOURCES_LABELS[code],
      rulesLink: RULES_LABELS[code],
    })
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
              '/index.html?view=hub"><i class="level">' +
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
  const readyCourses = COURSE_CATALOG.filter((c) => c.ready)
  const plannedCourses = COURSE_CATALOG.filter((c) => !c.ready)
  const renderCourseCard = (c) => {
    if (c.ready) {
      const href = counts ? `${c.code}/index.html` : '/inglese/'
      const sub =
        c.code === 'en'
          ? `${c.native} · ${counts ? c.levelSummary : 'IT / EN'}`
          : `${c.native} · ${c.levelSummary}`
      return (
        '<a class="row" href="' +
        href +
        '">' +
        icon('book') +
        '<span><span class="name">' +
        c.flag +
        ' ' +
        tr(c.localeKey) +
        '</span><small>' +
        escape(sub) +
        '</small></span>' +
        icon('arrow') +
        '</a>'
      )
    }
    return (
      '<div class="row">' +
      icon('clock') +
      '<span><span class="name">' +
      c.flag +
      ' ' +
      tr(c.localeKey) +
      '</span><small>' +
      tr('soon') +
      ' · ' +
      escape(c.framework) +
      '</small></span></div>'
    )
  }
  const plannedBlock = plannedCourses.length
    ? '<details class="planned-courses"><summary>' +
      tr('soon') +
      ' · ' +
      plannedCourses.length +
      '</summary><nav class="planned-grid">' +
      plannedCourses.map(renderCourseCard).join('') +
      '</nav></details>'
    : ''
  const quickActions = counts
    ? '<div class="hero-actions">' +
      '<a class="hero-cta is-primary" href="en/a1/index.html?view=hub">' +
      icon('book') +
      '<span>English A1</span></a>' +
      '<a class="hero-cta" href="en/placement/index.html">' +
      icon('arrow') +
      '<span>Placement test</span></a>' +
      '</div>'
    : ''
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
      '</em></h1><p class="hero-summary">' +
      tr('summary') +
      '</p>' +
      quickActions +
      '</div>' +
      (await read('scripts/landing/letters.svg')) +
      '</section><h2>' +
      tr('study') +
      '</h2><nav class="active-courses">' +
      readyCourses.map(renderCourseCard).join('') +
      '</nav>' +
      plannedBlock

  const sharedCss = await readSharedUiCss(root)
  const homeCss = await read('scripts/landing/home.css')
  const assetPrefix = section ? '../' : counts ? '' : '/'
  const sharedCssFile = counts ? await emitMinifiedCssAsset(root, 'shared-ui', sharedCss) : null
  const css = sharedCssFile ? await minifyCssInline(homeCss) : [sharedCss, homeCss].join('\n')
  const cssHeadHtml = (sharedCssFile ? '<link rel="stylesheet" href="' + assetPrefix + 'assets/' + escape(sharedCssFile) + '">' : '') + (css ? '<style>' + css + '</style>' : '')
  const themeInit = '<script>' + (await read('scripts/ui/theme-init.js')).trim() + '</script>'
  const downloadsHref = counts
    ? section
      ? (course === 'de' ? '../downloads/de/index.html' : '../downloads/index.html')
      : 'downloads/index.html'
    : 'https://github.com/vesta-learning/poliglotta/tree/main/content'
  const footerLinks = counts
    ? buildSiteFooterLinks(section ? '..' : '', {
        downloadsHref,
        downloadsLabelHtml: '<span data-key="downloads">' + escape(locales.it.downloads || 'Download & Dataset') + '</span>',
        downloadsExternal: false,
      })
    : [
        { href: 'https://github.com/vesta-learning/poliglotta', icon: ICONS.github, label: 'GitHub', external: true },
        {
          href: 'https://github.com/vesta-learning/poliglotta/tree/main/content' + (section ? '/en' : ''),
          icon: ICONS.dataset,
          labelHtml: '<span data-dataset-label>Dataset e contenuti (GitHub)</span>',
          external: true,
        },
        {
          href: downloadsHref,
          icon: ICONS.download,
          labelHtml: '<span data-key="downloads">' + escape(locales.it.downloads || 'Download & Dataset') + '</span>',
          external: true,
        },
        { href: (section ? '../' : '') + 'contribute/index.html', icon: ICONS.dataset, labelHtml: tr('contributeLink') },
        { href: (section ? '../' : '') + 'licenses/index.html', icon: ICONS.license, labelHtml: tr('licenses') },
        { href: 'https://pierspad.com', icon: ICONS.author, label: 'pierspad', external: true },
      ]
  const footer = renderFooterHtml({
    links: footerLinks,
    rootPrefix: section ? '..' : '',
  })

  const isDe = course === 'de'
  const ogTitle = section ? (isDe ? 'Poliglotta · Deutsch' : 'Poliglotta · English') : 'Poliglotta'
  const ogDesc = section
    ? (isDe
      ? 'Corso gratuito e open source di grammatica tedesca CEFR A1 con spiegazioni bilingue e lessico ad alta frequenza.'
      : 'Corso gratuito e open source di grammatica inglese CEFR A1–C2 con spiegazioni bilingue e ripasso mirato.')
    : 'Impara la grammatica con spiegazioni chiare nella tua lingua. Open source, gratuito e pensato per lo studio quotidiano.'
  const ogImage = 'https://poliglotta.org/og/' + (section ? course : 'home') + '.png'
  const ogUrl = 'https://poliglotta.org/' + (section ? course + '/' : '')
  const jsonLdObj = section
    ? {
        '@context': 'https://schema.org',
        '@type': 'Course',
        name: ogTitle,
        description: ogDesc,
        url: ogUrl,
        inLanguage: course,
        isAccessibleForFree: true,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        provider: { '@type': 'Organization', name: 'Poliglotta', url: 'https://poliglotta.org/' },
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Poliglotta',
        description: ogDesc,
        url: 'https://poliglotta.org/',
        inLanguage: ['it', 'en'],
      }
  const ogTags =
    '<meta name="description" content="' +
    escape(ogDesc) +
    '"><link rel="canonical" href="' +
    escape(ogUrl) +
    '"><meta property="og:title" content="' +
    escape(ogTitle) +
    '"><meta property="og:description" content="' +
    escape(ogDesc) +
    '"><meta property="og:url" content="' +
    escape(ogUrl) +
    '"><meta property="og:image" content="' +
    escape(ogImage) +
    '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:type" content="website"><meta property="og:site_name" content="Poliglotta"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' +
    escape(ogTitle) +
    '"><meta name="twitter:description" content="' +
    escape(ogDesc) +
    '"><meta name="twitter:image" content="' +
    escape(ogImage) +
    '"><script type="application/ld+json">' +
    JSON.stringify(jsonLdObj).replaceAll('<', '\\u003c') +
    '</script>'

  return (
    '<!doctype html><html lang="it" data-theme="night"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark"><title>Poliglotta</title>' +
    ogTags +
    '"><link rel="icon" type="image/svg+xml" href="' +
    (section ? '../favicon.svg' : counts ? 'favicon.svg' : '/favicon.svg') +
    '">' +
    cssHeadHtml +
    themeInit +
    '</head><body><a class="skip-link" href="#main-content">Salta al contenuto</a><header><a class="logo" href="' +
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
    '</select></label></div></header><main id="main-content" tabindex="-1">' +
    body +
    '</main>' +
    footer +
    '<script type="application/json" id="translations">' +
    JSON.stringify(locales).replaceAll('<', '\\u003c') +
    '</script><script>' +
    'const flagShapes=' + JSON.stringify(FLAG_SHAPES) + ';\n' +
    (await read('scripts/landing/language.js')) +
    '\n' +
    'const placementLabels='+JSON.stringify(Object.fromEntries(Object.entries(PLACEMENT_STRINGS).map(([k,v])=>[k,v[isDe?'titleDe':'titleEn']])))+';\n'+
    (await read('scripts/landing/progress.js')) +
    '\n' +
    (await read('scripts/ui/ux-polish.js')) +
    (counts ? (accountAsset ? '' : '\n' + (await read('scripts/ui/select-menu.js')) + '\n' + (await read('scripts/ui/account.js'))) : '') +
    '</script>' +
    (counts && accountAsset
      ? '<script>' + (await read('scripts/ui/select-menu.js')) + '</script><script src="' + (section ? '../' : '') + 'assets/' + escape(accountAsset) + '" defer></script>'
      : '') +
    '</body></html>'
  )
}
