import { z } from 'zod'

/**
 * Zod verifica **solo la forma** di un singolo file. I vincoli che richiedono
 * di vedere più file insieme — che `level` appartenga alla scala dichiarata
 * dalla lingua, che i prerequisiti esistano, che `tests` sia fra i `concepts`
 * dell'item — sono compito di @poliglotta/validate.
 */

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lo slug ammette solo minuscole, cifre e trattini')
const esadecimale64 = z.string().regex(/^[0-9a-f]{64}$/, 'atteso un digest esadecimale di 64 caratteri')
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'attesa una data AAAA-MM-GG')

export const SchemaLingua = z.object({
  code: z.string().min(2).max(8),
  name: z.record(z.string(), z.string()),
  direction: z.enum(['ltr', 'rtl']),
  scripts: z.array(z.string()).min(1),
  levels: z.object({
    system: z.string().min(1),
    values: z.array(z.string().min(1)).min(1)
      .refine(v => new Set(v).size === v.length, 'i livelli devono essere distinti'),
  }),
  features: z.object({ readings: z.boolean(), transliteration: z.boolean() }),
  normalization: z.array(z.enum(['case', 'apostrophes', 'contractions-en', 'punctuation'])),
})

export const SchemaItem = z.object({
  slug,
  title: z.string().min(1),
  category: z.string().regex(/^[a-z0-9/-]+$/, 'la categoria ammette minuscole, cifre, trattini e barre'),
  level: z.string().min(1),
  prerequisites: z.array(slug).default([]),
  concepts: z.array(z.string().min(1)).min(1, 'serve almeno un concetto'),
  common_errors: z.array(z.object({
    wrong: z.string().min(1),
    right: z.string().min(1),
    why: z.string().min(1),
  })).default([]),
  status: z.enum(['draft', 'reviewed']),
}).refine(
  i => !i.prerequisites.includes(i.slug),
  { message: 'un item non può essere prerequisito di sé stesso', path: ['prerequisites'] },
)

const baseDomanda = {
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*-\d{4}$/, 'formato atteso: <prefisso>-<4 cifre>'),
  difficulty: z.number().int().min(1).max(5),
  tests: z.string().min(1),
  prompt: z.string().min(1),
  explanation: z.string(),
  status: z.enum(['draft', 'reviewed']),
  reviewed_by: z.array(z.string()).default([]),
}

export const SchemaScelta = z.object({
  ...baseDomanda,
  type: z.literal('mcq'),
  options: z.array(z.string().min(1)).min(2, 'servono almeno due opzioni')
    .refine(o => new Set(o).size === o.length, 'le opzioni devono essere distinte'),
  answer: z.number().int().min(0),
  distractors: z.record(z.string(), z.string()).default({}),
}).refine(q => q.answer < q.options.length, {
  message: "answer indica un'opzione che non esiste",
  path: ['answer'],
})

export const SchemaCompletamento = z.object({
  ...baseDomanda,
  type: z.literal('gap'),
  task: z.enum(['order', 'transform']).optional(),
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una risposta accettata'),
})

export const SchemaErrore = z.object({
  ...baseDomanda,
  type: z.literal('error-id'),
  wrong_token: z.number().int().min(0),
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una correzione accettata'),
}).refine(q => q.wrong_token < q.prompt.trim().split(/\s+/).length, {
  message: 'wrong_token indica un token oltre la fine del prompt',
  path: ['wrong_token'],
})

const SchemaBlankSpec = z.object({
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una risposta accettata'),
  options: z.array(z.string().min(1)).min(2, 'servono almeno due opzioni')
    .refine(o => new Set(o).size === o.length, 'le opzioni devono essere distinte')
    .optional(),
})

export const SchemaMultiCompletamento = z.object({
  ...baseDomanda,
  type: z.literal('multi-gap'),
  blanks: z.array(SchemaBlankSpec).min(2, 'servono almeno due spazi'),
}).refine(q => q.prompt.split('___').length - 1 === q.blanks.length, {
  message: 'il numero di ___ nel prompt deve corrispondere a blanks',
  path: ['blanks'],
})

/**
 * Unione semplice invece di `discriminatedUnion`: gli schemi passano per
 * `.refine()`, e la variante discriminata non li accetta come rami.
 */
export const SchemaDomanda = z.union([SchemaScelta, SchemaCompletamento, SchemaErrore, SchemaMultiCompletamento])

/** Ordinale della domanda: il suffisso numerico dell'id, usato dal save code. */
const ordinale = (id: string) => Number.parseInt(id.slice(-4), 10)

export const SchemaPool = z.object({
  item: slug,
  next_id: z.number().int().min(1),
  questions: z.array(SchemaDomanda),
})
  .refine(
    p => p.questions.every(q => ordinale(q.id) < p.next_id),
    { message: 'un id di domanda supera next_id: il contatore non è stato aggiornato', path: ['next_id'] },
  )
  .refine(
    p => new Set(p.questions.map(q => q.id)).size === p.questions.length,
    { message: 'ci sono id di domanda duplicati nel pool', path: ['questions'] },
  )
  .refine(
    p => p.questions.every(q => q.status !== 'reviewed' || q.reviewed_by.length > 0),
    { message: "una domanda reviewed deve indicare chi l'ha revisionata", path: ['questions'] },
  )

export const SchemaVoceId = z.object({
  seq: z.number().int().min(1),
  op: z.enum(['assign', 'retire']),
  slug,
  id: z.number().int().min(1),
  at: data,
  by: z.string().min(1),
  prev: esadecimale64,
  hash: esadecimale64,
})

export function formattaErroriZod(e: z.ZodError, file: string): string[] {
  return e.issues.map(i => `${file}: ${i.path.join('.') || '(radice)'} — ${i.message}`)
}

/* ------------------------------------------------------------------------
 * I due strati del contenuto.
 *
 * Il file *base* porta struttura e stimoli: vale per chiunque studi questa
 * lingua, da qualunque lingua parta. Il file di *glossa* porta il commento
 * nella lingua di chi studia, e ne esiste uno per lingua veicolare.
 *
 * Gli schemi base sono `.strict()`: un `title` o un `explanation` rimasti per
 * sbaglio nel file base vengono rifiutati invece di essere ignorati in
 * silenzio. È così che il vincolo «nessun testo veicolare nei file base»
 * diventa una cosa che il validatore fa rispettare, non una convenzione.
 * ---------------------------------------------------------------------- */

const statoGlossa = {
  status: z.enum(['draft', 'reviewed']),
  reviewed_by: z.array(z.string()).default([]),
}

const revisoreObbligatorio = (g: { status: string; reviewed_by: string[] }) =>
  g.status !== 'reviewed' || g.reviewed_by.length > 0

const messaggioRevisore = {
  message: "quello che è reviewed deve indicare chi l'ha revisionato",
  path: ['reviewed_by'] as PropertyKey[],
}

export const SchemaItemBase = z.object({
  slug,
  category: z.string().regex(/^[a-z0-9/-]+$/, 'la categoria ammette minuscole, cifre, trattini e barre'),
  level: z.string().min(1),
  prerequisites: z.array(slug).default([]),
  concepts: z.array(z.string().min(1)).min(1, 'serve almeno un concetto'),
  common_errors: z.array(z.object({
    wrong: z.string().min(1),
    right: z.string().min(1),
    why: z.string().min(1),
  })).default([]),
  status: z.enum(['draft', 'reviewed']),
}).strict().refine(
  i => !i.prerequisites.includes(i.slug),
  { message: 'un item non può essere prerequisito di sé stesso', path: ['prerequisites'] },
)

const baseSenzaCommento = {
  id: baseDomanda.id,
  difficulty: baseDomanda.difficulty,
  tests: baseDomanda.tests,
  prompt: baseDomanda.prompt,
  status: baseDomanda.status,
  reviewed_by: baseDomanda.reviewed_by,
}

const SchemaSceltaBase = z.object({
  ...baseSenzaCommento,
  type: z.literal('mcq'),
  options: z.array(z.string().min(1)).min(2, 'servono almeno due opzioni')
    .refine(o => new Set(o).size === o.length, 'le opzioni devono essere distinte'),
  answer: z.number().int().min(0),
}).strict().refine(q => q.answer < q.options.length, {
  message: "answer indica un'opzione che non esiste",
  path: ['answer'],
})

const SchemaCompletamentoBase = z.object({
  ...baseSenzaCommento,
  type: z.literal('gap'),
  task: z.enum(['order', 'transform']).optional(),
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una risposta accettata'),
}).strict()

const SchemaErroreBase = z.object({
  ...baseSenzaCommento,
  type: z.literal('error-id'),
  wrong_token: z.number().int().min(0),
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una correzione accettata'),
}).strict().refine(q => q.wrong_token < q.prompt.trim().split(/\s+/).length, {
  message: 'wrong_token indica un token oltre la fine del prompt',
  path: ['wrong_token'],
})

const SchemaMultiCompletamentoBase = z.object({
  ...baseSenzaCommento,
  type: z.literal('multi-gap'),
  blanks: z.array(SchemaBlankSpec).min(2, 'servono almeno due spazi'),
}).strict().refine(q => q.prompt.split('___').length - 1 === q.blanks.length, {
  message: 'il numero di ___ nel prompt deve corrispondere a blanks',
  path: ['blanks'],
})

export const SchemaDomandaBase = z.union([SchemaSceltaBase, SchemaCompletamentoBase, SchemaErroreBase, SchemaMultiCompletamentoBase])

export const SchemaPoolBase = z.object({
  item: slug,
  next_id: z.number().int().min(1),
  questions: z.array(SchemaDomandaBase),
})
  .refine(
    p => p.questions.every(q => ordinale(q.id) < p.next_id),
    { message: 'un id di domanda supera next_id: il contatore non è stato aggiornato', path: ['next_id'] },
  )
  .refine(
    p => new Set(p.questions.map(q => q.id)).size === p.questions.length,
    { message: 'ci sono id di domanda duplicati nel pool', path: ['questions'] },
  )
  .refine(
    p => p.questions.every(q => q.status !== 'reviewed' || q.reviewed_by.length > 0),
    { message: "una domanda reviewed deve indicare chi l'ha revisionata", path: ['questions'] },
  )

export const SchemaGlossaItem = z.object({
  item: slug,
  title: z.string().min(1),
  ...statoGlossa,
}).strict().refine(revisoreObbligatorio, messaggioRevisore)

export const SchemaGlossaDomanda = z.object({
  id: baseDomanda.id,
  explanation: z.string(),
  distractors: z.record(z.string(), z.string()).default({}),
  ...statoGlossa,
}).strict().refine(revisoreObbligatorio, messaggioRevisore)

export const SchemaGlossaPool = z.object({
  item: slug,
  questions: z.array(SchemaGlossaDomanda),
}).refine(
  p => new Set(p.questions.map(q => q.id)).size === p.questions.length,
  { message: 'ci sono id duplicati nella glossa', path: ['questions'] },
)

/** I nomi leggibili di categorie e concetti: senza, il report parlerebbe per slug. */
export const SchemaMeta = z.object({
  nome: z.string().min(1),
  categorie: z.record(z.string(), z.string()).default({}),
  concetti: z.record(z.string(), z.string()).default({}),
  ...statoGlossa,
}).strict().refine(revisoreObbligatorio, messaggioRevisore)

export const SchemaInterfaccia = z.record(z.string(), z.string())
