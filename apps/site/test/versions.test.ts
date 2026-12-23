import { it, expect } from 'vitest'
import { revise, replay } from '../../../scripts/studio/versions.js'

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
import { archive } from '../../../scripts/studio/versions.js'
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
