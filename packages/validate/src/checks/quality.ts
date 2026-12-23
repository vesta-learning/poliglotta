import type { Catalogo, Domanda } from '@poliglotta/core'
import { avviso, type Segnalazione } from '../report.ts'

const MINIMO_PER_STATISTICHE = 8
const QUOTA_PIU_LUNGA = 0.6
const QUOTA_STESSA_POSIZIONE = 0.7

const impronta = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const GERARCHIA_LIVELLI: Record<string, number> = {
  A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6,
}

/**
 * Euristiche che scartano il materiale mediocre prima che un umano ci perda
 * tempo sopra. Sono avvisi, non errori: possono avere falsi positivi, e
 * bloccare la build su un sospetto sarebbe peggio del problema.
 */
export function controllaQualita(cat: Catalogo, wordlist?: Map<string, string>): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []

  for (const [slug, pool] of cat.pools) {
    const dove = `questions/${slug}`
    const scelte = pool.questions.filter((q): q is Extract<Domanda, { type: 'mcq' }> => q.type === 'mcq')

    if (scelte.length >= MINIMO_PER_STATISTICHE) {
      // Conta solo quando la risposta è *strettamente* più lunga di tutte le
      // altre: se le opzioni hanno tutte la stessa lunghezza non c'è nessun
      // indizio da sfruttare, e segnalarlo sarebbe un falso allarme.
      const piuLunga = scelte.filter(q => {
        const lunghezza = q.options[q.answer]!.length
        return q.options.every((o, i) => i === q.answer || o.length < lunghezza)
      }).length
      if (piuLunga / scelte.length > QUOTA_PIU_LUNGA) {
        segnalazioni.push(avviso(
          dove,
          `nel ${Math.round((piuLunga / scelte.length) * 100)}% delle scelte multiple la risposta giusta ` +
          'è la più lunga: si può indovinare senza sapere la regola',
        ))
      }

      const perPosizione = new Map<number, number>()
      for (const q of scelte) perPosizione.set(q.answer, (perPosizione.get(q.answer) ?? 0) + 1)
      const massimo = Math.max(...perPosizione.values())
      if (massimo / scelte.length > QUOTA_STESSA_POSIZIONE) {
        segnalazioni.push(avviso(
          dove,
          `la risposta corretta è nella stessa posizione nel ${Math.round((massimo / scelte.length) * 100)}% ` +
          'delle domande: va distribuita',
        ))
      }
    }

    for (const q of scelte) {
      const mancanti = q.options
        .map((_, i) => i)
        .filter(i => i !== q.answer && !q.distractors[String(i)])
      if (mancanti.length > 0) {
        segnalazioni.push(avviso(
          `${dove}#${q.id}`,
          `mancano le spiegazioni per i distrattori in posizione ${mancanti.join(', ')}: ` +
          "senza non si può diagnosticare l'errore",
        ))
      }
    }

    const viste = new Map<string, string>()
    for (const q of pool.questions) {
      const chiave = impronta(q.prompt)
      const gemella = viste.get(chiave)
      if (gemella) {
        segnalazioni.push(avviso(`${dove}#${q.id}`, `è quasi identica a ${gemella}: nel pool conta come una domanda sola`))
      } else {
        viste.set(chiave, q.id)
      }
    }

    const it = cat.items.get(slug)
    if (it?.status === 'reviewed' && !pool.questions.some(q => q.status === 'reviewed')) {
      segnalazioni.push(avviso(
        dove,
        "l'item è pubblicato ma non ha nessuna domanda reviewed: uscirà come sola spiegazione, senza esercizi",
      ))
    }

    if (wordlist && wordlist.size > 0 && it) {
      const rankItem = GERARCHIA_LIVELLI[it.level] ?? 3
      for (const q of pool.questions) {
        const testo = [
          q.prompt,
          ...(q.type === 'mcq' ? q.options : []),
          ...(q.type === 'gap' ? q.accept : []),
          ...(q.type === 'error-id' ? [q.wrong_token, ...q.accept] : []),
          ...(q.type === 'multi-gap' ? q.blanks.flatMap(b => b.accept) : []),
        ].join(' ')

        const parole = testo.toLowerCase().replace(/[^a-z]/g, ' ').split(/\s+/).filter(Boolean)
        for (const p of parole) {
          const livParola = wordlist.get(p)
          if (livParola) {
            const rankParola = GERARCHIA_LIVELLI[livParola] ?? 0
            if (rankParola > rankItem) {
              segnalazioni.push(avviso(
                `${dove}#${q.id}`,
                `il lessico della frase ("${p}", livello ${livParola}) supera il livello dichiarato dell'item (${it.level})`,
              ))
            }
          }
        }
      }
    }
  }

  return segnalazioni
}
