import { it, expect } from 'vitest'
import { assess, finalQueue, sample } from '../../../scripts/studio/assessment.js'
import { mergeProgress } from '../../../scripts/studio/session.js'

type Question = { level: string; id: string; slug: string; options: number[] }
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const bank = Object.fromEntries(
  levels.map((level) => [
    level,
    Array.from({ length: 60 }, (_, i) => ({
      slug: 'topic-' + (i % 20),
      id: level + i,
      options: ['yes', 'no'],
      answer: 0,
    })),
  ]),
)
const reverse = <T>(values: T[]) => values.toReversed()
it('samples all levels without replacement, spreads topics and shuffles choices', () => {
  const questions: Question[] = sample(bank, 30, reverse)
  expect(new Set(questions.map((q) => q.id)).size).toBe(180)
  for (const level of levels) {
    const rows = questions.filter((q) => q.level === level)
    expect(rows.length).toBe(30)
    expect(new Set(rows.map((q) => q.slug)).size).toBe(20)
    expect(rows[0]!.options).toEqual([1, 0])
  }
  expect(() => sample(bank, 61, reverse)).toThrow()
})
it('places at the first gap, respects the pass boundary and distinguishes mastery', () => {
  const questions: Question[] = sample(bank, 30, reverse)
  const answers = questions.map((q) => (q.level === 'B2' ? -1 : 0))
  expect(assess(levels, questions, answers).next).toBe('B2')
  expect(assess(levels, questions, answers).results[3].review).toHaveLength(20)
  expect(assess(levels, questions, answers.fill(0)).next).toBeNull()
  expect(assess(levels, questions, answers.fill(-1, 0, 6)).next).toBeNull()
  expect(assess(levels, questions, answers.fill(-1, 0, 7)).next).toBe('C2')
  expect(() => assess(levels, questions, [])).toThrow()
})
it('keeps dedicated exam items and spreads the additional questions over lessons', () => {
  for (const count of [20, 25, 32, 33, 34, 36]) {
    const path = Array.from({ length: count }, (_, i) => ({ slug: 't' + i, chapter: 'a' }))
    const lessons = Object.fromEntries(
      path.map(({ slug }) => [
        slug,
        { questions: Array.from({ length: 8 }, (_, i) => ({ id: slug + '-' + i, family: i % 4 })) },
      ]),
    )
    const queue = finalQueue(path, lessons, reverse)
    expect(queue).toHaveLength(100)
    expect(new Set(queue.map((q) => JSON.stringify([q.slug, q.index, q.id]))).size).toBe(100)
    expect(queue.filter((q) => q.index !== undefined)).toHaveLength(count * 2)
    for (const result of ['100 / 100', count * 2 + ' / ' + count * 2]) {
      const json = JSON.stringify({
        format: 'polyglotta-en-a1-1',
        tests: { final: result },
        pending: [],
        attempts: {},
        scores: {},
      })
      expect(
        mergeProgress({ attempts: {}, scores: {}, tests: {}, pending: [] }, json, path, lessons).tests.final,
      ).toBe(result)
    }
  }
})
it('mixes ten written corrections and twenty choices without repeating a topic when possible', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ slug: 'lesson-' + i, id: 'q' + i, options: [0, 1] }))
  const written = items.map(({ slug, id }) => ({ slug, id: 'w' + id, accept: ['text'] }))
  const test = sample({ A1: [...items, ...written] }, 30, reverse, 10) as Question[]
  expect(test.filter((q) => q.options.length === 0)).toHaveLength(10)
  expect(new Set(test.map((q) => q.slug)).size).toBe(30)
})

it('requires written evidence and credits only sampled topics in flawless chapters', () => {
  const rows = Array.from({length:30},(_,i)=>({level:'A1',slug:'s'+i,chapter:'c'+(i%3),answer:true,accept:i<10?['x']:null}))
  const answers=rows.map((_,i)=>i>=3)
  expect(assess(['A1'],rows,answers).next).toBe('A1')
  answers[0]=true
  answers[10]=answers[11]=false
  const report=assess(['A1'],rows,answers)
  expect(report.next).toBeNull()
  expect(report.results[0].credited).toHaveLength(10)
  answers[14]=false
  expect(assess(['A1'],rows,answers).next).toBe('A1')
})

it('samples even a single-lesson chapter and restores only the active level from a collection', () => {
  const items = Array.from({length:10},(_,i)=>({slug:'s'+i,chapter:i?'large':'small',id:'q'+i}))
  expect(sample({A1:items},2,reverse).map((q:{chapter:string})=>q.chapter)).toContain('small')
  const state={scores:{},tests:{},attempts:{},pending:[]}
  const courses={a1:{...state,format:'polyglotta-en-a1-1',scores:{s:'8 / 10'}}}
  const file=JSON.stringify({format:'polyglotta-progress-collection-1',courses})
  const path=[{slug:'s',chapter:'first'}]
  const lessons={s:{questions:[]}}
  expect(mergeProgress(state,file,path,lessons).scores.s).toBe('8 / 10')
  expect(()=>mergeProgress(state,file,path,lessons,'a2')).toThrow()
})
