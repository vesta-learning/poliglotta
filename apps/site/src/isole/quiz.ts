import {
  componiTest, correggi, costruisciReport, smaschera,
  type DomandaComposta, type DomandaMascherata, type Esito,
  type Progresso, type RegolaNormalizzazione,
} from '@poliglotta/core'
import { costruisciCatalogoClient, type Indice, type Pacchetto } from './pacchetti.ts'
import { ordinaleDi, registraRisposta } from './progresso.ts'

export interface ConfigQuiz {
  lingua: string
  modo: 'placement' | 'fixed' | 'drill' | 'review'
  livello?: string
  categoria?: string
  items?: string[]
  lunghezza: number
  seme: string
}

export interface StatoQuiz {
  indice: number
  totale: number
  corrente?: DomandaComposta<DomandaMascherata>
  ultimoEsito?: Esito & { rispostaData: string | number | string[] }
  finito: boolean
  giuste: number
}

/**
 * Il cuore del test. **Non tocca il DOM**: prende una configurazione, tiene
 * lo stato e risponde a `rispondi()` e `avanti()`. È per questo che si può
 * verificare senza un browser.
 */
export class Quiz {
  readonly #domande: Array<DomandaComposta<DomandaMascherata>>
  readonly #regole: readonly RegolaNormalizzazione[]
  #indice = 0
  #giuste = 0
  #esito: (Esito & { rispostaData: string | number | string[] }) | undefined
  #progresso: Progresso

  private constructor(
    domande: Array<DomandaComposta<DomandaMascherata>>,
    regole: readonly RegolaNormalizzazione[],
    progresso: Progresso,
  ) {
    this.#domande = domande
    this.#regole = regole
    this.#progresso = progresso
  }

  static async avvia(
    cfg: ConfigQuiz,
    indice: Indice,
    pacchetti: Map<string, Pacchetto>,
    progresso: Progresso,
  ): Promise<Quiz> {
    const cat = costruisciCatalogoClient(indice, pacchetti)

    // Il progresso conserva gli ordinali, non gli id: si ricostruiscono
    // confrontandoli con le domande effettivamente presenti nei pack.
    const escludi = new Set<string>()
    for (const [slug, stato] of progresso.items) {
      const viste = new Set(stato.seenQuestions)
      for (const q of pacchetti.get(slug)?.questions ?? []) {
        if (viste.has(ordinaleDi(q.id))) escludi.add(q.id)
      }
    }

    let items = cfg.items
    if (cfg.modo === 'review') {
      const report = costruisciReport(cat, progresso)
      items = report.daStudiare.map(r => r.slug)
    }

    const domande = componiTest(cat, {
      lunghezza: cfg.lunghezza,
      seme: cfg.seme,
      ambito: {
        ...(cfg.livello ? { livello: cfg.livello } : {}),
        ...(cfg.categoria ? { categoria: cfg.categoria } : {}),
        ...(items ? { items } : {}),
      },
      escludi,
    })

    return new Quiz(domande, indice.lingua.normalization, progresso)
  }

  get stato(): StatoQuiz {
    const corrente = this.#domande[this.#indice]
    return {
      indice: this.#indice,
      totale: this.#domande.length,
      ...(corrente ? { corrente } : {}),
      ...(this.#esito ? { ultimoEsito: this.#esito } : {}),
      finito: this.#indice >= this.#domande.length,
      giuste: this.#giuste,
    }
  }

  get progresso(): Progresso {
    return this.#progresso
  }

  rispondi(risposta: string | number | string[]): Esito {
    if (this.#esito) throw new Error('hai già risposto a questa domanda')
    const corrente = this.#domande[this.#indice]
    if (!corrente) throw new Error('il test è finito')

    const sol = smaschera(corrente.domanda.id, corrente.domanda.sol)
    const esito = correggi(corrente.domanda, sol, risposta, this.#regole)

    if (esito.corretto) this.#giuste++
    this.#esito = { ...esito, rispostaData: risposta }
    this.#progresso = registraRisposta(this.#progresso, corrente.slug, corrente.domanda.id, esito.corretto)
    return esito
  }

  avanti(): void {
    if (!this.#esito) return
    this.#esito = undefined
    this.#indice++
  }
}
