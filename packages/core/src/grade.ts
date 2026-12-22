import type { DomandaVisibile, RegolaNormalizzazione, Soluzione } from './types.ts'

/** Contrazioni con una sola lettura possibile. */
const CONTRAZIONI: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bcan't\b/g, 'cannot'],
  [/\bwon't\b/g, 'will not'],
  [/\bshan't\b/g, 'shall not'],
  [/\blet's\b/g, 'let us'],
  [/n't\b/g, ' not'],
  [/\b(i|you|we|they)'re\b/g, '$1 are'],
  [/\bi'm\b/g, 'i am'],
  [/\b(i|you|we|they)'ve\b/g, '$1 have'],
  [/\b(i|you|he|she|it|we|they)'ll\b/g, '$1 will'],
]

/**
 * Contrazioni genuinamente ambigue: `he's` vale sia "he is" sia "he has",
 * e `he'd` sia "he would" sia "he had". Nessuna euristica le distingue in
 * modo affidabile — "he's tired" finisce in -ed ma è "is" — quindi invece
 * di indovinare si generano tutte le letture e si accettano entrambe.
 */
const AMBIGUE: ReadonlyArray<readonly [RegExp, string[]]> = [
  [/\b(he|she|it|that|there|who|what)'s\b/g, ['$1 is', '$1 has']],
  [/\b(i|you|he|she|it|we|they)'d\b/g, ['$1 would', '$1 had']],
]

const ripulisci = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Tutte le letture normalizzate di un testo. Ne restituisce sempre almeno una. */
export function formeNormalizzate(
  testo: string,
  regole: readonly RegolaNormalizzazione[],
): Set<string> {
  let s = ripulisci(testo)
  if (regole.includes('apostrophes')) s = s.replace(/[‘’ʼ`´]/g, "'")
  if (regole.includes('case')) s = s.toLowerCase()

  let forme = [s]
  if (regole.includes('contractions-en')) {
    for (const [da, a] of CONTRAZIONI) forme = forme.map(f => f.replace(da, a))
    // Si applicano sempre entrambe le letture: se la contrazione non compare,
    // le due forme coincidono e il Set finale le unifica. (Niente `.test()`
    // qui: su una regex con flag `g` è stateful e falserebbe la chiamata dopo.)
    for (const [da, sostituzioni] of AMBIGUE) {
      forme = forme.flatMap(f => sostituzioni.map(r => f.replace(da, r)))
    }
  }
  if (regole.includes('punctuation')) forme = forme.map(f => f.replace(/[.,;:!?]/g, ''))

  return new Set(forme.map(ripulisci))
}

/** La lettura primaria: utile per confronti di uguaglianza e per la visualizzazione. */
export function normalizza(testo: string, regole: readonly RegolaNormalizzazione[]): string {
  return [...formeNormalizzate(testo, regole)][0]!
}

/** Vero se i due testi condividono almeno una lettura normalizzata. */
export function corrisponde(a: string, b: string, regole: readonly RegolaNormalizzazione[]): boolean {
  const formeB = formeNormalizzate(b, regole)
  for (const f of formeNormalizzate(a, regole)) {
    if (formeB.has(f)) return true
  }
  return false
}

export interface Esito {
  corretto: boolean
  attese: string[]
  spiegazione: string
  motivoDistrattore?: string
}

export function correggi(
  d: DomandaVisibile,
  sol: Soluzione,
  risposta: string | number,
  regole: readonly RegolaNormalizzazione[],
): Esito {
  if (sol.type === 'mcq') {
    const scelto = typeof risposta === 'number' ? risposta : Number.parseInt(risposta, 10)
    const corretto = scelto === sol.answer
    const opzioni = d.type === 'mcq' ? d.options : []
    return {
      corretto,
      attese: [opzioni[sol.answer] ?? String(sol.answer)],
      spiegazione: sol.explanation,
      ...(corretto ? {} : { motivoDistrattore: sol.distractors[String(scelto)] ?? '' }),
    }
  }

  if (sol.type === 'gap') {
    const dato = String(risposta)
    return {
      corretto: dato.trim().length > 0 && sol.accept.some(a => corrisponde(a, dato, regole)),
      attese: sol.accept,
      spiegazione: sol.explanation,
    }
  }

  // error-id: la risposta arriva come "<indiceToken>:<correzione>"
  const separatore = String(risposta).indexOf(':')
  if (separatore < 0) {
    return { corretto: false, attese: sol.accept, spiegazione: sol.explanation }
  }
  const indice = Number.parseInt(String(risposta).slice(0, separatore), 10)
  const correzione = String(risposta).slice(separatore + 1)
  return {
    corretto:
      indice === sol.wrong_token &&
      correzione.trim().length > 0 &&
      sol.accept.some(a => corrisponde(a, correzione, regole)),
    attese: sol.accept,
    spiegazione: sol.explanation,
  }
}
