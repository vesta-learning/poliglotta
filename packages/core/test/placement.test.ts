import { describe, it, expect } from 'vitest'
import {
  iniziaPiazzamento, prossimoBlocco, registraBlocco, livelloStimato,
  DOMANDE_PER_BLOCCO, MASSIMO_BLOCCHI,
} from '../src/placement.ts'
import type { Catalogo, Domanda, Item, Pool } from '../src/types.ts'

const livelli = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

function domanda(id: string): Domanda {
  return {
    id, type: 'mcq', difficulty: 3, tests: 'x', prompt: id, options: ['a', 'b'], answer: 0,
    distractors: {}, explanation: '', status: 'reviewed', reviewed_by: ['x'],
  }
}

const items = new Map<string, Item>(livelli.map(l => [
  l.toLowerCase(),
  {
    slug: l.toLowerCase(), title: l, category: 'verbs', level: l, prerequisites: [],
    concepts: ['x'], common_errors: [], status: 'reviewed' as const,
  },
]))

const pools = new Map<string, Pool>(livelli.map(l => [
  l.toLowerCase(),
  { item: l.toLowerCase(), next_id: 41, questions: Array.from({ length: 40 }, (_, i) => domanda(`${l}-${i}`)) },
]))

const cat = {
  lingua: { levels: { system: 'cefr', values: livelli } },
  items, pools, idPerSlug: new Map(), slugPerId: new Map(),
} as unknown as Catalogo

/** Simula uno studente che sa tutto fino a `soglia` compreso e nulla sopra. */
function simula(soglia: string) {
  let s = iniziaPiazzamento(cat)
  for (let i = 0; i < MASSIMO_BLOCCHI && !s.finito; i++) {
    const blocco = prossimoBlocco(cat, s, `seme-${i}`)
    if (blocco.length === 0) break
    const giuste = livelli.indexOf(s.livello) <= livelli.indexOf(soglia) ? blocco.length : 0
    s = registraBlocco(cat, s, giuste, blocco.length, blocco.map(b => b.domanda.id))
  }
  return s
}

describe('piazzamento', () => {
  it('parte da B1 e chiede blocchi della dimensione prevista', () => {
    const s = iniziaPiazzamento(cat)
    expect(s.livello).toBe('B1')
    expect(prossimoBlocco(cat, s, 'x')).toHaveLength(DOMANDE_PER_BLOCCO)
  })

  it('rispetta il livello iniziale se glielo si passa', () => {
    expect(iniziaPiazzamento(cat, 'C1').livello).toBe('C1')
  })

  it('sale di livello quando il blocco va quasi tutto bene', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 6, 6, [])
    expect(s.livello).toBe('B2')
  })

  it('scende quando il blocco va male', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 1, 6, [])
    expect(s.livello).toBe('A2')
  })

  it('si ferma quando il blocco è intermedio', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 4, 6, [])
    expect(s.finito).toBe(true)
    expect(livelloStimato(s)).toBe('B1')
  })

  it('non chiede mai due volte la stessa domanda', () => {
    let s = iniziaPiazzamento(cat)
    const visti = new Set<string>()
    for (let i = 0; i < MASSIMO_BLOCCHI && !s.finito; i++) {
      const blocco = prossimoBlocco(cat, s, `s-${i}`)
      for (const b of blocco) {
        expect(visti.has(b.domanda.id)).toBe(false)
        visti.add(b.domanda.id)
      }
      s = registraBlocco(cat, s, 6, blocco.length, blocco.map(b => b.domanda.id))
    }
  })

  it('non chiede altri blocchi una volta finito', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 4, 6, [])
    expect(prossimoBlocco(cat, s, 'x')).toEqual([])
  })

  it('individua il livello di uno studente simulato', () => {
    expect(livelloStimato(simula('B2'))).toBe('B2')
    expect(livelloStimato(simula('A2'))).toBe('A2')
  })

  it("non esce dalla scala verso l'alto", () => {
    const s = simula('C2')
    expect(livelli).toContain(livelloStimato(s))
    expect(s.finito).toBe(true)
  })

  it('non esce dalla scala verso il basso', () => {
    let s = iniziaPiazzamento(cat, 'A1')
    s = registraBlocco(cat, s, 0, 6, [])
    expect(s.livello).toBe('A1')
    expect(s.finito).toBe(true)
  })

  it('termina sempre entro il numero massimo di blocchi', () => {
    let s = iniziaPiazzamento(cat)
    for (let i = 0; i < 50 && !s.finito; i++) {
      s = registraBlocco(cat, s, i % 2 === 0 ? 6 : 0, 6, [])
    }
    expect(s.finito).toBe(true)
    expect(s.blocchi.length).toBeLessThanOrEqual(MASSIMO_BLOCCHI)
  })
})
