import { describe, it, expect } from 'vitest'
import { codificaProgresso, decodificaProgresso, PREFISSO_SAVE } from '../src/savecode.ts'
import { Rng } from '../src/rng.ts'
import type { Progresso, StatoItem } from '../src/types.ts'

const idPerSlug = new Map([['a', 1], ['b', 2], ['c', 7]])
const slugPerId = new Map([[1, 'a'], [2, 'b'], [7, 'c']])

const esempio: Progresso = {
  lingua: 'en',
  items: new Map([
    ['a', { seen: 12, correct: 9, seenQuestions: [1, 2, 5, 40] }],
    ['c', { seen: 3, correct: 0, seenQuestions: [7] }],
  ]),
  sconosciuti: [],
}

describe('save code', () => {
  it('fa il round-trip', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    expect(codice.startsWith(PREFISSO_SAVE)).toBe(true)
    const tornato = await decodificaProgresso(codice, slugPerId)
    expect(tornato.lingua).toBe('en')
    expect(tornato.items.get('a')).toEqual(esempio.items.get('a'))
    expect(tornato.items.get('c')).toEqual(esempio.items.get('c'))
    expect(tornato.items.size).toBe(2)
  })

  it('produce un codice compatto per uno studente realistico', async () => {
    const rng = new Rng('realistico')
    const items = new Map<string, StatoItem>()
    const id = new Map<string, number>()
    for (let i = 1; i <= 20; i++) {
      const slug = `item-${i}`
      id.set(slug, i)
      const viste = 8 + rng.int(6)
      items.set(slug, {
        seen: viste,
        correct: rng.int(viste + 1),
        seenQuestions: [...new Set(Array.from({ length: viste }, () => 1 + rng.int(25)))].sort((x, y) => x - y),
      })
    }
    const codice = await codificaProgresso({ lingua: 'en', items, sconosciuti: [] }, id)
    expect(codice.length).toBeLessThan(600)
  })

  it('non usa caratteri che si rompono in un URL', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    expect(encodeURIComponent(codice)).toBe(codice)
  })

  it('rifiuta un codice corrotto', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    const corrotto = codice.slice(0, -4) + (codice.at(-4) === 'A' ? 'B' : 'A') + codice.slice(-3)
    await expect(decodificaProgresso(corrotto, slugPerId)).rejects.toThrow()
  })

  it('rifiuta un prefisso sconosciuto', async () => {
    await expect(decodificaProgresso('PGL9.abcd', slugPerId)).rejects.toThrow(/formato/i)
  })

  it('conserva gli item il cui id non è noto a questa build', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    const buildVecchia = new Map([[1, 'a']])
    const tornato = await decodificaProgresso(codice, buildVecchia)
    expect(tornato.items.size).toBe(1)
    expect(tornato.sconosciuti).toEqual([{ id: 7, seen: 3, correct: 0, seenQuestions: [7] }])

    const rifatto = await codificaProgresso(tornato, new Map([['a', 1]]))
    const finale = await decodificaProgresso(rifatto, slugPerId)
    expect(finale.items.get('c')).toEqual({ seen: 3, correct: 0, seenQuestions: [7] })
  })

  it('gestisce il progresso vuoto', async () => {
    const vuoto: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    const tornato = await decodificaProgresso(await codificaProgresso(vuoto, idPerSlug), slugPerId)
    expect(tornato.items.size).toBe(0)
  })

  it('lascia cadere gli item ritirati, che non hanno più un id', async () => {
    const conRitirato: Progresso = {
      lingua: 'en',
      items: new Map([['a', { seen: 1, correct: 1, seenQuestions: [] }], ['ritirato', { seen: 5, correct: 5, seenQuestions: [] }]]),
      sconosciuti: [],
    }
    const tornato = await decodificaProgresso(await codificaProgresso(conRitirato, idPerSlug), slugPerId)
    expect([...tornato.items.keys()]).toEqual(['a'])
  })
})
