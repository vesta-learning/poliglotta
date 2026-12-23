import { describe, it, expect } from 'vitest'
import { maschera, smaschera, estraiSoluzione, scriviPack, leggiPack } from '../src/pack.ts'
import type { Domanda, Pool } from '../src/types.ts'

const scelta: Domanda = {
  id: 'ppvps-0007', type: 'mcq', difficulty: 2, tests: 'life-experience',
  prompt: 'I ___ that film three times.',
  options: ['saw', 'have seen', 'was seeing', 'had seen'],
  answer: 1,
  distractors: { '0': 'Evento datato', '2': 'Continuo per uno stato', '3': 'Trapassato senza riferimento' },
  explanation: 'Esperienza di vita senza tempo concluso.',
  status: 'reviewed', reviewed_by: ['alice'],
}

const bozza: Domanda = { ...scelta, id: 'ppvps-0008', status: 'draft', reviewed_by: [] }

const pool: Pool = { item: 'present-perfect-vs-past-simple', next_id: 9, questions: [scelta, bozza] }

describe('mascheramento', () => {
  it('fa il round-trip', () => {
    const s = estraiSoluzione(scelta)
    expect(smaschera(scelta.id, maschera(scelta.id, s))).toEqual(s)
  })

  it('non lascia la risposta in chiaro nel blob', () => {
    const blob = maschera(scelta.id, estraiSoluzione(scelta))
    expect(blob).not.toContain('have seen')
    expect(blob).not.toContain('Esperienza')
  })

  it('con un id diverso non restituisce la soluzione originale', () => {
    const blob = maschera(scelta.id, estraiSoluzione(scelta))
    let diverso: unknown = null
    try {
      diverso = smaschera('altro-0001', blob)
    } catch {
      // atteso: smascherando con la chiave sbagliata di solito non esce JSON valido
    }
    expect(diverso).not.toEqual(estraiSoluzione(scelta))
  })

  it('funziona su tutti e quattro i tipi di domanda', () => {
    const gap: Domanda = { id: 'x-0001', type: 'gap', difficulty: 1, tests: 't', prompt: 'p', accept: ['saw'], explanation: 'e', status: 'reviewed', reviewed_by: ['a'] }
    const err: Domanda = { id: 'x-0002', type: 'error-id', difficulty: 1, tests: 't', prompt: 'a b c', wrong_token: 1, accept: ['saw'], explanation: 'e', status: 'reviewed', reviewed_by: ['a'] }
    const mg: Domanda = { id: 'x-0003', type: 'multi-gap', difficulty: 1, tests: 't', prompt: 'a ___ b ___', blanks: [{ accept: ['x'], options: ['x', 'y'] }, { accept: ['z'] }], explanation: 'e', status: 'reviewed', reviewed_by: ['a'] }
    for (const d of [gap, err, mg]) {
      expect(smaschera(d.id, maschera(d.id, estraiSoluzione(d)))).toEqual(estraiSoluzione(d))
    }
  })
})

describe('pack', () => {
  it('esclude le domande in bozza', async () => {
    const letto = await leggiPack(await scriviPack(pool))
    expect(letto.questions.map(q => q.id)).toEqual(['ppvps-0007'])
  })

  it('non contiene la risposta in chiaro nei byte serializzati', async () => {
    const dati = await scriviPack(pool)
    const testo = new TextDecoder().decode(dati)
    expect(testo).not.toContain('Esperienza di vita')
  })

  it('conserva prompt e opzioni, che servono per mostrare la domanda', async () => {
    const letto = await leggiPack(await scriviPack(pool))
    const q = letto.questions[0]!
    expect(q.prompt).toBe(scelta.prompt)
    expect((q as unknown as { options: string[] }).options).toEqual(scelta.options)
    expect(smaschera(q.id, q.sol)).toEqual(estraiSoluzione(scelta))
  })

  it('non lascia trapelare la risposta in nessun campo visibile', async () => {
    const letto = await leggiPack(await scriviPack(pool))
    const q = letto.questions[0]! as unknown as Record<string, unknown>
    expect(q['answer']).toBeUndefined()
    expect(q['distractors']).toBeUndefined()
    expect(q['explanation']).toBeUndefined()
  })

  it('è più piccolo del JSON equivalente', async () => {
    const dati = await scriviPack(pool)
    expect(dati.length).toBeLessThan(JSON.stringify(pool).length)
  })

  it('maschera blanks in multi-gap ed espone solo blank_options', async () => {
    const mg: Domanda = {
      id: 'mg-0001', type: 'multi-gap', difficulty: 2, tests: 't',
      prompt: 'I ___ here and she ___ there.',
      blanks: [
        { accept: ['am'], options: ['am', 'is'] },
        { accept: ['stays'] },
      ],
      explanation: 'spiegazione', status: 'reviewed', reviewed_by: ['alice'],
    }
    const letto = await leggiPack(await scriviPack({ item: 'test', next_id: 2, questions: [mg] }))
    const q = letto.questions[0]! as unknown as Record<string, unknown>
    expect(q['blanks']).toBeUndefined()
    expect(q['blank_options']).toEqual([['am', 'is'], null])
    expect(smaschera(mg.id, String(q['sol']))).toEqual(estraiSoluzione(mg))
  })
})
