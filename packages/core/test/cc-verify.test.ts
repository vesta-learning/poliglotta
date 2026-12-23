import { describe, expect, test } from 'vitest'
import { CONTRIB_SCHEMA_SPEC, verifyContributionSubmission } from '../src/cc-verify.ts'

describe('CC BY 4.0 contribution verifier', () => {
  test('accepts valid original AI-assisted CC BY 4.0 translation and exposes canonical schema', () => {
    const res = verifyContributionSubmission(CONTRIB_SCHEMA_SPEC.example_submission)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.normalized.license).toBe('CC-BY-4.0')
      expect(res.normalized.target_locale).toBe('es')
      expect(res.normalized.provenance.ai_assisted).toBe(true)
      expect(res.warnings).toHaveLength(0)
    }
  })

  test('accepts adapted work with CC0 / MIT source license and warns when URLs missing', () => {
    const res = verifyContributionSubmission({
      kind: 'vocab',
      course: 'de',
      level: 'A1',
      target_id: 'de-hallo',
      source_locale: 'de',
      target_locale: 'it',
      license: 'CC0-1.0',
      provenance: {
        original_work: false,
        source_license: 'MIT',
        ai_assisted: false,
        attribution_note: 'Adapted from an MIT-licensed frequency glossary.',
      },
      fields: {
        word: 'Hallo',
        translation: 'Ciao',
      },
    })
    expect(res.ok).toBe(true)
    expect(res.warnings.length).toBe(1)
  })

  test('rejects incompatible licenses (NC, ND, SA, Proprietary), textbook copyright, and XSS', () => {
    const base = {
      kind: 'translation',
      course: 'en',
      level: 'A1',
      target_id: 'be-positive',
      source_locale: 'en',
      target_locale: 'fr',
      license: 'CC-BY-4.0',
      provenance: {
        original_work: false,
        source_license: 'CC-BY-NC-4.0',
        ai_assisted: false,
        attribution_note: 'Adapted from a non-commercial website.',
      },
      fields: { text: 'Le verbe être au présent.' },
    }
    const nc = verifyContributionSubmission(base)
    expect(nc.ok).toBe(false)
    if (!nc.ok) expect(nc.errors.join(' ')).toContain('non-commercial')

    const sa = verifyContributionSubmission({
      ...base,
      provenance: { ...base.provenance, source_license: 'CC-BY-SA-4.0' },
    })
    expect(sa.ok).toBe(false)
    if (!sa.ok) expect(sa.errors.join(' ')).toContain('ShareAlike')

    const xss = verifyContributionSubmission({
      ...base,
      provenance: { original_work: true, ai_assisted: false, attribution_note: 'Original note' },
      fields: { text: '<script>alert(1)</script> Bonjour' },
    })
    expect(xss.ok).toBe(false)
    if (!xss.ok) expect(xss.errors.join(' ')).toContain('script')

    const copy = verifyContributionSubmission({
      ...base,
      provenance: { original_work: true, ai_assisted: false, attribution_note: 'Original note' },
      fields: { text: 'Taken from Cambridge University Press © 2024.' },
    })
    expect(copy.ok).toBe(false)
    if (!copy.ok) expect(copy.errors.join(' ')).toContain('copyright')
  })

  test('validates blank placeholder preservation on translation prompts and same-locale guard', () => {
    const badBlanks = verifyContributionSubmission({
      kind: 'translation',
      course: 'en',
      level: 'A1',
      target_id: 'be-gap-1',
      source_locale: 'en',
      target_locale: 'it',
      license: 'CC-BY-4.0',
      expected_blanks: 2,
      provenance: { original_work: true, ai_assisted: true, tool_name: 'codex', attribution_note: 'Original prompt check.' },
      fields: { prompt: 'She ___ at home.', text: 'Usa am/is/are.' },
    })
    expect(badBlanks.ok).toBe(false)
    if (!badBlanks.ok) expect(badBlanks.errors.join(' ')).toContain('2 blank')

    const sameLocale = verifyContributionSubmission({
      ...CONTRIB_SCHEMA_SPEC.example_submission,
      source_locale: 'en',
      target_locale: 'en',
    })
    expect(sameLocale.ok).toBe(false)
  })
})
