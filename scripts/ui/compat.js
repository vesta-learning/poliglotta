// Cross-browser compatibility helpers for ES2023/ES2024 collection APIs.
// Avoids runtime crashes on Safari < 17.4, Firefox ESR, and older mobile WebViews.

/**
 * Groups items from an iterable into a Map keyed by keyFn(item, index).
 * @template T, K
 * @param {Iterable<T>} iterable
 * @param {(item: T, index: number) => K} keyFn
 * @returns {Map<K, T[]>}
 */
export function groupBy(iterable, keyFn) {
  const map = new Map()
  let index = 0
  for (const item of iterable) {
    const key = keyFn(item, index++)
    const bucket = map.get(key)
    if (bucket) bucket.push(item)
    else map.set(key, [item])
  }
  return map
}

/**
 * Returns a sorted shallow copy without mutating the source array or iterable.
 * @template T
 * @param {Iterable<T>} list
 * @param {(a: T, b: T) => number} [compareFn]
 * @returns {T[]}
 */
export function sortedCopy(list, compareFn) {
  return Array.from(list).sort(compareFn)
}

/**
 * Installs non-enumerable Map.groupBy and Array.prototype.toSorted fallbacks
 * only when the host browser lacks them.
 */
export function installCompatPolyfills() {
  if (typeof Map.groupBy !== 'function') {
    Object.defineProperty(Map, 'groupBy', {
      value: groupBy,
      configurable: true,
      writable: true,
    })
  }
  if (typeof Array.prototype.toSorted !== 'function') {
    Object.defineProperty(Array.prototype, 'toSorted', {
      value(compareFn) {
        return Array.from(this).sort(compareFn)
      },
      configurable: true,
      writable: true,
    })
  }
}
