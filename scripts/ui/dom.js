// Shared pure DOM and SVG element builders (zero HTML string injection).

export const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * Creates an HTML element, optionally setting textContent, className, and appending to parent.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {ParentNode | null | undefined} parent
 * @param {K} tag
 * @param {unknown} [text]
 * @param {string} [className]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(parent, tag, text = '', className = '') {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== '' && text !== null && text !== undefined) node.textContent = String(text)
  if (parent) parent.append(node)
  return node
}

/**
 * Creates a decorative inline SVG icon with safe DOM APIs.
 * Each entry in `paths` may be a path `d` string or a `[tagName, attrs]` tuple.
 * @param {Array<string | [string, Record<string, string | number>]>} paths
 * @param {string} [className]
 * @param {{ viewBox?: string, fill?: string, stroke?: string, strokeWidth?: string | number, width?: string | number, height?: string | number }} [opts]
 * @returns {SVGSVGElement}
 */
export function svgEl(paths, className = '', opts = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', opts.viewBox || '0 0 24 24')
  svg.setAttribute('fill', opts.fill || 'none')
  svg.setAttribute('stroke', opts.stroke || 'currentColor')
  svg.setAttribute('stroke-width', String(opts.strokeWidth ?? '2'))
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  if (opts.width !== undefined) svg.setAttribute('width', String(opts.width))
  if (opts.height !== undefined) svg.setAttribute('height', String(opts.height))
  if (className) svg.setAttribute('class', className)
  for (const entry of paths) {
    if (typeof entry === 'string') {
      const p = document.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', entry)
      svg.append(p)
    } else if (Array.isArray(entry)) {
      const [tag, attrs] = entry
      const child = document.createElementNS(SVG_NS, tag)
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) child.setAttribute(k, String(v))
      }
      svg.append(child)
    }
  }
  return svg
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Traps keyboard Tab / Shift+Tab focus within `container` and restores focus
 * to `returnFocusTo` when the returned `release()` function is invoked.
 * @param {HTMLElement} container
 * @param {Element | null} [returnFocusTo]
 * @returns {() => void}
 */
export function trapFocus(container, returnFocusTo = typeof document !== 'undefined' ? document.activeElement : null) {
  const onKeyDown = (event) => {
    if (event.key !== 'Tab') return
    const items = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (node) => node instanceof HTMLElement && !node.hidden && node.getAttribute('aria-hidden') !== 'true',
    )
    if (!items.length) {
      event.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = container.ownerDocument.activeElement
    if (event.shiftKey) {
      if (active === first || !container.contains(active)) {
        event.preventDefault()
        last.focus()
      }
    } else if (active === last || !container.contains(active)) {
      event.preventDefault()
      first.focus()
    }
  }
  container.addEventListener('keydown', onKeyDown)
  let released = false
  return () => {
    if (released) return
    released = true
    container.removeEventListener('keydown', onKeyDown)
    if (returnFocusTo instanceof HTMLElement && returnFocusTo.isConnected) {
      returnFocusTo.focus()
    }
  }
}
