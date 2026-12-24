import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyzeChapterMistakes, chapterQueue } from '../../../scripts/studio/session.js'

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
