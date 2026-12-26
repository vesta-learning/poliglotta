import {groupBy} from '../ui/compat.js'
import {calendar} from './rotation.js'
// A judgement applies only to the exact revision the reviewer saw.
export const verdicts=['Da leggere','Sembra corretto','Da correggere','Ambiguo','Livello da verificare','Sospendere']
export const token=r=>r.id+'@'+r.revision
export function verdict(r,notes) {
  const value=notes[token(r)]?.status
  return verdicts.includes(value)?value:verdicts[0]
}
export function summarize(records,notes) {
  const counts=Object.fromEntries(verdicts.map(v=>[v,0]))
  for(const record of records) counts[verdict(record,notes)]++
  const total=records.length
  const read=total-counts[verdicts[0]]
  return {total,read,open:read-counts[verdicts[1]],counts}
}
export function editorialReport(records,curriculum,notes) {
  const current=new Set(records.map(token))
  const stale=Object.keys(notes).filter(key=>!current.has(key)).length
  const chapters=new Map(curriculum.map(row=>[row.slug,row.chapter]))
  const levels=Array.from(groupBy(records,r=>r.level),([level,items])=>({
    level,...summarize(items,notes),
    chapters:Array.from(groupBy(items,r=>chapters.get(r.slug)),([chapter,rows])=>({
      chapter,...summarize(rows,notes)
    }))
  }))
  return {format:'polyglotta-editorial-1',...summarize(records,notes),stale,levels}
}

// Group only when the author supplied a family. No inferred results for old attempts.
export function studyReport(path,lessons,state) {
  const byChapter=groupBy(path,r=>r.chapter)
  const chapters=[]
  for(const [chapter,items] of byChapter) {
    const questions=items.flatMap(r=>lessons[r.slug].questions)
    const groups=groupBy(questions,q=>q.family||q.id)
    const seen=questions.filter(q=>state.attempts[q.id]>0).length
    const frames=[...groups.values()].filter(arr=>arr.some(q=>state.attempts[q.id]>0)).length
    const complete=items.filter(r=>state.scores[r.slug]).length
    const pending=items.filter(r=>state.pending.includes(r.slug)).map(r=>r.slug)
    chapters.push({chapter,complete,total:items.length,seen,bank:questions.length,
      frames,groups:groups.size,grouped:questions.every(q=>q.family),pending,test:state.tests[chapter]})
  }
  const next=path.find(r=>!state.scores[r.slug])
  const ready=chapters.find(c=>c.complete===c.total&&!c.test)
  const rotation=calendar(state.schedule,state.pending)
  const action=state.run?'resume':state.pending.length?'review':rotation.due.length?'scheduled':ready?'chapter':next?'lesson':!state.tests.final?'final':'done'
  return {chapters,action,rotation,next:next?.slug,ready:ready?.chapter}
}

// One observation per practice ID. Keep only the first answer and time,
// never the text entered. Previous attempts without evidence remain unknown.
export function observe(state,id,ok,now=Date.now()) {
  if(!state.attempts[id]) {
    state.first ??= {}
    state.first[id]={at:now,ok}
  }
}
export function evidence(questions,state) {
  const groups=groupBy(questions,q=>q.family||q.id)
  const first=[],delayed=[]
  for(const items of groups.values()){
    const tried=items.filter(q=>state.attempts[q.id])
    const events=tried.map(q=>state.first?.[q.id])
    // Older backups may lack observations. Do not invent a first attempt.
    if(!events.length||events.some(e=>!e))continue
    events.sort((a,b)=>a.at-b.at)
    first.push(events[0])
    const later=events.find(e=>e.at-events[0].at>=7*86400000)
    if(later) delayed.push(later)
  }
  function windowScore(events){
    const sample=events.sort((a,b)=>b.at-a.at).slice(0,20)
    return {correct:sample.filter(e=>e.ok).length,total:sample.length}
  }
  return {first:windowScore(first),delayed:windowScore(delayed)}
}

// Validate the whole import before changing any local judgement.
export function planReviews(doc,byId,notes) {
  if(doc?.format!=='polyglotta-reviews-1'||!doc.notes||typeof doc.notes!=='object'||Array.isArray(doc.notes))throw Error('Invalid review file')
  const updates={},conflicts=[]
  let stale=0,unknown=0,duplicates=0
  for(const [id,n] of Object.entries(doc.notes)) {
    const r=byId.get(id.split('@')[0])
    if(!r){unknown++;continue}
    if(id!==token(r)){stale++;continue}
    if(!verdicts.includes(n?.status)||typeof n.note!=='string'||n.note.length>3000)throw Error('Invalid review')
    const incoming={status:n.status,note:n.note}
    const local=notes[id]
    if(!local)updates[id]=incoming
    else if(local.status===incoming.status&&local.note===incoming.note)duplicates++
    else conflicts.push({id:r.id,local,incoming})
  }
  return {updates,conflicts,stale,unknown,duplicates}
}

// note edits replace the object. Only remove the exact entries still owned
// by this batch, even when a later edit restored the original wording.
export function undoReviews(notes,batch) {
  let removed=0
  for(const [id,note] of Object.entries(batch)){
    if(notes[id]===note){delete notes[id];removed++}
  }
  return removed
}

// An offline packet limits distribution and catches accidental mix-ups.
// Its label is not an authenticated reviewer identity.
export function packetScope(doc,packets,curriculum,byId){
  if(!doc?.packet)return ''
  const packet=packets.find(p=>p.id===doc.packet.id)
  if(!packet)throw Error('Unknown chapter')
  const ids=new Set(curriculum.filter(r=>r.level===packet.level&&r.chapter===packet.chapter).map(r=>r.slug))
  for(const key of Object.keys(doc.notes)){
    const row=byId.get(key.split('@')[0])
    if(row&&!ids.has(row.slug))throw Error('Outside chapter')
  }
  return packet.level+' · '+packet.chapter+(doc.packet.revision===packet.revision?'':' · versione diversa, controllo delle singole voci')
}
