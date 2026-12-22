import { componiTest, type DomandaComposta } from './compose.ts'
import type { CatalogoPiazzabile, DomandaComponibile, Livello } from './types.ts'

export const DOMANDE_PER_BLOCCO = 6
export const MASSIMO_BLOCCHI = 7
const SOGLIA_SALITA = 5 / 6
const SOGLIA_DISCESA = 2 / 6

export interface StatoPiazzamento {
  livello: Livello
  blocchi: Array<{ livello: Livello; giuste: number; totale: number }>
  visti: string[]
  finito: boolean
}

export function iniziaPiazzamento(
  cat: { lingua: { levels: { values: Livello[] } } },
  livelloIniziale?: Livello,
): StatoPiazzamento {
  const scala = cat.lingua.levels.values
  const partenza = livelloIniziale ?? scala[Math.floor(scala.length / 2) - 1] ?? scala[0]!
  return { livello: partenza, blocchi: [], visti: [], finito: false }
}

export function prossimoBlocco<Q extends DomandaComponibile>(
  cat: CatalogoPiazzabile<Q>,
  s: StatoPiazzamento,
  seme: string,
): Array<DomandaComposta<Q>> {
  if (s.finito) return []
  return componiTest(cat, {
    lunghezza: DOMANDE_PER_BLOCCO,
    seme,
    ambito: { livello: s.livello },
    escludi: new Set(s.visti),
  })
}

/**
 * Euristica, non IRT: si sale se il blocco va quasi tutto bene, si scende se
 * va male, ci si ferma appena la stima si assesta. Dà un orientamento, non
 * una misura psicometricamente validata.
 */
export function registraBlocco(
  cat: { lingua: { levels: { values: Livello[] } } },
  s: StatoPiazzamento,
  giuste: number,
  totale: number,
  visti: string[],
): StatoPiazzamento {
  const scala = cat.lingua.levels.values
  const blocchi = [...s.blocchi, { livello: s.livello, giuste, totale }]
  const tuttiVisti = [...s.visti, ...visti]
  const quota = totale === 0 ? 0 : giuste / totale
  const indice = scala.indexOf(s.livello)

  let prossimo = indice
  if (quota >= SOGLIA_SALITA) prossimo = indice + 1
  else if (quota <= SOGLIA_DISCESA) prossimo = indice - 1

  const fuoriScala = prossimo < 0 || prossimo >= scala.length
  const stabile = prossimo === indice
  const giaVisitato = !fuoriScala && blocchi.some(b => b.livello === scala[prossimo])
  const esaurito = blocchi.length >= MASSIMO_BLOCCHI

  return {
    livello: fuoriScala ? s.livello : scala[prossimo]!,
    blocchi,
    visti: tuttiVisti,
    finito: stabile || fuoriScala || giaVisitato || esaurito,
  }
}

/**
 * Il livello più alto in cui lo studente ha superato la soglia di salita; se
 * non ne ha superato nessuno, il più alto in cui almeno se l'è cavata.
 */
export function livelloStimato(s: StatoPiazzamento): Livello {
  const superati = s.blocchi.filter(b => b.totale > 0 && b.giuste / b.totale >= SOGLIA_SALITA)
  if (superati.length > 0) return superati.at(-1)!.livello
  const intermedi = s.blocchi.filter(b => b.totale > 0 && b.giuste / b.totale > SOGLIA_DISCESA)
  if (intermedi.length > 0) return intermedi.at(-1)!.livello
  return s.blocchi.at(-1)?.livello ?? s.livello
}
