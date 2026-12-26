// Shared pure assessment validation rules consumed by both Node bank validation
// (assessment-banks.mjs) and the browser Studio runtime (assessment.js).

export const SUPPORTED_ASSESSMENT_TYPES = Object.freeze([
  'mcq',
  'gap',
  'multi-gap',
  'error-id',
  'order',
])

const VALID_MULTI_GAP_MODES = new Set(['bank', 'select', 'type'])

/**
 * Returns true only when an assessment item can be interactively answered
 * and deterministically graded inside the browser without audio/speaking/AI.
 * @param {any} item
 */
export function isRenderableAssessmentItem(item) {
  if (!item || typeof item !== 'object') return false
  if (item.requiresAudio || item.requiresSpeaking || item.freeResponse) return false
  if (typeof item.prompt !== 'string' || !item.prompt.trim()) return false

  switch (item.type) {
    case 'mcq': {
      if (!Array.isArray(item.options) || item.options.length < 2) return false
      const normalized = item.options.map((o) => (typeof o === 'string' ? o.trim() : ''))
      if (normalized.some((o) => !o)) return false
      if (new Set(normalized.map((o) => o.toLowerCase())).size !== normalized.length) return false
      return (
        Number.isInteger(item.answer) &&
        item.answer >= 0 &&
        item.answer < item.options.length
      )
    }
    case 'gap': {
      if (item.task === 'order') {
        return (
          item.prompt.includes(' / ') &&
          Array.isArray(item.accept) &&
          item.accept.length > 0 &&
          item.accept.every((a) => typeof a === 'string' && a.trim().length > 0)
        )
      }
      return (
        Array.isArray(item.accept) &&
        item.accept.length > 0 &&
        item.accept.every((a) => typeof a === 'string' && a.trim().length > 0) &&
        (item.prompt.includes('___') || item.prompt.includes('→'))
      )
    }
    case 'order': {
      return (
        item.prompt.includes(' / ') &&
        Array.isArray(item.accept) &&
        item.accept.length > 0 &&
        item.accept.every((a) => typeof a === 'string' && a.trim().length > 0)
      )
    }
    case 'multi-gap': {
      const blankCount = item.prompt.split('___').length - 1
      if (blankCount < 2) return false
      if (!Array.isArray(item.blanks) || item.blanks.length !== blankCount) return false
      const mode = item.mode || (item.blanks.every((b) => Array.isArray(b.options)) ? 'select' : 'type')
      if (!VALID_MULTI_GAP_MODES.has(mode)) return false
      for (const b of item.blanks) {
        if (!b || !Array.isArray(b.accept) || b.accept.length === 0) return false
        if (!b.accept.every((a) => typeof a === 'string' && a.trim().length > 0)) return false
        if (mode === 'select') {
          if (!Array.isArray(b.options) || b.options.length < 2) return false
          const opts = b.options.map((o) => (typeof o === 'string' ? o.trim() : ''))
          if (opts.some((o) => !o)) return false
          if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return false
          if (!b.accept.some((a) => opts.some((o) => o.toLowerCase() === a.trim().toLowerCase()))) {
            return false
          }
        }
      }
      if (mode === 'bank') {
        if (!Array.isArray(item.bank) || item.bank.length < blankCount) return false
        const pool = item.bank.map((c) => (typeof c === 'string' ? c.trim().toLowerCase() : ''))
        if (pool.some((c) => !c)) return false
        const used = new Set()
        for (const b of item.blanks) {
          const idx = pool.findIndex(
            (chip, i) => !used.has(i) && b.accept.some((a) => a.trim().toLowerCase() === chip),
          )
          if (idx < 0) return false
          used.add(idx)
        }
      }
      return true
    }
    case 'error-id': {
      const words = item.prompt.trim().split(/\s+/)
      if (!Number.isInteger(item.wrong_token) || item.wrong_token < 0 || item.wrong_token >= words.length) {
        return false
      }
      if (!Array.isArray(item.accept) || item.accept.length === 0) return false
      if (!item.accept.every((a) => typeof a === 'string' && a.trim().length > 0)) return false
      const target = words[item.wrong_token].replace(/[.,;:!?]+$/, '')
      return !item.accept.some((a) => a.trim().toLowerCase() === target.toLowerCase())
    }
    default:
      return false
  }
}
