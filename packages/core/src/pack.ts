import { deflate, fromBase64Url, inflate, toBase64Url } from './bytes.ts'
import { hashString } from './rng.ts'
import type { Domanda, DomandaMascherata, Pool, Soluzione } from './types.ts'

export const SALE = 'poliglotta/v1'

/**
 * Keystream xorshift32 seminato dall'id della domanda.
 * Offuscamento, non cifratura: la chiave viaggia insieme al codice del sito,
 * quindi ferma il curioso che apre la scheda Rete, non chi ci si impegna.
 */
function keystream(id: string, lunghezza: number): Uint8Array {
  let stato = hashString(id + ':' + SALE) || 1
  const out = new Uint8Array(lunghezza)
  for (let i = 0; i < lunghezza; i++) {
    stato ^= stato << 13
    stato >>>= 0
    stato ^= stato >>> 17
    stato ^= stato << 5
    stato >>>= 0
    out[i] = stato & 0xff
  }
  return out
}

export function estraiSoluzione(d: Domanda): Soluzione {
  switch (d.type) {
    case 'mcq':
      return { type: 'mcq', answer: d.answer, distractors: d.distractors, explanation: d.explanation }
    case 'gap':
      return { type: 'gap', accept: d.accept, explanation: d.explanation }
    case 'error-id':
      return { type: 'error-id', wrong_token: d.wrong_token, accept: d.accept, explanation: d.explanation }
    case 'multi-gap':
      return { type: 'multi-gap', blanks: d.blanks, explanation: d.explanation }
  }
}

export function maschera(id: string, s: Soluzione): string {
  const chiaro = new TextEncoder().encode(JSON.stringify(s))
  const k = keystream(id, chiaro.length)
  return toBase64Url(chiaro.map((b, i) => b ^ k[i]!))
}

export function smaschera(id: string, blob: string): Soluzione {
  const cifrato = fromBase64Url(blob)
  const k = keystream(id, cifrato.length)
  const chiaro = cifrato.map((b, i) => b ^ k[i]!)
  return JSON.parse(new TextDecoder().decode(chiaro)) as Soluzione
}

export interface Pack {
  item: string
  questions: DomandaMascherata[]
}

/** Serializza un pool per il client: solo le domande reviewed, soluzioni mascherate. */
export async function scriviPack(pool: Pool): Promise<Uint8Array> {
  const questions = pool.questions
    .filter(q => q.status === 'reviewed')
    .map(q => {
      const {
        answer: _a, distractors: _d, accept: _c, wrong_token: _w, explanation: _e, blanks: _b, ...visibile
      } = q as Domanda & Partial<Record<'answer' | 'distractors' | 'accept' | 'wrong_token' | 'blanks', unknown>>
      const extra =
        q.type === 'multi-gap' && q.blanks.some(b => b.options && b.options.length > 0)
          ? { blank_options: q.blanks.map(b => b.options ?? null) }
          : {}
      return { ...visibile, ...extra, sol: maschera(q.id, estraiSoluzione(q)) } as DomandaMascherata
    })
  const json = JSON.stringify({ item: pool.item, questions } satisfies Pack)
  return deflate(new TextEncoder().encode(json))
}

export async function leggiPack(dati: Uint8Array): Promise<Pack> {
  const json = new TextDecoder().decode(await inflate(dati))
  return JSON.parse(json) as Pack
}
