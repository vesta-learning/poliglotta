import type { CatalogoCaricato } from '@poliglotta/content'
import { avviso, errore, type Segnalazione } from '@poliglotta/content'

/**
 * Una chiave che manca in una lingua è un buco visibile nella pagina, non una
 * sfumatura: è un errore. Una traduzione di contenuti incompleta invece è uno
 * stato di lavoro legittimo, e resta un avviso.
 */
export function controllaInterfaccia(
  dizionari: Map<string, Record<string, string>>,
  riferimento: string,
): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []
  const atteso = dizionari.get(riferimento)
  if (!atteso) {
    return [errore('interfaccia', `manca la lingua di riferimento "${riferimento}"`)]
  }

  const chiaviAttese = new Set(Object.keys(atteso))
  for (const [lingua, dizionario] of dizionari) {
    const presenti = new Set(Object.keys(dizionario))
    for (const chiave of chiaviAttese) {
      if (!presenti.has(chiave)) {
        segnalazioni.push(errore(`interfaccia/${lingua}.json`, `manca la chiave "${chiave}"`))
      }
    }
    for (const chiave of presenti) {
      if (!chiaviAttese.has(chiave)) {
        segnalazioni.push(avviso(
          `interfaccia/${lingua}.json`,
          `la chiave "${chiave}" non esiste in ${riferimento}.json: probabilmente è rimasta da una versione precedente`,
        ))
      }
    }
    for (const [chiave, testo] of Object.entries(dizionario)) {
      if (testo.trim() === '') {
        segnalazioni.push(errore(`interfaccia/${lingua}.json`, `la chiave "${chiave}" è vuota`))
      }
    }
  }
  return segnalazioni
}

/** Nomi leggibili mancanti: senza, il report parlerebbe per slug all'utente. */
export function controllaNomi(cat: CatalogoCaricato, dove: string): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []
  const categorie = new Set<string>()
  const concetti = new Set<string>()

  for (const item of cat.items.values()) {
    categorie.add(item.category)
    for (const c of item.concepts) concetti.add(c)
  }

  for (const c of categorie) {
    if (!cat.nomiCategoria.has(c)) {
      segnalazioni.push(errore(`${dove}/meta.yaml`, `manca il nome leggibile della categoria "${c}"`))
    }
  }
  for (const c of concetti) {
    if (!cat.nomiConcetto.has(c)) {
      segnalazioni.push(errore(`${dove}/meta.yaml`, `manca il nome leggibile del concetto "${c}"`))
    }
  }
  return segnalazioni
}

export interface Copertura {
  studiata: string
  veicolare: string
  itemTradotti: number
  itemTotali: number
  domandeTradotte: number
  domandeTotali: number
}

export function misuraCopertura(cat: CatalogoCaricato, studiata: string): Copertura {
  const items = [...cat.items.values()]
  const domande = [...cat.pools.values()].flatMap(p => p.questions)
  return {
    studiata,
    veicolare: cat.veicolare,
    itemTradotti: items.filter(i => i.status === 'reviewed').length,
    itemTotali: items.length,
    domandeTradotte: domande.filter(q => q.status === 'reviewed').length,
    domandeTotali: domande.length,
  }
}

export function stampaCopertura(coperture: Copertura[]): void {
  if (coperture.length === 0) return
  const quota = (a: number, b: number) => (b === 0 ? '—' : `${Math.round((a / b) * 100)}%`)

  console.log('\nCopertura delle traduzioni')
  for (const c of coperture) {
    console.log(
      `  ${c.studiata} in ${c.veicolare}: `
      + `${c.itemTradotti}/${c.itemTotali} costrutti (${quota(c.itemTradotti, c.itemTotali)}), `
      + `${c.domandeTradotte}/${c.domandeTotali} domande (${quota(c.domandeTradotte, c.domandeTotali)})`,
    )
  }
}
