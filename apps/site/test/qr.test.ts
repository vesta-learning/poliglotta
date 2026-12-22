import { describe, it, expect } from 'vitest'
import { svgQr } from '../src/isole/qr.ts'

describe('svgQr', () => {
  it('produce un SVG autonomo, senza risorse da scaricare', () => {
    const svg = svgQr('https://esempio.it/import#PGL1.abc')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('viewBox')
    expect(svg).not.toMatch(/https?:\/\/[^"]*\.(png|jpg|js)/)
    expect(svg).not.toContain('<script')
  })

  it('regge un save code realistico di 200-400 caratteri', () => {
    const codice = 'PGL1.' + 'aB3-_'.repeat(70)
    expect(() => svgQr(`https://esempio.it/import#${codice}`)).not.toThrow()
  })

  it('cambia disegno se cambia il contenuto', () => {
    expect(svgQr('uno')).not.toBe(svgQr('due'))
  })

  it('è deterministico', () => {
    expect(svgQr('stesso')).toBe(svgQr('stesso'))
  })
})
