import {finalSize} from './assessment.js'
import {validTiming} from './rotation.js'

export const chapterSize = lessons => lessons * 4

// Exam indices 2 and 3 belong exclusively to the level final.
export function chapterQueue(items, exam, lessons, attempts, shuffle) {
  return items.flatMap(({slug}) => {
    const core = (exam[slug] || []).slice(0,2).map((_,index)=>({slug,index,flip:Math.random()<0.5}))
    if (core.length < 2) return core
    const extra = practice(shuffle(lessons[slug].questions), attempts, chapterSize(1)-core.length)
    return [...core,...extra.map(({id})=>({slug,id}))]
  })
}
/** Prefer unseen items, then rotate formats rather than exhausting a single one. */
export function practice(questions, attempts, size=10) {
  const count = q => attempts[q.id] || 0
  const byExposure = Map.groupBy(questions.toSorted((a,b)=>count(a)-count(b)),count)
  const selected = []
  for (const pool of byExposure.values()) {
    if (pool[0].family) {
      // Spread variants across frames, preferring formats not yet practised.
      const remaining=pool.slice()
      const formats=new Map()
      const rounds=new Map()
      const format=q=>q.task||q.type
      const rank=q=>(rounds.get(q.family)||0)*(size+1)+(formats.get(format(q))||0)
      while(remaining.length){
        // Keep the caller's shuffled order for ties.
        const best=remaining.reduce((best,q,i)=>rank(q)<rank(remaining[best])?i:best,0)
        const [item]=remaining.splice(best,1)
        selected.push(item)
        rounds.set(item.family,(rounds.get(item.family)||0)+1)
        formats.set(format(item),(formats.get(format(item))||0)+1)
        if(selected.length===size)return selected
      }
      continue
    }
    const groups = Map.groupBy(pool, q=>q.task || q.type)
    while (groups.size) {
      for (const [format, family] of groups) {
        selected.push(family.pop())
        if (!family.length) groups.delete(format)
        if (selected.length===size) return selected
      }
    }
  }
  return selected
}

export function chunks(prompt) {
  return prompt.split(' → ')[0].split(' / ')
}

export function backup(state, code='a1', course='en') {
  const {scores, tests, attempts, pending, first, applications, schedule}=state
  return JSON.stringify({format:'polyglotta-'+course+'-'+code+'-1', scores, tests, attempts, pending, first, applications, schedule})
}

// Only merge recognised aggregate fields. A file cannot change the active quiz,
// user answers, preferences or course material. Local scores win conflicts.
export function mergeProgress(state, text, path, lessons, code='a1', course='en') {
  const payload = JSON.parse(text)
  const file = payload?.format==='polyglotta-progress-collection-1' ? payload.courses?.[course==='en'?code:(course+'-'+code)] : payload
  const chapters = Map.groupBy(path,x=>x.chapter)
  const ids = new Set(path.flatMap(({slug})=>lessons[slug].questions.map(q=>q.id)))
  const hasLesson = slug => Object.hasOwn(lessons,slug)
  const score = (value,total) => typeof value==='string' &&
    new RegExp('^(0|[1-9][0-9]*) / '+total+'$').test(value) && parseInt(value,10)<=total
  function valid(obj,test) {
    return obj && typeof obj==='object' && !Array.isArray(obj) &&
      Object.entries(obj).every(([key,v])=>test(key,v))
  }
  if (file?.format!=='polyglotta-'+course+'-'+code+'-1' ||
    !valid(file.scores,(key,v)=>hasLesson(key)&&score(v,course==='en'?10:Math.min(10,lessons[key].questions.length))) ||
    !valid(file.tests,(key,v)=>key==='final'?(score(v,path.length*2)||score(v,finalSize(path.length))||score(v,path.length)):
      chapters.has(key)&&((course==='en'&&score(v,chapterSize(chapters.get(key).length)))||score(v,chapters.get(key).length*2)||score(v,chapters.get(key).length))) ||
    !valid(file.attempts,(key,v)=>ids.has(key)&&Number.isSafeInteger(v)&&v>=0&&v<1000000) ||
    (file.schedule!==undefined&&!valid(file.schedule,(slug,v)=>hasLesson(slug)&&validTiming(v))) ||
    (file.applications!==undefined&&!valid(file.applications,(slug,e)=>hasLesson(slug)&&e&&
      typeof e.revision==='string'&&/^[0-9a-f]{16}$/.test(e.revision)&&typeof e.ok==='boolean')) ||
    (file.first!==undefined&&!valid(file.first,(key,e)=>ids.has(key)&&file.attempts[key]>0&&
      e&&Number.isSafeInteger(e.at)&&e.at>0&&e.at<=8640000000000000&&typeof e.ok==='boolean')) ||
    !Array.isArray(file.pending) || !file.pending.every(s=>typeof s==='string'&&hasLesson(s))) {
    throw Error('Invalid progress')
  }
  const attempts = {...state.attempts}
  for (const [id,n] of Object.entries(file.attempts)) attempts[id]=Math.max(attempts[id]||0,n)
  const first={...state.first}
  for(const [id,{at,ok}] of Object.entries(file.first||{})){
    if(!state.attempts[id] || (first[id] && at<first[id].at)) first[id]={at,ok}
  }
  const applications={...state.applications}
  for(const [slug,{revision,ok}] of Object.entries(file.applications||{})){
    applications[slug] ??= {revision,ok}
  }
  const schedule={...state.schedule}
  for(const [slug,{step,at}] of Object.entries(file.schedule||{})){
    if(!schedule[slug]||at>schedule[slug].at)schedule[slug]={step,at}
  }
  return {...state, ...(file.schedule?{schedule}:{}), ...(file.applications?{applications}:{}), ...(file.first||state.first?{first}:{}), attempts, scores:{...file.scores,...state.scores},tests:{...file.tests,...state.tests},
    pending:[...new Set([...state.pending,...file.pending])]}
}

export function reviewQueue(pending, run) {
  const todo=new Set(pending)
  const failed=new Set()
  run.answers.forEach((a,i)=>{
    if (!a.ok) failed.add(run.queue[i].slug)
  })
  if (run.mode==='review') for (const ref of run.queue) todo.delete(ref.slug)
  return [...new Set([...todo,...failed])]
}
