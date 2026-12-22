import { describe, it, expect } from 'vitest'
import * as core from '../src/index.ts'

describe('superficie pubblica', () => {
  it('espone tutto ciò che serve ai consumatori', () => {
    for (const nome of [
      'VERSION', 'PREFISSO_SAVE',
      'codificaProgresso', 'decodificaProgresso',
      'scriviPack', 'leggiPack', 'maschera', 'smaschera', 'estraiSoluzione',
      'normalizza', 'formeNormalizzate', 'corrisponde', 'correggi',
      'padronanza', 'costruisciReport', 'ordineTopologico',
      'componiTest',
      'iniziaPiazzamento', 'prossimoBlocco', 'registraBlocco', 'livelloStimato',
      'leggiRegistro', 'verificaCatena', 'costruisciMappe', 'aggiungiVoce',
      'Rng', 'hashString',
    ]) {
      expect(core, `manca l'export ${nome}`).toHaveProperty(nome)
    }
  })
})
