import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import {
  costruisciMappe, leggiRegistro,
  type Domanda, type Item, type PacchettoLingua, type Pool, type Slug,
} from '@poliglotta/core'
import { SchemaItemBase, SchemaLingua, SchemaPoolBase, formattaErroriZod } from '@poliglotta/schema'
import { caricaGlossa, type Glossa } from './glossa.ts'
import { avviso, errore, type Segnalazione } from './segnalazioni.ts'

export * from './segnalazioni.ts'

/** Un item con il testo della spiegazione nella lingua di chi studia. */
export interface ItemCaricato extends Item {
  corpo: string
}

export interface CatalogoCaricato {
  lingua: PacchettoLingua
  /** Come si chiama la lingua studiata, nella lingua di chi studia. */
  nome: string
  veicolare: string
  items: Map<Slug, ItemCaricato>
  pools: Map<Slug, Pool>
  idPerSlug: Map<Slug, number>
  slugPerId: Map<number, Slug>
  nomiCategoria: Map<string, string>
  nomiConcetto: Map<string, string>
}

export interface Caricamento {
  catalogo?: CatalogoCaricato
  segnalazioni: Segnalazione[]
}

async function sottocartelle(radice: string): Promise<string[]> {
  try {
    const voci = await readdir(radice, { withFileTypes: true })
    return voci.filter(v => v.isDirectory()).map(v => v.name).sort()
  } catch {
    return []
  }
}

async function fileRicorsivi(radice: string, estensione: string): Promise<string[]> {
  try {
    const voci = await readdir(radice, { withFileTypes: true, recursive: true })
    return voci
      .filter(v => v.isFile() && v.name.endsWith(estensione))
      .map(v => join(v.parentPath, v.name))
      .sort()
  } catch {
    return []
  }
}

/** Ogni lingua studiata con le lingue veicolari in cui è commentata. */
export async function elencaCorsi(radice: string): Promise<Array<{ studiata: string; veicolari: string[] }>> {
  const studiate = (await sottocartelle(radice)).filter(n => n !== 'interfaccia')
  return Promise.all(studiate.map(async studiata => ({
    studiata,
    veicolari: await sottocartelle(join(radice, studiata, 'in')),
  })))
}

export async function caricaInterfaccia(radice: string, veicolare: string): Promise<Record<string, string>> {
  const percorso = join(radice, 'interfaccia', `${veicolare}.json`)
  try {
    return JSON.parse(await readFile(percorso, 'utf8')) as Record<string, string>
  } catch {
    throw new Error(`mancano le stringhe dell'interfaccia per la lingua "${veicolare}" (${percorso})`)
  }
}

/**
 * Fonde lo strato base con la glossa nella lingua richiesta, e restituisce
 * `Item` e `Domanda` **complete**: identiche a com'erano prima che i due
 * strati venissero separati. È per questo che `packages/core` non sa nulla
 * di lingue veicolari e non è stato toccato.
 *
 * Regola di pubblicazione: `reviewed` solo se lo sono sia la base sia la
 * glossa. Una traduzione a metà produce meno item, mai item con dentro il
 * testo di un'altra lingua.
 */
export async function caricaCorso(
  radice: string,
  studiata: string,
  veicolare: string,
): Promise<Caricamento> {
  const base = join(radice, studiata)
  const segnalazioni: Segnalazione[] = []

  const lingua = SchemaLingua.safeParse(parse(await readFile(join(base, 'language.yaml'), 'utf8')))
  if (!lingua.success) {
    const dove = `${studiata}/language.yaml`
    return { segnalazioni: formattaErroriZod(lingua.error, dove).map(m => errore(dove, m)) }
  }

  const { glossa, segnalazioni: daGlossa } = await caricaGlossa(base, veicolare)
  segnalazioni.push(...daGlossa)
  if (!glossa) return { segnalazioni }

  const items = new Map<Slug, ItemCaricato>()
  for (const percorso of await fileRicorsivi(join(base, 'taxonomy'), '.yaml')) {
    const dove = percorso.slice(base.length + 1)
    try {
      const parsed = SchemaItemBase.safeParse(parse(await readFile(percorso, 'utf8')))
      if (!parsed.success) {
        segnalazioni.push(...formattaErroriZod(parsed.error, dove).map(m => errore(dove, m)))
        continue
      }
      const b = parsed.data
      const g = glossa.items.get(b.slug)
      if (!g) {
        segnalazioni.push(avviso(
          `in/${veicolare}`,
          `l'item "${b.slug}" non è tradotto: non comparirà per chi usa questa lingua`,
        ))
      }
      items.set(b.slug, {
        ...b,
        // Ripiego sullo slug, non su un'altra lingua: un titolo italiano in
        // un corso tedesco sarebbe peggio di un identificatore grezzo, e
        // comunque l'item non viene pubblicato.
        title: g?.title ?? b.slug,
        corpo: g?.corpo ?? '',
        status: b.status === 'reviewed' && g?.status === 'reviewed' ? 'reviewed' : 'draft',
      })
    } catch (e) {
      segnalazioni.push(errore(dove, (e as Error).message))
    }
  }

  const pools = new Map<Slug, Pool>()
  for (const percorso of await fileRicorsivi(join(base, 'questions'), '.yaml')) {
    const dove = percorso.slice(base.length + 1)
    try {
      const parsed = SchemaPoolBase.safeParse(parse(await readFile(percorso, 'utf8')))
      if (!parsed.success) {
        segnalazioni.push(...formattaErroriZod(parsed.error, dove).map(m => errore(dove, m)))
        continue
      }
      const questions = parsed.data.questions.map(q => {
        const g = glossa.domande.get(q.id)
        const pubblicabile = q.status === 'reviewed' && g?.status === 'reviewed'
        return {
          ...q,
          explanation: g?.explanation ?? '',
          ...(q.type === 'mcq' ? { distractors: g?.distractors ?? {} } : {}),
          status: pubblicabile ? 'reviewed' : 'draft',
        } as Domanda
      })
      pools.set(parsed.data.item, { ...parsed.data, questions })
    } catch (e) {
      segnalazioni.push(errore(dove, (e as Error).message))
    }
  }

  for (const item of glossa.items.keys()) {
    if (!items.has(item)) {
      segnalazioni.push(errore(
        `in/${veicolare}/taxonomy`,
        `la glossa parla dell'item "${item}", che non esiste nello strato base`,
      ))
    }
  }
  const idNoti = new Set([...pools.values()].flatMap(p => p.questions.map(q => q.id)))
  for (const id of glossa.domande.keys()) {
    if (!idNoti.has(id)) {
      segnalazioni.push(errore(
        `in/${veicolare}/questions`,
        `la glossa parla della domanda "${id}", che non esiste nello strato base`,
      ))
    }
  }

  const { idPerSlug, slugPerId } = costruisciMappe(
    leggiRegistro(await readFile(join(base, 'ids.log'), 'utf8')),
  )

  return {
    catalogo: {
      lingua: lingua.data,
      nome: glossa.meta.nome,
      veicolare,
      items,
      pools,
      idPerSlug,
      slugPerId,
      nomiCategoria: new Map(Object.entries(glossa.meta.categorie)),
      nomiConcetto: new Map(Object.entries(glossa.meta.concetti)),
    },
    segnalazioni,
  }
}
