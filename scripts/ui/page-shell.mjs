// Shared static page shell and canonical theme toggle script for generated pages
// (Roadmap, Anki Guide, Manifesto, Downloads). Zero innerHTML anywhere.
import { SUGGESTION_SCRIPT } from './suggestion.mjs'
import { STATIC_LANGUAGE_SCRIPT } from './static-language.mjs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_INNER } from './brand.mjs'
import { buildSiteFooterLinks, escapeHtml, renderFooterHtml } from './html.mjs'
import { readSharedUiCss } from './assets.mjs'

export const THEME_TOGGLE_SCRIPT = `(function () {
  var btn = document.getElementById('theme-toggle')
  if (!btn) return
  var key = 'polyglotta.reading.v1'
  var system = matchMedia('(prefers-color-scheme: dark)')
  function readSettings() {
    var s = {}
    try { s = JSON.parse(localStorage.getItem(key) || 'null') || {} } catch (e) {}
    if (location.protocol === 'file:' && window.name.indexOf('poliglotta:') === 0) {
      try {
        var w = JSON.parse(window.name.slice(11)) || {}
        if (w.theme) s.theme = w.theme
      } catch (e) {}
    }
    return s
  }
  var settings = readSettings()
  function isNight() {
    var t = settings.theme || 'auto'
    return t === 'night' || (t !== 'light' && t !== 'paper' && system.matches)
  }
  function apply() {
    var night = isNight()
    document.documentElement.dataset.theme = settings.theme === 'paper' ? 'paper' : night ? 'night' : 'light'
    btn.textContent = night ? '☀' : '☾'
    var isIt = (document.documentElement.lang || '').toLowerCase().startsWith('it')
    var label = night ? (isIt ? 'Tema chiaro' : 'Light theme') : (isIt ? 'Tema scuro' : 'Dark theme')
    btn.setAttribute('aria-label', label)
    btn.title = label
  }
  apply()
  btn.addEventListener('click', function () {
    settings.theme = isNight() ? 'light' : 'night'
    apply()
    try { localStorage.setItem(key, JSON.stringify(settings)) } catch (e) {}
    if (location.protocol === 'file:') {
      try {
        var prev = window.name.indexOf('poliglotta:') === 0 ? JSON.parse(window.name.slice(11)) || {} : {}
        prev.theme = settings.theme
        window.name = 'poliglotta:' + JSON.stringify(prev)
      } catch (e) {}
    }
  })
  window.addEventListener('storage', function () { settings = readSettings(); apply() })
  window.addEventListener('pageshow', function () { settings = readSettings(); apply() })
})()
${STATIC_LANGUAGE_SCRIPT}
${SUGGESTION_SCRIPT}`

export async function renderStaticPage({
  baseDir,
  lang = 'it',
  title,
  crumb,
  crumbs,
  headerRightHtml = '',
  rootPrefix = '..',
  pageCss = '',
  extraCssFiles = [],
  headMeta = '',
  bodyHtml,
  extraScript = '',
  footerOpts = {},
}) {
  const sharedCss = await readSharedUiCss(baseDir)
  const extraCss = await Promise.all(extraCssFiles.map((rel) => readFile(join(baseDir, rel), 'utf8')))
  const combinedCss = [sharedCss, ...extraCss, pageCss].filter(Boolean).join('\n')
  const themeInit = (await readFile(join(baseDir, 'scripts/ui/theme-init.js'), 'utf8')).trim()
  const p = rootPrefix ? rootPrefix.replace(/\/+$/, '') + '/' : ''
  const selectMenu = await readFile(join(baseDir, 'scripts/ui/select-menu.js'), 'utf8')
  const uxPolish = await readFile(join(baseDir, 'scripts/ui/ux-polish.js'), 'utf8')
  const scriptBody = [selectMenu, uxPolish, THEME_TOGGLE_SCRIPT, extraScript].filter(Boolean).join(';\n')
  const toggleLabel = lang.toLowerCase().startsWith('it') ? 'Cambia tema' : 'Switch theme'
  const skipLabel = lang.toLowerCase().startsWith('it') ? 'Salta al contenuto' : 'Skip to main content'

  const crumbsHtml = Array.isArray(crumbs) && crumbs.length
    ? `<span id="shell-crumbs" class="shell-crumbs">${crumbs.map((c, idx) => {
        const isLast = idx === crumbs.length - 1
        const label = escapeHtml(c.label)
        const item = c.href && !isLast
          ? `<a class="crumb-link" href="${escapeHtml(c.href)}">${label}</a>`
          : `<span class="${isLast ? 'crumb-current' : 'crumb-link'}"${isLast ? ' aria-current="page"' : ''}>${label}</span>`
        return `<span class="crumb" aria-hidden="true">/</span>${item}`
      }).join('')}</span>`
    : `<span class="crumb" aria-hidden="true">/</span>\n    <span class="crumb-current" aria-current="page">${escapeHtml(crumb)}</span>`

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  ${headMeta}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(p)}favicon.svg">
  <style>${combinedCss}</style>
  <script>${themeInit}</script>
</head>
<body class="static-page">
  <a class="skip-link" href="#main-content">${escapeHtml(skipLabel)}</a>
  <header>
    <a class="logo" href="${escapeHtml(p)}index.html">${LOGO_INNER}</a>
    ${crumbsHtml}
    ${headerRightHtml}
  </header>
  <div class="floating-controls">
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="${escapeHtml(toggleLabel)}">☾</button>
  </div>
  <main id="main-content" tabindex="-1">
    ${bodyHtml}
  </main>
  ${renderFooterHtml({ links: buildSiteFooterLinks(rootPrefix, footerOpts), rootPrefix, avatarSrc: footerOpts.avatarSrc || '' })}
  <script>${scriptBody}</script>
</body>
</html>
`
}
