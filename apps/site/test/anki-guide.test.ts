import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

describe('Anki setup guide and assessment documentation', () => {
  it('ships a complete Anki guide with FSRS settings, note template CSS, and filtered decks', () => {
    const html = read('dist/anki-guide/index.html')

    // No leftover WIP markers
    expect(html).not.toContain('In divenire')
    expect(html).not.toContain('Da completare')
    expect(html).not.toContain('is-wip')

    // FSRS recommendations
    expect(html).toContain('0.90')
    expect(html).toContain('0.85')
    expect(html).toContain('0.92')
    expect(html).toContain('Optimize')

    // Copy-ready HTML + CSS template (escaped inside <pre><code>)
    expect(html).toContain('FrontSide')
    expect(html).toContain('.nightMode')
    expect(html).toContain('{{Front}}')
    expect(html).toContain('{{Back}}')

    // Filtered deck search queries with real Poliglotta tags
    expect(html).toContain('tag:Poliglotta::English::A1::Vocabulary is:due')
    expect(html).toContain('tag:Poliglotta::English::A1::* rated:7:1')
    expect(html).toContain('is:review -is:suspended')

    // Contributor/roadmap links preserved & no innerHTML
    expect(html).toContain('../roadmap/index.html')
    expect(html).toContain('https://github.com/vesta-learning/poliglotta')
    expect(html).not.toContain('innerHTML')
  })

  it('documents assessment rotation, final-only items, denominators, and local JSON backup', () => {
    const doc = read('docs/ASSESSMENT_GUIDE.md')
    expect(doc.length).toBeGreaterThan(1000)
    expect(doc.toLowerCase()).toContain('rotation')
    expect(doc.toLowerCase()).toContain('final-only')
    expect(doc.toLowerCase()).toContain('denominator')
    expect(doc.toLowerCase()).toContain('backup')
    expect(doc).toContain('max(100, lessons × 2)')
    expect(doc).toContain('scripts/studio/assessment.js')
    expect(doc).toContain('scripts/studio/rotation.js')
    expect(doc).toContain('scripts/studio/session.js')
  })

  it('keeps attribution templates in sources/common/ATTRIBUTIONS.md', () => {
    const doc = read('sources/common/ATTRIBUTIONS.md')
    expect(doc).toContain('## External Media & Attribution Examples')
    expect(doc).toContain('Link-Only External Resource')
    expect(doc).toContain('Reusable CC-Compatible Resource')
    expect(doc).toContain('CC-BY-4.0')
  })
})
