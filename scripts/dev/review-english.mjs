// Generate a private, reproducible ledger. Structural checks are not editorial sign-off.
import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { privateDir } from '../studio/private.mjs'

async function course(file){
  const html=await readFile(file,'utf8')
  return JSON.parse(html.split('id="data">')[1].split('</script>')[0])
}
const {records,curriculum}=await course(join(privateDir,'index.html'))
const lookup=new Map(records.map(r=>[r.id,r]))
const rows=[]
for(const level of new Set(curriculum.map(r=>r.level))){
  const data=await course(join(privateDir,'en',level.toLowerCase(),'index.html'))
  const tasks=new Map()
  for(const {slug} of data.path){
    for(const q of data.en[slug].questions)tasks.set(q.id,q)
  }
  for(const r of records.filter(r=>r.level===level)){
    const errors=[]
    const check=(condition,label)=>{if(!condition)errors.push(label)}
    check(lookup.get(r.id)===r,'duplicate')
    check(r.revision===data.revisions[r.id],'stale')
    check(r.prompt?.trim()&&r.it?.trim()&&r.en?.trim(),'missing text')
    check(!/\[object Object\]|\bundefined\b|\bTODO\b/.test([r.prompt,r.it,r.en].join(' ')),'placeholder')
    const lesson=r.type==='Lezione'
    if(lesson){
      const samples=text=>text.split('\n').filter(line=>line.startsWith('> ')).join('\n')
      check(samples(r.it)===samples(r.en)&&samples(r.it),'bilingual examples')
    }else{
      check(r.answer?.trim(),'empty answer')
      const options=[r.answer,...(r.alternative?.split(' · ')||[])].map(s=>s.trim().toLowerCase())
      check(options.length===new Set(options).size,'duplicate answer')
    }
    const q=tasks.get(r.id)
    if(q){
      check(q.prompt===r.prompt&&q.explanation===r.en,'prompt or explanation differs')
      if(q.type==='mcq'){
        check(q.options[q.answer]===r.answer,'key')
        check(q.options.filter((_,i)=>i!==q.answer).join(' · ')===r.alternative,'options')
      }else check(q.accept.join(' / ')===r.answer,'accepted variants')
      if(q.type==='error-id'){
        const words=q.prompt.split(/\s+/)
        check(words[q.wrong_token]===r.target,'target')
        check(!q.accept.includes(r.target),'target is correct')
      }
      if(q.task==='order'){
        const tokens=s=>s.split(/\s+/).sort().join(' ')
        check(q.accept.some(answer=>tokens(q.prompt.split(' → ')[0].replaceAll(' / ',' '))===tokens(answer)),'word order')
      }
    }
    const lead=data.en[r.slug].corpo.split('\n')[0]
    const note=lesson?'lesson':r.en===lead?'lesson rule':r.en.endsWith(' — '+lead)?'solution + lesson rule':'other feedback'
    if(!lesson){
      for(const lang of ['it','en']){
        const rule=data[lang][r.slug].corpo.split('\n')[0]
        check(r[lang]!==rule&&!r[lang].endsWith(' — '+rule),'generic '+lang+' feedback')
        check(!/«»|“”|\bnull\b/.test(r[lang]),'missing cue')
      }
    }
    rows.push({level,id:r.id,type:r.type,revision:r.revision,family:q?.family||r.slug,note,errors})
  }
}
const file=join(privateDir,'review-english.json')
await writeFile(file,JSON.stringify(rows,null,2),{mode:0o600})
const problems=rows.filter(r=>r.errors.length)
console.table([...Map.groupBy(rows,r=>r.level)].map(([level,group])=>({
  level,total:group.length,lessons:group.filter(r=>r.note==='lesson').length,
  rule:group.filter(r=>r.note.includes('lesson rule')).length,
  issues:group.filter(r=>r.errors.length).length,
})))
if(problems.length){console.error(problems.slice(0,5));process.exitCode=1}
console.log(file)
