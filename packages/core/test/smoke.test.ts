import { describe, it, expect } from 'vitest'
import { VERSION } from '../src/index.ts'

describe('core', () => {
  it('espone la versione del formato dati', () => {
    expect(VERSION).toBe(1)
  })
})
