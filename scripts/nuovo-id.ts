/**
 * Assegna o ritira l'id numerico di un item, aggiungendo una voce a ids.log.
 * È l'unico modo previsto per toccare quel file: gli id finiscono nei save
 * code degli studenti, quindi non possono cambiare né essere riciclati.
 *
 *   node scripts/nuovo-id.ts en assign past-simple
 *   node scripts/nuovo-id.ts en retire vecchio-item
 */
import { execFileSync } from 'node:child_process'
import { appendFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { aggiungiVoce, leggiRegistro, type VoceId } from '@poliglotta/core'

const [lingua, op, slug] = process.argv.slice(2)

if (!lingua || (op !== 'assign' && op !== 'retire') || !slug) {
  console.error('uso: node scripts/nuovo-id.ts <lingua> <assign|retire> <slug>')
  process.exit(2)
}

const percorso = join('content', lingua, 'ids.log')

let voci: VoceId[] = []
try {
  voci = leggiRegistro(await readFile(percorso, 'utf8'))
} catch {
  // il registro non esiste ancora: si parte da vuoto
}

const autore = execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim()
const oggi = new Date().toISOString().slice(0, 10)

const voce = await aggiungiVoce(voci, { op, slug, at: oggi, by: autore })
await appendFile(percorso, JSON.stringify(voce) + '\n')

console.log(`${op}: ${slug} → id ${voce.id}`)
