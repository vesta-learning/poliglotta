import { describe, it, expect } from 'vitest'
import { normalizza, formeNormalizzate, corrisponde, correggi } from '../src/grade.ts'
import type { DomandaVisibile, Soluzione } from '../src/types.ts'

const regole = ['case', 'apostrophes', 'contractions-en'] as const

describe('normalizza', () => {
  it('uniforma maiuscole e spazi', () => {
    expect(normalizza('  Have   SEEN ', regole)).toBe('have seen')
  })

  it('con la regola punctuation ignora la punteggiatura', () => {
    expect(normalizza('saw him.', ['case', 'punctuation'])).toBe('saw him')
  })
})

describe('corrisponde', () => {
  it('uniforma gli apostrofi tipografici', () => {
    expect(corrisponde('didn’t', "didn't", regole)).toBe(true)
  })

  it('espande le contrazioni non ambigue', () => {
    expect(corrisponde("didn't", 'did not', regole)).toBe(true)
    expect(corrisponde("I've", 'i have', regole)).toBe(true)
    expect(corrisponde("won't", 'will not', regole)).toBe(true)
  })

  it("accetta entrambe le letture di 's, che è ambiguo fra is e has", () => {
    expect(corrisponde("he's broken it", 'he has broken it', regole)).toBe(true)
    expect(corrisponde("he's tired", 'he is tired', regole)).toBe(true)
  })

  it("accetta entrambe le letture di 'd, ambiguo fra would e had", () => {
    expect(corrisponde("he'd gone", 'he had gone', regole)).toBe(true)
    expect(corrisponde("he'd go", 'he would go', regole)).toBe(true)
  })

  it('senza la regola non espande', () => {
    expect(corrisponde("didn't", 'did not', ['case'])).toBe(false)
  })

  it('non confonde parole diverse', () => {
    expect(corrisponde('saw', 'seen', regole)).toBe(false)
  })

  it('formeNormalizzate include sempre la forma primaria', () => {
    expect([...formeNormalizzate("he's tired", regole)]).toContain(normalizza("he's tired", regole))
  })
})

describe('correggi', () => {
  const scelta: DomandaVisibile = {
    id: 'q-0001', type: 'mcq', difficulty: 2, tests: 't', prompt: 'p',
    options: ['a', 'b'], status: 'reviewed', reviewed_by: [],
  }
  const solScelta: Soluzione = { type: 'mcq', answer: 1, distractors: { '0': 'confonde X con Y' }, explanation: 'perché b' }

  it("accetta l'indice giusto", () => {
    expect(correggi(scelta, solScelta, 1, regole).corretto).toBe(true)
  })

  it("rifiuta l'indice sbagliato e restituisce il motivo del distrattore", () => {
    const e = correggi(scelta, solScelta, 0, regole)
    expect(e.corretto).toBe(false)
    expect(e.motivoDistrattore).toBe('confonde X con Y')
    expect(e.spiegazione).toBe('perché b')
  })

  it('espone la risposta attesa in chiaro, non il suo indice', () => {
    expect(correggi(scelta, solScelta, 0, regole).attese).toEqual(['b'])
  })

  const gap: DomandaVisibile = {
    id: 'q-0002', type: 'gap', difficulty: 2, tests: 't',
    prompt: 'I ___ him yesterday.', status: 'reviewed', reviewed_by: [],
  }
  const solGap: Soluzione = { type: 'gap', accept: ['saw'], explanation: 'tempo concluso' }

  it('accetta la risposta digitata a meno di maiuscole e spazi', () => {
    expect(correggi(gap, solGap, '  Saw ', regole).corretto).toBe(true)
  })

  it('accetta le varianti equivalenti dopo normalizzazione', () => {
    const sol: Soluzione = { type: 'gap', accept: ['did not go'], explanation: '' }
    expect(correggi(gap, sol, "didn't go", regole).corretto).toBe(true)
  })

  it('rifiuta una risposta diversa ed espone quelle attese', () => {
    const e = correggi(gap, solGap, 'have seen', regole)
    expect(e.corretto).toBe(false)
    expect(e.attese).toEqual(['saw'])
  })

  it('rifiuta la risposta vuota', () => {
    expect(correggi(gap, solGap, '   ', regole).corretto).toBe(false)
  })

  const err: DomandaVisibile = {
    id: 'q-0003', type: 'error-id', difficulty: 3, tests: 't',
    prompt: 'I have seen him yesterday', status: 'reviewed', reviewed_by: [],
  }
  const solErr: Soluzione = { type: 'error-id', wrong_token: 1, accept: ['saw'], explanation: 'avverbio di tempo concluso' }

  it('accetta il token giusto con la correzione giusta', () => {
    expect(correggi(err, solErr, '1:saw', regole).corretto).toBe(true)
  })

  it('rifiuta il token giusto con la correzione sbagliata', () => {
    expect(correggi(err, solErr, '1:see', regole).corretto).toBe(false)
  })

  it('rifiuta il token sbagliato anche con una parola plausibile', () => {
    expect(correggi(err, solErr, '4:saw', regole).corretto).toBe(false)
  })

  it('rifiuta una risposta malformata invece di accettarla per sbaglio', () => {
    expect(correggi(err, solErr, 'saw', regole).corretto).toBe(false)
  })

  const mg: DomandaVisibile = {
    id: 'q-0004', type: 'multi-gap', difficulty: 3, tests: 't',
    prompt: 'She ___ there and he ___ not go.', status: 'reviewed', reviewed_by: [],
  }
  const solMg: Soluzione = {
    type: 'multi-gap',
    blanks: [{ accept: ['went'] }, { accept: ['did'] }],
    explanation: 'due spazi',
  }

  it('corregge multi-gap tutto giusto, con normalizzazione e come stringa pipe/JSON', () => {
    const e1 = correggi(mg, solMg, [' Went ', 'did'], regole)
    expect(e1.corretto).toBe(true)
    expect(e1.esitiSpazi).toEqual([true, true])
    expect(correggi(mg, solMg, 'went|did', regole).corretto).toBe(true)
    expect(correggi(mg, solMg, JSON.stringify(['went', 'did']), regole).corretto).toBe(true)
  })

  it('segnala gli spazi sbagliati individualmente in esitiSpazi', () => {
    const e = correggi(mg, solMg, ['went', 'does'], regole)
    expect(e.corretto).toBe(false)
    expect(e.esitiSpazi).toEqual([true, false])
    expect(e.attese).toEqual(['went | did'])
  })
})
