import { it, expect } from 'vitest'
import { chapterStages } from '../../../scripts/studio/stages.js'

it('orders parallel chapters by size after satisfying prerequisites and adapts to new lessons and stages', () => {
  const chapters = new Map([
    ['Start', [{ slug: 'a' }]],
    ['Short', [{ slug: 'b' }]],
    ['Long', [{ slug: 'c' }, { slug: 'd' }]],
  ])
  const lessons = {
    a: {},
    b: { prerequisites: ['a'] },
    c: { prerequisites: ['a'] },
    d: {},
    e: {},
    f: {},
    g: { prerequisites: ['b', 'c'] },
  }
  const order = () =>
    chapterStages(chapters, lessons).map(([, entries]: [number, { chapter: string }[]]) =>
      entries.map((row) => row.chapter),
    )
  expect(order()).toEqual([['Start'], ['Long', 'Short']])
  chapters.get('Short')!.push({ slug: 'e' }, { slug: 'f' })
  chapters.set('Next', [{ slug: 'g' }])
  expect(order()).toEqual([['Start'], ['Short', 'Long'], ['Next']])
})
