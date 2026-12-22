// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { rendiDomanda, rendiEsito } from '../src/isole/rendi-domanda.ts'
import type { DomandaMascherata } from '@poliglotta/core'
import { creaT } from '../src/i18n.ts'

// Le stringhe vere non servono: qui si verifica la struttura, non i testi.
const t = creaT({})

const base = {
  id: 'x-0001', difficulty: 2, tests: 't', status: 'reviewed', reviewed_by: [], sol: '',
}

const scelta = {
  ...base, type: 'mcq', prompt: 'I ___ it.', options: ['saw', 'have seen'],
} as unknown as DomandaMascherata

const gap = { ...base, type: 'gap', prompt: 'I ___ him yesterday.' } as unknown as DomandaMascherata
const errore = { ...base, type: 'error-id', prompt: 'I have saw it' } as unknown as DomandaMascherata

describe('rendiDomanda — scelta multipla', () => {
  it('disegna un pulsante per opzione e mostra la frase', () => {
    const host = document.createElement('div')
    rendiDomanda(host, scelta, t, () => {})
    expect(host.querySelectorAll('button[data-opzione]')).toHaveLength(2)
    expect(host.textContent).toContain('I')
    expect(host.textContent).toContain('it.')
  })

  it("segnala l'indice scelto quando si clicca", () => {
    const host = document.createElement('div')
    const spia = vi.fn()
    rendiDomanda(host, scelta, t, spia)
    host.querySelectorAll<HTMLButtonElement>('button[data-opzione]')[1]!.click()
    expect(spia).toHaveBeenCalledWith(1)
  })

  it('il buco nella frase è reso come tale, non come testo', () => {
    const host = document.createElement('div')
    rendiDomanda(host, scelta, t, () => {})
    expect(host.querySelector('.vuoto')).not.toBeNull()
    expect(host.textContent).not.toContain('___')
  })
})

describe('rendiDomanda — completamento', () => {
  it('mette un campo di testo al posto del buco', () => {
    const host = document.createElement('div')
    rendiDomanda(host, gap, t, () => {})
    const campo = host.querySelector<HTMLInputElement>('input[type="text"]')
    expect(campo).not.toBeNull()
    expect(host.textContent).not.toContain('___')
  })

  it('consegna il testo digitato', () => {
    const host = document.createElement('div')
    const spia = vi.fn()
    rendiDomanda(host, gap, t, spia)
    const campo = host.querySelector<HTMLInputElement>('input[type="text"]')!
    campo.value = '  Saw '
    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(spia).toHaveBeenCalledWith('  Saw ')
  })
})

describe('rendiDomanda — individuazione errore', () => {
  it('rende cliccabile ogni parola della frase', () => {
    const host = document.createElement('div')
    rendiDomanda(host, errore, t, () => {})
    expect(host.querySelectorAll('button[data-token]')).toHaveLength(4)
  })

  it('consegna indice del token e correzione insieme', () => {
    const host = document.createElement('div')
    const spia = vi.fn()
    rendiDomanda(host, errore, t, spia)
    host.querySelectorAll<HTMLButtonElement>('button[data-token]')[2]!.click()
    host.querySelector<HTMLInputElement>('input[type="text"]')!.value = 'seen'
    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(spia).toHaveBeenCalledWith('2:seen')
  })

  it('non consegna nulla finché non si è scelto un token', () => {
    const host = document.createElement('div')
    const spia = vi.fn()
    rendiDomanda(host, errore, t, spia)
    host.querySelector<HTMLInputElement>('input[type="text"]')!.value = 'seen'
    host.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(spia).not.toHaveBeenCalled()
  })
})

describe('rendiEsito', () => {
  it('mostra la spiegazione e il motivo del distrattore', () => {
    const host = document.createElement('div')
    rendiEsito(host, { corretto: false, attese: ['have seen'], spiegazione: 'perché sì', motivoDistrattore: 'confonde X' }, t)
    expect(host.textContent).toContain('perché sì')
    expect(host.textContent).toContain('confonde X')
    expect(host.textContent).toContain('have seen')
  })

  it('sulla risposta giusta non mostra nessun motivo di errore', () => {
    const host = document.createElement('div')
    rendiEsito(host, { corretto: true, attese: ['have seen'], spiegazione: 'esatto' }, t)
    expect(host.dataset['esito']).toBe('giusto')
    expect(host.textContent).toContain('esatto')
  })

  it('non interpreta il contenuto come HTML', () => {
    const host = document.createElement('div')
    rendiEsito(host, { corretto: true, attese: ['<img src=x onerror=alert(1)>'], spiegazione: '<b>no</b>' }, t)
    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('b')).toBeNull()
    expect(host.textContent).toContain('<b>no</b>')
  })
})
