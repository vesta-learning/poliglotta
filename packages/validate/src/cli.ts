import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { caricaCorso, caricaInterfaccia, elencaCorsi, type Segnalazione } from '@poliglotta/content'
import { controllaIds } from './checks/ids.ts'
import { controllaQualita } from './checks/quality.ts'
import { controllaRiferimenti } from './checks/refs.ts'
import {
  controllaInterfaccia, controllaNomi, misuraCopertura, stampaCopertura, type Copertura,
} from './checks/traduzioni.ts'
import { stampa } from './report.ts'

/** Contenuto del file all'ultimo commit, o null se non era ancora versionato. */
function versionePrecedente(percorso: string): string | null {
  try {
    return execFileSync('git', ['show', `HEAD:${percorso}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

const radice = process.argv[2] ?? 'content'
const LINGUA_RIFERIMENTO = 'it'

const segnalazioni: Segnalazione[] = []
const coperture: Copertura[] = []
const corsi = await elencaCorsi(radice)

// Le stringhe dell'interfaccia: una chiave mancante è un buco nella pagina.
const veicolariNote = [...new Set(corsi.flatMap(c => c.veicolari))].sort()
const dizionari = new Map<string, Record<string, string>>()
for (const lingua of veicolariNote) {
  try {
    dizionari.set(lingua, await caricaInterfaccia(radice, lingua))
  } catch (e) {
    segnalazioni.push({ gravita: 'errore', dove: 'interfaccia', messaggio: (e as Error).message })
  }
}
segnalazioni.push(...controllaInterfaccia(dizionari, LINGUA_RIFERIMENTO))

for (const { studiata, veicolari } of corsi) {
  if (veicolari.length === 0) {
    segnalazioni.push({
      gravita: 'errore',
      dove: studiata,
      messaggio: 'nessuna lingua veicolare: il corso non è leggibile da nessuno',
    })
    continue
  }

  // Il registro degli id appartiene alla lingua studiata, non alla coppia:
  // si controlla una volta sola, sulla prima veicolare disponibile.
  let idsControllati = false

  let wordlist: Map<string, string> | undefined
  try {
    const contenuto = await readFile(join(radice, studiata, 'wordlist.tsv'), 'utf8')
    wordlist = new Map(contenuto.split('\n').filter(Boolean).map(riga => {
      const [lemma, liv] = riga.split('\t')
      return [lemma!.trim(), liv!.trim()]
    }))
  } catch {}

  for (const veicolare of veicolari) {
    const dove = `${studiata}/in/${veicolare}`
    const { catalogo, segnalazioni: caricamento } = await caricaCorso(radice, studiata, veicolare)
    segnalazioni.push(...caricamento.map(s => ({ ...s, dove: `${studiata}: ${s.dove}` })))
    if (!catalogo) continue

    if (!idsControllati) {
      const percorsoLog = join(radice, studiata, 'ids.log')
      segnalazioni.push(...(await controllaIds(
        versionePrecedente(percorsoLog),
        await readFile(percorsoLog, 'utf8'),
        new Set(catalogo.items.keys()),
      )).map(s => ({ ...s, dove: `${studiata}/${s.dove}` })))
      idsControllati = true
    }

    segnalazioni.push(...controllaRiferimenti(catalogo).map(s => ({ ...s, dove: `${dove}: ${s.dove}` })))
    segnalazioni.push(...controllaQualita(catalogo, wordlist).map(s => ({ ...s, dove: `${dove}: ${s.dove}` })))
    segnalazioni.push(...controllaNomi(catalogo, dove))
    coperture.push(misuraCopertura(catalogo, studiata))
  }
}

stampa(segnalazioni)
stampaCopertura(coperture)
process.exit(segnalazioni.some(s => s.gravita === 'errore') ? 1 : 0)
