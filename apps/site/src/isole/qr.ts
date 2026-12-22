import qrcode from 'qrcode-generator'

/**
 * QR come SVG inline: niente immagini da scaricare, funziona anche offline.
 *
 * Il contenuto è l'URL `…/import#<codice>`. Il codice sta nel frammento, che
 * il browser non trasmette mai al server: inquadrare il QR non lascia il
 * progresso di nessuno nei log di nessuno.
 */
export function svgQr(testo: string, etichetta = 'QR', margine = 2): string {
  // Versione automatica e correzione bassa: il codice è lungo, e più
  // ridondanza significa una griglia più fitta e più difficile da inquadrare.
  const qr = qrcode(0, 'L')
  qr.addData(testo)
  qr.make()

  const n = qr.getModuleCount()
  const lato = n + margine * 2
  let percorso = ''
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) percorso += `M${c + margine} ${r + margine}h1v1h-1z`
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lato} ${lato}" `
    + `shape-rendering="crispEdges" role="img" aria-label="${etichetta.replace(/"/g, '&quot;')}">`
    + `<rect width="${lato}" height="${lato}" fill="#ffffff"/>`
    + `<path d="${percorso}" fill="#000000"/></svg>`
}
