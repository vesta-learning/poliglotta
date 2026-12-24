import {privateDir} from '../../../scripts/studio/private.mjs'
import {attachScenarios, validateSeparation} from '../../../scripts/studio/validate.mjs'
import {correggi} from '@poliglotta/core'
import {practice, chunks, backup, mergeProgress} from '../../../scripts/studio/session.js'
import {it, expect} from 'vitest'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

it('builds a private review index covering every lesson and draft question',()=>{
  execFileSync('python3',['scripts/curriculum.py','--preview'])
  const home=readFileSync('dist/index.html','utf8')
  expect(home).toContain('en/index.html')
  expect(home).not.toMatch(/Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i)
  const directory=readFileSync('dist/en/index.html','utf8')
  for(const code of ['a1','a2','b1','b2','c1','c2'])expect(directory).toContain(code+'/index.html')
  const html=readFileSync(privateDir+'/index.html','utf8')
  const json=html.split('<script type="application/json" id="data">')[1]!.split('</script>')[0]!
  const {records,pilot,curriculum,packets,german}=JSON.parse(json)
  expect(german.records).toHaveLength(20)
  expect(german.curriculum).toHaveLength(10)
  for(const card of german.records){
    expect(card.id).toMatch(/^de-/)
    expect(card.es).toContain('>')
    expect(card.en).toBeTruthy()
    expect(card.it).toBeTruthy()
  }
  expect(packets).toHaveLength(36)
  const distributed=new Set<string>()
  const byId=new Map(records.map((r:{id:string})=>[r.id,r]))
  for(const packet of packets){
    const page=readFileSync(privateDir+'/review/'+packet.id+'.html','utf8')
    const doc=JSON.parse(page.split('<script type="application/json" id="data">')[1]!.split('</script>')[0]!)
    expect(Object.keys(doc).sort()).toEqual(['curriculum','packet','records'])
    expect(doc.packet).toEqual(packet)
    expect(doc.records).toHaveLength(packet.size)
    const members=new Set()
    for(const row of doc.curriculum){
      expect(row.level).toBe(packet.level)
      expect(row.chapter).toBe(packet.chapter)
      members.add(row.slug)
    }
    for(const record of doc.records){
      expect(members.has(record.slug)).toBe(true)
      expect(distributed.has(record.id)).toBe(false)
      expect(record).toEqual(byId.get(record.id))
      distributed.add(record.id)
    }
  }
  expect(distributed.size).toBe(records.length)
  for(const [code,total] of Object.entries({a2:864,b1:990,b2:960,c1:900,c2:1000})){
    const page=readFileSync('dist/en/'+code+'/index.html','utf8')
    const data=JSON.parse(page.split('<script type="application/json" id="data">')[1]!.split('</script>')[0]!)
    const empty={attempts:{},scores:{},tests:{},pending:[]}
    const file=backup(empty,code)
    expect(mergeProgress(empty,file,data.path,data.en,code)).toEqual(empty)
    expect(()=>mergeProgress(empty,file,data.path,data.en)).toThrow()
    expect(Object.keys(data.feedback).length).toBeGreaterThanOrEqual(data.chapterNames.length * 2)
    for(const id of Object.keys(data.feedback)){
      const record=records.find((r:{id:string})=>r.id===id)
      expect(record).toMatchObject({type: Number(id.split('-').at(-1)) < 2 ? 'Capitolo' : 'Finale',...data.feedback[id]})
    }
    expect(Object.keys(data.applications)).toHaveLength(data.path.length)
    for(const {slug} of data.path){
      const item=data.applications[slug]
      expect(item.slug).toBe(slug)
      expect(item.it).not.toBe(item.en)
      expect(item.revision).toMatch(/^[a-f0-9]{16}$/)
    }
    let count=0
    const formats=new Set()
    for(const {slug} of data.path){
      const pool=data.it[slug].questions
      expect(data.exam[slug]).toHaveLength(4)
      const first=practice(pool,{})
      const seen=Object.fromEntries(first.map(q=>[q.id,1]))
      expect(practice(pool,seen).some(q=>seen[q.id])).toBe(false)
      expect(new Set(first.map(q=>q.family)).size).toBe(code==='c2'?10:6)
      for(const [i,q] of pool.entries()){
        count++
        const other=data.en[slug].questions[i]
        expect({...other,explanation:q.explanation,distractors:q.distractors}).toEqual({...q,distractors:q.distractors})
        formats.add(q.task||q.type)
        expect(q.prompt).not.toMatch(/[@%#&^*]/)
        const grade=(value:string|number)=>correggi(q,{...q,distractors:q.distractors||{}},value,data.rules).corretto
        if(q.type==='mcq'){
          expect(grade(q.answer)).toBe(true)
          expect(grade(1-q.answer)).toBe(false)
        }else{
          for(const answer of q.accept){
            expect(grade(q.type==='error-id'?q.wrong_token+':'+answer:answer),q.id).toBe(true)
          }
          if(q.task==='order'){
            const parts:string[]=chunks(q.prompt)
            expect(parts.join(' ')).not.toMatch(/Use the subjunctive|Choose caution|Keep the claim tentative/)
            expect(parts.flatMap(part=>part.split(' ')).sort()).toEqual(q.accept[0].split(' ').sort())
            expect(grade(parts.join(' '))).toBe(false)
          }else expect(q.accept[0].length).toBeLessThanOrEqual(80)
        }
      }
    }
    expect(count).toBe(total)
    expect([...formats].sort()).toEqual(['error-id','gap','mcq','order','transform'])
  }
  const a1=JSON.parse(readFileSync('dist/en/a1/index.html','utf8').split('<script type="application/json" id="data">')[1]!.split('</script>')[0]!)
  expect(Object.keys(a1.feedback)).toHaveLength(16)
  const groups=new Map<string,number>()
  for(const {slug} of a1.path){
    const pool=a1.it[slug].questions
    for(const q of pool)groups.set(q.family,(groups.get(q.family)||0)+1)
    expect(new Set(practice(pool,{}).map(q=>q.family)).size).toBe(10)
  }
  expect(groups.size).toBe(524)
  expect([...groups.values()].filter(n=>n>1)).toHaveLength(92)
  const examples=new Set<string>()
  for(const {slug} of a1.path){
    const quotes=(lang:string)=>a1[lang][slug].corpo.split('\n').filter((s:string)=>s.startsWith('> '))
    expect(quotes('it')).toEqual(quotes('en'))
    for(const text of quotes('it')) examples.add(text.slice(2))
  }
  expect(examples.size).toBe(92)
  for(const {slug} of a1.path){
    for(const q of a1.it[slug].questions){
      expect([...examples].some(text=>q.explanation.startsWith(text)),q.id).toBe(false)
      if(q.type==='gap'&&!q.task){
        for(const answer of q.accept)expect(q.prompt,q.id).not.toContain('('+answer+')')
      }
    }
  }
  expect(Object.keys(pilot)).toHaveLength(146)
  expect(records).toHaveLength(6976)
  for(const card of records){
    expect(card.it?.trim(),card.id).toBeTruthy()
    expect(card.en?.trim(),card.id).toBeTruthy()
  }
  expect(new Set(records.map((r:{id:string})=>r.id)).size).toBe(records.length)
  for(const row of curriculum){
    const cards=records.filter((r:{slug:string})=>r.slug===row.slug)
    expect(cards[0].type).toBe('Lezione')
    expect(cards.length).toBeGreaterThan(1)
    for (const q of cards.slice(1)) {
      expect(q.answer).toBeTruthy()
      expect(q.revision).toMatch(/^[a-f0-9]{16}$/)
    }
  }
},20000)


it('requires exactly one bilingual contextual task per chapter',()=>{
  const courses={A1:{path:[{slug:'rule',chapter:'One'},{slug:'other',chapter:'Two'}]}}
  const one='rule|She ___ here.|is|are|Singolare|Singular'
  const two='other|They ___ here.|are|is|Plurale|Plural'
  for(const source of [one,one+'\n'+one,one+'\n'+two.replace('Plurale|','|'),one+'\n'+two.replace('___','')]){
    expect(()=>attachScenarios(courses,source)).toThrow()
  }
  expect(()=>attachScenarios(courses,one+'\n'+two)).not.toThrow()
})

it('rejects solved test copies even across levels, examples and the writing lab',()=>{
  const questions=[['The milk ___ cold.','is','are'],['My ___','bag','bags'],['One ___','book','books'],['Two ___','men','mans']]
  const a={it:{},en:{},exam:{rule:questions}}
  const other={it:{},en:{},exam:{other:questions}}
  expect(()=>validateSeparation({a},{})).not.toThrow()
  expect(()=>validateSeparation({a,other},{})).toThrow(/overlaps/)
  expect(()=>validateSeparation({a},{lab:{prompt:'The milk ___ cold!',answer:'is'}})).toThrow(/overlaps/)
  expect(()=>validateSeparation({a:{...a,en:{lesson:{corpo:'> THE MILK is cold.',questions:[]}}}},{})).toThrow(/overlaps/)
})
