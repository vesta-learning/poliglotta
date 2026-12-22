import { describe, it, expect } from 'vitest'
import { caricaCorso, elencaCorsi, caricaInterfaccia } from '../src/index.ts'

const CORSO = 'packages/content/test/fixtures/corso'

const errori = (s: Array<{ gravita: string; messaggio: string }>) => s.filter(x => x.gravita === 'errore')
const avvisi = (s: Array<{ gravita: string; messaggio: string }>) =>
  s.filter(x => x.gravita === 'avviso').map(x => x.messaggio).join(' | ')

describe('elencaCorsi', () => {
  it('elenca ogni lingua studiata con le sue lingue veicolari', async () => {
    const corsi = await elencaCorsi(CORSO)
    expect(corsi).toEqual([{ studiata: 'en', veicolari: ['it', 'rotta', 'xx'] }])
  })
})

describe('caricaCorso', () => {
  it('fonde stimolo e commento in una domanda completa', async () => {
    const { catalogo, segnalazioni } = await caricaCorso(CORSO, 'en', 'it')
    expect(errori(segnalazioni)).toEqual([])
    const q = catalogo!.pools.get('uno')!.questions[0]!
    expect(q.prompt).toBe('I ___ it.')          // dallo strato base
    expect(q.type === 'mcq' && q.options).toEqual(['saw', 'have seen'])
    expect(q.explanation).toBe('perché sì')      // dalla glossa
    expect((q as { distractors: Record<string, string> }).distractors['0']).toBe('motivo zero')
  })

  it('prende il titolo e il corpo dalla glossa', async () => {
    const { catalogo } = await caricaCorso(CORSO, 'en', 'it')
    const item = catalogo!.items.get('uno')!
    expect(item.title).toBe('Titolo uno')
    expect(item.corpo).toMatch(/in italiano/)
    expect(item.level).toBe('A2')                // dallo strato base
  })

  it('espone i nomi leggibili di categorie e concetti', async () => {
    const { catalogo } = await caricaCorso(CORSO, 'en', 'it')
    expect(catalogo!.nomiCategoria.get('verbs')).toBe('Verbi')
    expect(catalogo!.nomiConcetto.get('alfa')).toBe('concetto alfa')
    expect(catalogo!.nome).toBe('Inglese')
  })

  it('non pubblica un item la cui glossa manca, e lo segnala come avviso', async () => {
    const { catalogo, segnalazioni } = await caricaCorso(CORSO, 'en', 'xx')
    expect(catalogo!.items.get('uno')!.status).toBe('reviewed')
    expect(catalogo!.items.get('due')!.status).toBe('draft')
    expect(avvisi(segnalazioni)).toMatch(/due/)
    expect(errori(segnalazioni)).toEqual([])
  })

  it('non pubblica una domanda la cui glossa manca', async () => {
    const { catalogo } = await caricaCorso(CORSO, 'en', 'xx')
    expect(catalogo!.pools.get('due')!.questions[0]!.status).toBe('draft')
  })

  it('non lascia mai testo di un’altra lingua in un item non tradotto', async () => {
    const { catalogo } = await caricaCorso(CORSO, 'en', 'xx')
    const due = catalogo!.items.get('due')!
    expect(due.corpo).toBe('')
    expect(due.title).toBe('due')  // ripiego sullo slug, non sull'italiano
  })

  it('segnala come errore una glossa che nomina un item inesistente', async () => {
    const { segnalazioni } = await caricaCorso(CORSO, 'en', 'rotta')
    expect(errori(segnalazioni).map(s => s.messaggio).join(' ')).toMatch(/fantasma/)
  })

  it('rifiuta una lingua veicolare che non esiste', async () => {
    const { catalogo, segnalazioni } = await caricaCorso(CORSO, 'en', 'zz')
    expect(catalogo).toBeUndefined()
    expect(errori(segnalazioni).length).toBeGreaterThan(0)
  })

  it('conserva gli id del registro', async () => {
    const { catalogo } = await caricaCorso(CORSO, 'en', 'it')
    expect(catalogo!.idPerSlug.get('uno')).toBe(1)
    expect(catalogo!.idPerSlug.get('due')).toBe(2)
  })
})

describe('caricaInterfaccia', () => {
  it('legge le stringhe della lingua richiesta', async () => {
    expect((await caricaInterfaccia(CORSO, 'it'))['home.titolo']).toBe('Ciao')
    expect((await caricaInterfaccia(CORSO, 'en'))['home.titolo']).toBe('Hello')
  })

  it('lancia su una lingua senza file, invece di restituire un dizionario vuoto', async () => {
    await expect(caricaInterfaccia(CORSO, 'zz')).rejects.toThrow(/zz/)
  })
})
