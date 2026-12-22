import { describe, it, expect, beforeAll } from 'vitest'
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { promisify } from 'node:util'

const esegui = promisify(execFile)
const dist = 'apps/site/dist'
const leggi = (p: string) => readFile(`${dist}/${p}`, 'utf8')

beforeAll(async () => {
  await esegui('npm', ['run', 'build'], { cwd: 'apps/site', timeout: 240_000 })
}, 260_000)

describe('build del sito', () => {
  it('genera la pagina di teoria in tutte le lingue veicolari', async () => {
    for (const veicolare of ['it', 'en']) {
      const html = await leggi(`${veicolare}/en/present-perfect-vs-past-simple/index.html`)
      expect(html, veicolare).toContain('Present perfect vs past simple')
      expect(html, veicolare).toContain('<p>')
      expect(html, veicolare).toContain('B1')
    }
  })

  it('la spiegazione è nella lingua di chi studia, lo stimolo in quella studiata', async () => {
    const it = await leggi('it/en/present-perfect-vs-past-simple/index.html')
    const en = await leggi('en/en/present-perfect-vs-past-simple/index.html')

    expect(it).toMatch(/rapporto col/)          // prosa italiana
    expect(en).toMatch(/relationship/)          // prosa inglese
    expect(en).not.toMatch(/rapporto col/)

    // Gli errori frequenti sono frasi inglesi: identici in entrambe.
    expect(it).toContain('I saw him yesterday')
    expect(en).toContain('I saw him yesterday')
  })

  it("l'interfaccia è tradotta", async () => {
    expect(await leggi('it/en/index.html')).toContain('Mappa grammaticale')
    expect(await leggi('en/en/index.html')).toContain('Grammar map')
  })

  it('la pagina di teoria non spedisce JavaScript', async () => {
    const html = await leggi('it/en/past-simple/index.html')
    // Il layout inserisce solo il blocco JSON delle stringhe, che non è codice.
    expect(html.match(/<script(?![^>]*application\/json)/)).toBeNull()
  })

  it('non pubblica domande né risposte nella pagina di teoria', async () => {
    const html = await leggi('it/en/past-simple/index.html')
    expect(html).not.toContain('pastsimple-0001')
    expect(html).not.toContain('last Friday')
  })

  it('genera la mappa con tutti gli item e i nomi leggibili delle categorie', async () => {
    const html = await leggi('it/en/index.html')
    expect(html).toContain('Past simple')
    expect(html).toContain('Present perfect vs past simple')
    expect(html).toContain('Tempi e aspetto')
    expect(html).not.toContain('verbs/tense-aspect')
  })

  it('la radice fa scegliere la lingua', async () => {
    const html = await leggi('index.html')
    expect(html).toContain('Italiano')
    expect(html).toContain('English')
    expect(html).toContain('href="/inglese/"')
    const english = await leggi('inglese/index.html')
    expect(english).toContain('href="/it/en/"')
    expect(english).toContain('href="/en/en/"')
  })

  it('genera una pagina 404', async () => {
    expect(await leggi('404.html')).toContain('Polyglotta')
  })

  it('copia i pack di ogni coppia di lingue', async () => {
    for (const veicolare of ['it', 'en']) {
      const file = await readdir(`${dist}/packs/en/${veicolare}`)
      expect(file, veicolare).toContain('index.json')
      expect(file, veicolare).toContain('past-simple.pack')
    }
  })

  it('i pack delle due lingue hanno lo stesso stimolo e commenti diversi', async () => {
    const it = JSON.parse(await leggi('packs/en/it/index.json'))
    const en = JSON.parse(await leggi('packs/en/en/index.json'))
    expect(it.items.map((i: { slug: string }) => i.slug)).toEqual(en.items.map((i: { slug: string }) => i.slug))
    expect(it.nomiCategoria['verbs/tense-aspect']).toBe('Tempi e aspetto')
    expect(en.nomiCategoria['verbs/tense-aspect']).toBe('Tense and aspect')
  })
})
