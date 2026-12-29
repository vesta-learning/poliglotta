import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { caricaCorso } from '@poliglotta/content'
import { correggi, estraiSoluzione } from '@poliglotta/core'
import { practice, chunks, backup, mergeProgress, previewProgressImport, reviewQueue } from '../../../scripts/studio/session.js'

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
  it('omits vocab when empty, preserves scalar vocab with local winning conflicts, and rejects malformed vocab', () => {
    expect(JSON.parse(backup(state))).not.toHaveProperty('vocab')
    expect(JSON.parse(backup(state,'a1','en',{}))).not.toHaveProperty('vocab')

    const withVocab = backup(state,'a1','en',{hello:true,count:2,note:'ok'})
    const parsed = JSON.parse(withVocab)
    expect(parsed.vocab).toEqual({hello:true,count:2,note:'ok'})

    // Legacy backup without vocab still merges cleanly without adding vocab
    const legacyMerged = mergeProgress(state,backup(state),path,lessons)
    expect(legacyMerged).not.toHaveProperty('vocab')

    // Local wins conflicts for vocab
    const local = {...state,vocab:{hello:false,localOnly:'yes'}}
    const merged = mergeProgress(local,withVocab,path,lessons)
    expect(merged.vocab).toEqual({hello:false,count:2,note:'ok',localOnly:'yes'})

    // Malformed vocab types are rejected
    for (const badVocab of [null,[], 'bad', {nested:{a:1}}, {empty:null}]) {
      expect(()=>mergeProgress(state,JSON.stringify({...JSON.parse(backup(state)),vocab:badVocab}),path,lessons)).toThrow()
    }
  })
  it('previews progress imports accurately without mutating state', () => {
    const multiPath = [{slug:'demo',chapter:'First'},{slug:'extra',chapter:'First'}]
    const multiLessons = {demo:{questions:[{id:'one'}]},extra:{questions:[{id:'two'}]}}
    const local = {
      scores:{demo:'8 / 10'},
      tests:{},
      attempts:{one:2},
      pending:['demo'],
      vocab:{hello:false},
    }
    const localSnapshot = structuredClone(local)
    const incoming = backup(
      {scores:{demo:'7 / 10',extra:'9 / 10'},tests:{First:'4 / 8'},attempts:{one:1,two:3},pending:['demo','extra']},
      'a1','en',
      {hello:true,world:'ciao'}, {episode:true}
    )
    expect(mergeProgress(local,incoming,multiPath,multiLessons).listening).toEqual({episode:true})
    expect(()=>previewProgressImport(local,incoming.replace('"episode":true','"episode":42'),multiPath,multiLessons)).toThrow()
    const preview = previewProgressImport(local,incoming,multiPath,multiLessons)
    expect(preview).toEqual({
      format:'polyglotta-en-a1-1',
      newScores:1,
      keptScores:1,
      newTests:1,
      keptTests:0,
      newAttempts:1,
      newPending:1,
      newVocab:1,
      newListening: 1,
      keptVocab:1,
      hasChanges:true,
    })
    expect(local).toEqual(localSnapshot)

    const noopPreview = previewProgressImport(local,backup(local,'a1','en',local.vocab),multiPath,multiLessons)
    expect(noopPreview).toEqual({
      format:'polyglotta-en-a1-1',
      newScores:0,
      keptScores:1,
      newTests:0,
      keptTests:0,
      newAttempts:0,
      newPending:0,
      newVocab:0,
      newListening: 0,
      keptVocab:1,
      hasChanges:false,
    })
  })
})

describe('studio UI strings', () => {
  it('references /api/contrib/guide in all 15 locales and removes /api/agent/translations', () => {
    const uiStrings = readFileSync('dist/contribute/index.html','utf8')
    expect(readFileSync('scripts/studio/client.js','utf8')).toContain("sitePrefix+'contribute/index.html'")
    expect(uiStrings).not.toContain('/api/agent/translations')
    expect(uiStrings).not.toContain('translations:read/write')
    expect(uiStrings).toContain('GET  https://staff.poliglotta.org/api/contrib/guide')
    expect(uiStrings).toContain('contrib:read · contrib:write · votes:write')
  })
})
