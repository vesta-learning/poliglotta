import type { Item, Progresso, Slug } from './types.ts'

/**
 * Stima con smorzamento di Laplace. Con una sola prova andata bene dice 2/3,
 * non 100%: la prudenza è voluta, perché un colpo di fortuna non è padronanza.
 */
export function padronanza(seen: number, correct: number): number {
  return (correct + 1) / (seen + 2)
}

/** Prerequisiti prima dei dipendenti. Lancia se il grafo contiene un ciclo. */
export function ordineTopologico(items: Map<Slug, Item>): Slug[] {
  const stato = new Map<Slug, 'in corso' | 'fatto'>()
  const ordine: Slug[] = []

  const visita = (slug: Slug, percorso: Slug[]): void => {
    const s = stato.get(slug)
    if (s === 'fatto') return
    if (s === 'in corso') {
      throw new Error(`ciclo fra i prerequisiti: ${[...percorso, slug].join(' → ')}`)
    }
    stato.set(slug, 'in corso')
    for (const p of items.get(slug)?.prerequisites ?? []) {
      if (items.has(p)) visita(p, [...percorso, slug])
    }
    stato.set(slug, 'fatto')
    ordine.push(slug)
  }

  for (const slug of items.keys()) visita(slug, [])
  return ordine
}

export interface Riga {
  slug: Slug
  titolo: string
  livello: string
  categoria: string
  padronanza: number
  viste: number
}

export interface Report {
  perItem: Riga[]
  perCategoria: Array<{ categoria: string; padronanza: number; viste: number }>
  forti: Riga[]
  deboli: Riga[]
  daStudiare: Riga[]
}

export interface OpzioniReport {
  sogliaDebole?: number
  sogliaForte?: number
  minimeViste?: number
}

export function costruisciReport(
  cat: { items: Map<Slug, Item> },
  p: Progresso,
  opzioni: OpzioniReport = {},
): Report {
  const { sogliaDebole = 0.6, sogliaForte = 0.8, minimeViste = 4 } = opzioni

  const perItem: Riga[] = []
  for (const [slug, stato] of p.items) {
    const it = cat.items.get(slug)
    if (!it) continue // item ritirato dopo che lo studente l'aveva incontrato
    perItem.push({
      slug,
      titolo: it.title,
      livello: it.level,
      categoria: it.category,
      padronanza: padronanza(stato.seen, stato.correct),
      viste: stato.seen,
    })
  }
  perItem.sort((a, b) => a.padronanza - b.padronanza)

  const giudicabili = perItem.filter(r => r.viste >= minimeViste)
  const deboli = giudicabili.filter(r => r.padronanza < sogliaDebole)
  const forti = giudicabili.filter(r => r.padronanza >= sogliaForte)

  const perCategoria = [...Map.groupBy(perItem, r => r.categoria)]
    .map(([categoria, righe]) => {
      const viste = righe.reduce((s, r) => s + r.viste, 0)
      const pesata = righe.reduce((s, r) => s + r.padronanza * r.viste, 0)
      return { categoria, viste, padronanza: viste === 0 ? 0.5 : pesata / viste }
    })
    .sort((a, b) => a.padronanza - b.padronanza)

  // Fra due item deboli si studia prima quello che sta più a monte nel grafo:
  // inutile insistere sul present perfect se il past simple non regge.
  const posizione = new Map(ordineTopologico(cat.items).map((s, i) => [s, i]))
  const daStudiare = [...deboli].sort(
    (a, b) => (posizione.get(a.slug) ?? 0) - (posizione.get(b.slug) ?? 0),
  )

  return { perItem, perCategoria, forti, deboli, daStudiare }
}
