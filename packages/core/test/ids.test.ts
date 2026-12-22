import { describe, it, expect } from 'vitest'
import {
  leggiRegistro, verificaCatena, costruisciMappe, aggiungiVoce, calcolaHash, HASH_INIZIALE,
  type VoceId,
} from '../src/ids.ts'

async function registroDiProva(): Promise<VoceId[]> {
  let voci: VoceId[] = []
  for (const slug of ['past-simple', 'present-perfect', 'third-conditional']) {
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug, at: '2026-08-11', by: 'ribben' })]
  }
  return voci
}

describe('registro degli id', () => {
  it('assegna id progressivi a partire da 1', async () => {
    const voci = await registroDiProva()
    expect(voci.map(v => v.id)).toEqual([1, 2, 3])
    expect(voci.map(v => v.seq)).toEqual([1, 2, 3])
    expect(voci[0]!.prev).toBe(HASH_INIZIALE)
    expect(voci[1]!.prev).toBe(voci[0]!.hash)
  })

  it('accetta una catena integra', async () => {
    expect(await verificaCatena(await registroDiProva())).toEqual([])
  })

  it('rileva la manomissione di una voce passata', async () => {
    const voci = await registroDiProva()
    voci[0] = { ...voci[0]!, slug: 'manomesso' }
    const errori = await verificaCatena(voci)
    expect(errori.length).toBeGreaterThan(0)
    expect(errori.join(' ')).toMatch(/hash/i)
  })

  it('rileva una voce eliminata dal mezzo', async () => {
    const voci = await registroDiProva()
    const errori = await verificaCatena([voci[0]!, voci[2]!])
    expect(errori.length).toBeGreaterThan(0)
  })

  it('non riassegna mai un id ritirato', async () => {
    let voci = await registroDiProva()
    voci = [...voci, await aggiungiVoce(voci, { op: 'retire', slug: 'past-simple', at: '2026-09-01', by: 'ribben' })]
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug: 'nuovo', at: '2026-09-02', by: 'ribben' })]
    const mappe = costruisciMappe(voci)
    expect(mappe.ritirati.has(1)).toBe(true)
    expect(voci.at(-1)!.id).toBe(4)
    expect(mappe.idPerSlug.get('past-simple')).toBeUndefined()
    expect(mappe.slugPerId.get(1)).toBeUndefined()
  })

  it('rifiuta di riassegnare uno slug già attivo', async () => {
    const voci = await registroDiProva()
    await expect(
      aggiungiVoce(voci, { op: 'assign', slug: 'past-simple', at: '2026-09-01', by: 'x' }),
    ).rejects.toThrow(/già assegnato/)
  })

  it('rifiuta di ritirare uno slug non assegnato', async () => {
    const voci = await registroDiProva()
    await expect(
      aggiungiVoce(voci, { op: 'retire', slug: 'inesistente', at: '2026-09-01', by: 'x' }),
    ).rejects.toThrow(/non è assegnato/)
  })

  it('fa il round-trip attraverso il testo JSONL', async () => {
    const voci = await registroDiProva()
    const testo = voci.map(v => JSON.stringify(v)).join('\n') + '\n'
    expect(leggiRegistro(testo)).toEqual(voci)
  })

  it("l'hash dipende da ogni campo", async () => {
    const base = { seq: 1, op: 'assign' as const, slug: 'a', id: 1, at: '2026-01-01', by: 'x', prev: HASH_INIZIALE }
    const h = await calcolaHash(base)
    expect(await calcolaHash({ ...base, slug: 'b' })).not.toBe(h)
    expect(await calcolaHash({ ...base, id: 2 })).not.toBe(h)
    expect(await calcolaHash({ ...base, by: 'y' })).not.toBe(h)
  })

  it('un registro vuoto non produce errori', async () => {
    expect(leggiRegistro('')).toEqual([])
    expect(await verificaCatena([])).toEqual([])
    expect(costruisciMappe([]).prossimoId).toBe(1)
  })
})
