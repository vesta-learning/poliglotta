/** FNV-1a a 32 bit. Non crittografico: serve a derivare semi e keystream. */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Generatore mulberry32: deterministico dato il seme, veloce, sufficiente
 * per mescolare domande. Non usarlo per scopi crittografici.
 */
export class Rng {
  #stato: number

  constructor(seed: string | number) {
    this.#stato = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) || 1
  }

  next(): number {
    this.#stato = (this.#stato + 0x6d2b79f5) >>> 0
    let t = this.#stato
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  int(max: number): number {
    return Math.floor(this.next() * max)
  }

  shuffle<T>(a: readonly T[]): T[] {
    const out = [...a]
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      ;[out[i], out[j]] = [out[j]!, out[i]!]
    }
    return out
  }

  pick<T>(a: readonly T[]): T {
    if (a.length === 0) throw new RangeError('pick su array vuoto')
    return a[this.int(a.length)]!
  }
}
