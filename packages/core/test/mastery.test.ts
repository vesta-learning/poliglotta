import { describe, it, expect } from 'vitest'
import { padronanza, ordineTopologico, costruisciReport } from '../src/mastery.ts'
import type { Catalogo, Item, Progresso } from '../src/types.ts'

function item(slug: string, prerequisites: string[] = [], categoria = 'verbs'): Item {
  return {
    slug, title: slug, category: categoria, level: 'B1', prerequisites,
    concepts: ['c'], common_errors: [], status: 'reviewed',
  }
}

const items = new Map<string, Item>([
  ['past-simple', item('past-simple')],
  ['present-perfect', item('present-perfect', ['past-simple'])],
  ['ppvps', item('ppvps', ['past-simple', 'present-perfect'])],
  ['inversion', item('inversion', [], 'syntax')],
])

const catalogo = {
  lingua: { code: 'en', levels: { system: 'cefr', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] } },
  items,
  pools: new Map(),
  idPerSlug: new Map(),
  slugPerId: new Map(),
} as unknown as Catalogo

describe('padronanza', () => {
  it('resta prudente con pochi dati', () => {
    expect(padronanza(1, 1)).toBeCloseTo(2 / 3)
    expect(padronanza(0, 0)).toBeCloseTo(0.5)
  })

  it('converge alla frequenza osservata', () => {
    expect(padronanza(100, 90)).toBeGreaterThan(0.87)
    expect(padronanza(100, 90)).toBeLessThan(0.9)
  })

  it('non arriva mai a 0 né a 1', () => {
    expect(padronanza(50, 0)).toBeGreaterThan(0)
    expect(padronanza(50, 50)).toBeLessThan(1)
  })
})

describe('ordineTopologico', () => {
  it('mette i prerequisiti prima dei dipendenti', () => {
    const ordine = ordineTopologico(items)
    expect(ordine.indexOf('past-simple')).toBeLessThan(ordine.indexOf('present-perfect'))
    expect(ordine.indexOf('present-perfect')).toBeLessThan(ordine.indexOf('ppvps'))
  })

  it('include tutti gli item una volta sola', () => {
    const ordine = ordineTopologico(items)
    expect(ordine.length).toBe(items.size)
    expect(new Set(ordine).size).toBe(items.size)
  })

  it('lancia sui cicli indicando gli item coinvolti', () => {
    const ciclo = new Map([['a', item('a', ['b'])], ['b', item('b', ['a'])]])
    expect(() => ordineTopologico(ciclo)).toThrow(/cicl/i)
  })

  it('ignora i prerequisiti che puntano fuori dal catalogo', () => {
    const parziale = new Map([['a', item('a', ['fantasma'])]])
    expect(ordineTopologico(parziale)).toEqual(['a'])
  })
})

describe('costruisciReport', () => {
  const progresso: Progresso = {
    lingua: 'en',
    items: new Map([
      ['past-simple', { seen: 20, correct: 4, seenQuestions: [] }],
      ['present-perfect', { seen: 20, correct: 5, seenQuestions: [] }],
      ['ppvps', { seen: 20, correct: 19, seenQuestions: [] }],
      ['inversion', { seen: 1, correct: 0, seenQuestions: [] }],
    ]),
    sconosciuti: [],
  }

  it('separa forti e deboli', () => {
    const r = costruisciReport(catalogo, progresso)
    expect(r.deboli.map(x => x.slug)).toContain('past-simple')
    expect(r.forti.map(x => x.slug)).toContain('ppvps')
  })

  it('esclude dai giudizi gli item con troppe poche prove', () => {
    const r = costruisciReport(catalogo, progresso)
    expect([...r.forti, ...r.deboli].map(x => x.slug)).not.toContain('inversion')
  })

  it('suggerisce prima il prerequisito quando entrambi sono deboli', () => {
    const r = costruisciReport(catalogo, progresso)
    const slugs = r.daStudiare.map(x => x.slug)
    expect(slugs.indexOf('past-simple')).toBeLessThan(slugs.indexOf('present-perfect'))
  })

  it('aggrega per categoria', () => {
    const r = costruisciReport(catalogo, progresso)
    const verbi = r.perCategoria.find(c => c.categoria === 'verbs')!
    expect(verbi.viste).toBe(60)
    expect(verbi.padronanza).toBeGreaterThan(0)
  })

  it('ignora gli item mai incontrati', () => {
    const vuoto: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    const r = costruisciReport(catalogo, vuoto)
    expect(r.perItem).toEqual([])
    expect(r.daStudiare).toEqual([])
  })

  it('ignora gli item che non esistono più nel catalogo', () => {
    const conFantasma: Progresso = {
      lingua: 'en',
      items: new Map([['fantasma', { seen: 10, correct: 0, seenQuestions: [] }]]),
      sconosciuti: [],
    }
    expect(costruisciReport(catalogo, conFantasma).perItem).toEqual([])
  })

  it('elenca gli item dal più debole al più forte', () => {
    const r = costruisciReport(catalogo, progresso)
    const valori = r.perItem.map(x => x.padronanza)
    expect(valori).toEqual([...valori].sort((a, b) => a - b))
  })
})
