import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mergeCloudProgressMap, mergeStudySnapshot } from '../../../scripts/studio/session.js'
import {
  ERROR_NOTEBOOK_KEY,
  buildWeakTopicsReport,
  clearErrorNotebook,
  recordErrorAttempt,
  resolveErrorTopic,
} from '../../../scripts/studio/error-notebook.js'

describe('cloud sync non-destructive conflict merge', () => {
  it('merges studio snapshots without downgrading scores or losing newer local entries', () => {
    const local = {
      lang: 'it',
      page: 'lesson',
      slug: 'articles',
      scores: { articles: '9 / 10', tenses: '4 / 10', tie: '6 / 10' },
      tests: { ch1: '8 / 8' },
      attempts: { q1: 3, q2: 1 },
      first: { q1: { at: 200, ok: false } },
      applications: { articles: { revision: 'aaaa', ok: true } },
      schedule: { articles: { step: 3, at: 500 }, tenses: { step: 1, at: 100 } },
      vocab: {
        apple: { known: true, dueAt: 500, intervalDays: 4 },
        book: { known: false, dueAt: 100, intervalDays: 1 },
        cat: { known: true, dueAt: 300, intervalDays: 2 },
      },
      bookmarks: { articles: 'b-2' },
      testHistory: { ch1: [{ score: '8 / 8', ok: 8, total: 8, at: 1000 }] },
      readiness: [{ mode: 'quick', form: 'fresh', score: '8 / 10', ok: 8, total: 10, pct: 80, status: 'ready', at: 900 }],
      pending: ['articles'],
    }
    const remote = {
      lang: 'en',
      page: 'hub',
      scores: { articles: '5 / 10', tenses: '8 / 10', tie: '6 / 10', modal: '7 / 10' },
      tests: { ch1: '4 / 8', ch2: '6 / 8' },
      attempts: { q1: 1, q2: 4, q3: 2 },
      first: { q1: { at: 100, ok: true }, q3: { at: 300, ok: false } },
      applications: { articles: { revision: 'bbbb', ok: false }, modal: { revision: 'cccc', ok: true } },
      schedule: { articles: { step: 1, at: 200 }, tenses: { step: 4, at: 800 } },
      vocab: {
        apple: { known: false, dueAt: 200, intervalDays: 1 },
        book: { known: true, dueAt: 400, intervalDays: 5 },
        cat: { known: false, dueAt: 300, intervalDays: 6 },
        dog: { known: true, dueAt: 150, intervalDays: 2 },
      },
      bookmarks: { articles: 'b-9', modal: 'b-1' },
      testHistory: {
        ch1: [
          { score: '8 / 8', ok: 8, total: 8, at: 1000 },
          { score: '6 / 8', ok: 6, total: 8, at: 500 },
        ],
      },
      readiness: [
        { mode: 'quick', form: 'fresh', score: '8 / 10', ok: 8, total: 10, pct: 80, status: 'ready', at: 900 },
        { mode: 'standard', form: 'set-a', score: '14 / 20', ok: 14, total: 20, pct: 70, status: 'borderline', at: 400 },
      ],
      pending: ['articles', 'modal'],
    }

    const localSnapshot = structuredClone(local)
    const remoteSnapshot = structuredClone(remote)
    const merged = mergeStudySnapshot(local, remote)

    expect(local).toEqual(localSnapshot)
    expect(remote).toEqual(remoteSnapshot)

    expect(merged.lang).toBe('it')
    expect(merged.page).toBe('lesson')
    expect(merged.slug).toBe('articles')
    expect(merged.scores).toEqual({
      articles: '9 / 10',
      tenses: '8 / 10',
      tie: '6 / 10',
      modal: '7 / 10',
    })
    expect(merged.tests).toEqual({ ch1: '8 / 8', ch2: '6 / 8' })
    expect(merged.attempts).toEqual({ q1: 3, q2: 4, q3: 2 })
    expect(merged.first).toEqual({
      q1: { at: 100, ok: true },
      q3: { at: 300, ok: false },
    })
    expect(merged.applications).toEqual({
      articles: { revision: 'aaaa', ok: true },
      modal: { revision: 'cccc', ok: true },
    })
    expect(merged.schedule).toEqual({
      articles: { step: 3, at: 500 },
      tenses: { step: 4, at: 800 },
    })
    expect(merged.vocab).toEqual({
      apple: { known: true, dueAt: 500, intervalDays: 4 },
      book: { known: true, dueAt: 400, intervalDays: 5 },
      cat: { known: true, dueAt: 300, intervalDays: 6 },
      dog: { known: true, dueAt: 150, intervalDays: 2 },
    })
    expect(merged.bookmarks).toEqual({ articles: 'b-2', modal: 'b-1' })
    expect(merged.testHistory.ch1).toHaveLength(2)
    expect(merged.testHistory.ch1.map((e: any) => e.at)).toEqual([500, 1000])
    expect(merged.readiness).toHaveLength(2)
    expect(merged.readiness.map((e: any) => e.at)).toEqual([400, 900])
    expect(merged.pending).toEqual(['articles', 'modal'])
  })

  it('merges cloud progress maps across polyglotta.* keys and ignores excluded or unsafe keys', () => {
    const localMap = {
      'polyglotta.ui': 'it',
      'polyglotta.de.done.v1': JSON.stringify(['lesson-1', 'lesson-2']),
      'polyglotta.studio.en.a1.v1': JSON.stringify({
        scores: { a: '9 / 10' },
        attempts: { q1: 2 },
        pending: ['a'],
      }),
      'polyglotta.vocab.en.a1': JSON.stringify({
        hello: { known: true, dueAt: 500, intervalDays: 5 },
      }),
      'polyglotta.listening.de.a1': JSON.stringify({
        ep1: true,
        ep2: false,
        seconds: 120,
      }),
    }
    const remoteMap = {
      'polyglotta.ui': 'en',
      'polyglotta.session.v1': '{"token":"should-not-copy"}',
      'polyglotta.apiOrigin': 'https://evil.example.org',
      'polyglotta.lastSyncAt': '2026-01-01T00:00:00.000Z',
      'polyglotta.cloudRevision': 'rev-1',
      'other.key': 'ignored',
      ['__proto__']: { polluted: true },
      'polyglotta.de.done.v1': ['lesson-2', 'lesson-3'],
      'polyglotta.studio.en.a1.v1': {
        scores: { a: '4 / 10', b: '8 / 10' },
        attempts: { q1: 1, q2: 3 },
        pending: ['b'],
      },
      'polyglotta.vocab.en.a1': {
        hello: { known: false, dueAt: 100, intervalDays: 1 },
        world: { known: true, dueAt: 200, intervalDays: 2 },
      },
      'polyglotta.listening.de.a1': {
        ep1: false,
        ep2: true,
        seconds: 90,
        ep3: true,
      },
      'polyglotta.placement': { level: 'A2' },
    }

    const merged = mergeCloudProgressMap(localMap, remoteMap)

    expect(merged['polyglotta.ui']).toBe('it')
    expect(merged['polyglotta.session.v1']).toBeUndefined()
    expect(merged['polyglotta.apiOrigin']).toBeUndefined()
    expect(merged['polyglotta.lastSyncAt']).toBeUndefined()
    expect(merged['polyglotta.cloudRevision']).toBeUndefined()
    expect(merged['other.key']).toBeUndefined()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()

    expect(JSON.parse(merged['polyglotta.de.done.v1'])).toEqual(['lesson-1', 'lesson-2', 'lesson-3'])
    expect(JSON.parse(merged['polyglotta.studio.en.a1.v1'])).toEqual({
      scores: { a: '9 / 10', b: '8 / 10' },
      attempts: { q1: 2, q2: 3 },
      pending: ['a', 'b'],
    })
    expect(JSON.parse(merged['polyglotta.vocab.en.a1'])).toEqual({
      hello: { known: true, dueAt: 500, intervalDays: 5 },
      world: { known: true, dueAt: 200, intervalDays: 2 },
    })
    expect(JSON.parse(merged['polyglotta.listening.de.a1'])).toEqual({
      ep1: true,
      ep2: true,
      seconds: 120,
      ep3: true,
    })
    expect(merged['polyglotta.placement']).toEqual({ level: 'A2' })
  })

  it('uses non-destructive per-entry merge in account.js restoreProgressKeys without innerHTML', () => {
    const accountJs = readFileSync('scripts/ui/account.js', 'utf8')
    expect(accountJs).toContain('function mergeCloudValue(')
    expect(accountJs).toContain('function mergeStudySnapshot(')
    expect(accountJs).not.toMatch(/\.innerHTML\b/)
  })
})

describe('study error notebook and weak topics', () => {
  it('stays local-first with zero innerHTML and zero network calls', () => {
    expect(ERROR_NOTEBOOK_KEY).toBe('polyglotta.errorNotebook.v1')
    const source = readFileSync('scripts/studio/error-notebook.js', 'utf8')
    expect(source).not.toMatch(/\.innerHTML\b/)
    expect(source).not.toMatch(/\bfetch\s*\(/)
    expect(source).not.toMatch(/\bXMLHttpRequest\b/)
  })

  it('records, resolves, reopens, and clears error topics immutably', () => {
    const empty = {}
    let nb = recordErrorAttempt(empty, {
      slug: 'present-simple',
      questionId: 'ps-1',
      prompt: 'She ___ every day.',
      userAnswer: 'go',
      expected: 'goes',
      errorType: 'gap',
      at: 1000,
    })
    expect(empty).toEqual({})

    nb = recordErrorAttempt(nb, {
      slug: 'articles',
      questionId: 'art-1',
      errorType: 'mcq',
      at: 2000,
    })
    nb = recordErrorAttempt(nb, {
      slug: 'present-simple',
      questionId: 'ps-1',
      errorType: 'gap',
      at: 3000,
    })
    nb = recordErrorAttempt(nb, {
      slug: '__proto__',
      questionId: 'bad',
      at: 4000,
    })
    expect(Object.keys(nb).sort()).toEqual(['articles', 'present-simple'])

    const report1 = buildWeakTopicsReport(nb)
    expect(report1.totalErrors).toBe(3)
    expect(report1.unresolvedTopics).toBe(2)
    expect(report1.resolvedTopics).toBe(0)
    expect(report1.topics.map(t => t.slug)).toEqual(['present-simple', 'articles'])
    expect(report1.topics[0].errorCount).toBe(2)
    expect(report1.topics[0].firstErrorAt).toBe(1000)
    expect(report1.topics[0].lastErrorAt).toBe(3000)
    expect(report1.topics[0].topQuestions).toEqual([{ questionId: 'ps-1', count: 2 }])
    expect(report1.topics[0].errorTypes).toEqual({ gap: 2 })

    // Resolve the top topic
    const resolvedNb: Record<string, any> = resolveErrorTopic(nb, 'present-simple', 5000)
    expect((nb as Record<string, any>)['present-simple'].resolved).toBe(false)
    expect(resolvedNb['present-simple'].resolved).toBe(true)
    expect(resolvedNb['present-simple'].resolvedAt).toBe(5000)

    const reportResolved = buildWeakTopicsReport(resolvedNb)
    expect(reportResolved.topics.map(t => t.slug)).toEqual(['articles'])
    expect(reportResolved.unresolvedTopics).toBe(1)
    expect(reportResolved.resolvedTopics).toBe(1)

    const reportWithResolved = buildWeakTopicsReport(resolvedNb, { includeResolved: true })
    expect(reportWithResolved.topics.map(t => t.slug)).toEqual(['present-simple', 'articles'])

    // Recording a new error reopens a resolved topic
    const reopened: Record<string, any> = recordErrorAttempt(resolvedNb, {
      slug: 'present-simple',
      questionId: 'ps-2',
      at: 6000,
    })
    expect(reopened['present-simple'].resolved).toBe(false)
    expect(reopened['present-simple'].errorCount).toBe(3)

    // Clear only resolved vs clear all
    const keptUnresolved = clearErrorNotebook(resolvedNb, { onlyResolved: true })
    expect(Object.keys(keptUnresolved)).toEqual(['articles'])
    expect(clearErrorNotebook(resolvedNb)).toEqual({})
  })

  it('sorts weak topics by error count desc, recency desc, and aggregates studio context', () => {
    let nb = recordErrorAttempt({}, { slug: 'old-tie', questionId: 'o1', at: 100 })
    nb = recordErrorAttempt(nb, { slug: 'new-tie', questionId: 'n1', at: 900 })

    const report = buildWeakTopicsReport({
      notebook: nb,
      pending: ['pending-only'],
      scores: { 'low-score': '6 / 10', 'perfect': '10 / 10', 'new-tie': '8 / 10' },
      first: {
        'missed-q': { at: 700, ok: false },
        'passed-q': { at: 800, ok: true },
      },
      questionToSlug: {
        'missed-q': 'first-miss',
        'passed-q': 'perfect',
      },
    })

    expect(report.topics.map(t => t.slug)).toEqual([
      'low-score',
      'new-tie',
      'first-miss',
      'old-tie',
      'pending-only',
    ])
    expect(report.topics[0]).toMatchObject({
      slug: 'low-score',
      errorCount: 4,
      scoreOk: 6,
      scoreTotal: 10,
      accuracyPct: 60,
    })
    expect(report.topics[1]).toMatchObject({
      slug: 'new-tie',
      errorCount: 1,
      lastErrorAt: 900,
      accuracyPct: 80,
    })
    expect(report.topics[4]).toMatchObject({
      slug: 'pending-only',
      errorCount: 0,
      pending: true,
    })

    const limited = buildWeakTopicsReport(
      {
        notebook: nb,
        pending: ['pending-only'],
        scores: { 'low-score': '6 / 10' },
      },
      { limit: 2 },
    )
    expect(limited.topics.map(t => t.slug)).toEqual(['low-score', 'new-tie'])
  })

  it('caps recent history per topic to avoid unbounded local storage growth', () => {
    let nb: Record<string, any> = {}
    for (let i = 1; i <= 15; i++) {
      nb = recordErrorAttempt(nb, { slug: 'cases', questionId: `q-${i}`, at: i * 100 })
    }
    expect(nb.cases.errorCount).toBe(15)
    expect(nb.cases.recent).toHaveLength(10)
    expect(nb.cases.recent[0].questionId).toBe('q-6')
    expect(nb.cases.recent[9].questionId).toBe('q-15')
  })
})
