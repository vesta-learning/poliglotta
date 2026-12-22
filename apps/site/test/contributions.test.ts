import { it, expect } from 'vitest'
import { mergeIdeas, adviceFor, journal, restoreInbox } from '../../../scripts/studio/contributions.js'
import { vi } from 'vitest'

const proposal = { uid: crypto.randomUUID(), id: 'lesson', revision: 'a', text: 'Alternative', vote: 1 }
const index = new Map([['lesson', { revision: 'a' }]])
const doc = { format: 'polyglotta-ideas-1', items: [proposal] }
it('deduplicates, skips stale versions and refuses conflicting IDs atomically', () => {
  const existing = [proposal]
  expect(mergeIdeas(existing, { ...doc, items: [proposal, { ...proposal, revision: 'b' }] }, index)).toEqual({
    items: existing,
    duplicates: 1,
    stale: 1,
  })
  expect(() =>
    mergeIdeas(
      existing,
      {
        ...doc,
        items: [
          { ...proposal, uid: crypto.randomUUID() },
          { ...proposal, vote: -1 },
        ],
      },
      index,
    ),
  ).toThrow()
  expect(existing).toHaveLength(1)
  expect(() => mergeIdeas([], { ...doc, items: [{ ...proposal, vote: 42 }] }, index)).toThrow()
  expect(mergeIdeas([], { ...doc, items: [{ ...proposal, approved: true }] }, index).items).toEqual(existing)
})
it('binds advisory opinions to exact text and drops privileges', () => {
  const reply = {
    ...proposal,
    format: 'polyglotta-advice-1',
    opinion: 'support',
    reason: 'OK',
    approved: true,
  }
  expect(adviceFor(proposal, reply)).toEqual({ opinion: 'support', reason: 'OK' })
  for (const patch of [
    { text: 'other' },
    { vote: 0 },
    { opinion: 'approve' },
    { reason: '' },
    { revision: 'b' },
  ]) {
    expect(() => adviceFor(proposal, { ...reply, ...patch })).toThrow()
  }
})
it('keeps unsaved drafts available for export on a storage conflict', () => {
  let raw = '[]'
  vi.stubGlobal('localStorage', {
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value
    },
  })
  try {
    const warn = vi.fn()
    const a = journal('key', warn),
      b = journal('key', warn)
    expect(a.write([proposal])).toBe(true)
    expect(b.write(['unsaved'])).toBe(false)
    expect(b.read()).toEqual(['unsaved'])
    expect(JSON.parse(raw)).toEqual([proposal])
    expect(warn).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
it('restores votes and AI notes only for current unique records', () => {
  const entry = { ...proposal, support: -1, advice: [{ opinion: 'uncertain', reason: 'Context' }] }
  const data = { format: 'polyglotta-inbox-1', items: [entry] }
  expect(restoreInbox(data, index)).toEqual([entry])
  expect(() => restoreInbox(data, new Map())).toThrow()
  expect(() => restoreInbox({ ...data, items: [entry, entry] }, index)).toThrow()
  expect(() => restoreInbox({ ...data, items: [{ ...entry, support: 3 }] }, index)).toThrow()
})
