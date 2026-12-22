import type { Report } from '@poliglotta/core'
import type { Traduci } from '../i18n.ts'

const percento = (x: number) => `${Math.round(x * 100)}%`

function elemento<K extends keyof HTMLElementTagNameMap>(
  tag: K, classe?: string, testo?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  if (testo !== undefined) e.textContent = testo
  return e
}

function elenco(
  titolo: string,
  righe: Report['perItem'],
  classe: string,
  viaItem: (slug: string) => string,
): HTMLElement | undefined {
  if (righe.length === 0) return undefined
  const sezione = elemento('section', 'gruppo')
  sezione.append(elemento('h2', undefined, titolo))
  const ul = elemento('ul', 'indice')
  for (const r of righe) {
    const li = document.createElement('li')
    li.append(elemento('span', 'livello', r.livello))
    const a = elemento('a', undefined, r.titolo)
    a.href = viaItem(r.slug)
    li.append(a)
    li.append(elemento('span', `quante ${classe}`, percento(r.padronanza)))
    ul.append(li)
  }
  sezione.append(ul)
  return sezione
}

/**
 * L'esito non è un voto ma una mappa: cosa regge, cosa no, e da dove
 * ricominciare. `daStudiare` arriva già ordinato per prerequisiti, quindi in
 * cima c'è sempre la cosa che va sistemata per prima.
 */
export function rendiReport(
  host: HTMLElement,
  report: Report,
  t: Traduci,
  viaItem: (slug: string) => string,
  nomiCategoria: Record<string, string> = {},
  riepilogo?: { giuste: number; totale: number; livelloStimato?: string },
  viaReview?: string,
): void {
  host.replaceChildren()

  if (riepilogo) {
    const testa = elemento('p', 'punteggio')
    testa.append(elemento('strong', undefined,
      t('report.punteggio', { giuste: riepilogo.giuste, totale: riepilogo.totale })))
    if (riepilogo.livelloStimato) {
      testa.append(document.createTextNode(` · ${t('report.livelloStimato')} `))
      testa.append(elemento('span', 'livello', riepilogo.livelloStimato))
    }
    host.append(testa)
  }

  if (report.perItem.length === 0) {
    host.append(elemento('p', 'vuoto-messaggio', t('report.vuoto')))
    return
  }

  const sezDaSistemare = elenco(t('report.daSistemare'), report.daStudiare, 'debole', viaItem)
  if (sezDaSistemare && viaReview) {
    const p = elemento('p', 'comandi')
    p.style.marginTop = '0.5rem'
    const a = elemento('a', 'pulsante', t('report.ripassaErrori'))
    a.href = viaReview
    p.append(a)
    sezDaSistemare.append(p)
  }

  for (const sezione of [
    sezDaSistemare,
    elenco(t('report.regge'), report.forti, 'forte', viaItem),
    elenco(
      t('report.pochiDati'),
      report.perItem.filter(r => !report.forti.includes(r) && !report.deboli.includes(r)),
      '',
      viaItem,
    ),
  ]) {
    if (sezione) host.append(sezione)
  }

  if (report.perCategoria.length > 1) {
    const sezione = elemento('section', 'gruppo')
    sezione.append(elemento('h2', undefined, t('report.perArea')))
    const ul = elemento('ul', 'indice')
    for (const c of report.perCategoria) {
      const li = document.createElement('li')
      li.append(elemento('span', undefined, nomiCategoria[c.categoria] ?? c.categoria))
      li.append(elemento('span', 'quante', percento(c.padronanza)))
      ul.append(li)
    }
    sezione.append(ul)
    host.append(sezione)
  }
}
