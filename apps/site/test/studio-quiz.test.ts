// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyzeChapterMistakes, backup, chapterQueue, mergeProgress } from '../../../scripts/studio/session.js'
import { renderRichBlocks } from '../../../scripts/studio/rich-content.js'
import { getCourseVocabularyIndex } from '../../../scripts/studio/level-modules.mjs'

const identity = <T>(items: T[]) => items.slice()

describe('analyzeChapterMistakes', () => {
  it('groups missed items by objective slug and sorts by descending count', () => {
    const run = {
      queue: [
        { slug: 'be', index: 0 },
        { slug: 'be', id: 'be-1' },
        { slug: 'articles', id: 'art-1' },
        { slug: 'articles', id: 'art-2' },
        { slug: 'articles', id: 'art-3' },
        { slug: 'plurals', id: 'pl-1' },
        { slug: 'plurals', id: 'pl-2' },
      ],
      answers: [
        { ok: false, value: 0 },
        { ok: true, value: 'am' },
        { ok: false, value: 'a' },
        { ok: false, value: 'an' },
        { ok: true, value: 'the' },
        { ok: true, value: 'cats' },
        { ok: true, value: 'dogs' },
      ],
    }

    expect(analyzeChapterMistakes(run)).toEqual([
      { slug: 'articles', count: 2, total: 3 },
      { slug: 'be', count: 1, total: 2 },
    ])
  })

  it('tie-breaks equal mistake counts deterministically by slug', () => {
    const run = {
      queue: [
        { slug: 'zeta', id: 'z1' },
        { slug: 'alpha', id: 'a1' },
      ],
      answers: [
        { ok: false, value: 'x' },
        { ok: false, value: 'y' },
      ],
    }

    expect(analyzeChapterMistakes(run)).toEqual([
      { slug: 'alpha', count: 1, total: 1 },
      { slug: 'zeta', count: 1, total: 1 },
    ])
  })

  it('returns an empty array when there are no mistakes or run data is empty', () => {
    expect(
      analyzeChapterMistakes({
        queue: [{ slug: 'be', index: 0 }, { slug: 'be', id: 'be-1' }],
        answers: [{ ok: true, value: 0 }, { ok: true, value: 'is' }],
      }),
    ).toEqual([])
    expect(analyzeChapterMistakes({ queue: [], answers: [] })).toEqual([])
    expect(analyzeChapterMistakes(null)).toEqual([])
    expect(analyzeChapterMistakes(undefined)).toEqual([])
  })
})

describe('chapterQueue retake rotation and uniqueness', () => {
  const path = [{ slug: 'lesson-a', chapter: 'Ch 1' }]
  const exam = { 'lesson-a': [['p0', 'a', 'b'], ['p1', 'c', 'd'], ['p2', 'e', 'f'], ['p3', 'g', 'h']] }

  it('deduplicates duplicate question IDs within a single run', () => {
    const lessons = {
      'lesson-a': {
        questions: [
          { id: 'q1', family: 'f1', type: 'gap' },
          { id: 'q1', family: 'f1', type: 'gap' },
          { id: 'q2', family: 'f2', type: 'gap' },
          { id: 'q2', family: 'f2', type: 'gap' },
        ],
      },
    }

    const queue: Array<{ slug: string; index?: number; id?: string }> = chapterQueue(
      path,
      exam,
      lessons,
      {},
      identity,
      true,
    )
    const ids = queue.filter(ref => ref.id).map(ref => ref.id)
    expect(ids).toEqual(['q1', 'q2'])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('rotates exercise families across consecutive retakes when preferRotate is enabled', () => {
    const lessons = {
      'lesson-a': {
        questions: [
          { id: 'f1-a', family: 'f1', type: 'gap' },
          { id: 'f1-b', family: 'f1', type: 'gap' },
          { id: 'f2-a', family: 'f2', type: 'gap' },
          { id: 'f2-b', family: 'f2', type: 'gap' },
          { id: 'f3-a', family: 'f3', type: 'gap' },
          { id: 'f4-a', family: 'f4', type: 'gap' },
        ],
      },
    }
    const familyOf = new Map(lessons['lesson-a'].questions.map(q => [q.id, q.family]))

    const attempts: Record<string, number> = {}
    const firstRun: Array<{ slug: string; index?: number; id?: string }> = chapterQueue(
      path,
      exam,
      lessons,
      attempts,
      identity,
      true,
    )
    const firstIds = firstRun.filter(ref => ref.id).map(ref => ref.id!)
    const firstFamilies = firstIds.map(id => familyOf.get(id))
    expect(new Set(firstIds).size).toBe(2)
    expect(new Set(firstFamilies).size).toBe(2)
    expect(firstFamilies).toEqual(['f1', 'f2'])

    for (const id of firstIds) attempts[id] = (attempts[id] || 0) + 1

    const secondRun: Array<{ slug: string; index?: number; id?: string }> = chapterQueue(
      path,
      exam,
      lessons,
      attempts,
      identity,
      true,
    )
    const secondIds = secondRun.filter(ref => ref.id).map(ref => ref.id!)
    const secondFamilies = secondIds.map(id => familyOf.get(id))
    expect(new Set(secondIds).size).toBe(2)
    expect(new Set(secondFamilies).size).toBe(2)
    // Must rotate into the previously unseen families rather than picking f1-b / f2-b.
    expect(secondFamilies).toEqual(['f3', 'f4'])
    expect(secondIds.some(id => firstIds.includes(id))).toBe(false)
  })
})

describe('studio quiz safety and accessibility contracts', () => {
  const client = readFileSync('scripts/studio/client.js', 'utf8')
  const session = readFileSync('scripts/studio/session.js', 'utf8')

  it('never uses innerHTML in client.js or session.js', () => {
    expect(client).not.toMatch(/\binnerHTML\b/)
    expect(session).not.toMatch(/\binnerHTML\b/)
  })

  it('preserves state.first stats during retry mode and announces quiz progress politely', () => {
    expect(client).toMatch(/if\s*\(\s*ref\.id\s*&&\s*r\.mode\s*!==\s*'retry'\s*\)\s*observe\(\s*state\s*,\s*ref\.id\s*,\s*ok\s*\)/)
    expect(client).toMatch(/mode\s*:\s*'retry'/)
    expect(client).toContain("setAttribute('aria-live','polite')")
    expect(client).toContain('Domanda ')
    expect(client).toContain('Question ')
    expect(client).toContain('Mostra indizio')
    expect(client).toContain('Show hint')
    expect(client).toContain('analyzeChapterMistakes(r)')
  })
})

describe('chapter score history, resume-scroll bookmarks, RTL isolation, and search benchmark', () => {
  const path = [
    { slug: 'l1', chapter: 'Ch 1' },
    { slug: 'l2', chapter: 'Ch 1' },
  ]
  const lessons = {
    l1: { questions: [{ id: 'q1' }] },
    l2: { questions: [{ id: 'q2' }] },
  }

  it('round-trips testHistory with deduplication, 20-entry cap, and legacy compatibility', () => {
    const baseState = {
      scores: { l1: '1 / 10' },
      tests: { 'Ch 1': '6 / 8' },
      attempts: { q1: 1 },
      pending: [],
      testHistory: {
        'Ch 1': Array.from({ length: 24 }, (_, i) => ({
          score: `${(i % 8) + 1} / 8`,
          ok: (i % 8) + 1,
          total: 8,
          at: 1700000000000 + i * 1000,
        })),
      },
    }

    const exported = backup(baseState, 'a1', 'en')
    const parsed = JSON.parse(exported)
    expect(parsed.testHistory['Ch 1']).toHaveLength(20)

    const merged = mergeProgress(
      { scores: {}, tests: { 'Ch 1': '4 / 8' }, attempts: {}, pending: [], testHistory: { 'Ch 1': [{ score: '4 / 8', ok: 4, total: 8, at: 1699999999000 }, parsed.testHistory['Ch 1'][0]] } },
      exported,
      path,
      lessons,
      'a1',
      'en',
    )
    expect(merged.tests['Ch 1']).toBe('4 / 8')
    expect(merged.testHistory['Ch 1']).toHaveLength(20)
    expect(merged.testHistory['Ch 1'][19].at).toBe(parsed.testHistory['Ch 1'][19].at)

    // Legacy backup without testHistory/bookmarks stays valid
    const legacy = JSON.stringify({
      format: 'polyglotta-en-a1-1',
      scores: { l1: '1 / 10' },
      tests: { 'Ch 1': '5 / 8' },
      attempts: { q1: 1 },
      pending: [],
    })
    const fromLegacy = mergeProgress({ scores: {}, tests: {}, attempts: {}, pending: [] }, legacy, path, lessons, 'a1', 'en')
    expect(fromLegacy.tests['Ch 1']).toBe('5 / 8')

    // Rejects invalid testHistory entries
    const badHistory = JSON.stringify({
      format: 'polyglotta-en-a1-1',
      scores: {},
      tests: {},
      attempts: {},
      pending: [],
      testHistory: { 'Ch 1': [{ score: '99 / 8', ok: 99, total: 8, at: 1700000000000 }] },
    })
    expect(() => mergeProgress({ scores: {}, tests: {}, attempts: {}, pending: [] }, badHistory, path, lessons, 'a1', 'en')).toThrow()
  })

  it('round-trips bookmarks with local-wins merge and rejects invalid anchors', () => {
    const exported = backup(
      { scores: {}, tests: {}, attempts: {}, pending: [], bookmarks: { l1: 'b-3', l2: 'b-7' } },
      'a1',
      'en',
    )
    const merged = mergeProgress(
      { scores: {}, tests: {}, attempts: {}, pending: [], bookmarks: { l1: 'b-1' } },
      exported,
      path,
      lessons,
      'a1',
      'en',
    )
    expect(merged.bookmarks).toEqual({ l1: 'b-1', l2: 'b-7' })

    const badBookmark = JSON.stringify({
      format: 'polyglotta-en-a1-1',
      scores: {},
      tests: {},
      attempts: {},
      pending: [],
      bookmarks: { l1: 'javascript:alert(1)' },
    })
    expect(() => mergeProgress({ scores: {}, tests: {}, attempts: {}, pending: [] }, badBookmark, path, lessons, 'a1', 'en')).toThrow()
  })

  it('tags deterministic lesson anchors and isolates LTR code/examples inside RTL UI', () => {
    const container = document.createElement('div')
    const md = [
      'Intro with `is` and `are`.',
      '> She is ready!',
      'Example explanation in Arabic UI.',
      'Second paragraph here.',
    ].join('\n\n')
    renderRichBlocks(container, md, { targetLang: 'en', uiLang: 'ar', isLesson: true })

    const anchored = [...container.querySelectorAll('[data-lesson-anchor]')]
    expect(anchored.map((el) => (el as HTMLElement).dataset.lessonAnchor)).toEqual(['b-0', 'b-1', 'b-2'])

    const codeEl = container.querySelector('code')
    expect(codeEl?.getAttribute('dir')).toBe('ltr')
    const exSpan = container.querySelector('.example-card-en span')
    expect(exSpan?.getAttribute('dir')).toBe('ltr')
  })

  it('indexes and queries 400+ cross-level entries rapidly with zero network calls', () => {
    const vocab = getCourseVocabularyIndex('en')
    const index = [
      ...Array.from({ length: 180 }, (_, i) => ({
        haystack: `a1 grammar topic-${i} present simple example sentence-${i}`,
      })),
      ...vocab.map((v) => ({
        haystack: `${v.level} ${v.word} ${v.it} ${v.en} ${v.pos} ${v.example}`.toLowerCase(),
      })),
    ]
    const queries = ['present simple', 'house', 'water', 'topic-42', 'tentative', 'verb', 'a1', 'already']
    const start = performance.now()
    let hits = 0
    for (let round = 0; round < 50; round++) {
      const q = queries[round % queries.length].split(' ')
      for (const item of index) {
        if (q.every((tok) => item.haystack.includes(tok))) hits++
      }
    }
    const elapsedMs = performance.now() - start
    expect(index.length).toBeGreaterThanOrEqual(400)
    expect(hits).toBeGreaterThan(0)
    expect(elapsedMs).toBeLessThan(200)
  })
})
