import { describe, it, expect } from 'vitest'
import { caricaProgresso, salvaProgresso, registraRisposta, ordinaleDi, CHIAVE } from '../src/isole/progresso.ts'
import type { Progresso } from '@poliglotta/core'

const idPerSlug = new Map([['a', 1], ['b', 2]])
const slugPerId = new Map([[1, 'a'], [2, 'b']])

function finto(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size },
  } as Storage
}

const vuoto = (): Progresso => ({ lingua: 'en', items: new Map(), sconosciuti: [] })

describe('progresso', () => {
  it('parte vuoto quando lo storage è vuoto', async () => {
    const p = await caricaProgresso('en', slugPerId, finto())
    expect(p.items.size).toBe(0)
    expect(p.lingua).toBe('en')
  })

  it('fa il giro completo salvataggio → caricamento', async () => {
    const s = finto()
    let p = vuoto()
    p = registraRisposta(p, 'a', 'a-0003', true)
    p = registraRisposta(p, 'a', 'a-0004', false)
    await salvaProgresso(p, idPerSlug, s)

    const tornato = await caricaProgresso('en', slugPerId, s)
    expect(tornato.items.get('a')).toEqual({ seen: 2, correct: 1, seenQuestions: [3, 4] })
  })

  it('quello che salva è un save code valido', async () => {
    const s = finto()
    const p: Progresso = { lingua: 'en', items: new Map([['a', { seen: 1, correct: 1, seenQuestions: [1] }]]), sconosciuti: [] }
    const codice = await salvaProgresso(p, idPerSlug, s)
    expect(codice).toMatch(/^PGL1\./)
    expect(s.getItem(`${CHIAVE}:en`)).toBe(codice)
  })

  it('non conta due volte la stessa domanda vista', () => {
    let p = vuoto()
    p = registraRisposta(p, 'a', 'a-0003', true)
    p = registraRisposta(p, 'a', 'a-0003', false)
    expect(p.items.get('a')!.seenQuestions).toEqual([3])
    expect(p.items.get('a')!.seen).toBe(2)
    expect(p.items.get('a')!.correct).toBe(1)
  })

  it('non modifica il progresso di partenza', () => {
    const p = vuoto()
    const dopo = registraRisposta(p, 'a', 'a-0001', true)
    expect(p.items.size).toBe(0)
    expect(dopo.items.size).toBe(1)
  })

  it('riparte da zero se lo storage contiene spazzatura, senza lanciare', async () => {
    const s = finto()
    s.setItem(`${CHIAVE}:en`, 'non-un-codice')
    const p = await caricaProgresso('en', slugPerId, s)
    expect(p.items.size).toBe(0)
  })

  it("estrae l'ordinale dal suffisso dell'id", () => {
    expect(ordinaleDi('ppvps-0007')).toBe(7)
    expect(ordinaleDi('pastsimple-0123')).toBe(123)
  })
})
