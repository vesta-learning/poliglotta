import { describe, it, expect } from 'vitest'
import { creaT, via } from '../src/i18n.ts'

describe('creaT', () => {
  const t = creaT({ 'a.b': 'Ciao', 'con.conto': '{n} domande su {totale}' })

  it('restituisce la stringa della chiave', () => {
    expect(t('a.b')).toBe('Ciao')
  })

  it('sostituisce i segnaposto', () => {
    expect(t('con.conto', { n: 3, totale: 10 })).toBe('3 domande su 10')
  })

  it('lascia il segnaposto se non gli si passa il valore', () => {
    expect(t('con.conto', { n: 3 })).toBe('3 domande su {totale}')
  })

  it('mostra la chiave se la stringa manca, invece di sparire', () => {
    expect(t('non.esiste')).toBe('non.esiste')
  })
})

describe('via', () => {
  it('costruisce gli indirizzi con entrambe le lingue', () => {
    expect(via.mappa('it', 'en')).toBe('/it/en/')
    expect(via.item('de', 'en', 'past-simple')).toBe('/de/en/past-simple/')
    expect(via.progresso('it', 'en')).toBe('/it/en/progresso/')
    expect(via.importa('it')).toBe('/it/importa/')
  })

  it('mette i parametri del test nella query', () => {
    expect(via.test('it', 'en', { modo: 'drill', items: 'past-simple', n: 10 }))
      .toBe('/it/en/test/?modo=drill&items=past-simple&n=10')
  })

  it('senza parametri non lascia un punto interrogativo penzolante', () => {
    expect(via.test('it', 'en')).toBe('/it/en/test/')
  })
})
