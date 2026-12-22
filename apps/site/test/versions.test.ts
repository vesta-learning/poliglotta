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
