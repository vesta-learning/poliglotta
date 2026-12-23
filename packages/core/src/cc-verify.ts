/**
 * Standardized contribution schema and Creative Commons (CC BY 4.0) provenance/safety verifier.
 * Zero DOM, Node, or Cloudflare dependencies — shared across apps/admin, Studio, and CLI tools.
 */

export const SUPPORTED_CONTRIB_LOCALES = [
  'ar', 'de', 'en', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh',
] as const

export const ACCEPTED_OUTPUT_LICENSES = ['CC-BY-4.0', 'CC0-1.0'] as const

export const COMPATIBLE_SOURCE_LICENSES = [
  'CC-BY-4.0',
  'CC-BY-3.0',
  'CC-BY-2.0',
  'CC0-1.0',
  'Public-Domain',
  'MIT',
  'ISC',
] as const

export const INCOMPATIBLE_SOURCE_LICENSES: Record<string, string> = {
  'CC-BY-NC': 'non-commercial (NC) restrictions conflict with CC BY 4.0 redistribution',
  'CC-BY-NC-4.0': 'non-commercial (NC) restrictions conflict with CC BY 4.0 redistribution',
  'CC-BY-NC-SA': 'non-commercial ShareAlike (NC-SA) conflicts with CC BY 4.0',
  'CC-BY-NC-ND': 'non-commercial NoDerivatives (NC-ND) forbids adaptation and CC BY 4.0',
  'CC-BY-ND': 'NoDerivatives (ND) forbids translation and adaptation',
  'CC-BY-ND-4.0': 'NoDerivatives (ND) forbids translation and adaptation',
  'CC-BY-SA': 'ShareAlike (SA) cannot be relicensed as CC BY 4.0 without upstream permission',
  'CC-BY-SA-4.0': 'ShareAlike (SA) cannot be relicensed as CC BY 4.0 without upstream permission',
  'ALL-RIGHTS-RESERVED': 'copyrighted All Rights Reserved material cannot be redistributed',
  'PROPRIETARY': 'proprietary material is incompatible with CC BY 4.0',
  'COPYRIGHTED': 'copyrighted third-party material is incompatible with CC BY 4.0',
}

export const CONTRIB_KINDS = ['translation', 'lesson', 'question', 'vocab'] as const
export const CONTRIB_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const

export type ContribKind = (typeof CONTRIB_KINDS)[number]
export type ContribLevel = (typeof CONTRIB_LEVELS)[number]
export type ContribLocale = (typeof SUPPORTED_CONTRIB_LOCALES)[number]

export interface ContribProvenance {
  original_work: boolean
  ai_assisted: boolean
  attribution_note: string
  tool_name?: string
  source_license?: string
  source_urls?: string[]
}

export interface NormalizedContribution {
  kind: ContribKind
  course: string
  level: ContribLevel
  target_id: string
  source_locale: ContribLocale
  target_locale: ContribLocale
  fields: Record<string, string>
  license: (typeof ACCEPTED_OUTPUT_LICENSES)[number]
  provenance: ContribProvenance
}

export type ContribVerificationResult =
  | { ok: true; warnings: string[]; normalized: NormalizedContribution }
  | { ok: false; errors: string[]; warnings: string[] }

const COURSE_RE = /^[a-z]{2,3}$/
const TARGET_ID_RE = /^[a-z0-9._-]{2,120}$/i
const XSS_RE = /<script\b|javascript:|on(?:error|load|click|focus|mouseover)\s*=/i
const COPYRIGHT_RE =
  /\ball rights reserved\b|©|cambridge university press|oxford university press|pearson education|mcgraw-hill|official ielts|official toefl/i

const LOCALE_SET = new Set<string>(SUPPORTED_CONTRIB_LOCALES)
const KIND_SET = new Set<string>(CONTRIB_KINDS)
const LEVEL_SET = new Set<string>(CONTRIB_LEVELS)
const OUT_LIC_SET = new Set<string>(ACCEPTED_OUTPUT_LICENSES)
const SRC_LIC_SET = new Set<string>(COMPATIBLE_SOURCE_LICENSES)

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}

function countBlanks(text: string): number {
  const matches = text.match(/_{3,}/g)
  return matches ? matches.length : 0
}

function extractStringFields(rawFields: unknown): Record<string, string> {
  if (!rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(rawFields as Record<string, unknown>)) {
    if (typeof v === 'string') {
      const trimmed = v.trim()
      if (trimmed) out[k] = trimmed
    }
  }
  return out
}

export function verifyContributionSubmission(raw: unknown): ContribVerificationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Submission must be a JSON object.'], warnings }
  }
  const obj = raw as Record<string, unknown>

  const kind = typeof obj.kind === 'string' ? obj.kind.trim().toLowerCase() : ''
  if (!KIND_SET.has(kind)) {
    errors.push(`kind must be one of: ${CONTRIB_KINDS.join(', ')}.`)
  }

  const course = typeof obj.course === 'string' ? obj.course.trim().toLowerCase() : ''
  if (!COURSE_RE.test(course)) {
    errors.push('course must be a 2-3 letter lowercase ISO code (e.g. "en", "de").')
  }

  const level = typeof obj.level === 'string' ? obj.level.trim().toUpperCase() : ''
  if (!LEVEL_SET.has(level)) {
    errors.push(`level must be one of: ${CONTRIB_LEVELS.join(', ')}.`)
  }

  const targetId = typeof obj.target_id === 'string' ? obj.target_id.trim() : ''
  if (!TARGET_ID_RE.test(targetId)) {
    errors.push('target_id must be 2..120 chars using [a-zA-Z0-9._-].')
  }

  const sourceLocale = typeof obj.source_locale === 'string' ? obj.source_locale.trim().toLowerCase() : ''
  const targetLocale = typeof obj.target_locale === 'string' ? obj.target_locale.trim().toLowerCase() : ''
  if (!LOCALE_SET.has(sourceLocale)) {
    errors.push(`source_locale must be one of: ${SUPPORTED_CONTRIB_LOCALES.join(', ')}.`)
  }
  if (!LOCALE_SET.has(targetLocale)) {
    errors.push(`target_locale must be one of: ${SUPPORTED_CONTRIB_LOCALES.join(', ')}.`)
  }
  if (kind === 'translation' && sourceLocale && targetLocale && sourceLocale === targetLocale) {
    errors.push('For translation contributions, source_locale and target_locale must differ.')
  }

  const license = typeof obj.license === 'string' ? obj.license.trim() : ''
  if (!OUT_LIC_SET.has(license)) {
    errors.push(`license must be one of: ${ACCEPTED_OUTPUT_LICENSES.join(', ')}.`)
  }

  // Provenance & Creative Commons compatibility check
  const provRaw = obj.provenance
  let provenance: ContribProvenance | null = null
  if (!provRaw || typeof provRaw !== 'object' || Array.isArray(provRaw)) {
    errors.push('provenance object is required (original_work, ai_assisted, attribution_note).')
  } else {
    const p = provRaw as Record<string, unknown>
    if (typeof p.original_work !== 'boolean') {
      errors.push('provenance.original_work must be a boolean.')
    }
    if (typeof p.ai_assisted !== 'boolean') {
      errors.push('provenance.ai_assisted must be a boolean.')
    }
    const note = typeof p.attribution_note === 'string' ? p.attribution_note.trim() : ''
    if (note.length < 5 || note.length > 400) {
      errors.push('provenance.attribution_note must be between 5 and 400 characters.')
    }
    let toolName: string | undefined
    if (p.tool_name !== undefined && p.tool_name !== null && p.tool_name !== '') {
      if (typeof p.tool_name !== 'string' || p.tool_name.trim().length > 80) {
        errors.push('provenance.tool_name must be a string up to 80 characters.')
      } else {
        toolName = p.tool_name.trim()
      }
    }
    let sourceUrls: string[] | undefined
    if (p.source_urls !== undefined && p.source_urls !== null) {
      if (!Array.isArray(p.source_urls) || p.source_urls.length > 10) {
        errors.push('provenance.source_urls must be an array of up to 10 https:// URLs.')
      } else {
        const cleanedUrls: string[] = []
        for (const u of p.source_urls) {
          if (typeof u !== 'string' || !isSafeHttpsUrl(u.trim())) {
            errors.push('Every entry in provenance.source_urls must be a valid https:// URL.')
            break
          }
          cleanedUrls.push(u.trim())
        }
        sourceUrls = cleanedUrls
      }
    }
    let sourceLicense: string | undefined
    if (p.original_work === false) {
      const rawSrcLic = typeof p.source_license === 'string' ? p.source_license.trim() : ''
      if (!rawSrcLic) {
        errors.push(
          `When provenance.original_work is false, provenance.source_license is required (${COMPATIBLE_SOURCE_LICENSES.join(', ')}).`,
        )
      } else if (!SRC_LIC_SET.has(rawSrcLic)) {
        const reason = INCOMPATIBLE_SOURCE_LICENSES[rawSrcLic.toUpperCase()]
        errors.push(
          reason
            ? `Incompatible source_license "${rawSrcLic}": ${reason}.`
            : `Unsupported source_license "${rawSrcLic}". Allowed: ${COMPATIBLE_SOURCE_LICENSES.join(', ')}.`,
        )
      } else {
        sourceLicense = rawSrcLic
      }
      if (!sourceUrls || sourceUrls.length === 0) {
        warnings.push('No provenance.source_urls supplied for adapted work; human reviewers will verify attribution.')
      }
    } else if (typeof p.source_license === 'string' && p.source_license.trim()) {
      const rawSrcLic = p.source_license.trim()
      if (!SRC_LIC_SET.has(rawSrcLic)) {
        errors.push(`Unsupported source_license "${rawSrcLic}". Allowed: ${COMPATIBLE_SOURCE_LICENSES.join(', ')}.`)
      } else {
        sourceLicense = rawSrcLic
      }
    }

    if (p.ai_assisted === true && !toolName) {
      warnings.push('AI-assisted submission without tool_name; consider specifying the model or tool used.')
    }

    provenance = {
      original_work: Boolean(p.original_work),
      ai_assisted: Boolean(p.ai_assisted),
      attribution_note: note,
      ...(toolName !== undefined ? { tool_name: toolName } : {}),
      ...(sourceLicense !== undefined ? { source_license: sourceLicense } : {}),
      ...(sourceUrls !== undefined ? { source_urls: sourceUrls } : {}),
    }
  }

  // Fields validation + safety & copyright scan
  const fields = extractStringFields(obj.fields ?? obj.payload)
  for (const [k, v] of Object.entries(fields)) {
    if (v.length > 15_000) {
      errors.push(`fields.${k} exceeds 15000 characters.`)
    }
    if (XSS_RE.test(v)) {
      errors.push(`fields.${k} contains disallowed HTML/script markup.`)
    }
    if (COPYRIGHT_RE.test(v)) {
      errors.push(`fields.${k} contains restricted copyright or textbook publisher markers incompatible with CC BY 4.0.`)
    }
  }
  if (provenance && (XSS_RE.test(provenance.attribution_note) || COPYRIGHT_RE.test(provenance.attribution_note))) {
    errors.push('provenance.attribution_note contains disallowed markup or restricted copyright markers.')
  }

  if (kind === 'translation') {
    const hasText = Boolean(fields.text || fields.body || fields.explanation || fields.title)
    if (!hasText) {
      errors.push('translation requires at least one non-empty field among: text, body, explanation, title.')
    }
    if (obj.expected_blanks !== undefined && obj.expected_blanks !== null) {
      const expected = Number(obj.expected_blanks)
      if (!Number.isInteger(expected) || expected < 0 || expected > 20) {
        errors.push('expected_blanks must be an integer between 0 and 20.')
      } else if (fields.prompt !== undefined && countBlanks(fields.prompt) !== expected) {
        errors.push(`fields.prompt must preserve exactly ${expected} blank placeholder(s) (___).`)
      }
    }
  } else if (kind === 'lesson') {
    if (!fields.title || fields.title.length < 3 || fields.title.length > 160) {
      errors.push('lesson requires fields.title (3..160 chars).')
    }
    if (!fields.body || fields.body.length < 30 || fields.body.length > 15_000) {
      errors.push('lesson requires fields.body (30..15000 chars).')
    }
  } else if (kind === 'question') {
    if (!fields.prompt || fields.prompt.length < 5 || fields.prompt.length > 1000) {
      errors.push('question requires fields.prompt (5..1000 chars).')
    }
    if (!fields.answer || fields.answer.length < 1 || fields.answer.length > 300) {
      errors.push('question requires fields.answer (1..300 chars).')
    }
    if (!fields.explanation || fields.explanation.length < 5 || fields.explanation.length > 4000) {
      errors.push('question requires fields.explanation (5..4000 chars).')
    }
  } else if (kind === 'vocab') {
    if (!fields.word || fields.word.length < 1 || fields.word.length > 120) {
      errors.push('vocab requires fields.word (1..120 chars).')
    }
    if (!fields.translation || fields.translation.length < 1 || fields.translation.length > 200) {
      errors.push('vocab requires fields.translation (1..200 chars).')
    }
  }

  if (errors.length > 0 || !provenance) {
    return { ok: false, errors, warnings }
  }

  return {
    ok: true,
    warnings,
    normalized: {
      kind: kind as ContribKind,
      course,
      level: level as ContribLevel,
      target_id: targetId,
      source_locale: sourceLocale as ContribLocale,
      target_locale: targetLocale as ContribLocale,
      fields,
      license: license as (typeof ACCEPTED_OUTPUT_LICENSES)[number],
      provenance,
    },
  }
}

export const CONTRIB_SCHEMA_SPEC = {
  version: 1,
  max_batch_size: 25,
  kinds: CONTRIB_KINDS,
  levels: CONTRIB_LEVELS,
  locales: SUPPORTED_CONTRIB_LOCALES,
  accepted_output_licenses: ACCEPTED_OUTPUT_LICENSES,
  compatible_source_licenses: COMPATIBLE_SOURCE_LICENSES,
  required_fields_by_kind: {
    translation: 'at least one of: text | body | explanation | title (optional expected_blanks check on prompt)',
    lesson: 'title (3..160), body (30..15000)',
    question: 'prompt (5..1000), answer (1..300), explanation (5..4000)',
    vocab: 'word (1..120), translation (1..200)',
  },
  example_submission: {
    kind: 'translation',
    course: 'en',
    level: 'A1',
    target_id: 'subject-pronouns',
    source_locale: 'en',
    target_locale: 'es',
    license: 'CC-BY-4.0',
    provenance: {
      original_work: true,
      ai_assisted: true,
      tool_name: 'codex',
      attribution_note: 'Original translation drafted with AI assistance and reviewed by account owner.',
    },
    fields: {
      text: 'Los pronombres sujeto sustituyen a la persona o cosa que realiza la acción.',
    },
  },
}
