import { ordineTopologico, type Catalogo } from '@poliglotta/core'
import { errore, type Segnalazione } from '../report.ts'

/** I vincoli che attraversano più file, e che quindi Zod non può esprimere. */
export function controllaRiferimenti(cat: Catalogo): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []
  const livelli = new Set(cat.lingua.levels.values)

  for (const [slug, it] of cat.items) {
    const dove = `taxonomy/${slug}`
    if (!livelli.has(it.level)) {
      segnalazioni.push(errore(
        dove,
        `il livello "${it.level}" non esiste nella scala ${cat.lingua.levels.system} ` +
        `(${cat.lingua.levels.values.join(', ')})`,
      ))
    }
    for (const p of it.prerequisites) {
      if (!cat.items.has(p)) {
        segnalazioni.push(errore(dove, `il prerequisito "${p}" non corrisponde a nessun item`))
      }
    }
  }

  try {
    ordineTopologico(cat.items)
  } catch (e) {
    segnalazioni.push(errore('taxonomy', (e as Error).message))
  }

  for (const [slug, pool] of cat.pools) {
    const it = cat.items.get(slug)
    if (!it) {
      segnalazioni.push(errore(`questions/${slug}`, `il pool si riferisce all'item "${slug}", che non esiste`))
      continue
    }
    const concetti = new Set(it.concepts)
    for (const q of pool.questions) {
      if (!concetti.has(q.tests)) {
        segnalazioni.push(errore(
          `questions/${slug}#${q.id}`,
          `mette alla prova il concetto "${q.tests}", che non è fra i concepts dell'item ` +
          `(${it.concepts.join(', ')})`,
        ))
      }
    }
  }

  return segnalazioni
}
