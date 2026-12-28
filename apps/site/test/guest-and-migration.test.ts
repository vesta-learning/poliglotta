import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ERROR_NOTEBOOK_KEY,
  GUEST_RECOVERY_SCHEMA,
  exportGuestRecoverySnapshot,
  migrateAssessmentBankProgress,
  safePersistWithRecovery,
} from '../../../scripts/studio/progress-migration.js'

function createQuotaStorage(initial: Record<string, string> = {}, maxBytes = 1024) {
  const data = new Map<string, string>(Object.entries(initial))
  const byteSize = () => {
    let total = 0
    for (const [k, v] of data.entries()) total += k.length + v.length
    return total
  }
  return {
    get length() {
      return data.size
    },
    key(index: number) {
      return [...data.keys()][index] ?? null
    },
    getItem(key: string) {
      return data.has(key) ? (data.get(key) as string) : null
    },
    setItem(key: string, value: string) {
      const str = String(value)
      const prev = data.has(key) ? (data.get(key) as string).length : 0
      const nextTotal = byteSize() - prev + (data.has(key) ? 0 : key.length) + str.length
      if (nextTotal > maxBytes) {
        const err = new Error('Storage quota exceeded')
        err.name = 'QuotaExceededError'
        throw err
      }
      data.set(key, str)
    },
    removeItem(key: string) {
      data.delete(key)
    },
    snapshot() {
      return Object.fromEntries(data.entries())
    },
  }
}

describe('safePersistWithRecovery', () => {
  it('prunes expired temp keys before retrying and preserves protected learner data', () => {
    const scoresJson = JSON.stringify({ scores: { articles: '9 / 10' }, vocab: { book: { known: true } }, schedule: { articles: { step: 3 } } })
    const expiredTmp = JSON.stringify({ expiresAt: 1000, blob: 'x'.repeat(240) })
    const activeTmp = JSON.stringify({ expiresAt: 999999, blob: 'y'.repeat(120) })

    const storage = createQuotaStorage(
      {
        'polyglotta.studio.a1.v1': scoresJson,
        'polyglotta.tmp.old-preview': expiredTmp,
        'polyglotta.cache.active': activeTmp,
      },
      620,
    )

    const updatedScores = {
      scores: { articles: '10 / 10', verbs: '8 / 10' },
      vocab: { book: { known: true }, pen: { known: true } },
      schedule: { articles: { step: 4 } },
    }

    const result = safePersistWithRecovery(storage, 'polyglotta.studio.a1.v1', updatedScores, { now: 5000 })

    expect(result.ok).toBe(true)
    expect(result.prunedKeys).toContain('polyglotta.tmp.old-preview')
    expect(result.prunedKeys).not.toContain('polyglotta.studio.a1.v1')
    expect(JSON.parse(storage.getItem('polyglotta.studio.a1.v1')!)).toEqual(updatedScores)
    expect(storage.getItem('polyglotta.tmp.old-preview')).toBeNull()
    expect(storage.getItem('polyglotta.cache.active')).toBe(activeTmp)
  })

  it('prunes oldest errorNotebook recent history and resolved topics under severe quota pressure without dropping vocab or schedule', () => {
    const notebook = {
      resolved_old: {
        slug: 'resolved_old',
        errorCount: 3,
        resolved: true,
        lastErrorAt: 100,
        recent: [
          { at: 10, prompt: 'p1'.repeat(25) },
          { at: 20, prompt: 'p2'.repeat(25) },
          { at: 30, prompt: 'p3'.repeat(25) },
        ],
      },
      active_recent: {
        slug: 'active_recent',
        errorCount: 2,
        resolved: false,
        lastErrorAt: 500,
        recent: [
          { at: 400, prompt: 'q1'.repeat(25) },
          { at: 450, prompt: 'q2'.repeat(25) },
          { at: 500, prompt: 'q3'.repeat(25) },
        ],
      },
    }
    const vocabData = JSON.stringify({ apple: { known: true, intervalDays: 6 } })
    const scheduleData = JSON.stringify({ tenses: { step: 2, at: 1234 } })

    const storage = createQuotaStorage(
      {
        [ERROR_NOTEBOOK_KEY]: JSON.stringify(notebook),
        'polyglotta.vocab.a1.v1': vocabData,
        'polyglotta.schedule.a1.v1': scheduleData,
      },
      750,
    )

    const targetPayload = { scores: { tenses: '9 / 10', modals: '8 / 10' }, data: 'z'.repeat(260) }
    const result = safePersistWithRecovery(storage, 'polyglotta.studio.a1.v1', targetPayload, {
      keepRecent: 1,
    })

    expect(result.ok).toBe(true)
    expect(result.prunedNotebookEntries).toBeGreaterThan(0)
    expect(storage.getItem('polyglotta.vocab.a1.v1')).toBe(vocabData)
    expect(storage.getItem('polyglotta.schedule.a1.v1')).toBe(scheduleData)
    expect(JSON.parse(storage.getItem('polyglotta.studio.a1.v1')!)).toEqual(targetPayload)
  })

  it('never deletes protected learner keys even when listed in extraPrunableKeys', () => {
    const storage = createQuotaStorage(
      {
        'polyglotta.vocab.a1.v1': '{"apple":{"known":true}}',
        'polyglotta.scores.a1.v1': '{"a":"9 / 10"}',
        'polyglotta.schedule.a1.v1': '{"a":{"step":2}}',
      },
      100,
    )

    const res = safePersistWithRecovery(storage, 'polyglotta.studio.b1.v1', 'x'.repeat(200), {
      extraPrunableKeys: ['polyglotta.vocab.a1.v1', 'polyglotta.scores.a1.v1', 'polyglotta.schedule.a1.v1'],
    })

    expect(res.ok).toBe(false)
    expect(res.error).toBe('quota_exceeded')
    expect(storage.getItem('polyglotta.vocab.a1.v1')).toBe('{"apple":{"known":true}}')
    expect(storage.getItem('polyglotta.scores.a1.v1')).toBe('{"a":"9 / 10"}')
    expect(storage.getItem('polyglotta.schedule.a1.v1')).toBe('{"a":{"step":2}}')
  })

  it('rejects non-quota storage errors without pruning caches', () => {
    const storage = {
      length: 1,
      key: () => 'polyglotta.tmp.keep',
      getItem: () => JSON.stringify({ expiresAt: 1 }),
      setItem: () => {
        throw new Error('SecurityError')
      },
      removeItem: () => {
        throw new Error('should not be called')
      },
    }

    const res = safePersistWithRecovery(storage, 'polyglotta.studio.a1.v1', { ok: true })
    expect(res.ok).toBe(false)
    expect(res.prunedKeys).toEqual([])
  })
})

describe('exportGuestRecoverySnapshot', () => {
  it('exports all learner polyglotta.* keys while strictly isolating session, auth, admin, and token secrets', () => {
    const storage = createQuotaStorage(
      {
        'polyglotta.ui': 'it',
        'polyglotta.studio.a1.v1': '{"scores":{"articles":"8 / 10"}}',
        'polyglotta.vocab.en.a1.v1': '{"cat":{"known":true}}',
        'polyglotta.listening.de.a1.v1': '{"ep1":{"done":true}}',
        'polyglotta.errorNotebook.v1': '{"articles":{"errorCount":2}}',
        'polyglotta.session.v1': '{"token":"pg_secret_session_token","user":"alice"}',
        'polyglotta.savedContribTokens.v1': '["pg_contrib_123"]',
        'polyglotta.apiOrigin': 'https://staff.poliglotta.org',
        'polyglotta.lastSyncAt': '2026-12-28T00:00:00Z',
        'polyglotta.cloudRevision': 'rev-9',
        'polyglotta.admin.notes': 'internal',
        'polyglotta.auth.state': 'secret',
        'polyglotta.editor.v1': '{"draft":"private"}',
        'polyglotta.review.course': 'de',
        'polyglotta.tmp.preview': '{"expiresAt":9999}',
        'unrelated.site.key': 'ignore-me',
      },
      10000,
    )

    const snapshot = exportGuestRecoverySnapshot(storage, { now: 1766880000000 })

    expect(snapshot.schema).toBe(GUEST_RECOVERY_SCHEMA)
    expect(snapshot.exportedAt).toBe(new Date(1766880000000).toISOString())
    expect(snapshot.keys).toEqual({
      'polyglotta.errorNotebook.v1': '{"articles":{"errorCount":2}}',
      'polyglotta.listening.de.a1.v1': '{"ep1":{"done":true}}',
      'polyglotta.studio.a1.v1': '{"scores":{"articles":"8 / 10"}}',
      'polyglotta.ui': 'it',
      'polyglotta.vocab.en.a1.v1': '{"cat":{"known":true}}',
    })
    expect(snapshot.count).toBe(5)
    expect(snapshot.excludedKeys).toEqual(
      expect.arrayContaining([
        'polyglotta.session.v1',
        'polyglotta.savedContribTokens.v1',
        'polyglotta.apiOrigin',
        'polyglotta.lastSyncAt',
        'polyglotta.cloudRevision',
        'polyglotta.admin.notes',
        'polyglotta.auth.state',
        'polyglotta.editor.v1',
        'polyglotta.review.course',
        'polyglotta.tmp.preview',
      ]),
    )
    expect(JSON.stringify(snapshot.keys)).not.toContain('pg_secret_session_token')
    expect(JSON.stringify(snapshot.keys)).not.toContain('pg_contrib_123')
  })

  it('prevents account-switch leakage when exporting guest snapshot after clearing session', () => {
    const accountA = createQuotaStorage({
      'polyglotta.session.v1': '{"token":"tok-A","user":"alice"}',
      'polyglotta.studio.a1.v1': '{"scores":{"tenses":"7 / 10"}}',
    })
    const accountB = createQuotaStorage({
      'polyglotta.session.v1': '{"token":"tok-B","user":"bob"}',
      'polyglotta.studio.a1.v1': '{"scores":{"tenses":"10 / 10"}}',
    })

    const snapA = exportGuestRecoverySnapshot(accountA)
    const snapB = exportGuestRecoverySnapshot(accountB)

    const keysA = snapA.keys as Record<string, string>
    const keysB = snapB.keys as Record<string, string>
    expect(keysA['polyglotta.session.v1']).toBeUndefined()
    expect(keysB['polyglotta.session.v1']).toBeUndefined()
    expect(keysA['polyglotta.studio.a1.v1']).not.toBe(keysB['polyglotta.studio.a1.v1'])
  })
})

describe('migrateAssessmentBankProgress', () => {
  it('migrates scores, tests, attempts, first-attempt timestamps, answers, and history while preserving unmapped entries', () => {
    const state = {
      bankVersion: 'v1',
      scores: { 'old-q1': '9 / 10', 'old-q2': '4 / 10', 'new-q2': '7 / 10', 'keep-q3': '6 / 10' },
      tests: { 'old-t1': '8 / 8', 'keep-t2': '5 / 8' },
      attempts: { 'old-q1': 3, 'old-q2': 2, 'new-q2': 5, 'keep-q3': 1 },
      first: {
        'old-q1': { at: 1000, ok: false },
        'old-q2': { at: 500, ok: true },
        'new-q2': { at: 900, ok: false },
      },
      answers: {
        'old-q1': 'went',
        'old-q2': 'old-answer',
        'new-q2': 'new-answer',
        'keep-q3': 'stayed',
      },
      testHistory: {
        'old-t1': [{ score: '6 / 8', ok: 6, total: 8, at: 100 }],
        'new-t1': [{ score: '8 / 8', ok: 8, total: 8, at: 200 }],
      },
      pending: ['old-q1', 'keep-q3'],
    }
    const snapshotBefore = structuredClone(state)

    const migrated = migrateAssessmentBankProgress(
      state,
      { 'old-q1': 'new-q1', 'old-q2': 'new-q2', 'old-t1': 'new-t1' },
      'v2',
      { now: 50000 },
    )

    // Input must never be mutated.
    expect(state).toEqual(snapshotBefore)

    expect(migrated.bankVersion).toBe('v2')
    expect(migrated.scores).toEqual({
      'new-q1': '9 / 10',
      'new-q2': '7 / 10',
      'keep-q3': '6 / 10',
    })
    expect(migrated.tests).toEqual({
      'new-t1': '8 / 8',
      'keep-t2': '5 / 8',
    })
    expect(migrated.attempts).toEqual({
      'new-q1': 3,
      'new-q2': 5,
      'keep-q3': 1,
    })
    expect(migrated.first['new-q1']).toEqual({ at: 1000, ok: false })
    expect(migrated.first['new-q2']).toEqual({ at: 500, ok: true })
    expect(migrated.answers).toEqual({
      'new-q1': 'went',
      'new-q2': 'new-answer',
      'keep-q3': 'stayed',
    })
    expect(migrated.archivedAnswers['old-q2']).toEqual({
      value: 'old-answer',
      migratedFromBankVersion: 'v1',
      archivedAt: 50000,
    })
    expect(migrated.testHistory['new-t1']).toEqual([
      { score: '6 / 8', ok: 6, total: 8, at: 100 },
      { score: '8 / 8', ok: 8, total: 8, at: 200 },
    ])
    expect(migrated.pending).toEqual(['new-q1', 'keep-q3'])
    expect(migrated.migratedFrom).toMatchObject({
      bankVersion: 'v1',
      targetBankVersion: 'v2',
      at: 50000,
      mappedCount: 3,
      mappedIds: { 'old-q1': 'new-q1', 'old-q2': 'new-q2', 'old-t1': 'new-t1' },
    })
    expect(migrated.migratedFrom.preservedUnmappedIds).toEqual(['keep-q3', 'keep-t2'])
  })

  it('chains migratedFrom metadata across multiple bank switches and keeps array history entries', () => {
    const first = migrateAssessmentBankProgress(
      {
        bankVersion: 'v1',
        history: [{ questionId: 'a1-q1', at: 100, ok: true }],
      },
      { 'a1-q1': 'a1-v2-q1' },
      'v2',
      { now: 200 },
    )
    const second = migrateAssessmentBankProgress(first, { 'a1-v2-q1': 'a1-v3-q1' }, 'v3', { now: 300 })

    expect(second.bankVersion).toBe('v3')
    expect(second.history).toEqual([
      { questionId: 'a1-v3-q1', at: 100, ok: true, migratedFromId: 'a1-q1' },
    ])
    expect(second.migratedFrom.bankVersion).toBe('v2')
    expect(second.migratedFrom.previousMigrations).toHaveLength(1)
    expect(second.migratedFrom.previousMigrations[0].bankVersion).toBe('v1')
  })

  it('keeps progress-migration.js free of innerHTML and network calls', () => {
    const src = readFileSync(new URL('../../../scripts/studio/progress-migration.js', import.meta.url), 'utf8')
    expect(src).not.toMatch(/\binnerHTML\b|\bouterHTML\b|\bfetch\s*\(|\bXMLHttpRequest\b/)
  })
})
