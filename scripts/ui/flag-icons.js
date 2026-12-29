// Cross-browser inline SVG flag icons (pure DOM APIs, zero innerHTML, zero emoji font dependency).
// Works identically on Windows Chrome/Edge, Firefox, Safari, and Linux without color emoji fonts.

const NS = 'http://www.w3.org/2000/svg'

export const FLAG_SHAPES = {
  // United Kingdom (en)
  en: [
    ['rect', { width: 24, height: 16, fill: '#012169' }],
    ['path', { d: 'M0,0 L24,16 M24,0 L0,16', stroke: '#fff', 'stroke-width': 3.2 }],
    ['path', { d: 'M0,0 L24,16 M24,0 L0,16', stroke: '#C8102E', 'stroke-width': 1.6 }],
    ['path', { d: 'M12,0 V16 M0,8 H24', stroke: '#fff', 'stroke-width': 5 }],
    ['path', { d: 'M12,0 V16 M0,8 H24', stroke: '#C8102E', 'stroke-width': 2.8 }],
  ],
  // Italy (it)
  it: [
    ['rect', { x: 0, y: 0, width: 8, height: 16, fill: '#009246' }],
    ['rect', { x: 8, y: 0, width: 8, height: 16, fill: '#fff' }],
    ['rect', { x: 16, y: 0, width: 8, height: 16, fill: '#CE2B37' }],
  ],
  // Germany (de)
  de: [
    ['rect', { x: 0, y: 0, width: 24, height: 5.4, fill: '#000' }],
    ['rect', { x: 0, y: 5.3, width: 24, height: 5.4, fill: '#DD0000' }],
    ['rect', { x: 0, y: 10.6, width: 24, height: 5.4, fill: '#FFCE00' }],
  ],
  // Spain (es)
  es: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#AA151B' }],
    ['rect', { x: 0, y: 4, width: 24, height: 8, fill: '#F1BF00' }],
  ],
  // France (fr)
  fr: [
    ['rect', { x: 0, y: 0, width: 8, height: 16, fill: '#002395' }],
    ['rect', { x: 8, y: 0, width: 8, height: 16, fill: '#fff' }],
    ['rect', { x: 16, y: 0, width: 8, height: 16, fill: '#ED2939' }],
  ],
  // Portugal (pt)
  pt: [
    ['rect', { x: 0, y: 0, width: 9.6, height: 16, fill: '#006600' }],
    ['rect', { x: 9.6, y: 0, width: 14.4, height: 16, fill: '#FF0000' }],
    ['circle', { cx: 9.6, cy: 8, r: 2.8, fill: '#FFCC00' }],
  ],
  // Netherlands (nl)
  nl: [
    ['rect', { x: 0, y: 0, width: 24, height: 5.4, fill: '#AE1C28' }],
    ['rect', { x: 0, y: 5.3, width: 24, height: 5.4, fill: '#fff' }],
    ['rect', { x: 0, y: 10.6, width: 24, height: 5.4, fill: '#21468B' }],
  ],
  // Poland (pl)
  pl: [
    ['rect', { x: 0, y: 0, width: 24, height: 8, fill: '#fff' }],
    ['rect', { x: 0, y: 8, width: 24, height: 8, fill: '#DC143C' }],
  ],
  // Russia (ru)
  ru: [
    ['rect', { x: 0, y: 0, width: 24, height: 5.4, fill: '#fff' }],
    ['rect', { x: 0, y: 5.3, width: 24, height: 5.4, fill: '#0039A6' }],
    ['rect', { x: 0, y: 10.6, width: 24, height: 5.4, fill: '#D52B1E' }],
  ],
  // Turkey (tr)
  tr: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#E30A17' }],
    ['circle', { cx: 10, cy: 8, r: 4, fill: '#fff' }],
    ['circle', { cx: 11.2, cy: 8, r: 3.2, fill: '#E30A17' }],
    ['circle', { cx: 14.5, cy: 8, r: 1.1, fill: '#fff' }],
  ],
  // Saudi Arabia / Arabic (ar)
  ar: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#006C35' }],
    ['rect', { x: 5, y: 6.2, width: 14, height: 1.6, rx: 0.8, fill: '#fff' }],
    ['rect', { x: 6.5, y: 10, width: 11, height: 1.2, rx: 0.6, fill: '#fff' }],
  ],
  // India (hi)
  hi: [
    ['rect', { x: 0, y: 0, width: 24, height: 5.4, fill: '#FF9933' }],
    ['rect', { x: 0, y: 5.3, width: 24, height: 5.4, fill: '#fff' }],
    ['rect', { x: 0, y: 10.6, width: 24, height: 5.4, fill: '#138808' }],
    ['circle', { cx: 12, cy: 8, r: 2, fill: 'none', stroke: '#000080', 'stroke-width': 0.9 }],
  ],
  // Japan (ja)
  ja: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#fff' }],
    ['circle', { cx: 12, cy: 8, r: 4.5, fill: '#BC002D' }],
  ],
  // South Korea (ko)
  ko: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#fff' }],
    ['circle', { cx: 12, cy: 8, r: 4, fill: '#CD2E3A' }],
    ['path', { d: 'M8,8 A4,4 0 0 0 16,8 A2,2 0 0 0 12,8 A2,2 0 0 1 8,8 Z', fill: '#0047A0' }],
  ],
  // China (zh)
  zh: [
    ['rect', { x: 0, y: 0, width: 24, height: 16, fill: '#DE2910' }],
    ['circle', { cx: 5.5, cy: 5, r: 2, fill: '#FFDE00' }],
    ['circle', { cx: 9.5, cy: 3, r: 0.7, fill: '#FFDE00' }],
    ['circle', { cx: 10.8, cy: 5, r: 0.7, fill: '#FFDE00' }],
    ['circle', { cx: 10.5, cy: 7.2, r: 0.7, fill: '#FFDE00' }],
    ['circle', { cx: 8.8, cy: 8.6, r: 0.7, fill: '#FFDE00' }],
  ],
}

export function createFlagSvg(code, className = 'pg-flag-svg') {
  const key = String(code || '').toLowerCase()
  const shapes = FLAG_SHAPES[key]
  if (!shapes || typeof document === 'undefined') {
    const span = document.createElement('span')
    span.className = className + ' is-fallback'
    span.setAttribute('aria-hidden', 'true')
    span.textContent = (key || '??').toUpperCase()
    return span
  }
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 16')
  svg.setAttribute('width', '24')
  svg.setAttribute('height', '16')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('class', className)
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v))
    }
    svg.append(node)
  }
  return svg
}
