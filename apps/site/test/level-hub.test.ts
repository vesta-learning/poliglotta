// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  buildVocabQueue,
  isVocabDue,
  isVocabKnown,
  nextVocabSchedule,
  renderLevelHub,
  renderVocabularyView,
  renderListeningView,
} from '../../../scripts/studio/level-hub.js'
import { getCourseVocabularyIndex, EN_LISTENING, getLevelModules } from '../../../scripts/studio/level-modules.mjs'
import { UI_STRINGS } from '../../../scripts/studio/ui-strings.js'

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
      A1: [5, 5],
      A2: [5, 5],
      B1: [5, 5],
      B2: [5, 5],
      C1: [5, 5],
      C2: [5, 5],
    }
    const allowedHosts = new Set([
      'learnenglish.britishcouncil.org',
      'www.bbc.co.uk',
      'learningenglish.voanews.com',
      'www.npr.org',
      'ed.ted.com',
      'www.ted.com',
      'www.imdb.com',
      'www.elllo.org',
    ])
    const seenIds = new Set<string>()

    for (const [lvl, [minCount, maxCount]] of Object.entries(expectedCounts)) {
      const mod = getLevelModules('en', lvl)
      const list = EN_LISTENING[lvl as keyof typeof EN_LISTENING]
      expect(list, `EN_LISTENING.${lvl}`).toBeDefined()
      expect(mod.listening).toEqual(list)
      expect(list.length, lvl).toBeGreaterThanOrEqual(minCount)
      expect(list.length, lvl).toBeLessThanOrEqual(maxCount)

      expect(list.filter(item => item.category === 'film')).toHaveLength(1)
      for (const item of list) {
        expect(['audio', 'video', 'film']).toContain(item.category)
        expect(seenIds.has(item.id), `duplicate listening id: ${item.id}`).toBe(false)
        seenIds.add(item.id)

        expect(item.url).toMatch(/^https:\/\//)
        const parsed = new URL(item.url)
        expect(allowedHosts.has(parsed.hostname), `disallowed host: ${parsed.hostname}`).toBe(true)

        for (const field of ['id', 'title', 'provider', 'type', 'it', 'en', 'license'] as const) {
          expect(typeof item[field], `${item.id}.${field}`).toBe('string')
          expect(item[field].trim().length, `${item.id}.${field}`).toBeGreaterThan(0)
        }
        if (item.category === 'film') {
          expect(parsed.hostname).toBe('www.imdb.com')
          expect(item.license).toBe('Copyrighted film; catalog link only')
        } else {
          expect(item.license).toBe('Link esterno gratuito (nessun contenuto copiato)')
        }
      }
    }
  })

  it('keeps scripts/studio/level-hub.js completely free of innerHTML', () => {
    const src = readFileSync('scripts/studio/level-hub.js', 'utf8')
    expect(src).not.toContain('innerHTML')
  })

  it('indexes cross-level English vocabulary across all 6 CEFR levels', () => {
    const index = getCourseVocabularyIndex('en')
    const levels = new Set(index.map((item) => item.level))
    expect([...levels].sort()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    expect(index.length).toBeGreaterThanOrEqual(220)
    expect(new Set(index.map((item) => item.id)).size).toBe(index.length)
  })

  it('defines listeningActiveDesc and openListening across all 15 UI locales and uses them on active Hub cards', () => {
    const expected = ['en', 'it', 'fr', 'es', 'de', 'pt', 'nl', 'pl', 'ru', 'tr', 'ar', 'hi', 'ja', 'ko', 'zh']
    for (const loc of expected) {
      const entry = (UI_STRINGS as Record<string, Record<string, unknown>>)[loc]
      expect(entry.listeningActiveDesc, `${loc}.listeningActiveDesc`).toBeTruthy()
      expect(entry.openListening, `${loc}.openListening`).toBeTruthy()
    }

    const root = document.createElement('div')
    const add = (parent: Element, tag: string, text = '', cls = '') => {
      const el = document.createElement(tag)
      if (text) el.textContent = text
      if (cls) el.className = cls
      parent.append(el)
      return el
    }
    const line = (tag: string, text = '', cls = '') => add(root, tag, text, cls)
    const button = (parent: Element, label: string, onClick: () => void, cls = '') => {
      const b = add(parent, 'button', label, cls) as HTMLButtonElement
      b.onclick = onClick
      return b
    }
    const svgIcon = (tag: string, attrs: Record<string, string>) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      return el
    }
    renderLevelHub({
      data: {
        path: [],
        curriculum: [],
        levelModules: getLevelModules('en', 'A1'),
      },
      state: { lang: 'en', scores: {}, tests: { final: '0 / 10' } },
      assessmentItems: () => [{ scope: 'final', mode: 'final', label: 'Final test' }],
      courseDisplayName: () => 'English',
      level: 'A1',
      vocabKey: 'polyglotta.vocab.en.a1.test',
      listeningKey: 'polyglotta.listening.en.a1.test',
      studyPath: [],
      add,
      line,
      button,
      go: vi.fn(),
      missingBanner: () => {},
      placementRow: () => null,
      btnIcon: (p: Element, _paths: unknown, label: string, onClick: () => void, cls = '') =>
        button(p, label, onClick, cls),
      svgIcon,
      u: (k: string) => String((UI_STRINGS.en as Record<string, unknown>)[k] || k),
      lesson: () => null,
    })
    expect(root.textContent).toContain(UI_STRINGS.en.listeningActiveDesc)
    expect(root.textContent).toContain(UI_STRINGS.en.openListening)
    expect(root.querySelectorAll('.hub-card')).toHaveLength(4)
    expect(root.textContent).toContain('1 / 1 · Tests attempted')
    expect((root.querySelector('progress') as HTMLProgressElement).value).toBe(1)
  })

  it('deep-links directly to a target vocabulary flashcard when focusVocabCardId is passed', () => {
    const clearFocus = vi.fn()
    const mod = getLevelModules('en', 'A1')
    const target = mod.vocabulary[5]
    const root = document.createElement('div')
    const add = (parent: Element, tag: string, text = '', cls = '') => {
      const el = document.createElement(tag)
      if (text) el.textContent = text
      if (cls) el.className = cls
      parent.append(el)
      return el
    }
    const line = (tag: string, text = '', cls = '') => add(root, tag, text, cls)
    const button = (parent: Element, label: string, onClick: () => void, cls = '') => {
      const b = add(parent, 'button', label, cls) as HTMLButtonElement
      b.onclick = onClick
      return b
    }
    const svgIcon = (tag: string, attrs: Record<string, string>) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      return el
    }
    renderVocabularyView({
      data: { levelModules: mod },
      state: { lang: 'en' },
      level: 'A1',
      targetLang: 'en',
      vocabKey: 'polyglotta.vocab.en.a1.deeplink',
      focusVocabCardId: target.id,
      clearFocusVocabCard: clearFocus,
      add,
      line,
      button,
      go: vi.fn(),
      render: vi.fn(),
      createAudioButton: () => null,
      svgIcon,
    })
    expect(clearFocus).toHaveBeenCalledTimes(1)
    const card = root.querySelector('.vocab-flashcard') as HTMLElement | null
    expect(card).not.toBeNull()
    expect(card?.dataset.vocabId).toBe(target.id)
    expect(card?.classList.contains('is-focused')).toBe(true)
    expect(root.querySelector('.vocab-flash-word')?.textContent).toBe(target.word)
  })
})

it('renders categories and reversible listened/watched progress without license boilerplate', () => {
  const root = document.createElement('div')
  const add = (parent: Element, tag: string, text = '', cls = '') => {
    const el = document.createElement(tag)
    el.textContent = text
    el.className = cls
    parent.append(el)
    return el
  }
  const key = 'polyglotta.listening.en.a1.test.toggle'
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => storage.get(name) ?? null,
    setItem: (name: string, value: string) => storage.set(name, value),
  })
  const draw = () => {
    root.replaceChildren()
    renderListeningView({
      data: { levelModules: getLevelModules('en', 'A1') },
      state: { lang: 'en' },
      level: 'A1',
      listeningKey: key,
      add,
      line: (tag: string, text = '', cls = '') => add(root, tag, text, cls),
      button: (parent: Element, label: string, onClick: () => void, cls = '') => {
        const el = add(parent, 'button', label, cls) as HTMLButtonElement
        el.onclick = onClick
        return el
      },
      go: vi.fn(),
      render: draw,
    })
  }
  draw()
  const labels = () => Array.from(root.querySelectorAll('button')).map(button => button.textContent)
  const movieToggle = () => Array.from(root.querySelectorAll('article')).find(card => card.textContent?.includes('Finding Nemo'))?.querySelector('button') as HTMLButtonElement
  expect(labels()).toContain('Mark listened')
  for (const locale of Object.values(UI_STRINGS)) {
    for (const key of ['mediaAll', 'mediaAudio', 'mediaVideo', 'mediaFilm', 'mediaMarkListened', 'mediaMarkWatched', 'mediaOpen', 'moduleSources'] as const) {
      expect(locale[key]).toBeTruthy()
    }
  }
  expect(labels()).toContain('Mark watched')
  expect(movieToggle().getAttribute('aria-pressed')).toBe('false')
  const filmChip = Array.from(root.querySelectorAll('.listening-filters button')).find(button => button.textContent === 'Film') as HTMLButtonElement
  filmChip.click()
  expect(root.querySelectorAll('.listening-card')).toHaveLength(1)
  movieToggle().click()
  expect(root.querySelectorAll('.listening-card')).toHaveLength(1)
  expect(movieToggle().getAttribute('aria-pressed')).toBe('true')
  expect(movieToggle().textContent).toBe('✓ Watched')
  movieToggle().click()
  expect(movieToggle().getAttribute('aria-pressed')).toBe('false')
  expect(root.querySelector('.lesson-topbar')).toBeNull()
  expect(root.querySelector('.module-attribution')?.textContent).toBe('Sources & attributions ↗')
  expect(root.textContent).not.toContain('Link esterno gratuito')
  vi.unstubAllGlobals()
})
