import type { DomandaMascherata, Esito } from '@poliglotta/core'
import type { Traduci } from '../i18n.ts'

/**
 * Disegna le domande nel DOM.
 *
 * Tutto è costruito con createElement e textContent: mai innerHTML sui dati
 * delle domande. Il contenuto lo scrivono collaboratori e agenti, e un
 * `<img onerror>` dentro una frase d'esempio diventerebbe uno script che gira
 * nel browser di chi studia.
 */

const IL_BUCO = '___'

function elemento<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  classe?: string,
  testo?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  if (testo !== undefined) e.textContent = testo
  return e
}

/** La frase, col buco reso come tratto di riga o come contenuto da inserire. */
function frase(prompt: string, dentroIlBuco: Node): HTMLElement {
  const p = elemento('p', 'frase frase-domanda riga-scrittura')
  const pezzi = prompt.split(IL_BUCO)
  p.append(document.createTextNode(pezzi[0] ?? ''))
  if (pezzi.length > 1) {
    p.append(dentroIlBuco)
    p.append(document.createTextNode(pezzi.slice(1).join(IL_BUCO)))
  }
  return p
}

function bucoVuoto(): HTMLElement {
  const s = elemento('span', 'vuoto')
  s.append(document.createTextNode(' '))
  return s
}

export function pronunciaTesto(testo: string, lingua = 'en'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utt = new SpeechSynthesisUtterance(testo)
  utt.lang = lingua === 'en' ? 'en-US' : lingua === 'it' ? 'it-IT' : lingua
  utt.rate = 0.9
  window.speechSynthesis.speak(utt)
}

function bottoneAudio(testo: string, lingua = 'en'): HTMLButtonElement {
  const b = elemento('button', 'pulsante-audio', '🔊')
  b.type = 'button'
  b.title = 'Ascolta pronuncia'
  b.setAttribute('aria-label', 'Ascolta pronuncia')
  b.addEventListener('click', e => {
    e.preventDefault()
    e.stopPropagation()
    pronunciaTesto(testo, lingua)
  })
  return b
}

function campo(etichetta: string): HTMLInputElement {
  const i = document.createElement('input')
  i.type = 'text'
  i.autocomplete = 'off'
  i.autocapitalize = 'off'
  i.spellcheck = false
  i.setAttribute('aria-label', etichetta)
  return i
}

export function rendiDomanda(
  host: HTMLElement,
  d: DomandaMascherata,
  t: Traduci,
  alRispondere: (risposta: string | number | string[]) => void,
): void {
  host.replaceChildren()

  if (d.type === 'mcq') {
    host.append(frase(d.prompt, bucoVuoto()))
    const opzioni = elemento('div', 'opzioni')
    for (const [i, testo] of d.options.entries()) {
      const b = elemento('button', 'opzione', testo)
      b.type = 'button'
      b.dataset['opzione'] = String(i)
      b.addEventListener('click', () => alRispondere(i))
      opzioni.append(b)
    }
    host.append(opzioni)
    return
  }

  const modulo = elemento('form', 'risposta')

  if (d.type === 'gap') {
    const input = campo(t('test.tuaRisposta'))
    input.className = 'campo-nel-buco'
    // Il campo sta *dentro* il buco invece di essere il buco: così la riga
    // resta una sottolineatura di testo, ancorata alla linea di base come
    // tutte le altre, e non il bordo di un controllo di modulo.
    const buco = elemento('span', 'vuoto')
    buco.append(input)
    host.append(frase(d.prompt, buco))
    modulo.addEventListener('submit', e => {
      e.preventDefault()
      alRispondere(input.value)
    })
    modulo.append(elemento('button', 'pulsante', t('test.rispondi')))
    host.append(modulo)
    queueMicrotask(() => input.focus())
    return
  }

  if (d.type === 'multi-gap') {
    const pezzi = d.prompt.split(IL_BUCO)
    const numBlanks = Math.max(0, pezzi.length - 1)
    const riga = elemento('p', 'frase frase-domanda riga-scrittura')
    const controls: Array<HTMLInputElement | HTMLSelectElement> = []
    for (let i = 0; i < pezzi.length; i++) {
      if (pezzi[i]) riga.append(document.createTextNode(pezzi[i]!))
      if (i < numBlanks) {
        const buco = elemento('span', 'vuoto')
        const opts = d.blank_options?.[i]
        const label = `${t('test.tuaRisposta')} ${i + 1}`
        if (opts && opts.length > 0) {
          const sel = document.createElement('select')
          sel.className = 'campo-nel-buco'
          sel.setAttribute('aria-label', label)
          const empty = document.createElement('option')
          empty.value = ''
          empty.textContent = '…'
          sel.append(empty)
          for (const optText of opts) {
            const opt = document.createElement('option')
            opt.value = optText
            opt.textContent = optText
            sel.append(opt)
          }
          controls.push(sel)
          buco.append(sel)
        } else {
          const inp = campo(label)
          inp.className = 'campo-nel-buco'
          controls.push(inp)
          buco.append(inp)
        }
        riga.append(buco)
      }
    }
    modulo.addEventListener('submit', e => {
      e.preventDefault()
      alRispondere(controls.map(c => c.value))
    })
    modulo.append(riga, elemento('button', 'pulsante', t('test.rispondi')))
    host.append(modulo)
    queueMicrotask(() => controls[0]?.focus())
    return
  }

  // error-id: si sceglie il token sbagliato, poi si scrive la correzione.
  const token = d.prompt.trim().split(/\s+/)
  const riga = elemento('p', 'frase frase-domanda riga-scrittura')
  let scelto: number | undefined
  const pulsanti: HTMLButtonElement[] = []

  for (const [i, parola] of token.entries()) {
    const b = elemento('button', 'token', parola)
    b.type = 'button'
    b.dataset['token'] = String(i)
    b.addEventListener('click', () => {
      scelto = i
      for (const p of pulsanti) p.setAttribute('aria-pressed', String(p === b))
    })
    b.setAttribute('aria-pressed', 'false')
    pulsanti.push(b)
    riga.append(b)
    if (i < token.length - 1) riga.append(document.createTextNode(' '))
  }

  const correzione = campo(t('test.parolaGiusta'))
  modulo.append(
    elemento('label', 'etichetta', t('test.sostituisci')),
    correzione,
    elemento('button', 'pulsante', t('test.rispondi')),
  )
  modulo.addEventListener('submit', e => {
    e.preventDefault()
    if (scelto === undefined) return // senza un token scelto non c'è risposta
    alRispondere(`${scelto}:${correzione.value}`)
  })

  host.append(elemento('p', 'consegna', t('test.consegnaErrore')), riga, modulo)
}

export function rendiEsito(host: HTMLElement, esito: Esito, t: Traduci): void {
  host.replaceChildren()
  host.dataset['esito'] = esito.corretto ? 'giusto' : 'sbagliato'

  const verdetto = elemento('p', 'verdetto', t(esito.corretto ? 'test.giusto' : 'test.sbagliato'))
  if (esito.attese.length > 0) {
    verdetto.append(' ', bottoneAudio(esito.attese[0]!))
  }
  host.append(verdetto)

  if (!esito.corretto) {
    const attesa = elemento('p', 'attesa')
    attesa.append(document.createTextNode(`${t('test.attesa')} `))
    attesa.append(elemento('strong', undefined, esito.attese.join(' / ')))
    host.append(attesa)
  }

  if (esito.motivoDistrattore) {
    host.append(elemento('p', 'motivo', esito.motivoDistrattore))
  }
  if (esito.spiegazione) {
    host.append(elemento('p', 'spiegazione', esito.spiegazione))
  }
}
