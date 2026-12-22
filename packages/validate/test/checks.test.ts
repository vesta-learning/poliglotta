import { describe, it, expect } from 'vitest'
import { aggiungiVoce, type Catalogo, type Domanda, type Item, type Pool, type VoceId } from '@poliglotta/core'
import { controllaIds } from '../src/checks/ids.ts'
import { controllaRiferimenti } from '../src/checks/refs.ts'
import { controllaQualita } from '../src/checks/quality.ts'
import type { Segnalazione } from '../src/report.ts'

async function registro(slugs: string[]): Promise<string> {
  let voci: VoceId[] = []
  for (const slug of slugs) {
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug, at: '2026-08-11', by: 'x' })]
  }
  return voci.map(v => JSON.stringify(v)).join('\n') + '\n'
}

const errori = (s: Segnalazione[]) => s.filter(x => x.gravita === 'errore')
const testo = (s: Segnalazione[]) => s.map(x => x.messaggio).join(' | ')

describe('controllaIds', () => {
  it('accetta un registro integro senza precedente', async () => {
    expect(errori(await controllaIds(null, await registro(['a', 'b']), new Set(['a', 'b'])))).toEqual([])
  })

  it("accetta un'aggiunta in coda", async () => {
    const primo = await registro(['a', 'b'])
    const secondo = await registro(['a', 'b', 'c'])
    expect(errori(await controllaIds(primo, secondo, new Set(['a', 'b', 'c'])))).toEqual([])
  })

  it('rifiuta la modifica di una riga passata', async () => {
    const primo = await registro(['a', 'b'])
    const alterato = primo.replace('"a"', '"manomesso"')
    const s = await controllaIds(primo, alterato, new Set(['manomesso', 'b']))
    expect(errori(s).length).toBeGreaterThan(0)
    expect(testo(errori(s))).toMatch(/append-only|prefisso/i)
  })

  it('rifiuta la rimozione di una riga', async () => {
    const primo = await registro(['a', 'b', 'c'])
    const secondo = await registro(['a', 'b'])
    expect(errori(await controllaIds(primo, secondo, new Set(['a', 'b']))).length).toBeGreaterThan(0)
  })

  it('rifiuta il riordino delle righe', async () => {
    const righe = (await registro(['a', 'b'])).trim().split('\n')
    const invertito = [righe[1], righe[0]].join('\n') + '\n'
    expect(errori(await controllaIds(null, invertito, new Set(['a', 'b']))).length).toBeGreaterThan(0)
  })

  it('segnala uno slug attivo senza voce nel registro', async () => {
    const s = await controllaIds(null, await registro(['a']), new Set(['a', 'orfano']))
    expect(testo(errori(s))).toMatch(/orfano/)
  })

  it('segnala una voce del registro senza item corrispondente', async () => {
    const s = await controllaIds(null, await registro(['a', 'sparito']), new Set(['a']))
    expect(testo(errori(s))).toMatch(/sparito/)
  })
})

function item(slug: string, over: Partial<Item> = {}): Item {
  return {
    slug, title: slug, category: 'verbs', level: 'B1', prerequisites: [],
    concepts: ['x'], common_errors: [], status: 'reviewed', ...over,
  }
}

function scelta(id: string, over: Partial<Extract<Domanda, { type: 'mcq' }>> = {}): Domanda {
  return {
    id, type: 'mcq', difficulty: 2, tests: 'x', prompt: `prompt ${id}`,
    options: ['aa', 'bb'], answer: 0, distractors: { '1': 'motivo' }, explanation: 'e',
    status: 'reviewed', reviewed_by: ['alice'], ...over,
  }
}

function catalogo(items: Item[], pools: Pool[]): Catalogo {
  return {
    lingua: {
      code: 'en', name: {}, direction: 'ltr', scripts: ['latn'],
      levels: { system: 'cefr', values: ['A1', 'B1', 'C1'] },
      features: { readings: false, transliteration: false }, normalization: ['case'],
    },
    items: new Map(items.map(i => [i.slug, i])),
    pools: new Map(pools.map(p => [p.item, p])),
    idPerSlug: new Map(items.map((i, n) => [i.slug, n + 1])),
    slugPerId: new Map(items.map((i, n) => [n + 1, i.slug])),
  }
}

describe('controllaRiferimenti', () => {
  it('accetta un catalogo coerente', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001')] }])
    expect(errori(controllaRiferimenti(cat))).toEqual([])
  })

  it('rifiuta un livello fuori dalla scala della lingua', () => {
    expect(testo(controllaRiferimenti(catalogo([item('a', { level: 'B7' })], [])))).toMatch(/B7/)
  })

  it('rifiuta un prerequisito inesistente', () => {
    expect(testo(controllaRiferimenti(catalogo([item('a', { prerequisites: ['fantasma'] })], [])))).toMatch(/fantasma/)
  })

  it('rifiuta un ciclo fra prerequisiti', () => {
    const cat = catalogo([item('a', { prerequisites: ['b'] }), item('b', { prerequisites: ['a'] })], [])
    expect(testo(controllaRiferimenti(cat))).toMatch(/cicl/i)
  })

  it('rifiuta un pool che punta a un item inesistente', () => {
    const cat = catalogo([item('a')], [{ item: 'fantasma', next_id: 2, questions: [] }])
    expect(testo(controllaRiferimenti(cat))).toMatch(/fantasma/)
  })

  it("rifiuta una domanda che dichiara un concetto non previsto dall'item", () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { tests: 'inventato' })] }])
    expect(testo(controllaRiferimenti(cat))).toMatch(/inventato/)
  })
})

describe('controllaQualita', () => {
  const avvisi = (c: Catalogo) => testo(controllaQualita(c))

  it('non segnala nulla su un pool sano', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, {
        options: ['aaaa', 'bbbb'], answer: i % 2,
        distractors: { '0': 'm', '1': 'm' }, prompt: `frase numero ${i}`,
      }))
    expect(controllaQualita(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toEqual([])
  })

  it('segnala quando la risposta giusta è quasi sempre la più lunga', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, {
        options: ['si', 'una risposta molto più lunga'], answer: 1,
        distractors: { '0': 'm' }, prompt: `frase ${i}`,
      }))
    expect(avvisi(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toMatch(/più lunga/)
  })

  it('segnala quando la risposta corretta è sempre nella stessa posizione', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, {
        options: ['aaaa', 'bbbb'], answer: 0,
        distractors: { '1': 'm' }, prompt: `frase ${i}`,
      }))
    expect(avvisi(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toMatch(/posizione/)
  })

  it('segnala un distrattore senza spiegazione', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { distractors: {} })] }])
    expect(avvisi(cat)).toMatch(/distrattor/)
  })

  it('segnala due domande quasi identiche', () => {
    const cat = catalogo([item('a')], [{
      item: 'a', next_id: 3,
      questions: [
        scelta('a-0001', { prompt: 'I have seen him twice' }),
        scelta('a-0002', { prompt: 'I have seen him twice.' }),
      ],
    }])
    expect(avvisi(cat)).toMatch(/simil|identic/i)
  })

  it('segnala un item reviewed senza domande reviewed', () => {
    const cat = catalogo([item('a')], [{
      item: 'a', next_id: 2,
      questions: [scelta('a-0001', { status: 'draft', reviewed_by: [] })],
    }])
    expect(avvisi(cat)).toMatch(/nessuna domanda/i)
  })

  it('gli esiti di qualità sono avvisi, non errori', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { distractors: {} })] }])
    expect(controllaQualita(cat).every(s => s.gravita === 'avviso')).toBe(true)
  })

  it('segnala quando il lessico supera il livello dell\'item', () => {
    const wordlist = new Map([['ubiquitous', 'C2']])
    const cat = catalogo([item('a', { level: 'A1' })], [{
      item: 'a', next_id: 2,
      questions: [scelta('a-0001', { prompt: 'It is ubiquitous' })],
    }])
    const seg = controllaQualita(cat, wordlist)
    expect(testo(seg)).toMatch(/ubiquitous/i)
  })
})
