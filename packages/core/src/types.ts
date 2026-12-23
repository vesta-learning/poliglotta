export type Livello = string
export type Slug = string
export type IdDomanda = string

export type RegolaNormalizzazione = 'case' | 'apostrophes' | 'contractions-en' | 'punctuation'

export interface PacchettoLingua {
  code: string
  name: Record<string, string>
  direction: 'ltr' | 'rtl'
  scripts: string[]
  levels: { system: string; values: Livello[] }
  features: { readings: boolean; transliteration: boolean }
  normalization: RegolaNormalizzazione[]
}

export interface ErroreComune {
  wrong: string
  right: string
  why: string
}

export interface Item {
  slug: Slug
  title: string
  category: string
  level: Livello
  prerequisites: Slug[]
  concepts: string[]
  common_errors: ErroreComune[]
  status: 'draft' | 'reviewed'
}

interface DomandaBase {
  id: IdDomanda
  difficulty: 1 | 2 | 3 | 4 | 5
  tests: string
  prompt: string
  explanation: string
  status: 'draft' | 'reviewed'
  reviewed_by: string[]
}

export interface DomandaScelta extends DomandaBase {
  type: 'mcq'
  options: string[]
  answer: number
  distractors: Record<string, string>
}

export interface DomandaCompletamento extends DomandaBase {
  type: 'gap'
  task?: 'order' | 'transform'
  accept: string[]
}

export interface DomandaErrore extends DomandaBase {
  type: 'error-id'
  /** Indice del token errato in `prompt.trim().split(/\s+/)`. */
  wrong_token: number
  accept: string[]
}

export interface BlankSpec {
  accept: string[]
  options?: string[]
}

export interface DomandaMultiGap extends DomandaBase {
  type: 'multi-gap'
  blanks: BlankSpec[]
}

export type Domanda = DomandaScelta | DomandaCompletamento | DomandaErrore | DomandaMultiGap

/** La parte di domanda che il mascheramento nasconde al client. */
export type Soluzione =
  | { type: 'mcq'; answer: number; distractors: Record<string, string>; explanation: string }
  | { type: 'gap'; accept: string[]; explanation: string }
  | { type: 'error-id'; wrong_token: number; accept: string[]; explanation: string }
  | { type: 'multi-gap'; blanks: BlankSpec[]; explanation: string }

/**
 * I campi che finiscono nella soluzione mascherata. Enumerati a mano perché
 * `keyof Soluzione` su un'unione dà solo le chiavi comuni, e toglierebbe
 * `type`, che invece serve per discriminare la domanda.
 */
type ChiaviSoluzione = 'answer' | 'distractors' | 'accept' | 'wrong_token' | 'explanation' | 'blanks'

/** Domanda come la vede lo studente: senza risposta e senza spiegazione. */
export type DomandaVisibile =
  | Omit<DomandaScelta, ChiaviSoluzione>
  | Omit<DomandaCompletamento, ChiaviSoluzione>
  | Omit<DomandaErrore, ChiaviSoluzione>
  | (Omit<DomandaMultiGap, ChiaviSoluzione> & { blank_options?: Array<string[] | null> })

/** Domanda come viaggia nel pack: la soluzione c'è, ma mascherata. */
export type DomandaMascherata = DomandaVisibile & { sol: string }

export interface Pool {
  item: Slug
  next_id: number
  questions: Domanda[]
}

/** Vista in memoria di tutto il contenuto di una lingua. */
export interface Catalogo {
  lingua: PacchettoLingua
  items: Map<Slug, Item>
  pools: Map<Slug, Pool>
  idPerSlug: Map<Slug, number>
  slugPerId: Map<number, Slug>
}

export interface StatoItem {
  seen: number
  correct: number
  /** Ordinali (suffisso numerico dell'id) delle domande già incontrate. */
  seenQuestions: number[]
}

export interface Progresso {
  lingua: string
  items: Map<Slug, StatoItem>
  /** Voci il cui id non è noto a questa build: conservate, non scartate. */
  sconosciuti: Array<{ id: number } & StatoItem>
}

/**
 * Il minimo che serve per comporre un test. La soluzione non c'entra: il
 * client riceve le domande mascherate e deve poter comporre lo stesso.
 */
export interface DomandaComponibile {
  id: IdDomanda
  difficulty: number
  tests: string
  status: 'draft' | 'reviewed'
}

export interface CatalogoComponibile<Q extends DomandaComponibile> {
  items: Map<Slug, Item>
  pools: Map<Slug, { questions: Q[] }>
}

export interface CatalogoPiazzabile<Q extends DomandaComponibile>
  extends CatalogoComponibile<Q> {
  lingua: { levels: { values: Livello[] } }
}
