import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backup, mergeProgress, previewProgressImport } from '../../../scripts/studio/session.js'
import { readCloudSession, readSessionToken, STORAGE_KEYS } from '../../../scripts/ui/storage.js'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    clear: () => { map.clear() },
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key) },
    setItem: (key: string, value: string) => { map.set(key, String(value)) },
  } as Storage
}

function emptyState() {
  return { scores: {}, tests: {}, attempts: {}, pending: [] as string[] }
}

function snapshotPolyglottaKeys(store: Storage): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (k && k.startsWith('polyglotta.') && k !== STORAGE_KEYS.session) {
      const v = store.getItem(k)
      if (v !== null) out[k] = v
    }
  }
  return out
}

function clearUserScopedPolyglottaKeys(store: Storage) {
  const toRemove: string[] = []
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (!k || !k.startsWith('polyglotta.')) continue
    if (k === STORAGE_KEYS.ui || k === STORAGE_KEYS.reading || k === STORAGE_KEYS.apiOrigin) continue
    toRemove.push(k)
  }
  for (const k of toRemove) store.removeItem(k)
}

function restorePolyglottaKeys(store: Storage, snapshot: Record<string, string>) {
  for (const [k, v] of Object.entries(snapshot)) {
    if (k.startsWith('polyglotta.') && k !== STORAGE_KEYS.session) {
      store.setItem(k, v)
    }
  }
}

describe('cross-course and user progress privacy isolation', () => {
  let store: Storage

  const enPath = [{ slug: 'en-greetings', chapter: 'Basics' }]
  const enLessons = { 'en-greetings': { questions: [{ id: 'en-q1' }] } }
  const dePath = [{ slug: 'de-greetings', chapter: 'Grundlagen' }]
  const deLessons = { 'de-greetings': { questions: [{ id: 'de-q1' }] } }

  beforeEach(() => {
    store = createMemoryStorage()
    vi.stubGlobal('localStorage', store)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('strictly rejects cross-course and cross-level backups in mergeProgress()', () => {
    const enState = {
      scores: { 'en-greetings': '8 / 10' },
      tests: { Basics: '4 / 4' },
      attempts: { 'en-q1': 2 },
      pending: ['en-greetings'],
      vocab: { hello: true },
    }
    const deState = {
      scores: { 'de-greetings': '1 / 1' },
      tests: { Grundlagen: '1 / 1' },
      attempts: { 'de-q1': 1 },
      pending: ['de-greetings'],
      vocab: { hallo: true },
    }

    const enBackup = backup(enState, 'a1', 'en', enState.vocab)
    const deBackup = backup(deState, 'a1', 'de', deState.vocab)
    const enA2Backup = backup(enState, 'a2', 'en', enState.vocab)

    // en-a1 backup cannot be merged into de-a1
    expect(() => mergeProgress(emptyState(), enBackup, dePath, deLessons, 'a1', 'de')).toThrow(/Invalid progress/)
    // de-a1 backup cannot be merged into en-a1
    expect(() => mergeProgress(emptyState(), deBackup, enPath, enLessons, 'a1', 'en')).toThrow(/Invalid progress/)
    // en-a2 backup cannot be merged into en-a1
    expect(() => mergeProgress(emptyState(), enA2Backup, enPath, enLessons, 'a1', 'en')).toThrow(/Invalid progress/)

    // Valid same-course merges still succeed
    const restoredEn = mergeProgress(emptyState(), enBackup, enPath, enLessons, 'a1', 'en')
    expect(restoredEn.scores).toEqual({ 'en-greetings': '8 / 10' })
    expect(restoredEn.vocab).toEqual({ hello: true })

    const restoredDe = mergeProgress(emptyState(), deBackup, dePath, deLessons, 'a1', 'de')
    expect(restoredDe.scores).toEqual({ 'de-greetings': '1 / 1' })
    expect(restoredDe.vocab).toEqual({ hallo: true })

    // previewProgressImport rejects cross-course backups too
    expect(() => previewProgressImport(emptyState(), deBackup, enPath, enLessons, 'a1', 'en')).toThrow(/Invalid progress/)
  })

  it('does not leak other courses from a multi-course collection backup', () => {
    const enA1Backup = JSON.parse(backup(
      { scores: { 'en-greetings': '9 / 10' }, tests: {}, attempts: { 'en-q1': 3 }, pending: ['en-greetings'] },
      'a1',
      'en',
      { apple: true }
    ))
    const deA1Backup = JSON.parse(backup(
      { scores: { 'de-greetings': '1 / 1' }, tests: {}, attempts: { 'de-q1': 2 }, pending: ['de-greetings'] },
      'a1',
      'de',
      { apfel: true }
    ))
    const collection = JSON.stringify({
      format: 'polyglotta-progress-collection-1',
      courses: {
        a1: enA1Backup,
        'de-a1': deA1Backup,
      },
    })

    const mergedEn = mergeProgress(emptyState(), collection, enPath, enLessons, 'a1', 'en')
    expect(mergedEn.scores).toEqual({ 'en-greetings': '9 / 10' })
    expect(mergedEn.attempts).toEqual({ 'en-q1': 3 })
    expect(mergedEn.vocab).toEqual({ apple: true })
    expect(mergedEn.scores).not.toHaveProperty('de-greetings')
    expect(mergedEn.attempts).not.toHaveProperty('de-q1')
    expect(mergedEn.vocab).not.toHaveProperty('apfel')

    const mergedDe = mergeProgress(emptyState(), collection, dePath, deLessons, 'a1', 'de')
    expect(mergedDe.scores).toEqual({ 'de-greetings': '1 / 1' })
    expect(mergedDe.attempts).toEqual({ 'de-q1': 2 })
    expect(mergedDe.vocab).toEqual({ apfel: true })
    expect(mergedDe.scores).not.toHaveProperty('en-greetings')
    expect(mergedDe.attempts).not.toHaveProperty('en-q1')
    expect(mergedDe.vocab).not.toHaveProperty('apple')
  })

  it('keeps active session and private responses out of backup() and preserves local state precedence', () => {
    const userAState = {
      scores: { 'en-greetings': '10 / 10' },
      tests: { Basics: '4 / 4' },
      attempts: { 'en-q1': 5 },
      pending: ['en-greetings'],
      run: { answers: [{ text: 'user-a-private-draft' }] },
      vocab: { userAWord: true, shared: 'from-A' },
    }
    const userAFile = backup(userAState, 'a1', 'en', userAState.vocab)
    expect(userAFile).not.toContain('user-a-private-draft')
    expect(userAFile).not.toContain('"run"')

    const userBLocal = {
      scores: { 'en-greetings': '6 / 10' },
      tests: { Basics: '2 / 4' },
      attempts: { 'en-q1': 1 },
      pending: [],
      vocab: { shared: 'from-B', userBWord: true },
    }
    const userBLocalSnapshot = structuredClone(userBLocal)
    const userAMergedIntoB = mergeProgress(userBLocal, userAFile, enPath, enLessons, 'a1', 'en')

    // Local User B scores/tests/vocab win conflicts and input state is unmutated
    expect(userBLocal).toEqual(userBLocalSnapshot)
    expect(userAMergedIntoB.scores).toEqual({ 'en-greetings': '6 / 10' })
    expect(userAMergedIntoB.tests).toEqual({ Basics: '2 / 4' })
    expect(userAMergedIntoB.vocab).toEqual({ userAWord: true, shared: 'from-B', userBWord: true })
  })

  it('isolates polyglotta.* session and scoped progress keys across guest, User A, and User B', () => {
    // 1. Guest mode baseline
    store.setItem(STORAGE_KEYS.ui, 'it')
    store.setItem('polyglotta.studio.a1.v1', JSON.stringify({
      scores: { 'en-greetings': '3 / 10' },
      tests: {},
      attempts: { 'en-q1': 1 },
      pending: ['en-greetings'],
    }))
    store.setItem('polyglotta.vocab.en.a1.v1', JSON.stringify({ guestWord: true }))
    expect(readCloudSession()).toBeNull()
    expect(readSessionToken()).toBe('')

    const guestSnapshot = snapshotPolyglottaKeys(store)

    // 2. Switch to User A (clear previous scoped keys, write User A session + progress)
    clearUserScopedPolyglottaKeys(store)
    store.setItem(STORAGE_KEYS.session, JSON.stringify({
      token: 'tok-user-a',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      user: { username: 'user_a', role: 'learner' },
    }))
    store.setItem('polyglotta.studio.a1.v1', JSON.stringify({
      scores: { 'en-greetings': '10 / 10' },
      tests: { Basics: '4 / 4' },
      attempts: { 'en-q1': 7 },
      pending: [],
    }))
    store.setItem('polyglotta.vocab.en.a1.v1', JSON.stringify({ alphaOnly: true }))
    store.setItem('polyglotta.listening.en.a1.v1', JSON.stringify({ trackA: true }))
    store.setItem('polyglotta.studio.de.a1.v1', JSON.stringify({
      scores: { 'de-greetings': '1 / 1' },
      tests: {},
      attempts: { 'de-q1': 2 },
      pending: [],
    }))

    expect(readCloudSession()?.user?.username).toBe('user_a')
    expect(readSessionToken()).toBe('tok-user-a')

    const userASnapshot = snapshotPolyglottaKeys(store)

    // 3. Sign out User A and clear User A's scoped progress keys
    store.removeItem(STORAGE_KEYS.session)
    clearUserScopedPolyglottaKeys(store)

    expect(readCloudSession()).toBeNull()
    expect(readSessionToken()).toBe('')
    expect(store.getItem('polyglotta.studio.a1.v1')).toBeNull()
    expect(store.getItem('polyglotta.vocab.en.a1.v1')).toBeNull()
    expect(store.getItem('polyglotta.listening.en.a1.v1')).toBeNull()
    expect(store.getItem('polyglotta.studio.de.a1.v1')).toBeNull()
    // UI preference survives sign-out
    expect(store.getItem(STORAGE_KEYS.ui)).toBe('it')

    // 4. Sign in as User B — no User A scores, attempts, or vocab leak
    store.setItem(STORAGE_KEYS.session, JSON.stringify({
      token: 'tok-user-b',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      user: { username: 'user_b', role: 'learner' },
    }))
    store.setItem('polyglotta.studio.a1.v1', JSON.stringify({
      scores: { 'en-greetings': '4 / 10' },
      tests: {},
      attempts: { 'en-q1': 1 },
      pending: ['en-greetings'],
    }))
    store.setItem('polyglotta.vocab.en.a1.v1', JSON.stringify({ betaOnly: true }))

    expect(readCloudSession()?.user?.username).toBe('user_b')
    expect(readSessionToken()).toBe('tok-user-b')
    expect(JSON.parse(store.getItem('polyglotta.studio.a1.v1')!)).not.toEqual(
      JSON.parse(userASnapshot['polyglotta.studio.a1.v1'])
    )
    const userBVocab = JSON.parse(store.getItem('polyglotta.vocab.en.a1.v1')!)
    expect(userBVocab).toEqual({ betaOnly: true })
    expect(userBVocab).not.toHaveProperty('alphaOnly')
    expect(store.getItem('polyglotta.listening.en.a1.v1')).toBeNull()
    expect(store.getItem('polyglotta.studio.de.a1.v1')).toBeNull()

    // 5. Return to Guest mode — neither User A nor User B data leaks into guest
    store.removeItem(STORAGE_KEYS.session)
    clearUserScopedPolyglottaKeys(store)
    restorePolyglottaKeys(store, guestSnapshot)

    expect(readCloudSession()).toBeNull()
    expect(readSessionToken()).toBe('')
    expect(JSON.parse(store.getItem('polyglotta.studio.a1.v1')!).scores).toEqual({ 'en-greetings': '3 / 10' })
    expect(JSON.parse(store.getItem('polyglotta.vocab.en.a1.v1')!)).toEqual({ guestWord: true })
    expect(store.getItem('polyglotta.vocab.en.a1.v1')).not.toContain('alphaOnly')
    expect(store.getItem('polyglotta.vocab.en.a1.v1')).not.toContain('betaOnly')
  })

  it('treats expired cloud sessions as signed out in readCloudSession()', () => {
    store.setItem(STORAGE_KEYS.session, JSON.stringify({
      token: 'expired-tok',
      expiresAt: new Date(Date.now() - 10_000).toISOString(),
      user: { username: 'user_a' },
    }))
    expect(readCloudSession()).toBeNull()
    expect(readSessionToken()).toBe('')
  })
})
