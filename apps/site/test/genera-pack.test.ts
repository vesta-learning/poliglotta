import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { leggiPack } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'

let dest: string

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('generaPack', () => {
  it('scrive un indice con i metadati degli item pubblicati', async () => {
    const indice = JSON.parse(await readFile(join(dest, 'en/it/index.json'), 'utf8'))
    expect(indice.lingua.code).toBe('en')
    const slugs = indice.items.map((i: { slug: string }) => i.slug)
    expect(slugs).toContain('present-perfect-vs-past-simple')
    expect(slugs).toContain('past-simple')
  })

  it("l'indice non contiene domande, solo quante ce ne sono", async () => {
    const indice = JSON.parse(await readFile(join(dest, 'en/it/index.json'), 'utf8'))
    expect(JSON.stringify(indice)).not.toMatch(/three times/)
    expect(indice.items[0].domande).toBeGreaterThan(0)
  })

  it('scrive un pack per item, leggibile da core', async () => {
    const dati = await readFile(join(dest, 'en/it/past-simple.pack'))
    const pack = await leggiPack(new Uint8Array(dati))
    expect(pack.item).toBe('past-simple')
    expect(pack.questions.length).toBeGreaterThan(0)
    expect(pack.questions[0]).toHaveProperty('sol')
  })

  it('nei pack non compare nessuna risposta in chiaro', async () => {
    const dati = await readFile(join(dest, 'en/it/present-perfect-vs-past-simple.pack'))
    expect(new TextDecoder().decode(dati)).not.toMatch(/participio passato/)
  })

  it('riporta quanto ha generato', async () => {
    const altro = await mkdtemp(join(tmpdir(), 'poliglotta-'))
    const esito = await generaPack('content', altro)
    expect(esito.coppie).toBe(2)
    expect(esito.items).toBeGreaterThanOrEqual(4)
    expect(esito.domande).toBeGreaterThanOrEqual(16)
  })
})

describe('id numerici', () => {
  it("l'indice porta gli id veri del registro, non la posizione nella lista", async () => {
    const indice = JSON.parse(await readFile(join(dest, 'en/it/index.json'), 'utf8'))
    const perSlug = Object.fromEntries(indice.items.map((i: { slug: string; id: number }) => [i.slug, i.id]))
    // Sono gli id assegnati da content/en/ids.log.
    expect(perSlug['past-simple']).toBe(1)
    expect(perSlug['present-perfect-vs-past-simple']).toBe(2)
  })
})

it('esclude anche le etichette delle categorie e dei concetti in bozza', async () => {
  for (const lang of ['en', 'it']) {
    const index = JSON.parse(await readFile(join(dest, 'en', lang, 'index.json'), 'utf8'))
    for (const key of Object.keys(index.nomiCategoria)) {
      expect(index.items.some((i: {category: string}) =>
        i.category === key || i.category.startsWith(key + '/'))).toBe(true)
    }
    for (const key of Object.keys(index.nomiConcetto)) {
      expect(index.items.some((i: {concepts: string[]}) => i.concepts.includes(key))).toBe(true)
    }
  }
})
