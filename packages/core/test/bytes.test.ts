import { describe, it, expect } from 'vitest'
import {
  ByteWriter, ByteReader, crc32, toBase64Url, fromBase64Url, deflate, inflate,
} from '../src/bytes.ts'

describe('varint', () => {
  it('fa il round-trip su valori a più byte', () => {
    const w = new ByteWriter()
    const valori = [0, 1, 127, 128, 300, 16383, 16384, 2 ** 31]
    for (const v of valori) w.varint(v)
    const r = new ByteReader(w.finish())
    expect(valori.map(() => r.varint())).toEqual(valori)
    expect(r.done).toBe(true)
  })

  it('usa un byte solo sotto 128', () => {
    const w = new ByteWriter()
    w.varint(127)
    expect(w.finish().length).toBe(1)
  })

  it('rifiuta i negativi', () => {
    expect(() => new ByteWriter().varint(-1)).toThrow()
  })
})

describe('crc32', () => {
  it('corrisponde al valore noto per "123456789"', () => {
    expect(crc32(new TextEncoder().encode('123456789')) >>> 0).toBe(0xcbf43926)
  })

  it('cambia se cambia un byte', () => {
    const a = crc32(new Uint8Array([1, 2, 3]))
    const b = crc32(new Uint8Array([1, 2, 4]))
    expect(a).not.toBe(b)
  })
})

describe('base64url', () => {
  it('fa il round-trip e non produce +, / o =', () => {
    const dati = new Uint8Array(256).map((_, i) => (i * 7) % 256)
    const s = toBase64Url(dati)
    expect(s).not.toMatch(/[+/=]/)
    expect(fromBase64Url(s)).toEqual(dati)
  })

  it('fa il round-trip su tutte le lunghezze residue', () => {
    for (let n = 0; n < 10; n++) {
      const dati = new Uint8Array(n).map((_, i) => (i * 37 + 11) % 256)
      expect(fromBase64Url(toBase64Url(dati)), `lunghezza ${n}`).toEqual(dati)
    }
  })

  it('rifiuta i caratteri non validi', () => {
    expect(() => fromBase64Url('ab*d')).toThrow()
  })
})

describe('deflate', () => {
  it('fa il round-trip', async () => {
    const dati = new TextEncoder().encode('ripetuto '.repeat(100))
    expect(await inflate(await deflate(dati))).toEqual(dati)
  })

  it('comprime davvero il testo ripetitivo', async () => {
    const dati = new TextEncoder().encode('ripetuto '.repeat(100))
    expect((await deflate(dati)).length).toBeLessThan(dati.length / 4)
  })
})
