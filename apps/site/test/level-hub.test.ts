import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buildVocabQueue,
  isVocabDue,
  isVocabKnown,
  nextVocabSchedule,
} from '../../../scripts/studio/level-hub.js'
import { EN_LISTENING, getLevelModules } from '../../../scripts/studio/level-modules.mjs'

const DAY_MS = 24 * 60 * 60 * 1000
const TEN_MIN_MS = 10 * 60 * 1000
const BASE_NOW = Date.UTC(2026, 0, 15, 12, 0, 0)

describe('level-hub SRS scheduling helpers', () => {
  it('handles backward compatibility with legacy boolean true/false entries', () => {
    expect(isVocabKnown(true)).toBe(true)
    expect(isVocabKnown(false)).toBe(false)
    expect(isVocabKnown(undefined)).toBe(false)
    expect(isVocabKnown({ known: true, dueAt: BASE_NOW + DAY_MS, intervalDays: 3 })).toBe(true)
    expect(isVocabKnown({ known: false, dueAt: BASE_NOW + DAY_MS, intervalDays: 1 })).toBe(false)

    expect(isVocabDue(true, BASE_NOW)).toBe(false)
    expect(isVocabDue(false, BASE_NOW)).toBe(false)
    expect(isVocabDue(undefined, BASE_NOW)).toBe(false)
    expect(isVocabDue({ known: true, dueAt: BASE_NOW, intervalDays: 3 }, BASE_NOW)).toBe(true)
    expect(isVocabDue({ known: false, dueAt: BASE_NOW - 1, intervalDays: 0 }, BASE_NOW)).toBe(true)
    expect(isVocabDue({ known: true, dueAt: BASE_NOW + 1, intervalDays: 3 }, BASE_NOW)).toBe(false)
  })

  it('computes expected intervals, day boundaries, and reset on again/review', () => {
    const again = nextVocabSchedule({ known: true, dueAt: BASE_NOW, intervalDays: 14 }, 'again', BASE_NOW)
    expect(again).toEqual({
      known: false,
      dueAt: BASE_NOW + TEN_MIN_MS,
      intervalDays: 0,
    })

    const review = nextVocabSchedule({ known: true, dueAt: BASE_NOW, intervalDays: 7 }, 'review', BASE_NOW)
    expect(review).toEqual({
      known: false,
      dueAt: BASE_NOW + DAY_MS,
      intervalDays: 1,
    })

    const step1 = nextVocabSchedule(undefined, 'known', BASE_NOW)
    expect(step1).toEqual({ known: true, dueAt: BASE_NOW + 3 * DAY_MS, intervalDays: 3 })

    const fromBoolFalse = nextVocabSchedule(false, 'known', BASE_NOW)
    expect(fromBoolFalse.intervalDays).toBe(3)

    const fromBoolTrue = nextVocabSchedule(true, 'known', BASE_NOW)
    expect(fromBoolTrue.intervalDays).toBe(3)

    const fromOneDay = nextVocabSchedule({ known: false, dueAt: BASE_NOW, intervalDays: 1 }, 'known', BASE_NOW)
    expect(fromOneDay.intervalDays).toBe(3)

    const step2 = nextVocabSchedule(step1, 'known', BASE_NOW)
    expect(step2).toEqual({ known: true, dueAt: BASE_NOW + 7 * DAY_MS, intervalDays: 7 })

    const step3 = nextVocabSchedule(step2, 'known', BASE_NOW)
    expect(step3).toEqual({ known: true, dueAt: BASE_NOW + 14 * DAY_MS, intervalDays: 14 })

    const step4 = nextVocabSchedule(step3, 'known', BASE_NOW)
    expect(step4).toEqual({ known: true, dueAt: BASE_NOW + 30 * DAY_MS, intervalDays: 30 })

    const step5 = nextVocabSchedule(step4, 'known', BASE_NOW)
    expect(step5).toEqual({ known: true, dueAt: BASE_NOW + 60 * DAY_MS, intervalDays: 60 })
  })

  it('orders queue: due (earliest dueAt) -> unseen -> future (when includeAll is true)', () => {
    const items = [
      { id: 'future-obj' },
      { id: 'unseen-1' },
      { id: 'due-late' },
      { id: 'legacy-true' },
      { id: 'due-early' },
      { id: 'unseen-2' },
      { id: 'review-future' },
    ]
    const map = {
      'future-obj': { known: true, dueAt: BASE_NOW + 3 * DAY_MS, intervalDays: 3 },
      'due-late': { known: true, dueAt: BASE_NOW - 1000, intervalDays: 3 },
      'legacy-true': true,
      'due-early': { known: false, dueAt: BASE_NOW - 60_000, intervalDays: 0 },
      'review-future': { known: false, dueAt: BASE_NOW + DAY_MS, intervalDays: 1 },
    }

    expect(buildVocabQueue(items, map, false, false, BASE_NOW)).toEqual([
      'due-early',
      'due-late',
      'unseen-1',
      'unseen-2',
    ])

    expect(buildVocabQueue(items, map, true, false, BASE_NOW)).toEqual([
      'due-early',
      'due-late',
      'unseen-1',
      'unseen-2',
      'review-future',
      'future-obj',
      'legacy-true',
    ])
  })
})

describe('level-modules English A1 vocab and listening links', () => {
  it('expands EN A1 vocabulary by at least 30 unique well-formed entries', () => {
    const { vocabulary } = getLevelModules('en', 'A1')
    expect(vocabulary.length).toBeGreaterThanOrEqual(110)

    const ids = new Set<string>()
    for (const entry of vocabulary) {
      expect(entry.id).toMatch(/^en-a1-/)
      expect(ids.has(entry.id), `duplicate id: ${entry.id}`).toBe(false)
      ids.add(entry.id)

      for (const field of ['word', 'pos', 'it', 'en', 'example'] as const) {
        expect(typeof entry[field], `${entry.id}.${field}`).toBe('string')
        expect(entry[field].trim().length, `${entry.id}.${field}`).toBeGreaterThan(0)
      }
    }
  })

  it('populates link-only EN_LISTENING entries across A1–C2 with valid https URLs', () => {
    const expectedCounts: Record<string, [number, number]> = {
      A1: [3, 3],
      A2: [3, 3],
      B1: [2, 3],
      B2: [2, 3],
      C1: [2, 3],
      C2: [2, 3],
    }
    const allowedHosts = new Set([
      'learnenglish.britishcouncil.org',
      'www.bbc.co.uk',
      'learningenglish.voanews.com',
      'www.npr.org',
      'ed.ted.com',
    ])
    const seenIds = new Set<string>()

    for (const [lvl, [minCount, maxCount]] of Object.entries(expectedCounts)) {
      const mod = getLevelModules('en', lvl)
      const list = EN_LISTENING[lvl as keyof typeof EN_LISTENING]
      expect(list, `EN_LISTENING.${lvl}`).toBeDefined()
      expect(mod.listening).toEqual(list)
      expect(list.length, lvl).toBeGreaterThanOrEqual(minCount)
      expect(list.length, lvl).toBeLessThanOrEqual(maxCount)

      for (const item of list) {
        expect(seenIds.has(item.id), `duplicate listening id: ${item.id}`).toBe(false)
        seenIds.add(item.id)

        expect(item.url).toMatch(/^https:\/\//)
        const parsed = new URL(item.url)
        expect(allowedHosts.has(parsed.hostname), `disallowed host: ${parsed.hostname}`).toBe(true)

        for (const field of ['id', 'title', 'provider', 'type', 'it', 'en', 'license'] as const) {
          expect(typeof item[field], `${item.id}.${field}`).toBe('string')
          expect(item[field].trim().length, `${item.id}.${field}`).toBeGreaterThan(0)
        }
        expect(item.license).toBe('Link esterno gratuito (nessun contenuto copiato)')
      }
    }
  })

  it('keeps scripts/studio/level-hub.js completely free of innerHTML', () => {
    const src = readFileSync('scripts/studio/level-hub.js', 'utf8')
    expect(src).not.toContain('innerHTML')
  })
})
