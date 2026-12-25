import { describe, expect, test } from 'vitest'
import {
  PROGRESS_BITMAP_PREFIX,
  PROGRESS_ENVELOPE_PREFIX,
  appendCatalogSlots,
  decodeProgressBitmap,
  encodeProgressBitmap,
  migrateProgressBitmap,
  packProgressEnvelope,
  unpackProgressEnvelope,
  type ProgressCatalogManifest,
  type StudioProgressSnapshot,
} from '@poliglotta/core'

const baseManifest: ProgressCatalogManifest = {
  version: 1,
  epochDays: 20_454,
  lessons: Array.from({ length: 180 }, (_, i) => `lesson-${i}`),
  questions: Array.from({ length: 1000 }, (_, i) => `en-a1-q-${String(i).padStart(4, '0')}`),
  vocab: Array.from({ length: 256 }, (_, i) => `word-${i}`),
  chapters: Array.from({ length: 24 }, (_, i) => `ch-${i}`),
}

function buildRichSnapshot(): StudioProgressSnapshot {
  const epochMs = 20_454 * 86_400_000
  return {
    pending: ['lesson-3', 'lesson-17', 'lesson-142', 'future-lesson-not-in-v1'],
    scores: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`lesson-${i}`, `${i % 11} / 10`])),
    tests: {
      final: '20 / 24',
      'ch-0': '14 / 16',
      'ch-5': '16 / 16',
      'future-chapter': '8 / 10',
    },
    attempts: Object.fromEntries(Array.from({ length: 800 }, (_, i) => [`en-a1-q-${String(i).padStart(4, '0')}`, (i % 5) + 1])),
    first: Object.fromEntries(
      Array.from({ length: 800 }, (_, i) => [
        `en-a1-q-${String(i).padStart(4, '0')}`,
        { at: epochMs + i * 60_000, ok: i % 3 !== 0 },
      ]),
    ),
    schedule: Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [`lesson-${i}`, { step: i % 6, at: epochMs + i * 86_400_000 }]),
    ),
    vocab: Object.fromEntries(
      Array.from({ length: 200 }, (_, i) =>
        i % 2 === 0
          ? [`word-${i}`, i % 4 === 0]
          : [`word-${i}`, { known: i % 3 === 0, dueAt: epochMs + i * 3_600_000, intervalDays: (i % 14) + 1 }],
      ),
    ),
    bookmarks: {
      'lesson-12': 'b-4',
      'lesson-99': 'b-27',
    },
    applications: {
      'lesson-1': { revision: '0123456789abcdef', ok: true },
    },
    testHistory: {
      'ch-0': [{ score: '14 / 16', ok: 14, total: 16, at: epochMs + 1234 }],
    },
  }
}

describe('progress-bitmap & PGZ1 envelope codecs', () => {
  test('packProgressEnvelope leaves tiny payloads plain and compresses large snapshots', async () => {
    const tiny = { xp: 10 }
    const packedTiny = await packProgressEnvelope(tiny)
    expect(packedTiny).toBe(JSON.stringify(tiny))
    expect(await unpackProgressEnvelope(packedTiny)).toEqual(tiny)

    const rich = buildRichSnapshot()
    const rawJson = JSON.stringify(rich)
    const packed = await packProgressEnvelope(rich)
    expect(packed.startsWith(PROGRESS_ENVELOPE_PREFIX)).toBe(true)
    expect(packed.length).toBeLessThan(rawJson.length / 4)
    expect(await unpackProgressEnvelope(packed)).toEqual(rich)
  })

  test('unpackProgressEnvelope detects tampered CRC32 payloads', async () => {
    const packed = await packProgressEnvelope(buildRichSnapshot())
    const last = packed.at(-1) === 'A' ? 'B' : 'A'
    await expect(unpackProgressEnvelope(packed.slice(0, -1) + last)).rejects.toThrow()
  })

  test('encodeProgressBitmap round-trips losslessly and beats raw JSON by >8x', async () => {
    const snapshot = buildRichSnapshot()
    const rawJson = JSON.stringify(snapshot)
    const encoded = await encodeProgressBitmap(snapshot, baseManifest)

    expect(encoded.startsWith(PROGRESS_BITMAP_PREFIX)).toBe(true)
    expect(encoded.length).toBeLessThan(rawJson.length / 8)

    const decoded = await decodeProgressBitmap(encoded, [baseManifest])
    expect(decoded.formatVersion).toBe(1)
    expect(decoded.manifestVersion).toBe(1)
    expect(decoded.snapshot.scores).toEqual(snapshot.scores)
    expect(decoded.snapshot.tests).toEqual(snapshot.tests)
    expect(decoded.snapshot.attempts).toEqual(snapshot.attempts)
    expect(decoded.snapshot.first).toEqual(snapshot.first)
    expect(decoded.snapshot.schedule).toEqual(snapshot.schedule)
    expect(decoded.snapshot.vocab).toEqual(snapshot.vocab)
    expect(decoded.snapshot.bookmarks).toEqual(snapshot.bookmarks)
    expect(decoded.snapshot.applications).toEqual(snapshot.applications)
    expect(decoded.snapshot.testHistory).toEqual(snapshot.testHistory)
    expect(new Set(decoded.snapshot.pending)).toEqual(new Set(snapshot.pending))
  })

  test('appendCatalogSlots preserves old indices and migrates cleanly v1 -> v2', async () => {
    const v1Extended = appendCatalogSlots(baseManifest, {
      lessons: ['lesson-0', 'future-lesson-not-in-v1'],
      chapters: ['future-chapter'],
    })
    expect(v1Extended.lessons[0]).toBe('lesson-0')
    expect(v1Extended.lessons[180]).toBe('future-lesson-not-in-v1')

    // v2 compacts a tombstone at index 0 and reorders remaining slots
    const v2Manifest: ProgressCatalogManifest = {
      version: 2,
      epochDays: 20_454,
      lessons: ['future-lesson-not-in-v1', ...baseManifest.lessons.slice(1)],
      questions: baseManifest.questions.slice().reverse(),
      vocab: baseManifest.vocab.slice(),
      chapters: ['future-chapter', ...baseManifest.chapters],
    }

    const snapshot = buildRichSnapshot()
    delete snapshot.scores!['lesson-0'] // dropped in v2 test
    delete snapshot.schedule!['lesson-0']
    const v1Code = await encodeProgressBitmap(snapshot, baseManifest)
    const v2Code = await migrateProgressBitmap(v1Code, [baseManifest], v2Manifest)

    const decodedV2 = await decodeProgressBitmap(v2Code, [baseManifest, v2Manifest])
    expect(decodedV2.manifestVersion).toBe(2)
    expect(decodedV2.snapshot.scores).toEqual(snapshot.scores)
    expect(decodedV2.snapshot.attempts).toEqual(snapshot.attempts)
    expect(decodedV2.snapshot.first).toEqual(snapshot.first)
    expect(decodedV2.snapshot.tests).toEqual(snapshot.tests)
    expect(new Set(decodedV2.snapshot.pending)).toEqual(new Set(snapshot.pending))
  })
})
