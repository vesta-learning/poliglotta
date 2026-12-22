import {it,expect} from 'vitest'
import {calendar,completeSession,validTiming} from '../../../scripts/studio/rotation.js'
import {backup,mergeProgress} from '../../../scripts/studio/session.js'
import {studyReport} from '../../../scripts/studio/scorecard.js'

const day=86400000
const state=()=>({schedule:{} as Record<string,{at:number,step:number}>,attempts:{},pending:[],scores:{},tests:{}})
const run=(mode:string,ok=true)=>({mode,queue:[{slug:'a'},{slug:'a'}],answers:[{ok:true},{ok}]})

it('uses exact due times, caps at 30 days and records each session only once',()=>{
  const s=state()
  let now=day
  completeSession(s,run('practice'),now)
  for(const days of [1,3,7,14,30,30]){
    now+=days*day
    expect(calendar(s.schedule,[],now-1).due).toEqual([])
    expect(calendar(s.schedule,[],now).due).toEqual(['a'])
    const r=run('scheduled')
    completeSession(s,r,now)
    completeSession(s,r,now+100*day)
    expect(s.schedule.a?.at).toBe(now)
  }
})
it('prevents early promotion, ignores partial sessions and resets mistakes per topic',()=>{
  const s=state()
  s.schedule.a={step:2,at:day}
  completeSession(s,run('scheduled'),2*day)
  completeSession(s,{...run('scheduled'),answers:[]},9*day)
  expect(s.schedule.a).toEqual({step:2,at:day})
  s.schedule.b={step:1,at:day}
  completeSession(s,{mode:'scheduled',queue:[{slug:'a'},{slug:'b'},{slug:'a'},{slug:'b'}],
    answers:[{ok:true},{ok:true},{ok:false},{ok:true}]},9*day)
  expect(s.schedule).toEqual({a:{step:0,at:9*day},b:{step:2,at:9*day}})
  expect(calendar(s.schedule,['a'],20*day).due).toEqual(['b'])
})
it('keeps scheduled reviews separate from tests and prioritises immediate errors',()=>{
  const s=state()
  completeSession(s,run('final'),day)
  expect(s.schedule).toEqual({})
  completeSession(s,run('review'),day)
  expect(studyReport([],{},s).action).toBe('scheduled')
  expect(studyReport([],{},{...s,pending:['a']}).action).toBe('review')
})
it('imports only valid calendar fields, keeping the latest time and compatibility with old backups',()=>{
  const path=[{slug:'a',chapter:'C'}],lessons={a:{questions:[]}}
  const local=state()
  local.schedule.a={step:2,at:day*2}
  const merge=(schedule:unknown)=>mergeProgress(local,backup({...state(),schedule}),path,lessons)
  for(const item of [{at:day,step:5},{at:day,step:-1},{at:0,step:1},{at:'x',step:3}]){
    expect(validTiming(item)).toBeFalsy()
    expect(()=>merge({a:item})).toThrow()
  }
  expect(()=>merge({other:{at:day,step:1}})).toThrow()
  expect(merge(undefined).schedule).toEqual(local.schedule)
  expect(merge({a:{at:day,step:1}}).schedule).toEqual(local.schedule)
  expect(merge({a:{at:day*3,step:0,note:'x'}}).schedule.a).toEqual({at:day*3,step:0})
})
