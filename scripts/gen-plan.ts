/**
 * CLI per pianificare la generazione delle domande di un item grammaticale.
 * Mostra cosa manca: concetti non coperti, fasce di difficoltà vuote e tipi di domande assenti.
 *
 *   node scripts/gen-plan.ts past-simple
 *   npm run gen:plan past-simple
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { SchemaItemBase, SchemaPoolBase } from '@poliglotta/schema'

const itemSlug = process.argv[2]
const lingua = process.argv[3] ?? 'en'

if (!itemSlug) {
  console.error('Uso: npm run gen:plan <item-slug> [lingua=en]')
  process.exit(2)
}

const dirBase = join('content', lingua)
const percorsoQuestions = join(dirBase, 'questions', `${itemSlug}.yaml`)

let poolRaw: unknown
try {
  poolRaw = parse(await readFile(percorsoQuestions, 'utf8'))
} catch {
  console.error(`Impossibile leggere il pool di domande: ${percorsoQuestions}`)
  process.exit(1)
}

const poolParsed = SchemaPoolBase.safeParse(poolRaw)
if (!poolParsed.success) {
  console.error(`Errore di validazione nel pool ${percorsoQuestions}:`, poolParsed.error.issues)
  process.exit(1)
}
const pool = poolParsed.data

// Cerchiamo l'item nella tassonomia (può essere .md o .yaml in sottocartelle)
let itemConcepts: string[] = []
let itemLevel = 'B1'
try {
  const { readdir } = await import('node:fs/promises')
  const taxonomyDir = join(dirBase, 'taxonomy')
  const subdirs = await readdir(taxonomyDir, { withFileTypes: true, recursive: true })
  const itemFile = subdirs.find(f => f.isFile() && (f.name === `${itemSlug}.yaml` || f.name === `${itemSlug}.md`))
  if (itemFile) {
    const rawContent = await readFile(join(itemFile.parentPath, itemFile.name), 'utf8')
    let parsedYaml: unknown
    if (itemFile.name.endsWith('.md')) {
      const match = rawContent.match(/^---\n([\s\S]+?)\n---/)
      if (match) parsedYaml = parse(match[1]!)
    } else {
      parsedYaml = parse(rawContent)
    }
    const itemParsed = SchemaItemBase.safeParse(parsedYaml)
    if (itemParsed.success) {
      itemConcepts = itemParsed.data.concepts
      itemLevel = itemParsed.data.level
    }
  }
} catch {
  // Tassonomia non leggibile o incompleta
}

console.log(`\n=== PIANO DI GENERAZIONE PER "${itemSlug}" (${itemLevel}) ===\n`)

const domande = pool.questions
const totali = domande.length
const reviewed = domande.filter(q => q.status === 'reviewed').length
const draft = domande.filter(q => q.status === 'draft').length

console.log(`Domande totali nel pool: ${totali} (${reviewed} reviewed, ${draft} draft)`)

// 1. Copertura concetti
console.log('\n--- Copertura concetti ---')
const concettiConteggio = new Map<string, number>()
for (const c of itemConcepts) concettiConteggio.set(c, 0)
for (const q of domande) {
  concettiConteggio.set(q.tests, (concettiConteggio.get(q.tests) ?? 0) + 1)
}

const concettiMancanti: string[] = []
for (const [c, n] of concettiConteggio.entries()) {
  const nota = n === 0 ? '❌ NESSUNA DOMANDA' : `✓ ${n} domande`
  console.log(`  - ${c}: ${nota}`)
  if (n === 0) concettiMancanti.push(c)
}

// 2. Fasce di difficoltà (1-5)
console.log('\n--- Fasce di difficoltà (1-5) ---')
const diffConteggio = new Map<number, number>([
  [1, 0], [2, 0], [3, 0], [4, 0], [5, 0],
])
for (const q of domande) {
  diffConteggio.set(q.difficulty, (diffConteggio.get(q.difficulty) ?? 0) + 1)
}

const diffMancanti: number[] = []
for (let d = 1; d <= 5; d++) {
  const n = diffConteggio.get(d) ?? 0
  const nota = n === 0 ? '❌ VUOTA' : `✓ ${n} domande`
  console.log(`  - Difficoltà ${d}: ${nota}`)
  if (n === 0) diffMancanti.push(d)
}

// 3. Tipi di domande (mcq, gap, error-id)
console.log('\n--- Tipi di domande ---')
const tipiConteggio = new Map<string, number>([
  ['mcq', 0], ['gap', 0], ['error-id', 0],
])
for (const q of domande) {
  tipiConteggio.set(q.type, (tipiConteggio.get(q.type) ?? 0) + 1)
}
const tipiMancanti: string[] = []
for (const t of ['mcq', 'gap', 'error-id']) {
  const n = tipiConteggio.get(t) ?? 0
  const nota = n === 0 ? '❌ MANCANTE' : `✓ ${n} domande`
  console.log(`  - Tipo ${t}: ${nota}`)
  if (n === 0) tipiMancanti.push(t)
}

// 4. Raccomandazioni
console.log('\n=== RACCOMANDAZIONI PER L\'AGENTE ===\n')
if (totali < 20) {
  console.log(`• Generare almeno ${25 - totali} nuove domande per raggiungere il target (~25 domande per item).`)
}
if (concettiMancanti.length > 0) {
  console.log(`• Generare domande per i concetti non coperti: ${concettiMancanti.join(', ')}.`)
}
if (diffMancanti.length > 0) {
  console.log(`• Aggiungere domande con livelli di difficoltà vuoti: ${diffMancanti.join(', ')}.`)
}
if (tipiMancanti.length > 0) {
  console.log(`• Variare i tipi di domanda aggiungendo: ${tipiMancanti.join(', ')}.`)
}
if (totali >= 20 && concettiMancanti.length === 0 && diffMancanti.length === 0) {
  console.log('✓ Il pool è ben bilanciato e completo!')
}
console.log('')
