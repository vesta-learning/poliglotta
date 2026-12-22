import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { componiTest } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'
import { caricaIndice, caricaPacchetti, costruisciCatalogoClient, svuotaCache } from '../src/isole/pacchetti.ts'

let dest: string
let chiamate = 0

/** fetch finto che serve da disco i file appena generati. */
const fetchFinto = (async (url: string | URL) => {
  chiamate++
  const dati = await readFile(join(dest, String(url).replace('/packs/', '')))
  return new Response(new Uint8Array(dati))
}) as unknown as typeof globalThis.fetch

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('pacchetti', () => {
  it("carica l'indice", async () => {
    const indice = await caricaIndice('en', 'it', fetchFinto)
    expect(indice.items.length).toBeGreaterThanOrEqual(2)
    expect(indice.lingua.levels.values).toContain('B1')
  })

  it('scarica un pack per slug e lo riusa dalla cache', async () => {
    svuotaCache()
    chiamate = 0
    await caricaPacchetti('en', 'it', ['past-simple'], fetchFinto)
    await caricaPacchetti('en', 'it', ['past-simple'], fetchFinto)
    expect(chiamate).toBe(1)
  })

  it('col catalogo del client si compone un test vero', async () => {
    const indice = await caricaIndice('en', 'it', fetchFinto)
    const pacchetti = await caricaPacchetti('en', 'it', indice.items.map(i => i.slug), fetchFinto)
    const cat = costruisciCatalogoClient(indice, pacchetti)

    const t = componiTest(cat, { lunghezza: 5, seme: 'x' })
    expect(t).toHaveLength(5)
    expect(t[0]!.domanda).toHaveProperty('sol')
  })

  it('scarica solo i pack degli item richiesti', async () => {
    svuotaCache()
    chiamate = 0
    const pacchetti = await caricaPacchetti('en', 'it', ['past-simple'], fetchFinto)
    expect(pacchetti.size).toBe(1)
    expect(chiamate).toBe(1)
  })
})
