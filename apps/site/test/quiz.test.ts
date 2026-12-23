import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { smaschera, type DomandaMascherata, type Progresso } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'
import { caricaIndice, caricaPacchetti } from '../src/isole/pacchetti.ts'
import { Quiz } from '../src/isole/quiz.ts'

let dest: string

const fetchFinto = (async (url: string | URL) =>
  new Response(new Uint8Array(await readFile(join(dest, String(url).replace('/packs/', '')))))
) as unknown as typeof globalThis.fetch

const vuoto = (): Progresso => ({ lingua: 'en', items: new Map(), sconosciuti: [] })

async function nuovoQuiz(lunghezza = 4, progresso = vuoto(), seme = 'test') {
  const indice = await caricaIndice('en', 'it', fetchFinto)
  const pacchetti = await caricaPacchetti('en', 'it', indice.items.map(i => i.slug), fetchFinto)
  return Quiz.avvia({ lingua: 'en', modo: 'fixed', lunghezza, seme }, indice, pacchetti, progresso)
}

/** La risposta giusta, ricavata smascherando la soluzione. */
function rispostaGiusta(q: DomandaMascherata): string | number | string[] {
  const sol = smaschera(q.id, q.sol)
  if (sol.type === 'mcq') return sol.answer
  if (sol.type === 'gap') return sol.accept[0]!
  if (sol.type === 'multi-gap') return sol.blanks.map(b => b.accept[0] ?? '')
  return `${sol.wrong_token}:${sol.accept[0]!}`
}

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('Quiz', () => {
  it('parte dalla prima domanda', async () => {
    const q = await nuovoQuiz()
    expect(q.stato.indice).toBe(0)
    expect(q.stato.totale).toBe(4)
    expect(q.stato.corrente).toBeDefined()
    expect(q.stato.finito).toBe(false)
  })

  it('riconosce la risposta giusta e la conta', async () => {
    const q = await nuovoQuiz()
    const esito = q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
    expect(esito.corretto).toBe(true)
    expect(q.stato.giuste).toBe(1)
  })

  it('sulla risposta sbagliata restituisce la spiegazione', async () => {
    const q = await nuovoQuiz()
    const domanda = q.stato.corrente!.domanda
    const sol = smaschera(domanda.id, domanda.sol)
    const sbagliata = sol.type === 'mcq' ? (sol.answer + 1) % 2 : 'zzz'
    const esito = q.rispondi(sbagliata)
    expect(esito.corretto).toBe(false)
    expect(esito.spiegazione.length).toBeGreaterThan(0)
    expect(q.stato.giuste).toBe(0)
  })

  it('arriva in fondo e si dichiara finito', async () => {
    const q = await nuovoQuiz(3)
    for (let i = 0; i < 3; i++) {
      q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
      q.avanti()
    }
    expect(q.stato.finito).toBe(true)
    expect(q.stato.corrente).toBeUndefined()
    expect(q.stato.giuste).toBe(3)
  })

  it('accumula il progresso mentre si risponde', async () => {
    const q = await nuovoQuiz(3)
    for (let i = 0; i < 3; i++) {
      q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
      q.avanti()
    }
    const viste = [...q.progresso.items.values()].reduce((s, x) => s + x.seen, 0)
    expect(viste).toBe(3)
  })

  it('non permette di rispondere due volte alla stessa domanda', async () => {
    const q = await nuovoQuiz()
    q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
    expect(() => q.rispondi(0)).toThrow(/già risposto/)
  })

  it('avanti non fa nulla se non si è ancora risposto', async () => {
    const q = await nuovoQuiz()
    q.avanti()
    expect(q.stato.indice).toBe(0)
  })

  it('non riconsegna le domande già viste in un test precedente', async () => {
    const primo = await nuovoQuiz(4, vuoto(), 'a')
    const visti = new Set<string>()
    while (!primo.stato.finito) {
      visti.add(primo.stato.corrente!.domanda.id)
      primo.rispondi(rispostaGiusta(primo.stato.corrente!.domanda))
      primo.avanti()
    }

    const secondo = await nuovoQuiz(4, primo.progresso, 'b')
    while (!secondo.stato.finito) {
      expect(visti.has(secondo.stato.corrente!.domanda.id)).toBe(false)
      secondo.rispondi(0)
      secondo.avanti()
    }
  })

  it('in modalità review seleziona solo gli item deboli da studiare', async () => {
    const indice = await caricaIndice('en', 'it', fetchFinto)
    const pacchetti = await caricaPacchetti('en', 'it', indice.items.map(i => i.slug), fetchFinto)
    
    // Progresso con un item debole (1 giusta su 8 viste) e uno forte (8 su 8)
    const progresso: Progresso = {
      lingua: 'en',
      items: new Map([
        ['past-simple', { seen: 8, correct: 1, seenQuestions: [1, 2, 3, 4] }],
        ['present-perfect-basic', { seen: 8, correct: 8, seenQuestions: [1, 2, 3, 4] }],
      ]),
      sconosciuti: [],
    }

    const q = await Quiz.avvia({ lingua: 'en', modo: 'review', lunghezza: 10, seme: 'rev' }, indice, pacchetti, progresso)
    expect(q.stato.totale).toBeGreaterThan(0)
    for (let i = 0; i < q.stato.totale; i++) {
      expect(q.stato.corrente?.slug).toBe('past-simple')
      q.rispondi(0)
      q.avanti()
    }
  })

  it('in modalità review restituisce un test vuoto se non ci sono item deboli', async () => {
    const indice = await caricaIndice('en', 'it', fetchFinto)
    const pacchetti = await caricaPacchetti('en', 'it', indice.items.map(i => i.slug), fetchFinto)
    const q = await Quiz.avvia({ lingua: 'en', modo: 'review', lunghezza: 10, seme: 'rev' }, indice, pacchetti, vuoto())
    expect(q.stato.totale).toBe(0)
    expect(q.stato.finito).toBe(true)
  })
})
