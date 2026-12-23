import { describe, expect, it } from 'vitest'
import { caricaCorso } from '@poliglotta/content'
import { correggi, estraiSoluzione } from '@poliglotta/core'
import { practice, chunks, backup, mergeProgress, reviewQueue } from '../../../scripts/studio/session.js'

function permutations(parts: string[]): string[][] {
  if (parts.length === 0) return [[]]
  return parts.flatMap((first, i) =>
    permutations(parts.filter((_, n) => n !== i)).map(tail => [first,...tail]))
}

describe('A1 practice', () => {
  it('can construct and grade every intended answer, including every tile set', async () => {
    const {catalogo: course} = await caricaCorso('content','en','it')
    const formats = new Set<string>()
    for (const [slug, pool] of course!.pools) {
      if (course!.items.get(slug)?.level !== 'A1') continue
      const first = practice(pool.questions, {})
      const attempts = Object.fromEntries(first.map(q => [q.id,1]))
      const second = practice(pool.questions, attempts)
      expect(first).toHaveLength(10)
      expect(second.some(q => attempts[q.id])).toBe(false)
      for (const q of pool.questions) {
        formats.add(q.type==='gap'?q.task ?? 'gap':q.type)
        const grade = (answer: string|number) =>
          correggi(q,estraiSoluzione(q),answer,course!.lingua.normalization).corretto
        if (q.type==='mcq') {
          expect(q.options.map((_,i)=>grade(i)).filter(Boolean)).toHaveLength(1)
        } else if (q.type==='multi-gap') {
          continue
        } else {
          for (const accepted of q.accept) {
            expect(grade(q.type==='error-id'?q.wrong_token+':'+accepted:accepted),q.id).toBe(true)
          }
          expect(grade(''),q.id).toBe(false)
          if (q.type==='gap' && q.task==='order') {
            const parts = chunks(q.prompt)
            expect(parts.length).toBeLessThanOrEqual(6)
            expect(permutations(parts).some(order => grade(order.join(' '))),q.id).toBe(true)
            expect(grade(parts.join(' ')),q.id).toBe(false)
          }
        }
      }
    }
    expect([...formats].sort()).toEqual(['error-id','gap','mcq','order','transform'])
  })
})

describe('local progress', () => {
  const path = [{slug:'demo',chapter:'First'}]
  const lessons = {demo:{questions:[{id:'one'}]}}
  const state = {scores:{demo:'7 / 10'},tests:{},attempts:{one:3},pending:['demo']}
  it('merges a portable summary idempotently and keeps personal responses on device', () => {
    const session = {...state,run:{answers:['private']}}
    const file = backup(session)
    expect(file).not.toContain('private')
    const local = {...state,scores:{demo:'8 / 10'},attempts:{one:1}}
    const merged = mergeProgress(local,file,path,lessons)
    expect(merged).toEqual({...local,attempts:{one:3}})
    expect(mergeProgress(merged,file,path,lessons)).toEqual(merged)
  })
  it('refuses invalid scores, unknown lessons and incompatible data', () => {
    for (const bad of [{scores:{demo:'11 / 10'}},{pending:['unknown']},{attempts:{one:-1}},
      {tests:{First:'6 / 2'}},{format:'other'}]) {
      expect(()=>mergeProgress(state,JSON.stringify({...JSON.parse(backup(state)),...bad}),path,lessons)).toThrow()
    }
  })
  it('requires a clean review to retire a topic, without losing other topics', () => {
    const run = {mode:'review',queue:[{slug:'a'},{slug:'a'},{slug:'b'},{slug:'b'}],
      answers:[{ok:true},{ok:false},{ok:true},{ok:true}]}
    expect(reviewQueue(['a','b','c'],run)).toEqual(['c','a'])
    expect(reviewQueue(['a','b','c'],{...run,mode:'chapter'})).toEqual(['a','b','c'])
  })
})
