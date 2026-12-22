import { caricaCorso, caricaInterfaccia, elencaCorsi } from '@poliglotta/content'

/** La radice dei contenuti, relativa alla cartella del sito. Un posto solo. */
const RADICE = '../../content'

export const corsi = () => elencaCorsi(RADICE)
export const interfaccia = (veicolare: string) => caricaInterfaccia(RADICE, veicolare)

export async function corso(studiata: string, veicolare: string) {
  const { catalogo, segnalazioni } = await caricaCorso(RADICE, studiata, veicolare)
  const errori = segnalazioni.filter(s => s.gravita === 'errore')
  if (!catalogo || errori.length > 0) {
    // La build si ferma qui invece di pubblicare pagine incoerenti.
    throw new Error(
      `contenuti non validi per ${studiata} in ${veicolare}:\n`
      + errori.map(e => `  ${e.dove}: ${e.messaggio}`).join('\n'),
    )
  }
  return catalogo
}

/** Tutte le coppie (veicolare, studiata) che hanno almeno una traduzione. */
export async function coppie(): Promise<Array<{ veicolare: string; studiata: string }>> {
  const elenco = await corsi()
  return elenco.flatMap(c => c.veicolari.map(veicolare => ({ veicolare, studiata: c.studiata })))
}

/** Le lingue veicolari disponibili, in ordine. */
export async function veicolari(): Promise<string[]> {
  return [...new Set((await corsi()).flatMap(c => c.veicolari))].sort()
}
