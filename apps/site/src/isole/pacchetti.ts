import {
  leggiPack,
  type CatalogoPiazzabile, type DomandaMascherata, type Item,
} from '@poliglotta/core'
import type { Indice, VoceIndice } from '../../scripts/genera-pack.ts'

export type { Indice, VoceIndice }

export interface Pacchetto {
  questions: DomandaMascherata[]
}

const cache = new Map<string, Pacchetto>()

/** Solo per i test: in pagina la cache dura quanto la pagina. */
export const svuotaCache = (): void => void cache.clear()

/**
 * Le mappe fra slug e id numerico, prese dall'indice e non dall'ordine dei
 * file: gli id vengono da ids.log ed è l'unica cosa su cui i save code
 * possono contare.
 */
export function mappeId(indice: Indice) {
  // Senza id il progresso verrebbe scartato voce per voce, in silenzio, e chi
  // studia si ritroverebbe il salvataggio vuoto senza un errore da nessuna
  // parte. Meglio fermarsi subito.
  const senzaId = indice.items.filter(v => typeof v.id !== 'number')
  if (senzaId.length > 0) {
    throw new Error(
      `l'indice non porta gli id numerici di: ${senzaId.map(v => v.slug).join(', ')}. `
      + 'Rigenera i pack.',
    )
  }
  return {
    idPerSlug: new Map(indice.items.map(v => [v.slug, v.id])),
    slugPerId: new Map(indice.items.map(v => [v.id, v.slug])),
  }
}

export async function caricaIndice(
  studiata: string,
  veicolare: string,
  f = globalThis.fetch,
): Promise<Indice> {
  const risposta = await f(`/packs/${studiata}/${veicolare}/index.json`)
  return await risposta.json() as Indice
}

/** Scarica i pack mancanti, in parallelo, saltando quelli già in cache. */
export async function caricaPacchetti(
  studiata: string,
  veicolare: string,
  slugs: string[],
  f = globalThis.fetch,
): Promise<Map<string, Pacchetto>> {
  const out = new Map<string, Pacchetto>()
  await Promise.all(slugs.map(async slug => {
    const chiave = `${studiata}/${veicolare}/${slug}`
    let pack = cache.get(chiave)
    if (!pack) {
      const risposta = await f(`/packs/${studiata}/${veicolare}/${slug}.pack`)
      const letto = await leggiPack(new Uint8Array(await risposta.arrayBuffer()))
      pack = { questions: letto.questions }
      cache.set(chiave, pack)
    }
    out.set(slug, pack)
  }))
  return out
}

/**
 * Il catalogo che il client può costruire: gli item con i loro metadati, e le
 * domande così come le ha davvero, cioè con la soluzione ancora mascherata.
 */
export function costruisciCatalogoClient(
  indice: Indice,
  pacchetti: Map<string, Pacchetto>,
): CatalogoPiazzabile<DomandaMascherata> {
  const items = new Map<string, Item>()
  for (const v of indice.items) {
    items.set(v.slug, {
      slug: v.slug,
      title: v.title,
      category: v.category,
      level: v.level,
      prerequisites: v.prerequisites,
      concepts: v.concepts,
      common_errors: [],
      status: 'reviewed', // nell'indice ci finiscono solo gli item pubblicati
    })
  }
  return { lingua: indice.lingua, items, pools: pacchetti }
}
