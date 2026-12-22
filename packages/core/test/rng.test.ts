import { describe, it, expect } from 'vitest'
import { Rng, hashString } from '../src/rng.ts'

describe('hashString', () => {
  it('è stabile e distingue stringhe simili', () => {
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
  })
})

describe('Rng', () => {
  it('dà la stessa sequenza a parità di seme', () => {
    const a = new Rng('seme')
    const b = new Rng('seme')
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(
      Array.from({ length: 20 }, () => b.next()),
    )
    expect(new Rng('seme').shuffle([1, 2, 3, 4, 5])).toEqual(new Rng('seme').shuffle([1, 2, 3, 4, 5]))
  })

  it('dà sequenze diverse a semi diversi', () => {
    expect(new Rng('a').shuffle([1, 2, 3, 4, 5, 6, 7, 8]))
      .not.toEqual(new Rng('b').shuffle([1, 2, 3, 4, 5, 6, 7, 8]))
  })

  it('produce valori in [0,1)', () => {
    const r = new Rng(42)
    for (let i = 0; i < 1000; i++) {
      const v = r.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it("int(max) resta nell'intervallo e li copre tutti", () => {
    const r = new Rng('x')
    const visti = new Set<number>()
    for (let i = 0; i < 500; i++) {
      const v = r.int(5)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(5)
      visti.add(v)
    }
    expect(visti.size).toBe(5)
  })

  it("shuffle non altera l'array originale e ne conserva gli elementi", () => {
    const originale = [1, 2, 3, 4, 5]
    const mescolato = new Rng('s').shuffle(originale)
    expect(originale).toEqual([1, 2, 3, 4, 5])
    expect([...mescolato].sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('pick lancia su un array vuoto', () => {
    expect(() => new Rng('s').pick([])).toThrow()
  })
})
