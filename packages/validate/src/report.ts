export { avviso, errore, type Segnalazione } from '@poliglotta/content'

import type { Segnalazione } from '@poliglotta/content'
const plurale = (n: number, singolare: string, plurale: string) =>
  `${n} ${n === 1 ? singolare : plurale}`

export function stampa(segnalazioni: Segnalazione[]): void {
  const errori = segnalazioni.filter(s => s.gravita === 'errore')
  const avvisi = segnalazioni.filter(s => s.gravita === 'avviso')

  for (const s of [...errori, ...avvisi]) {
    console.log(`${s.gravita === 'errore' ? 'ERRORE' : 'avviso'}  ${s.dove}\n        ${s.messaggio}`)
  }

  if (segnalazioni.length === 0) {
    console.log('Contenuti validi: nessun problema rilevato.')
  } else {
    console.log(`\n${plurale(errori.length, 'errore', 'errori')}, ${plurale(avvisi.length, 'avviso', 'avvisi')}.`)
  }
}
