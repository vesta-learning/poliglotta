import { describe, it, expect } from 'vitest'
import {
  SchemaLingua, SchemaItem, SchemaPool, SchemaVoceId, formattaErroriZod,
  SchemaItemBase, SchemaPoolBase, SchemaGlossaItem, SchemaGlossaPool, SchemaMeta, SchemaInterfaccia,
} from '../src/index.ts'

const linguaValida = {
  code: 'en', name: { it: 'Inglese' }, direction: 'ltr', scripts: ['latn'],
  levels: { system: 'cefr', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
  features: { readings: false, transliteration: false },
  normalization: ['case', 'apostrophes'],
}

const itemValido = {
  slug: 'present-perfect', title: 'Present perfect', category: 'verbs/tense-aspect',
  level: 'B1', prerequisites: ['past-simple'], concepts: ['life-experience'],
  common_errors: [{ wrong: 'a', right: 'b', why: 'c' }], status: 'reviewed',
}

const sceltaValida = {
  id: 'pp-0001', type: 'mcq', difficulty: 2, tests: 'life-experience',
  prompt: 'I ___ it.', options: ['saw', 'have seen'], answer: 1,
  distractors: { '0': 'motivo' }, explanation: 'perché', status: 'reviewed', reviewed_by: ['alice'],
}

const pool = (questions: unknown[], next_id = 2) => SchemaPool.safeParse({ item: 'x', next_id, questions })

describe('SchemaLingua', () => {
  it('accetta un pacchetto valido', () => {
    expect(SchemaLingua.safeParse(linguaValida).success).toBe(true)
  })
  it('rifiuta una scala di livelli vuota', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, levels: { system: 'x', values: [] } }).success).toBe(false)
  })
  it('rifiuta livelli duplicati', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, levels: { system: 'x', values: ['A1', 'A1'] } }).success).toBe(false)
  })
  it('rifiuta una regola di normalizzazione sconosciuta', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, normalization: ['inventata'] }).success).toBe(false)
  })
  it('accetta una lingua non CEFR, per esempio con la scala JLPT', () => {
    const giapponese = {
      ...linguaValida, code: 'ja', scripts: ['jpan'],
      levels: { system: 'jlpt', values: ['N5', 'N4', 'N3', 'N2', 'N1'] },
      features: { readings: true, transliteration: true },
    }
    expect(SchemaLingua.safeParse(giapponese).success).toBe(true)
  })
  it('accetta una lingua scritta da destra a sinistra', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, code: 'ar', direction: 'rtl' }).success).toBe(true)
  })
})

describe('SchemaItem', () => {
  it('accetta un item valido', () => {
    expect(SchemaItem.safeParse(itemValido).success).toBe(true)
  })
  it('rifiuta uno slug con maiuscole o spazi', () => {
    expect(SchemaItem.safeParse({ ...itemValido, slug: 'Present Perfect' }).success).toBe(false)
  })
  it('rifiuta un item senza concetti', () => {
    expect(SchemaItem.safeParse({ ...itemValido, concepts: [] }).success).toBe(false)
  })
  it('rifiuta un item che dichiara sé stesso come prerequisito', () => {
    expect(SchemaItem.safeParse({ ...itemValido, prerequisites: ['present-perfect'] }).success).toBe(false)
  })
  it('accetta un livello qualsiasi, perché la scala la controlla il validatore', () => {
    expect(SchemaItem.safeParse({ ...itemValido, level: 'N3' }).success).toBe(true)
  })
})

describe('SchemaPool', () => {
  it('accetta una scelta multipla valida', () => {
    expect(pool([sceltaValida]).success).toBe(true)
  })
  it('rifiuta un indice di risposta fuori dalle opzioni', () => {
    expect(pool([{ ...sceltaValida, answer: 5 }]).success).toBe(false)
  })
  it('rifiuta meno di due opzioni', () => {
    expect(pool([{ ...sceltaValida, options: ['una'], answer: 0 }]).success).toBe(false)
  })
  it('rifiuta opzioni duplicate', () => {
    expect(pool([{ ...sceltaValida, options: ['a', 'a'], answer: 0 }]).success).toBe(false)
  })
  it('rifiuta un id di domanda in formato sbagliato', () => {
    expect(pool([{ ...sceltaValida, id: 'pp1' }]).success).toBe(false)
  })
  it('rifiuta un id il cui ordinale supera next_id', () => {
    expect(pool([{ ...sceltaValida, id: 'pp-0009' }]).success).toBe(false)
  })
  it('rifiuta due domande con lo stesso id', () => {
    expect(pool([sceltaValida, { ...sceltaValida }], 3).success).toBe(false)
  })
  it('rifiuta una domanda reviewed senza revisore', () => {
    expect(pool([{ ...sceltaValida, reviewed_by: [] }]).success).toBe(false)
  })
  it('accetta una bozza senza revisore', () => {
    expect(pool([{ ...sceltaValida, status: 'draft', reviewed_by: [] }]).success).toBe(true)
  })
  it('accetta un completamento con varianti', () => {
    const gap = { id: 'pp-0001', type: 'gap', difficulty: 3, tests: 't', prompt: 'I ___ him.', accept: ['saw', 'did see'], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(pool([gap]).success).toBe(true)
  })
  it('rifiuta un completamento senza risposte accettate', () => {
    const gap = { id: 'pp-0001', type: 'gap', difficulty: 3, tests: 't', prompt: 'I ___ him.', accept: [], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(pool([gap]).success).toBe(false)
  })
  it('accetta un error-id valido', () => {
    const e = { id: 'pp-0001', type: 'error-id', difficulty: 3, tests: 't', prompt: 'I have seen', wrong_token: 1, accept: ['saw'], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(pool([e]).success).toBe(true)
  })
  it('rifiuta un error-id il cui token non esiste nel prompt', () => {
    const e = { id: 'pp-0001', type: 'error-id', difficulty: 3, tests: 't', prompt: 'I have seen', wrong_token: 9, accept: ['saw'], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(pool([e]).success).toBe(false)
  })
  it('accetta un completamento multi-gap valido', () => {
    const mg = {
      id: 'pp-0001', type: 'multi-gap', difficulty: 3, tests: 't',
      prompt: 'She ___ to school while he ___ home.',
      blanks: [
        { accept: ['went', 'walked'], options: ['went', 'walked', 'go'] },
        { accept: ['stayed'] },
      ],
      explanation: 'x', status: 'draft', reviewed_by: [],
    }
    expect(pool([mg]).success).toBe(true)
  })
  it('rifiuta un multi-gap con meno di due spazi o disallineato dal prompt', () => {
    const one = {
      id: 'pp-0001', type: 'multi-gap', difficulty: 3, tests: 't',
      prompt: 'She ___ here.',
      blanks: [{ accept: ['is'] }],
      explanation: 'x', status: 'draft', reviewed_by: [],
    }
    const mismatch = {
      id: 'pp-0001', type: 'multi-gap', difficulty: 3, tests: 't',
      prompt: 'She ___ here and ___ there.',
      blanks: [{ accept: ['is'] }, { accept: ['are'] }, { accept: ['was'] }],
      explanation: 'x', status: 'draft', reviewed_by: [],
    }
    expect(pool([one]).success).toBe(false)
    expect(pool([mismatch]).success).toBe(false)
  })
  it('rifiuta un tipo di domanda inventato', () => {
    expect(pool([{ ...sceltaValida, type: 'inventato' }]).success).toBe(false)
  })
  it('rifiuta una difficoltà fuori da 1-5', () => {
    expect(pool([{ ...sceltaValida, difficulty: 7 }]).success).toBe(false)
  })
})

describe('SchemaVoceId', () => {
  const voce = { seq: 1, op: 'assign', slug: 'a', id: 1, at: '2026-08-11', by: 'x', prev: '0'.repeat(64), hash: 'a'.repeat(64) }
  it('accetta una voce valida', () => {
    expect(SchemaVoceId.safeParse(voce).success).toBe(true)
  })
  it('rifiuta un hash di lunghezza sbagliata', () => {
    expect(SchemaVoceId.safeParse({ ...voce, hash: 'a' }).success).toBe(false)
  })
  it('rifiuta un id minore di 1', () => {
    expect(SchemaVoceId.safeParse({ ...voce, id: 0 }).success).toBe(false)
  })
  it('rifiuta una data malformata', () => {
    expect(SchemaVoceId.safeParse({ ...voce, at: '11/08/2026' }).success).toBe(false)
  })
})

describe('formattaErroriZod', () => {
  it('indica il file e il campo che non va', () => {
    const esito = SchemaItem.safeParse({ ...itemValido, concepts: [] })
    const righe = formattaErroriZod(esito.error!, 'taxonomy/x.md')
    expect(righe[0]).toMatch(/^taxonomy\/x\.md: concepts —/)
  })
})

describe('separazione fra base e glossa', () => {
  const base = {
    slug: 'past-simple', category: 'verbs', level: 'A2', prerequisites: [],
    concepts: ['finished-time'], common_errors: [], status: 'reviewed',
  }
  const domandaBase = {
    id: 'ps-0001', type: 'mcq', difficulty: 1, tests: 'finished-time',
    prompt: 'a ___ b', options: ['x', 'y'], answer: 0, status: 'draft', reviewed_by: [],
  }
  const poolBase = (q: unknown) => SchemaPoolBase.safeParse({ item: 'past-simple', next_id: 2, questions: [q] })

  it('il file base non ammette testo nella lingua di chi studia', () => {
    expect(SchemaItemBase.safeParse({ ...base, title: 'Past simple' }).success).toBe(false)
  })

  it('il file base resta valido senza titolo', () => {
    expect(SchemaItemBase.safeParse(base).success).toBe(true)
  })

  it('una domanda base non porta spiegazioni', () => {
    expect(poolBase(domandaBase).success).toBe(true)
    expect(poolBase({ ...domandaBase, explanation: 'perché' }).success).toBe(false)
    expect(poolBase({ ...domandaBase, distractors: { '1': 'motivo' } }).success).toBe(false)
  })

  it('una glossa di item vuole titolo e stato', () => {
    expect(SchemaGlossaItem.safeParse({ item: 'past-simple', title: 'Past simple', status: 'reviewed', reviewed_by: ['x'] }).success).toBe(true)
    expect(SchemaGlossaItem.safeParse({ item: 'past-simple', status: 'reviewed', reviewed_by: ['x'] }).success).toBe(false)
  })

  it('una glossa reviewed deve avere un revisore', () => {
    expect(SchemaGlossaItem.safeParse({ item: 'a', title: 'A', status: 'reviewed', reviewed_by: [] }).success).toBe(false)
    expect(SchemaGlossaItem.safeParse({ item: 'a', title: 'A', status: 'draft', reviewed_by: [] }).success).toBe(true)
  })

  it('una glossa di pool porta spiegazioni per id', () => {
    const g = {
      item: 'past-simple',
      questions: [{ id: 'ps-0001', explanation: 'perché', distractors: { '1': 'motivo' }, status: 'reviewed', reviewed_by: ['x'] }],
    }
    expect(SchemaGlossaPool.safeParse(g).success).toBe(true)
  })

  it('meta dichiara i nomi leggibili di categorie e concetti', () => {
    const m = {
      nome: 'Inglese', categorie: { verbs: 'Verbi' },
      concetti: { 'finished-time': 'tempo concluso' }, status: 'reviewed', reviewed_by: ['x'],
    }
    expect(SchemaMeta.safeParse(m).success).toBe(true)
    expect(SchemaMeta.safeParse({ ...m, nome: '' }).success).toBe(false)
  })

  it("le stringhe dell'interfaccia sono un dizionario piatto di testi", () => {
    expect(SchemaInterfaccia.safeParse({ 'home.titolo': 'Ciao' }).success).toBe(true)
    expect(SchemaInterfaccia.safeParse({ 'home.titolo': { it: 'Ciao' } }).success).toBe(false)
  })
})
