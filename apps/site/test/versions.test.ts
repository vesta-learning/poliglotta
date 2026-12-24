import { it, expect } from 'vitest'
import { revise, replay, archive, latestRecordView, diffWords } from '../../../scripts/studio/versions.js'

const record = { id: 'a', revision: 'r', prompt: 'Text', it: 'Spiegazione' }
const first = revise([], record, 0, { prompt: 'New' }, 'Reason')
const second = revise(first, record, 1, { it: 'Aggiornata' }, 'Fix')
const versions = revise(second, record, 2, { prompt: record.prompt, it: record.it }, 'Restore', 0)
const doc = { format: 'polyglotta-versions-1', record, versions, working: [] }
it('restores by appending and replays against the original revision', () => {
  expect(first).toHaveLength(1)
  expect(versions[2].changes).toEqual(['prompt', 'it'])
  expect(versions[1].values.prompt).toBe('New')
  expect(replay(record, doc).rows).toEqual(versions)
  expect(() => replay({ ...record, revision: 'next' }, doc)).toThrow()
  expect(() => replay(record, { ...doc, versions: versions.slice(1) })).toThrow()
  expect(() => replay(record, { ...doc, versions: [...second, { ...versions[2], restored: 1 }] })).toThrow()
})
it('refuses obsolete bases, empty fields and administrative metadata', () => {
  for (const patch of [{ it: '' }, { it: 'Spiegazione' }, { approved: true }]) {
    expect(() => revise(first, record, 1, patch, 'change')).toThrow()
  }
  expect(() => revise(first, record, 0, { it: 'Updated' }, 'change')).toThrow()
  expect(() => revise(first, record, 1, { it: 'Updated' }, ' ')).toThrow()
})
it('finds old drafts without mixing them with the updated text or other browser data', () => {
  const keys = ['polyglotta.drafts.v1.a@r', 'polyglotta.drafts.v1.a@r.working', 'different']
  const storage = {
    length: keys.length,
    key: (i: number) => keys[i],
    getItem: (k: string) => (k === keys[0] ? JSON.stringify(versions) : k === keys[1] ? '[]' : 'secret'),
  }
  const result = archive(storage, new Map([['a', { ...record, revision: 'new' }]]))
  expect(result).toHaveLength(1)
  expect(result[0].record).toEqual({ id: 'a', revision: 'r' })
  expect(result[0].versions).toEqual(versions)
})

it('supports exercise title, multi-blank syncing/validation, and optional revision meta', () => {
  const ex = {
    id: 'mg-1',
    revision: 'rev1',
    type: 'Pratica',
    prompt: 'She ___ here.',
    answer: 'is',
    alternative: 'are',
    it: 'Spiegazione',
  }
  const v1 = revise([], ex, 0, { title: 'Pronome e verbo' }, 'Aggiungo titolo', null, {
    verdict: 'Sembra corretto',
    editorialNote: 'Nota opzionale',
  })
  expect(v1[0].values.title).toBe('Pronome e verbo')
  expect(v1[0].verdict).toBe('Sembra corretto')
  expect(v1[0].editorialNote).toBe('Nota opzionale')

  // Multi-blank requires matching blanks JSON with non-empty accept arrays
  expect(() =>
    revise(v1, ex, 1, { prompt: 'She ___ and he ___.', blanks: '[]' }, 'Due spazi vuoti'),
  ).toThrow()

  const blanks = JSON.stringify([
    { accept: ['went', 'walked'], options: ['went', 'go'] },
    { accept: ['stayed'] },
  ])
  const v2 = revise(v1, ex, 1, { prompt: 'She ___ and he ___.', blanks }, 'Passato composto', null, {
    verdict: 'Da correggere',
    basedOn: 0,
  })
  expect(v2[1].values.answer).toBe('went / walked | stayed')
  expect(v2[1].values.alternative).toBe('went · go')
  expect(v2[1].basedOn).toBe(0)

  const mgDoc = { format: 'polyglotta-versions-1', record: ex, versions: v2, working: [] }
  expect(replay(ex, mgDoc).rows).toEqual(v2)
})

it('preserves record title when an older saved version omits it', () => {
  const ex = {
    id: 'sp-exam-2',
    revision: '47842e6a',
    type: 'Finale',
    title: 'Sostituire il soggetto con un pronome',
    prompt: 'My coat is blue. ___ is on the bed.',
    answer: 'It',
    alternative: 'They',
    it: 'Spiegazione originale',
  }
  const legacyLog = [
    {
      sequence: 1,
      record: ex.id,
      revision: ex.revision,
      at: new Date().toISOString(),
      values: {
        prompt: ex.prompt,
        answer: 'It',
        alternative: 'They',
        it: 'Spiegazione aggiornata',
      },
      changes: ['it'],
      reason: 'Vecchia versione senza campo title',
      restored: null,
    },
  ]
  const v2 = revise(legacyLog, ex, 1, { answer: 'It / That' }, 'Aggiungo variante')
  expect(v2[1].values.title).toBe('Sostituire il soggetto con un pronome')
  expect(v2[1].values.answer).toBe('It / That')

  // latestRecordView also preserves record.title when missing or blank in localStorage
  const key = 'polyglotta.drafts.v1.' + ex.id + '@' + ex.revision
  const prevStorage = globalThis.localStorage
  try {
    globalThis.localStorage = {
      getItem: (k: string) => (k === key ? JSON.stringify([{ ...legacyLog[0], values: { ...legacyLog[0].values, title: '' } }]) : null),
    } as Storage
    const view = latestRecordView(ex)
    expect(view.record.title).toBe('Sostituire il soggetto con un pronome')
    expect(view.versionCount).toBe(1)
  } finally {
    globalThis.localStorage = prevStorage
  }
})

it('computes word-level LCS diffs safely across punctuation, RTL text, and oversized inputs', () => {
  expect(diffWords('Same text', 'Same text')).toEqual([{ type: 'same', text: 'Same text' }])
  expect(diffWords('', '')).toEqual([])
  expect(diffWords('', 'Added')).toEqual([{ type: 'ins', text: 'Added' }])
  expect(diffWords('Removed', '')).toEqual([{ type: 'del', text: 'Removed' }])

  expect(diffWords('She is here', 'She was here')).toEqual([
    { type: 'same', text: 'She ' },
    { type: 'del', text: 'is' },
    { type: 'ins', text: 'was' },
    { type: 'same', text: ' here' },
  ])

  expect(diffWords('Hello world', 'Hello brave world')).toEqual([
    { type: 'same', text: 'Hello ' },
    { type: 'ins', text: 'brave ' },
    { type: 'same', text: 'world' },
  ])

  expect(diffWords('One two three', 'One three')).toEqual([
    { type: 'same', text: 'One ' },
    { type: 'del', text: 'two ' },
    { type: 'same', text: 'three' },
  ])

  expect(diffWords('Wait, stop!', 'Wait, go!')).toEqual([
    { type: 'same', text: 'Wait, ' },
    { type: 'del', text: 'stop' },
    { type: 'ins', text: 'go' },
    { type: 'same', text: '!' },
  ])

  // Mixed Arabic/RTL text with combining diacritics
  expect(diffWords('Hello مَرْحَبًا world', 'Hello أَهْلًا world')).toEqual([
    { type: 'same', text: 'Hello ' },
    { type: 'del', text: 'مَرْحَبًا' },
    { type: 'ins', text: 'أَهْلًا' },
    { type: 'same', text: ' world' },
  ])

  // Oversized input guard (a.length * b.length > 60000) falls back safely
  const largeA = Array.from({ length: 130 }, (_, i) => `old${i}`).join(' ')
  const largeB = Array.from({ length: 130 }, (_, i) => `new${i}`).join(' ')
  expect(diffWords(largeA, largeB)).toEqual([
    { type: 'del', text: largeA },
    { type: 'ins', text: largeB },
  ])
  expect(diffWords(largeA, largeA)).toEqual([{ type: 'same', text: largeA }])
})
