// Shared static page shell and canonical theme toggle script for generated pages
// (Roadmap, Anki Guide, Manifesto, Downloads). Zero innerHTML anywhere.
import { SUGGESTION_SCRIPT } from './suggestion.mjs'
import { STATIC_LANGUAGE_SCRIPT } from './static-language.mjs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LOGO_INNER } from './brand.mjs'
import { buildSiteFooterLinks, escapeHtml, renderFooterHtml } from './html.mjs'
import { emitMinifiedCssAsset, minifyCssInline, readSharedUiCss } from './assets.mjs'

export const THEME_TOGGLE_SCRIPT = `(function () {
  document.documentElement.dataset.theme = 'night'
})()
${STATIC_LANGUAGE_SCRIPT}
${SUGGESTION_SCRIPT}`

export async function renderStaticPage({
  baseDir,
  lang = 'it',
  title,
  description = '',
  canonicalPath = '',
  noindex = false,
  crumb,
  crumbs,
  headerRightHtml = '',
  rootPrefix = '..',
  pageCss = '',
  extraCssFiles = [],
  headMeta = '',
  bodyHtml,
  extraScript = '',
  externalScripts = [],
  footerOpts = {},
}) {
  const sharedCss = await readSharedUiCss(baseDir)
  const sharedCssFile = await emitMinifiedCssAsset(baseDir, 'shared-ui', sharedCss)
  const extraCss = await Promise.all(extraCssFiles.map((rel) => readFile(join(baseDir, rel), 'utf8')))
  const combinedPageCss = await minifyCssInline([...extraCss, pageCss].filter(Boolean).join('\n'))
  const themeInit = (await readFile(join(baseDir, 'scripts/ui/theme-init.js'), 'utf8')).trim()
  const p = rootPrefix ? rootPrefix.replace(/\/+$/, '') + '/' : ''
  const selectMenu = await readFile(join(baseDir, 'scripts/ui/select-menu.js'), 'utf8')
  const uxPolish = await readFile(join(baseDir, 'scripts/ui/ux-polish.js'), 'utf8')
  const scriptBody = [selectMenu, uxPolish, THEME_TOGGLE_SCRIPT, extraScript].filter(Boolean).join(';\n')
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

  const seoTags = []
  if (noindex) seoTags.push('<meta name="robots" content="noindex">')
  if (description) {
    const descEsc = escapeHtml(description)
    seoTags.push(`<meta name="description" content="${descEsc}">`)
    seoTags.push(`<meta property="og:description" content="${descEsc}">`)
    seoTags.push(`<meta name="twitter:description" content="${descEsc}">`)
  }
  if (canonicalPath) {
    const canonicalUrl = `https://poliglotta.org${canonicalPath}`
    seoTags.push(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`)
    seoTags.push(`<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`)
  }
  const seoHeadHtml = seoTags.join('\n  ')
  const externalScriptsHtml = externalScripts
    .map((src) => `\n  <script src="${escapeHtml(src)}" defer></script>`)
    .join('')

  return `<!doctype html>
<html lang="${escapeHtml(lang)}" data-theme="night">
<head>
  <meta charset="utf-8">
  ${headMeta}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  ${seoHeadHtml}
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Poliglotta">
  <meta property="og:image" content="https://poliglotta.org/og/home.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="https://poliglotta.org/og/home.png">
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(p)}favicon.svg">
  <link rel="stylesheet" href="${escapeHtml(p)}assets/${escapeHtml(sharedCssFile)}">${combinedPageCss ? `\n  <style>${combinedPageCss}</style>` : ''}
  <script>${themeInit}</script>
</head>
<body class="static-page">
  <a class="skip-link" href="#main-content">${escapeHtml(skipLabel)}</a>
  <header>
    <a class="logo" href="${escapeHtml(p)}index.html">${LOGO_INNER}</a>
    ${crumbsHtml}
    ${headerRightHtml}
  </header>
  <div class="floating-controls"></div>
  <main id="main-content" tabindex="-1">
    ${bodyHtml}
  </main>
  ${renderFooterHtml({ links: buildSiteFooterLinks(rootPrefix, footerOpts), rootPrefix, avatarSrc: footerOpts.avatarSrc || '' })}
  <script>${scriptBody}</script>${externalScriptsHtml}
</body>
</html>
`
}
