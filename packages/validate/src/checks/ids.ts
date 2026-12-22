import { costruisciMappe, leggiRegistro, verificaCatena } from '@poliglotta/core'
import { errore, type Segnalazione } from '../report.ts'

/**
 * `precedente` è il contenuto di ids.log all'ultimo commit (null se il file
 * non era ancora versionato).
 *
 * Il controllo di append-only è il confronto di prefisso: se il contenuto
 * precedente non è un prefisso byte per byte di quello attuale, qualcuno ha
 * modificato, riordinato o rimosso righe passate. Non serve nemmeno
 * interpretare il file per accorgersene.
 */
export async function controllaIds(
  precedente: string | null,
  attuale: string,
  slugAttivi: Set<string>,
): Promise<Segnalazione[]> {
  const dove = 'ids.log'
  const segnalazioni: Segnalazione[] = []

  if (precedente !== null && !attuale.startsWith(precedente)) {
    segnalazioni.push(errore(
      dove,
      'il registro non è più append-only: il contenuto precedente non ne è un prefisso. ' +
      'Righe passate sono state modificate, riordinate o rimosse.',
    ))
  }

  let voci
  try {
    voci = leggiRegistro(attuale)
  } catch (e) {
    return [...segnalazioni, errore(dove, (e as Error).message)]
  }

  for (const messaggio of await verificaCatena(voci)) {
    segnalazioni.push(errore(dove, messaggio))
  }

  const { idPerSlug } = costruisciMappe(voci)
  for (const slug of slugAttivi) {
    if (!idPerSlug.has(slug)) {
      segnalazioni.push(errore(dove, `l'item "${slug}" non ha un id assegnato nel registro`))
    }
  }
  for (const slug of idPerSlug.keys()) {
    if (!slugAttivi.has(slug)) {
      segnalazioni.push(errore(
        dove,
        `il registro assegna un id a "${slug}", ma quell'item non esiste: va ritirato con un'operazione retire`,
      ))
    }
  }

  return segnalazioni
}
