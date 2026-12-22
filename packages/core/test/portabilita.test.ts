import { describe, it, expect } from 'vitest'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * core deve girare identico in Node, nel browser e nei Worker Cloudflare:
 * è il motivo per cui il formato del save code esiste in una sola
 * implementazione invece che in tre. Un solo `import 'node:fs'` di troppo e
 * il pacchetto smette di caricarsi nel browser, ma nessun test di logica se
 * ne accorgerebbe — quindi il vincolo va verificato sul sorgente.
 *
 * Il typecheck non basta: `types: []` toglie i tipi globali di Node, non la
 * risoluzione dei moduli `node:*`.
 */
const VIETATI = [
  { schema: /from\s+['"]node:/, cosa: "un modulo 'node:*'" },
  { schema: /\brequire\s*\(/, cosa: 'require() di CommonJS' },
  { schema: /\bprocess\.\w/, cosa: 'la variabile globale process' },
  { schema: /\b__dirname\b|\b__filename\b/, cosa: 'una variabile globale di CommonJS' },
]

describe('portabilità di core', () => {
  it('non usa nulla di specifico di una piattaforma', async () => {
    const dir = new URL('../src/', import.meta.url).pathname
    const file = (await readdir(dir)).filter(f => f.endsWith('.ts'))
    expect(file.length).toBeGreaterThan(5)

    const colpe: string[] = []
    for (const nome of file) {
      const sorgente = await readFile(join(dir, nome), 'utf8')
      for (const { schema, cosa } of VIETATI) {
        if (schema.test(sorgente)) colpe.push(`src/${nome} usa ${cosa}`)
      }
    }

    expect(colpe).toEqual([])
  })
})
