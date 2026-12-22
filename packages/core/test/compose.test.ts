import { describe, it, expect } from 'vitest'
import { componiTest } from '../src/compose.ts'
import type { Catalogo, Domanda, Item, Pool } from '../src/types.ts'

function domanda(
  id: string,
  difficulty: 1 | 2 | 3 | 4 | 5,
  tests: string,
  status: 'draft' | 'reviewed' = 'reviewed',
): Domanda {
  return {
    id, type: 'mcq', difficulty, tests, prompt: id, options: ['a', 'b'], answer: 0,
    distractors: {}, explanation: '', status, reviewed_by: status === 'reviewed' ? ['x'] : [],
  }
}

function item(slug: string, livello: string, categoria: string): Item {
  return {
    slug, title: slug, category: categoria, level: livello, prerequisites: [],
    concepts: ['x', 'y'], common_errors: [], status: 'reviewed',
  }
}

const items = new Map<string, Item>([
  ['a', item('a', 'B1', 'verbs')],
  ['b', item('b', 'B1', 'verbs')],
  ['c', item('c', 'B2', 'syntax')],
  ['bozza', { ...item('bozza', 'B1', 'verbs'), status: 'draft' }],
])

const trenta = (prefisso: string, concettoAlternato: boolean) =>
  Array.from({ length: 30 }, (_, i) =>
    domanda(`${prefisso}-${i}`, ((i % 5) + 1) as 1, concettoAlternato && i % 2 ? 'x' : 'y'))

const pools = new Map<string, Pool>([
  ['a', { item: 'a', next_id: 31, questions: trenta('a', true) }],
  ['b', { item: 'b', next_id: 31, questions: trenta('b', true) }],
  ['c', { item: 'c', next_id: 31, questions: trenta('c', false) }],
  ['bozza', { item: 'bozza', next_id: 3, questions: [domanda('bz-1', 1, 'x'), domanda('bz-2', 1, 'x', 'draft')] }],
])

const cat = {
  lingua: { normalization: [] }, items, pools, idPerSlug: new Map(), slugPerId: new Map(),
} as unknown as Catalogo

describe('componiTest', () => {
  it('è deterministico dato il seme', () => {
    const uno = componiTest(cat, { lunghezza: 20, seme: 's' })
    const due = componiTest(cat, { lunghezza: 20, seme: 's' })
    expect(uno.map(x => x.domanda.id)).toEqual(due.map(x => x.domanda.id))
  })

  it('cambia con il seme', () => {
    const uno = componiTest(cat, { lunghezza: 20, seme: 's1' })
    const due = componiTest(cat, { lunghezza: 20, seme: 's2' })
    expect(uno.map(x => x.domanda.id)).not.toEqual(due.map(x => x.domanda.id))
  })

  it('consegna la lunghezza richiesta', () => {
    expect(componiTest(cat, { lunghezza: 50, seme: 's' })).toHaveLength(50)
  })

  it('non consegna mai la stessa domanda due volte', () => {
    const t = componiTest(cat, { lunghezza: 50, seme: 's' })
    expect(new Set(t.map(x => x.domanda.id)).size).toBe(50)
  })

  it('filtra per livello', () => {
    const t = componiTest(cat, { lunghezza: 20, seme: 's', ambito: { livello: 'B2' } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['c']))
  })

  it('filtra per categoria', () => {
    const t = componiTest(cat, { lunghezza: 20, seme: 's', ambito: { categoria: 'syntax' } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['c']))
  })

  it('non pesca mai da item o domande in bozza', () => {
    const t = componiTest(cat, { lunghezza: 60, seme: 's' })
    expect(t.map(x => x.slug)).not.toContain('bozza')
    expect(t.map(x => x.domanda.id)).not.toContain('bz-2')
  })

  it('copre gli item in modo equilibrato invece di accanirsi su uno', () => {
    const t = componiTest(cat, { lunghezza: 30, seme: 's', ambito: { categoria: 'verbs' } })
    const conteggi = [...Map.groupBy(t, x => x.slug).values()].map(v => v.length)
    expect(Math.max(...conteggi) - Math.min(...conteggi)).toBeLessThanOrEqual(1)
  })

  it('ordina per difficoltà non decrescente', () => {
    const t = componiTest(cat, { lunghezza: 30, seme: 's' })
    const d = t.map(x => x.domanda.difficulty)
    expect(d).toEqual([...d].sort((a, b) => a - b))
  })

  const ripetizioni = (t: ReturnType<typeof componiTest>) =>
    t.filter((x, i) => i > 0 && t[i - 1]!.domanda.tests === x.domanda.tests).length

  it('non ripete mai il concetto quando le fasce di difficoltà sono bilanciate', () => {
    // Quattro domande per fascia, due per concetto: qui l'alternanza perfetta
    // è sempre possibile e va ottenuta, anche a cavallo fra due fasce.
    const bilanciato = {
      lingua: { normalization: [] },
      items: new Map([['solo', item('solo', 'B1', 'verbs')]]),
      pools: new Map([['solo', {
        item: 'solo', next_id: 21,
        questions: Array.from({ length: 20 }, (_, i) =>
          domanda(`solo-${i}`, (Math.floor(i / 4) + 1) as 1, i % 2 ? 'x' : 'y')),
      }]]),
      idPerSlug: new Map(), slugPerId: new Map(),
    } as unknown as Catalogo

    const t = componiTest(bilanciato, { lunghezza: 20, seme: 's' })
    expect(t).toHaveLength(20)
    expect(ripetizioni(t)).toBe(0)
  })

  it('tiene basse le ripetizioni anche quando le fasce sono sbilanciate', () => {
    // Con concetti distribuiti in modo irregolare qualche ripetizione è
    // inevitabile senza rompere l'ordine di difficoltà, ma deve restare rara.
    const t = componiTest(cat, { lunghezza: 20, seme: 's', ambito: { categoria: 'verbs' } })
    expect(ripetizioni(t) / (t.length - 1)).toBeLessThan(0.25)
  })

  it('esclude le domande già viste', () => {
    const escludi = new Set(Array.from({ length: 20 }, (_, i) => `a-${i}`))
    const t = componiTest(cat, { lunghezza: 10, seme: 's', ambito: { items: ['a'] }, escludi })
    expect(t.map(x => x.domanda.id).some(id => escludi.has(id))).toBe(false)
  })

  it('riammette le già viste piuttosto che consegnare un test corto', () => {
    const escludi = new Set(Array.from({ length: 30 }, (_, i) => `a-${i}`))
    const t = componiTest(cat, { lunghezza: 10, seme: 's', ambito: { items: ['a'] }, escludi })
    expect(t).toHaveLength(10)
  })

  it('quando ambito.items ha un solo item resta su quello', () => {
    const t = componiTest(cat, { lunghezza: 15, seme: 's', ambito: { items: ['b'] } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['b']))
  })

  it('restituisce meno domande se il pool complessivo non basta', () => {
    const t = componiTest(cat, { lunghezza: 500, seme: 's' })
    expect(t.length).toBe(90)
  })

  it('restituisce un test vuoto se l\'ambito non seleziona nulla', () => {
    expect(componiTest(cat, { lunghezza: 10, seme: 's', ambito: { livello: 'C2' } })).toEqual([])
  })
})

describe('componiTest con domande mascherate', () => {
  it('compone un test partendo da quello che il client ha davvero', async () => {
    const { scriviPack, leggiPack } = await import('../src/pack.ts')
    const mascherati = new Map<string, { questions: Awaited<ReturnType<typeof leggiPack>>['questions'] }>()
    for (const [slug, pool] of pools) {
      mascherati.set(slug, { questions: (await leggiPack(await scriviPack(pool))).questions })
    }

    const t = componiTest({ items, pools: mascherati }, { lunghezza: 10, seme: 's' })

    expect(t).toHaveLength(10)
    expect(t[0]!.domanda).toHaveProperty('sol')
    expect(t[0]!.domanda).not.toHaveProperty('answer')
  })
})
