import { it, expect } from 'vitest'
import { assign, batch, collect } from '../../../scripts/studio/assignments.js'
const rows = ['a', 'b', 'c'].map((id) => ({ uid: id, id, text: 'comment', revision: 'r', vote: 1 }))
const records = new Map(rows.map((x) => [x.id, x]))
const selected = new Set(['b', 'a'])
const open = assign(rows, selected, records, 'codex', 10)
const id = open[0].job.id
const task = batch(open, id, records, 11)
const items = rows
  .slice(0, 2)
  .reverse()
  .map((x) => ({ ...x, opinion: 'support', reason: 'OK', approved: true }))
const reply = { format: 'polyglotta-opinions-1', id, items }
it('binds a batch to its assignment, strips extra fields and consumes it once', () => {
  expect(task.cases).toHaveLength(2)
  expect(() => assign(open, selected, records, 'other', 11)).toThrow()
  const done = collect(open, reply, records, 12)
  expect(done[0].advice[0]).toEqual({ opinion: 'support', reason: 'OK', agent: 'codex', batch: id })
  expect(done[2]).toBe(rows[2])
  expect(() => collect(done, reply, records, 13)).toThrow()
})
it('rejects stale, incomplete, duplicate, revoked, expired and modified batches atomically', () => {
  for (const invalid of [
    [],
    [items[0], items[0]],
    [items[0], { ...items[1], text: 'changed' }],
    [...items, rows[2]],
  ]) {
    expect(() => collect(open, { ...reply, items: invalid }, records, 11)).toThrow()
  }
  expect(() => collect(open, reply, new Map(), 11)).toThrow()
  expect(() => collect(open, reply, records, task.until)).toThrow()
  expect(() =>
    collect(
      open.map((x: {job?: object}) => ({ ...x, job: { ...x.job, state: 'revoked' } })),
      reply,
      records,
      11,
    ),
  ).toThrow()
  expect(open[0].job.state).toBe('open')
})
import { votes, importVotes } from '../../../scripts/studio/ballots.js'
it('compares ballots without changing local votes or multiplying repeated votes', () => {
  const doc = votes([{ ...rows[0], support: 1 }], 'Teacher')
  const result = importVotes(rows, doc, records)
  expect(result[0].ballots).toEqual([{ alias: 'Teacher', support: 1 }])
  expect(result[0]).not.toHaveProperty('support')
  expect(importVotes(result, doc, records)).toEqual(result)
  expect(() => importVotes(result, votes([{ ...rows[0], support: -1 }], 'teacher'), records)).toThrow()
  expect(() => importVotes(rows, doc, new Map())).toThrow()
})
