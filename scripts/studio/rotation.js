// Fixed intervals for practice, not a calibrated model of memory.
export const intervals=[1,3,7,14,30]
const day=86400000
export function calendar(schedule={},pending=[],now=Date.now()){
  const ordered=Object.entries(schedule).map(([slug,{at,step}])=>({
    slug,due:at+intervals[step]*day
  })).sort((a,b)=>a.due-b.due||a.slug.localeCompare(b.slug))
  const available=ordered.filter(row=>!pending.includes(row.slug))
  return {
    due:available.filter(row=>row.due<=now).map(row=>row.slug),
    future:available.filter(row=>row.due>now)
  }
}

export function completeSession(state,run,now=Date.now()){
  if(run.recorded || !run.queue.length || run.queue.length!==run.answers.length)return
  run.recorded=true
  state.schedule ??= {}
  const failed=new Set()
  run.answers.forEach((a,i)=>{if(!a.ok)failed.add(run.queue[i].slug)})
  for(const slug of new Set(run.queue.map(r=>r.slug))){
    const old=state.schedule[slug]
    if(failed.has(slug)){
      if(old||run.mode==='practice')state.schedule[slug]={at:now,step:0}
    }else if(run.mode==='scheduled'&&old&&now>=old.at+intervals[old.step]*day){
      state.schedule[slug]={at:now,step:Math.min(old.step+1,intervals.length-1)}
    }else if(run.mode==='review'||(run.mode==='practice'&&!old)){
      state.schedule[slug]={at:now,step:0}
    }
  }
}

export function validTiming(timing){
  return timing && Number.isSafeInteger(timing.at)&&timing.at>0&&timing.at<=8640000000000000-30*day&&
    Number.isInteger(timing.step)&&timing.step>=0&&timing.step<intervals.length
}
