// Shared browser-safe HTML escaping, SVG icons, footer shell renderer, and shared CSS manifest.

export const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

export const ICONS = {
  github:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/></svg>',
  dataset:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>',
  download:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg>',
  book:
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/></svg>',
  roadmap:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="16" y="4" width="5" height="14" rx="1.2"/></svg>',
  globe:
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20"/></svg>',
  arrow:
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>',
  clock:
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2"/></svg>',
  mission:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  license:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  author:
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
}

export function buildSiteFooterLinks(rootPrefix = '', opts = {}) {
  const p = rootPrefix ? rootPrefix.replace(/\/+$/, '') + '/' : ''
  const links = [
    { href: 'https://github.com/vesta-learning/poliglotta', icon: ICONS.github, label: 'GitHub', external: true },
    { href: `${p}roadmap/index.html`, icon: ICONS.roadmap, label: 'Roadmap' },
  ]
  if (opts.includeDownloads !== false) {
    links.push({
      href: opts.downloadsHref || `${p}downloads/index.html`,
      icon: ICONS.download,
      ...(opts.downloadsLabelHtml ? { labelHtml: opts.downloadsLabelHtml } : { label: 'Download & Dataset' }),
      external: Boolean(opts.downloadsExternal),
    })
  }
  const avatarSrc = escapeHtml(opts.avatarSrc || `${p}pierspad.webp`)
  const avatarIcon = `<img class="footer-avatar" src="${avatarSrc}" alt="" width="18" height="18" loading="lazy">`
  links.push(
    { href: `${p}mission/index.html`, icon: ICONS.mission, label: 'Manifesto' },
    { href: `${p}contribute/index.html`, icon: ICONS.dataset, labelHtml: '<span data-key="contributeLink">Contribuisci</span>' },
    { href: `${p}licenses/index.html`, icon: ICONS.license, labelHtml: '<span data-key="licenses">Licenze</span>' },
    { href: 'https://pierspad.com', icon: avatarIcon, label: 'pierspad', external: true },
  )
  return links
}

export const SHARED_UI_CSS_FILES = [
  'scripts/ui/tokens.css',
  'scripts/ui/shell.css',
  'scripts/ui/controls.css',
  'scripts/ui/components.css',
]

export function renderFooterHtml({ links = [], actionsHtml = '', extraClass = '' }) {
  const cls = extraClass ? `site-footer ${extraClass}` : 'site-footer'
  const linkMarkup = links
    .map((item) => {
      const attrs = item.external ? ' target="_blank" rel="noopener noreferrer"' : ''
      const content = item.labelHtml != null ? item.labelHtml : `<span>${escapeHtml(item.label || '')}</span>`
      return `<a class="footer-link" href="${escapeHtml(item.href)}"${attrs}>${item.icon || ''}${content}</a>`
    })
    .join('')
  return `<footer class="${escapeHtml(cls)}"><div class="footer-links">${linkMarkup}</div>${actionsHtml}</footer>`
}
