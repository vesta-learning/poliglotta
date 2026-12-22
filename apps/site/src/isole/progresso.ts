import { codificaProgresso, decodificaProgresso, type Progresso } from '@poliglotta/core'

/**
 * Lo stato dello studente sta in localStorage **nella stessa stringa** che
 * esce come save code: un solo formato, nessuna possibilità che le due
 * rappresentazioni divergano.
 */
export const CHIAVE = 'poliglotta:progresso'

const magazzino = (s?: Storage): Storage => s ?? globalThis.localStorage

/** L'ordinale usato dal save code è il suffisso numerico dell'id. */
export const ordinaleDi = (idDomanda: string): number =>
  Number.parseInt(idDomanda.slice(idDomanda.lastIndexOf('-') + 1), 10)

export async function caricaProgresso(
  lingua: string,
  slugPerId: Map<number, string>,
  storage?: Storage,
): Promise<Progresso> {
  const vuoto: Progresso = { lingua, items: new Map(), sconosciuti: [] }
  const codice = magazzino(storage).getItem(`${CHIAVE}:${lingua}`)
  if (!codice) return vuoto
  try {
    return await decodificaProgresso(codice, slugPerId)
  } catch {
    // Storage manomesso, o formato di una versione futura: si riparte da zero
    // invece di lasciare l'utente davanti a una pagina rotta.
    return vuoto
  }
}

export async function salvaProgresso(
  p: Progresso,
  idPerSlug: Map<string, number>,
  storage?: Storage,
): Promise<string> {
  const codice = await codificaProgresso(p, idPerSlug)
  magazzino(storage).setItem(`${CHIAVE}:${p.lingua}`, codice)
  return codice
}

/** Pura: restituisce un nuovo progresso, non tocca lo storage. */
export function registraRisposta(
  p: Progresso,
  slug: string,
  idDomanda: string,
  corretta: boolean,
): Progresso {
  const precedente = p.items.get(slug) ?? { seen: 0, correct: 0, seenQuestions: [] }
  const ordinale = ordinaleDi(idDomanda)
  const items = new Map(p.items)
  items.set(slug, {
    seen: precedente.seen + 1,
    correct: precedente.correct + (corretta ? 1 : 0),
    seenQuestions: precedente.seenQuestions.includes(ordinale)
      ? precedente.seenQuestions
      : [...precedente.seenQuestions, ordinale].sort((a, b) => a - b),
  })
  return { ...p, items }
}
