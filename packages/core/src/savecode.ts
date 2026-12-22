import { ByteReader, ByteWriter, crc32, deflate, fromBase64Url, inflate, toBase64Url } from './bytes.ts'
import type { Progresso, StatoItem } from './types.ts'

export const PREFISSO_SAVE = 'PGL1.'
const VERSIONE_FORMATO = 1

/**
 * Formato del payload prima della compressione:
 *
 *   u8      versione
 *   varint  lunghezza del codice lingua, poi quei byte ASCII
 *   varint  numero di item
 *     per item, ordinati per id crescente:
 *       varint  id - idPrecedente
 *       varint  viste
 *       varint  giuste
 *       varint  numero di domande viste
 *         varint  ordinale - ordinalePrecedente
 *   u32 LE  crc32 di tutto ciò che precede
 */
export async function codificaProgresso(p: Progresso, idPerSlug: Map<string, number>): Promise<string> {
  const voci: Array<{ id: number } & StatoItem> = [...p.sconosciuti]
  for (const [slug, stato] of p.items) {
    const id = idPerSlug.get(slug)
    if (id === undefined) continue // item ritirato: si lascia cadere
    voci.push({ id, ...stato })
  }
  voci.sort((a, b) => a.id - b.id)

  const w = new ByteWriter()
  w.u8(VERSIONE_FORMATO)
  const lingua = new TextEncoder().encode(p.lingua)
  w.varint(lingua.length)
  w.bytes(lingua)
  w.varint(voci.length)

  let idPrecedente = 0
  for (const v of voci) {
    w.varint(v.id - idPrecedente)
    idPrecedente = v.id
    w.varint(v.seen)
    w.varint(v.correct)
    const ordinali = [...new Set(v.seenQuestions)].sort((a, b) => a - b)
    w.varint(ordinali.length)
    let ordinalePrecedente = 0
    for (const o of ordinali) {
      w.varint(o - ordinalePrecedente)
      ordinalePrecedente = o
    }
  }

  const corpo = w.finish()
  const conCrc = new Uint8Array(corpo.length + 4)
  conCrc.set(corpo)
  new DataView(conCrc.buffer).setUint32(corpo.length, crc32(corpo), true)

  return PREFISSO_SAVE + toBase64Url(await deflate(conCrc))
}

export async function decodificaProgresso(codice: string, slugPerId: Map<number, string>): Promise<Progresso> {
  const pulito = codice.trim()
  if (!pulito.startsWith(PREFISSO_SAVE)) {
    throw new SyntaxError('formato del codice non riconosciuto: manca il prefisso PGL1.')
  }

  let dati: Uint8Array
  try {
    dati = await inflate(fromBase64Url(pulito.slice(PREFISSO_SAVE.length)))
  } catch {
    throw new SyntaxError('codice illeggibile: potrebbe essere stato troncato durante la copia')
  }
  if (dati.length < 5) throw new SyntaxError('codice troppo corto per essere valido')

  const corpo = dati.subarray(0, dati.length - 4)
  const crcAtteso = new DataView(dati.buffer, dati.byteOffset, dati.byteLength).getUint32(corpo.length, true)
  if (crc32(corpo) !== crcAtteso) {
    throw new SyntaxError('codice corrotto: il controllo di integrità non torna')
  }

  const r = new ByteReader(corpo)
  const versione = r.u8()
  if (versione !== VERSIONE_FORMATO) {
    throw new SyntaxError(`versione del formato non supportata: ${versione}`)
  }
  const lingua = new TextDecoder().decode(r.bytes(r.varint()))

  const items = new Map<string, StatoItem>()
  const sconosciuti: Array<{ id: number } & StatoItem> = []
  const totale = r.varint()
  let idPrecedente = 0

  for (let i = 0; i < totale; i++) {
    const id = idPrecedente + r.varint()
    idPrecedente = id
    const seen = r.varint()
    const correct = r.varint()
    const quante = r.varint()
    const seenQuestions: number[] = []
    let ordinalePrecedente = 0
    for (let k = 0; k < quante; k++) {
      ordinalePrecedente += r.varint()
      seenQuestions.push(ordinalePrecedente)
    }
    const slug = slugPerId.get(id)
    if (slug === undefined) sconosciuti.push({ id, seen, correct, seenQuestions })
    else items.set(slug, { seen, correct, seenQuestions })
  }

  return { lingua, items, sconosciuti }
}
