import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { SchemaGlossaItem, SchemaGlossaPool, SchemaMeta, formattaErroriZod } from '@poliglotta/schema'
import { errore, type Segnalazione } from './segnalazioni.ts'

/**
 * Lo strato di commento: tutto ciò che è scritto nella lingua di chi studia.
 * Ne esiste una copia per lingua veicolare, con il proprio stato di revisione,
 * perché un revisore italiano non può approvare il tedesco.
 */

export interface GlossaItem {
  item: string
  title: string
  corpo: string
  status: 'draft' | 'reviewed'
  reviewed_by: string[]
}

export interface GlossaDomanda {
  id: string
  explanation: string
  distractors: Record<string, string>
  status: 'draft' | 'reviewed'
  reviewed_by: string[]
}

export interface Meta {
  nome: string
  categorie: Record<string, string>
  concetti: Record<string, string>
  status: 'draft' | 'reviewed'
}

export interface Glossa {
  meta: Meta
  items: Map<string, GlossaItem>
  domande: Map<string, GlossaDomanda>
}

function frontmatter(testo: string): { dati: unknown; corpo: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(testo)
  if (!m) throw new SyntaxError('manca il frontmatter YAML fra --- e ---')
  return { dati: parse(m[1]!), corpo: testo.slice(m[0].length).trim() }
}

async function fileRicorsivi(radice: string, estensione: string): Promise<string[]> {
  try {
    const voci = await readdir(radice, { withFileTypes: true, recursive: true })
    return voci
      .filter(v => v.isFile() && v.name.endsWith(estensione))
      .map(v => join(v.parentPath, v.name))
      .sort()
  } catch {
    return [] // la cartella può non esistere: è una traduzione appena iniziata
  }
}

export async function caricaGlossa(
  base: string,
  veicolare: string,
): Promise<{ glossa?: Glossa; segnalazioni: Segnalazione[] }> {
  const radice = join(base, 'in', veicolare)
  const segnalazioni: Segnalazione[] = []

  let metaGrezzo: unknown
  try {
    metaGrezzo = parse(await readFile(join(radice, 'meta.yaml'), 'utf8'))
  } catch {
    return {
      segnalazioni: [errore(
        `in/${veicolare}`,
        `manca meta.yaml: la lingua veicolare "${veicolare}" non è configurata per questo corso`,
      )],
    }
  }

  const meta = SchemaMeta.safeParse(metaGrezzo)
  if (!meta.success) {
    const dove = `in/${veicolare}/meta.yaml`
    return { segnalazioni: formattaErroriZod(meta.error, dove).map(m => errore(dove, m)) }
  }

  const items = new Map<string, GlossaItem>()
  for (const percorso of await fileRicorsivi(join(radice, 'taxonomy'), '.md')) {
    const dove = percorso.slice(base.length + 1)
    try {
      const { dati, corpo } = frontmatter(await readFile(percorso, 'utf8'))
      const parsed = SchemaGlossaItem.safeParse(dati)
      if (!parsed.success) {
        segnalazioni.push(...formattaErroriZod(parsed.error, dove).map(m => errore(dove, m)))
        continue
      }
      items.set(parsed.data.item, { ...parsed.data, corpo })
    } catch (e) {
      segnalazioni.push(errore(dove, (e as Error).message))
    }
  }

  const domande = new Map<string, GlossaDomanda>()
  for (const percorso of await fileRicorsivi(join(radice, 'questions'), '.yaml')) {
    const dove = percorso.slice(base.length + 1)
    try {
      const parsed = SchemaGlossaPool.safeParse(parse(await readFile(percorso, 'utf8')))
      if (!parsed.success) {
        segnalazioni.push(...formattaErroriZod(parsed.error, dove).map(m => errore(dove, m)))
        continue
      }
      for (const q of parsed.data.questions) domande.set(q.id, q)
    } catch (e) {
      segnalazioni.push(errore(dove, (e as Error).message))
    }
  }

  return { glossa: { meta: meta.data, items, domande }, segnalazioni }
}
