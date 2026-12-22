export interface VoceId {
  seq: number
  op: 'assign' | 'retire'
  slug: string
  id: number
  at: string
  by: string
  prev: string
  hash: string
}

export const HASH_INIZIALE = '0'.repeat(64)

/** Serializzazione canonica: ordine dei campi fisso, così l'hash è riproducibile. */
export function serializzaVoce(v: Omit<VoceId, 'hash'>): string {
  return JSON.stringify([v.seq, v.op, v.slug, v.id, v.at, v.by, v.prev])
}

export async function calcolaHash(v: Omit<VoceId, 'hash'>): Promise<string> {
  const dati = new TextEncoder().encode(v.prev + serializzaVoce(v))
  const digest = await crypto.subtle.digest('SHA-256', dati)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function leggiRegistro(testo: string): VoceId[] {
  return testo
    .split('\n')
    .map(r => r.trim())
    .filter(r => r.length > 0)
    .map((riga, i) => {
      try {
        return JSON.parse(riga) as VoceId
      } catch {
        throw new SyntaxError(`riga ${i + 1} di ids.log non è JSON valido`)
      }
    })
}

export async function verificaCatena(voci: VoceId[]): Promise<string[]> {
  const errori: string[] = []
  let atteso = HASH_INIZIALE
  for (const [i, v] of voci.entries()) {
    const posizione = `voce ${i + 1} (${v.slug})`
    if (v.seq !== i + 1) errori.push(`${posizione}: seq è ${v.seq}, atteso ${i + 1}`)
    if (v.prev !== atteso) errori.push(`${posizione}: prev non corrisponde all'hash della voce precedente`)
    const { hash: _scartato, ...senzaHash } = v
    const calcolato = await calcolaHash(senzaHash)
    if (calcolato !== v.hash) {
      errori.push(`${posizione}: hash non valido — la voce è stata modificata dopo la scrittura`)
    }
    atteso = v.hash
  }
  return errori
}

export function costruisciMappe(voci: VoceId[]) {
  const idPerSlug = new Map<string, number>()
  const slugPerId = new Map<number, string>()
  const ritirati = new Set<number>()
  let massimo = 0
  for (const v of voci) {
    massimo = Math.max(massimo, v.id)
    if (v.op === 'assign') {
      idPerSlug.set(v.slug, v.id)
      slugPerId.set(v.id, v.slug)
    } else {
      idPerSlug.delete(v.slug)
      slugPerId.delete(v.id)
      ritirati.add(v.id)
    }
  }
  return { idPerSlug, slugPerId, ritirati, prossimoId: massimo + 1 }
}

export async function aggiungiVoce(
  voci: VoceId[],
  nuova: { op: 'assign' | 'retire'; slug: string; at: string; by: string },
): Promise<VoceId> {
  const { idPerSlug, prossimoId } = costruisciMappe(voci)
  const esistente = idPerSlug.get(nuova.slug)

  if (nuova.op === 'assign' && esistente !== undefined) {
    throw new Error(`lo slug "${nuova.slug}" è già assegnato all'id ${esistente}`)
  }
  if (nuova.op === 'retire' && esistente === undefined) {
    throw new Error(`lo slug "${nuova.slug}" non è assegnato: non si può ritirare`)
  }

  const senzaHash = {
    seq: voci.length + 1,
    op: nuova.op,
    slug: nuova.slug,
    id: nuova.op === 'assign' ? prossimoId : esistente!,
    at: nuova.at,
    by: nuova.by,
    prev: voci.at(-1)?.hash ?? HASH_INIZIALE,
  }
  return { ...senzaHash, hash: await calcolaHash(senzaHash) }
}
