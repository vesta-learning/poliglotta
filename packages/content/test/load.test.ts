import { describe, it, expect } from 'vitest'
import { caricaCorso, caricaInterfaccia, elencaCorsi } from '../src/index.ts'

describe('i contenuti veri', () => {
  it('offrono il corso di inglese in italiano e in inglese', async () => {
    expect(await elencaCorsi('content')).toEqual([{ studiata: 'en', veicolari: ['en', 'it'] }])
  })

  it('si caricano senza errori in entrambe le lingue veicolari', async () => {
    for (const veicolare of ['it', 'en']) {
      const { catalogo, segnalazioni } = await caricaCorso('content', 'en', veicolare)
      expect(segnalazioni.filter(s => s.gravita === 'errore'), veicolare).toEqual([])
      expect(catalogo!.items.size).toBeGreaterThanOrEqual(2)
    }
  })

  it('pubblica gli stessi item in entrambe le lingue, con lo stesso stimolo', async () => {
    const it = (await caricaCorso('content', 'en', 'it')).catalogo!
    const en = (await caricaCorso('content', 'en', 'en')).catalogo!

    expect([...it.items.keys()]).toEqual([...en.items.keys()])
    const domandaIt = it.pools.get('past-simple')!.questions[0]!
    const domandaEn = en.pools.get('past-simple')!.questions[0]!
    expect(domandaIt.prompt).toBe(domandaEn.prompt)
    expect(domandaIt.explanation).not.toBe(domandaEn.explanation)
  })

  it('non lascia trapelare italiano nel corso inglese', async () => {
    const { catalogo } = await caricaCorso('content', 'en', 'en')
    const testi = [
      ...[...catalogo!.items.values()].flatMap(i => [i.title, i.corpo]),
      ...[...catalogo!.pools.values()].flatMap(p => p.questions.map(q => q.explanation)),
      ...catalogo!.nomiConcetto.values(),
      ...catalogo!.nomiCategoria.values(),
    ].join(' ')
    // Parole che comparirebbero solo se una glossa italiana fosse finita qui.
    expect(testi).not.toMatch(/\bperché\b|\bindica\b|\bserve il\b|\besperienza di vita\b/)
  })

  it('dà un nome leggibile a ogni concetto e categoria usati', async () => {
    for (const veicolare of ['it', 'en']) {
      const { catalogo } = await caricaCorso('content', 'en', veicolare)
      for (const item of catalogo!.items.values()) {
        expect(catalogo!.nomiCategoria.get(item.category), `${veicolare}/${item.category}`).toBeDefined()
        for (const c of item.concepts) {
          expect(catalogo!.nomiConcetto.get(c), `${veicolare}/${c}`).toBeDefined()
        }
      }
    }
  })

  it("ha le stringhe dell'interfaccia in entrambe le lingue, con le stesse chiavi", async () => {
    const it = await caricaInterfaccia('content', 'it')
    const en = await caricaInterfaccia('content', 'en')
    expect(Object.keys(it).sort()).toEqual(Object.keys(en).sort())
    expect(Object.keys(it).length).toBeGreaterThan(5)
  })
})
