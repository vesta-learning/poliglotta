// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { isSafeMediaUrl, renderInline, renderRichBlocks } from '../../../scripts/studio/rich-content.js'

describe('rich-content renderer', () => {
  it('renders inline bold, italic, and code safely without interpreting HTML tags', () => {
    const p = document.createElement('p')
    renderInline(p, 'Use **must** and *can* with `to be` — <script>alert(1)</script>')
    expect(p.querySelector('strong')?.textContent).toBe('must')
    expect(p.querySelector('em')?.textContent).toBe('can')
    expect(p.querySelector('code')?.textContent).toBe('to be')
    expect(p.querySelector('script')).toBeNull()
    expect(p.textContent).toContain('<script>alert(1)</script>')
  })

  it('validates media URLs strictly', () => {
    expect(isSafeMediaUrl('https://poliglotta.org/img/demo.png')).toBe(true)
    expect(isSafeMediaUrl('../assets/chart.svg')).toBe(true)
    expect(isSafeMediaUrl('/assets/chart.svg')).toBe(true)
    expect(isSafeMediaUrl('//evil.example.com/x.png')).toBe(false)
    expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeMediaUrl('data:image/svg+xml;base64,abc')).toBe(false)
    expect(isSafeMediaUrl('http://insecure.example.com/a.png')).toBe(false)
  })

  it('renders tables, lists, callouts, safe figures, and collapsible example cards', () => {
    const root = document.createElement('div')
    const md = [
      'Intro with **key** rule.',
      '> She studies every day.',
      'Third person singular adds *-s*.',
      '### Conjugation',
      '| Pronoun | Form |\n|---|---|\n| ich | **bin** |\n| du | **bist** |',
      '- First item\n- Second `code` item',
      '1. Step one\n2. Step two',
      '> [!TIP] Remember the **article** with every noun.',
      '[!WARNING] Standalone callout without quote prefix.',
      '![Safe diagram](https://poliglotta.org/assets/diagram.png)',
      '![Blocked image](javascript:alert(1))',
    ].join('\n\n')

    renderRichBlocks(root, md, { targetLang: 'de', uiLang: 'it', isLesson: true })

    expect(root.querySelector('.lesson-lead')?.textContent).toContain('Intro with key rule.')
    expect(root.querySelector('.example-card-en span')?.getAttribute('lang')).toBe('de')
    expect(root.querySelector('.example-card-badge')?.textContent).toBe('DE')
    expect(root.querySelector('.example-card-note')?.textContent).toContain('Third person singular')
    expect(root.querySelector('.rich-subheading')?.textContent).toBe('Conjugation')
    expect(root.querySelectorAll('.rich-table thead th')).toHaveLength(2)
    expect(root.querySelectorAll('.rich-table tbody tr')).toHaveLength(2)
    expect(root.querySelectorAll('ul.rich-list li')).toHaveLength(2)
    expect(root.querySelectorAll('ol.rich-list li')).toHaveLength(2)
    expect(root.querySelector('.rich-callout-tip .rich-callout-title')?.textContent).toBe('Consiglio')
    expect(root.querySelector('.rich-callout-warning .rich-callout-title')?.textContent).toBe('Attenzione')
    const imgs = root.querySelectorAll('img')
    expect(imgs).toHaveLength(1)
    expect(imgs[0]?.getAttribute('src')).toBe('https://poliglotta.org/assets/diagram.png')
    expect(root.textContent).toContain('Blocked image')
  })
})
