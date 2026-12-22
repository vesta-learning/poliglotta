import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { scriviPack } from '@poliglotta/core'
import { caricaCorso, elencaCorsi, type CatalogoCaricato } from '@poliglotta/content'

export interface VoceIndice {
  slug: string
  /** L'id numerico assegnato da ids.log, quello che finisce nei save code. */
  id: number
  title: string
  level: string
  category: string
  concepts: string[]
  prerequisites: string[]
  domande: number
}

export interface Indice {
  lingua: CatalogoCaricato['lingua']
  /** Il nome della lingua studiata, in quella di chi studia. */
  nome: string
  veicolare: string
  items: VoceIndice[]
  nomiCategoria: Record<string, string>
  nomiConcetto: Record<string, string>
}

/**
 * Da `content/` agli asset che il browser scarica, una cartella per **coppia**
 * di lingue: `<studiata>/<veicolare>/`.
 *
 * Lo stimolo viene così duplicato per ogni lingua veicolare. Costa qualche KB
 * e risparmia una seconda richiesta per ogni item, che a parità di contenuto
 * pesa di più.
 */
export async function generaPack(radiceContenuti: string, destinazione: string) {
  await rm(destinazione, { recursive: true, force: true })
  let coppie = 0
  let items = 0
  let domande = 0

  for (const { studiata, veicolari } of await elencaCorsi(radiceContenuti)) {
    for (const veicolare of veicolari) {
      const { catalogo, segnalazioni } = await caricaCorso(radiceContenuti, studiata, veicolare)
      const errori = segnalazioni.filter(s => s.gravita === 'errore')
      if (!catalogo || errori.length > 0) {
        throw new Error(
          `contenuti non validi per ${studiata} in ${veicolare}:\n`
          + errori.map(e => `  ${e.dove}: ${e.messaggio}`).join('\n'),
        )
      }

      const cartella = join(destinazione, studiata, veicolare)
      await mkdir(cartella, { recursive: true })

      const indice: Indice = {
        lingua: catalogo.lingua,
        nome: catalogo.nome,
        veicolare,
        items: [],
        nomiCategoria: {},
        nomiConcetto: {},
      }

      for (const [slug, item] of catalogo.items) {
        // Non pubblicato se manca la revisione della base o della glossa.
        if (item.status !== 'reviewed') continue
        const pool = catalogo.pools.get(slug)
        const pubblicabili = pool?.questions.filter(q => q.status === 'reviewed') ?? []

        const id = catalogo.idPerSlug.get(slug)
        if (id === undefined) {
          throw new Error(`l'item "${slug}" non ha un id nel registro: esegui scripts/nuovo-id.ts`)
        }

        // Draft labels must not appear in the public test filters.
        for (const [key, name] of catalogo.nomiCategoria) {
          if (item.category === key || item.category.startsWith(key + '/')) indice.nomiCategoria[key] = name
        }
        for (const key of item.concepts) indice.nomiConcetto[key] = catalogo.nomiConcetto.get(key) ?? key
        indice.items.push({
          slug,
          id,
          title: item.title,
          level: item.level,
          category: item.category,
          concepts: item.concepts,
          prerequisites: item.prerequisites,
          domande: pubblicabili.length,
        })
        items++
        domande += pubblicabili.length

        if (pool) await writeFile(join(cartella, `${slug}.pack`), await scriviPack(pool))
      }

      await writeFile(join(cartella, 'index.json'), JSON.stringify(indice))
      coppie++
    }
  }

  return { coppie, items, domande }
}

// Eseguito direttamente dalla cartella del sito: scrive dentro public/.
if (import.meta.filename === process.argv[1]) {
  const esito = await generaPack('../../content', 'public/packs')
  console.log(`pack generati: ${esito.coppie} coppie di lingue, ${esito.items} item, ${esito.domande} domande`)
}
