import {expect,it} from 'vitest'
import {packetScope,editorialReport,studyReport,observe,evidence,planReviews,undoReviews} from '../../../scripts/studio/scorecard.js'
import {backup,mergeProgress} from '../../../scripts/studio/session.js'

const path=[{slug:'example',chapter:'One'}]
const questions=[{id:'one',family:'a'},{id:'two',family:'a'},{id:'three',family:'b'}]
const lessons={example:{questions}}
function empty(){
  return {scores:{},tests:{},pending:[],attempts:{} as Record<string,number>}
}
it('separates stale, unread, favourable and disputed judgements without exporting comments',()=>{
  const records=['1','2','3','4'].map(id=>({slug:'example',level:'A2',id,revision:'new'}))
  const report=editorialReport(records,path,{
    '1@old':{status:'Sospendere'},'2@new':{status:'Sembra corretto'},
    '3@new':{status:'Ambiguo',note:'private'},'4@new':{status:'Da leggere',note:'private'}})
  expect(report).toMatchObject({total:4,read:2,open:1,stale:1})
  expect(report.levels[0]?.chapters[0]).toMatchObject({chapter:'One',read:2,open:1})
  expect(JSON.stringify(report)).not.toContain('private')
})
it('prioritises interrupted sessions, review, chapter tests, the next lesson and the final',()=>{
  const next=(extra:object)=>studyReport(path,lessons,{...empty(),...extra}).action
  const scores={example:'7 / 10'}
  expect(next({})).toBe('lesson')
  expect(next({scores})).toBe('chapter')
  expect(next({scores,tests:{One:'2 / 2'}})).toBe('final')
  expect(next({scores,tests:{One:'2 / 2',final:'2 / 2'}})).toBe('done')
  expect(next({scores,pending:['example']})).toBe('review')
  expect(next({run:{},pending:['example']})).toBe('resume')
})
it('counts distinct frames and only new variants at least seven days later',()=>{
  const state=empty()
  const day=86400000
  observe(state,'one',false,day)
  state.attempts.one=1
  observe(state,'one',true,9*day)
  observe(state,'two',true,8*day)
  state.attempts.two=1
  expect(studyReport(path,lessons,state).chapters[0]).toMatchObject({seen:2,frames:1,groups:2})
  const restored=mergeProgress(empty(),backup(state),path,lessons)
  expect(evidence(questions,restored)).toEqual({first:{correct:0,total:1},delayed:{correct:1,total:1}})
  restored.first.two.at--
  expect(evidence(questions,restored).delayed.total).toBe(0)
  delete restored.first.one
  expect(evidence(questions,restored).first.total).toBe(0)
})
it('limits the sample to the latest 20 and ignores old attempts with no evidence',()=>{
  const state=empty()
  const pool=Array.from({length:25},(_,i)=>({id:String(i)}))
  for(const [i,q] of pool.entries()){
    observe(state,q.id,i>=5,i+1)
    state.attempts[q.id]=1
  }
  expect(evidence(pool,state).first).toEqual({correct:20,total:20})
  expect(evidence(pool,{attempts:state.attempts}).first.total).toBe(0)
})
it('rejects inconsistent observations and discards unrecognised fields on import',()=>{
  const restore=(first:object)=>mergeProgress(empty(),JSON.stringify({...JSON.parse(backup(empty())),attempts:{one:1},first}),path,lessons)
  for(const first of [{one:{at:-1,ok:true}},{one:{at:1,ok:'true'}},{two:{at:1,ok:true}},{x:{at:1,ok:true}}]){
    expect(()=>restore(first)).toThrow()
  }
  expect(restore({one:{at:1,ok:false,text:'private'}}).first).toEqual({one:{at:1,ok:false}})
})

it('separates conflicts and can reverse a batch of 100 without losing later edits',()=>{
  const records=Array.from({length:102},(_,i)=>({id:String(i),revision:'a'}))
  const ids=new Map(records.map(r=>[r.id,r]))
  const incoming={status:'Sospendere',note:'check'}
  const local={status:'Ambiguo',note:'retain'}
  const notes:Record<string,typeof local>={'0@a':local,'1@a':incoming}
  const doc={format:'polyglotta-reviews-1',notes:{...Object.fromEntries(records.map(r=>[r.id+'@a',incoming])),
    '0@old':incoming,'unknown@a':incoming}}
  const plan=planReviews(doc,ids,notes)
  expect(plan).toMatchObject({stale:1,unknown:1,duplicates:1,conflicts:[{id:'0',local,incoming}]})
  expect(Object.keys(plan.updates)).toHaveLength(100)
  Object.assign(notes,plan.updates)
  notes['55@a']={...local}
  expect(undoReviews(notes,plan.updates)).toBe(99)
  expect(notes).toEqual({'0@a':local,'1@a':incoming,'55@a':local})
  expect(undoReviews(notes,plan.updates)).toBe(0)
})
it('rejects a malformed batch before any writes',()=>{
  const notes={}
  const ids=new Map(['x','y'].map(id=>[id,{id,revision:'r'}]))
  expect(()=>planReviews({format:'polyglotta-reviews-1',notes:{
    'x@r':{status:'Ambiguo',note:'x'},'y@r':null}},ids,notes)).toThrow()
  expect(notes).toEqual({})
})

it('imports application outcomes without free text and keeps local results',()=>{
  const entry={revision:'1234567890abcdef',ok:false}
  const doc={...empty(),applications:{example:{...entry,freeText:'hidden'}}}
  const restored=mergeProgress(empty(),backup(doc),path,lessons)
  expect(restored.applications).toEqual({example:entry})
  const local={...empty(),applications:{example:{...entry,ok:true}}}
  expect(mergeProgress(local,backup(doc),path,lessons)).toEqual(local)
  expect(()=>mergeProgress(empty(),backup({...doc,applications:{unknown:entry}}),path,lessons)).toThrow()
})

it('rejects mixed chapter packets and tolerates unchanged items in an older packet',()=>{
  const packet={level:'B1',chapter:'One',id:'b1-first',revision:'new'}
  const curriculum=[{level:'B1',chapter:'One',slug:'a'},{level:'B1',chapter:'Two',slug:'b'}]
  const ids=new Map([['first',{slug:'a'}],['second',{slug:'b'}]])
  const old={packet:{...packet,revision:'old'},notes:{'first@123':{}}}
  expect(packetScope(old,[packet],curriculum,ids)).toContain('versione diversa')
  expect(()=>packetScope({...old,notes:{'second@123':{}}},[packet],curriculum,ids)).toThrow()
  expect(()=>packetScope(old,[],curriculum,ids)).toThrow()
  expect(packetScope({notes:{}},[],curriculum,ids)).toBe('')
})
