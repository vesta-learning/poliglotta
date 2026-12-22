export type Stringhe = Record<string, string>

export type Traduci = (chiave: string, sostituzioni?: Record<string, string | number>) => string

/**
 * L'accesso alle stringhe dell'interfaccia.
 *
 * Una chiave mancante restituisce la chiave stessa invece di una stringa
 * vuota: si vede subito nella pagina, invece di lasciare un buco silenzioso.
 * Il validatore comunque rifiuta di costruire se una lingua non ha tutte le
 * chiavi della lingua di riferimento, quindi in produzione non capita.
 */
export function creaT(stringhe: Stringhe): Traduci {
  return (chiave, sostituzioni) => {
    const testo = stringhe[chiave]
    if (testo === undefined) return chiave
    if (!sostituzioni) return testo
    return testo.replace(/\{(\w+)\}/g, (intero, nome: string) =>
      nome in sostituzioni ? String(sostituzioni[nome]) : intero)
  }
}

const ELEMENTO_STRINGHE = 'stringhe-interfaccia'

/** Il contenitore che il layout inserisce nella pagina per le isole. */
export function tagStringhe(stringhe: Stringhe): string {
  return JSON.stringify(stringhe)
}

/**
 * Le stringhe lette dal DOM. Le isole non importano i file di lingua: lo
 * farebbero per *tutte* le lingue, spedendole a chiunque.
 */
export function tDalDocumento(): Traduci {
  const nodo = document.getElementById(ELEMENTO_STRINGHE)
  return creaT(nodo?.textContent ? JSON.parse(nodo.textContent) as Stringhe : {})
}

export const ID_STRINGHE = ELEMENTO_STRINGHE

/** Le due lingue della pagina, dichiarate dal layout sul body. */
export function linguePagina(): { veicolare: string; studiata: string } {
  const d = document.body.dataset
  return { veicolare: d['veicolare'] ?? 'it', studiata: d['studiata'] ?? 'en' }
}

export interface InfoLingua {
  bandiera: string
  nomeOriginale: string
  nomeInglese: string
  etichettaBilingue: string
}

export const METADATI_LINGUE: Record<string, InfoLingua> = {
  it: { bandiera: '🇮🇹', nomeOriginale: 'Italiano', nomeInglese: 'Italian', etichettaBilingue: 'Italiano - Italian' },
  en: { bandiera: '🇬🇧', nomeOriginale: 'English', nomeInglese: 'English', etichettaBilingue: 'English' },
  de: { bandiera: '🇩🇪', nomeOriginale: 'Deutsch', nomeInglese: 'German', etichettaBilingue: 'Deutsch - German' },
  es: { bandiera: '🇪🇸', nomeOriginale: 'Español', nomeInglese: 'Spanish', etichettaBilingue: 'Español - Spanish' },
  fr: { bandiera: '🇫🇷', nomeOriginale: 'Français', nomeInglese: 'French', etichettaBilingue: 'Français - French' },
}

export function infoLingua(codice: string): InfoLingua {
  return METADATI_LINGUE[codice] ?? {
    bandiera: '🌐',
    nomeOriginale: codice.toUpperCase(),
    nomeInglese: codice.toUpperCase(),
    etichettaBilingue: codice.toUpperCase(),
  }
}

/** Gli indirizzi: generati, mai scritti a mano, perché hanno due segmenti variabili. */
export const via = {
  scelta: () => '/',
  corsi: (v: string) => `/${v}/`,
  mappa: (v: string, s: string) => `/${v}/${s}/`,
  item: (v: string, s: string, slug: string) => `/${v}/${s}/${slug}/`,
  test: (v: string, s: string, q: Record<string, string | number> = {}) => {
    const p = new URLSearchParams(Object.entries(q).map(([k, x]) => [k, String(x)]))
    const coda = p.toString()
    return `/${v}/${s}/test/${coda ? `?${coda}` : ''}`
  },
  progresso: (v: string, s: string) => `/${v}/${s}/progresso/`,
  importa: (v: string) => `/${v}/importa/`,
}
