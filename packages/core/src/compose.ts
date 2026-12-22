import { Rng } from './rng.ts'
import type { CatalogoComponibile, Domanda, DomandaComponibile, Item, Slug } from './types.ts'

export interface RichiestaTest {
  lunghezza: number
  seme: string
  ambito?: { livello?: string; categoria?: string; items?: Slug[] }
  escludi?: ReadonlySet<string>
}

export interface DomandaComposta<Q extends DomandaComponibile = Domanda> {
  slug: Slug
  domanda: Q
}

function itemNellAmbito(cat: { items: Map<Slug, Item> }, ambito: RichiestaTest['ambito']): Slug[] {
  const scelti: Slug[] = []
  for (const [slug, it] of cat.items) {
    if (it.status !== 'reviewed') continue
    if (ambito?.items && !ambito.items.includes(slug)) continue
    if (ambito?.livello && it.level !== ambito.livello) continue
    if (ambito?.categoria && !it.category.startsWith(ambito.categoria)) continue
    scelti.push(slug)
  }
  return scelti.sort()
}

/** Prende a giro dai gruppi finché non raggiunge il totale o li esaurisce. */
function aGiro<Q extends DomandaComponibile>(gruppi: Array<Array<DomandaComposta<Q>>>, totale: number): Array<DomandaComposta<Q>> {
  const presi: Array<DomandaComposta<Q>> = []
  for (let riga = 0; presi.length < totale; riga++) {
    let qualcosaPreso = false
    for (const g of gruppi) {
      if (presi.length >= totale) break
      const q = g[riga]
      if (q) {
        presi.push(q)
        qualcosaPreso = true
      }
    }
    if (!qualcosaPreso) break
  }
  return presi
}

/**
 * Riordina dentro ogni fascia di difficoltà per alternare i concetti.
 *
 * A ogni passo prende, fra le domande che non ripetono il concetto appena
 * uscito, quella del concetto con più occorrenze ancora da piazzare: partire
 * dal concetto minoritario lascerebbe alla fine una coda tutta uguale.
 * L'ordinamento per difficoltà resta intatto perché non si attraversa mai il
 * confine fra due fasce.
 */
function alternaConcetti<Q extends DomandaComponibile>(t: Array<DomandaComposta<Q>>): Array<DomandaComposta<Q>> {
  const out: Array<DomandaComposta<Q>> = []
  for (const [, fascia] of Map.groupBy(t, x => x.domanda.difficulty)) {
    const rimanenti = [...fascia]
    while (rimanenti.length > 0) {
      const ultimo = out.at(-1)?.domanda.tests
      const quante = new Map<string, number>()
      for (const r of rimanenti) {
        quante.set(r.domanda.tests, (quante.get(r.domanda.tests) ?? 0) + 1)
      }
      let scelto = -1
      let migliore = -1
      for (const [i, r] of rimanenti.entries()) {
        if (r.domanda.tests === ultimo) continue
        const n = quante.get(r.domanda.tests)!
        if (n > migliore) {
          migliore = n
          scelto = i
        }
      }
      // Resta un solo concetto: la ripetizione è inevitabile.
      out.push(rimanenti.splice(scelto < 0 ? 0 : scelto, 1)[0]!)
    }
  }
  return out
}

export function componiTest<Q extends DomandaComponibile>(
  cat: CatalogoComponibile<Q>,
  req: RichiestaTest,
): Array<DomandaComposta<Q>> {
  const rng = new Rng(req.seme)
  const slugs = itemNellAmbito(cat, req.ambito)

  const perStato = slugs.map(slug => {
    const tutte = (cat.pools.get(slug)?.questions ?? []).filter(q => q.status === 'reviewed')
    const marca = (q: Q) => ({ slug, domanda: q })
    return {
      nuove: rng.shuffle(tutte.filter(q => !req.escludi?.has(q.id))).map(marca),
      viste: rng.shuffle(tutte.filter(q => req.escludi?.has(q.id))).map(marca),
    }
  })

  // Due passate: prima si distribuiscono a giro tutte le domande mai viste,
  // di qualunque item; solo se non bastano si ripesca fra le già viste. Una
  // passata sola privilegerebbe l'equilibrio fra item sulla freschezza, e
  // riproporrebbe una domanda vecchia mentre altrove ce ne sono di nuove.
  const presi = aGiro(perStato.map(g => g.nuove), req.lunghezza)
  if (presi.length < req.lunghezza) {
    presi.push(...aGiro(perStato.map(g => g.viste), req.lunghezza - presi.length))
  }
  presi.sort((a, b) => a.domanda.difficulty - b.domanda.difficulty)
  return alternaConcetti(presi)
}
