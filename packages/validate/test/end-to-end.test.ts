import { describe, it, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  codificaProgresso, componiTest, correggi, costruisciReport, decodificaProgresso,
  estraiSoluzione, leggiPack, scriviPack, smaschera,
} from '@poliglotta/core'
import { caricaCorso } from '@poliglotta/content'

const esegui = promisify(execFile)

describe('contenuti reali', () => {
  it('la CLI di validazione non riporta errori', async () => {
    const { stdout } = await esegui('node', ['packages/validate/src/cli.ts', 'content'])
    expect(stdout).not.toMatch(/^ERRORE/m)
  })

  it('si caricano senza segnalazioni di errore', async () => {
    const { catalogo, segnalazioni } = await caricaCorso('content', 'en', 'it')
    expect(segnalazioni.filter(s => s.gravita === 'errore')).toEqual([])
    expect(catalogo!.items.size).toBeGreaterThanOrEqual(2)
    expect(catalogo!.idPerSlug.size).toBe(catalogo!.items.size)
  })

  it('ci si può comporre un test e leggerne il report', async () => {
    const { catalogo } = await caricaCorso('content', 'en', 'it')
    const test = componiTest(catalogo!, { lunghezza: 5, seme: 'e2e' })
    expect(test.length).toBeGreaterThan(0)

    const progresso = {
      lingua: 'en',
      items: new Map(test.map(t => [t.slug, { seen: 5, correct: 1, seenQuestions: [1] }])),
      sconosciuti: [],
    }
    const report = costruisciReport(catalogo!, progresso)
    expect(report.deboli.length).toBeGreaterThan(0)

    const codice = await codificaProgresso(progresso, catalogo!.idPerSlug)
    const tornato = await decodificaProgresso(codice, catalogo!.slugPerId)
    expect(tornato.items.size).toBe(progresso.items.size)
  })

  it('ogni domanda pubblicata si corregge davvero, passando dal pack', async () => {
    const { catalogo } = await caricaCorso('content', 'en', 'it')
    const regole = catalogo!.lingua.normalization
    let controllate = 0

    for (const pool of catalogo!.pools.values()) {
      const pack = await leggiPack(await scriviPack(pool))
      for (const mascherata of pack.questions) {
        const originale = pool.questions.find(q => q.id === mascherata.id)!
        const sol = smaschera(mascherata.id, mascherata.sol)
        expect(sol, mascherata.id).toEqual(estraiSoluzione(originale))

        // La risposta giusta, presa dalla soluzione, deve essere accettata.
        const giusta =
          sol.type === 'mcq' ? sol.answer
            : sol.type === 'gap' ? sol.accept[0]!
              : sol.type === 'multi-gap' ? sol.blanks.map(b => b.accept[0] ?? '')
                : `${sol.wrong_token}:${sol.accept[0]!}`

        expect(correggi(mascherata, sol, giusta, regole).corretto, `${mascherata.id} non accetta la sua risposta`).toBe(true)
        expect(correggi(mascherata, sol, sol.type === 'mcq' ? 99 : 'zzz', regole).corretto).toBe(false)
        controllate++
      }
    }

    expect(controllate).toBeGreaterThanOrEqual(8)
  })

  it('il token segnalato negli error-id esiste davvero nella frase', async () => {
    const { catalogo } = await caricaCorso('content', 'en', 'it')
    for (const pool of catalogo!.pools.values()) {
      for (const q of pool.questions) {
        if (q.type !== 'error-id') continue
        const token = q.prompt.trim().split(/\s+/)
        expect(token[q.wrong_token], `${q.id}: wrong_token fuori dalla frase`).toBeDefined()
        // Il token segnalato non deve già coincidere con la correzione attesa.
        expect(q.accept).not.toContain(token[q.wrong_token])
      }
    }
  })
})
