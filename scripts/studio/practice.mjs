import {itemFeedback} from './item-feedback.js'
// Fixed ordered lists keep an exercise ID associated with its original variant.
// Append or version a list instead of reordering existing entries.
const words = {
  '@': ['Ravi','Nora','Alice','Max','Daniel','Bea','Omar','Lina'],
  '%': ['teachers','nurses','artists','coaches','engineers','reporters','students','designers'],
  '#': ['museum','library','theatre','school','hotel','gallery','restaurant','cinema'],
  '&': ['Lisbon','Berlin','Dublin','Madrid','Vienna','Oslo','Paris','London'],
  '^': ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','New Year’s Day'],
  '*': ['report','letter','proposal','document','statement','agreement','contract','memo'],
}
export const variants = {A2:4,B1:5,B2:5,C1:6,C2:5}
const chapters = {
  A2:['Stories','Plans','Comparisons','Requests and obligations','Experience','Adding detail','Sentence structure'],
  B1:['Time and memory','Hypotheses','Reporting','Description','Linking ideas','Words and patterns'],
  B2:['Alternative pasts','Aspect','Perspective','Condensing ideas','Argument','Word order and complements'],
  C1:['Focus','Compression','Stance','Cohesion','Syntax'],
  C2:['Precision','Reformulation','Register and voice','Text control'],
}
const titles={
  'past-be':'Was and were', 'time-order':'Telling a story in sequence', 'place-at-in':'At or in?',
  'relative-basic':'Who and which', 'phrasal-intro':'Separable phrasal verbs',
  'indefinite-place':'Somewhere, anywhere and nowhere', 'reason-result':'So … that and such … that',
  'tags':'Question tags', 'articles-generic':'Talking about a whole class',
  'past-criticism':'Should have and shouldn’t have', 'causative-bare':'Make and let',
  'passive-two-objects':'Two objects in the passive', 'complex-np':'Complex noun phrases',
  'agreement-complex':'Agreement in complex subjects','bound-relatives':'Some of whom, all of which',
  'cohesion-rewrite':'Restoring omitted words',
  'reference-repair':'Clarifying pronoun references', 'precision-edit':'Correlation and causation',
  'integrated-rewrite':'Rewriting without distorting a claim'
}
function parse(line) {
  const match = /^([^\[\]]*)\[([^\]]+)\]([^\[\]]*)$/.exec(line)
  if (!match) throw Error('Invalid exercise: '+line)
  const [,left,inner,right]=match
  const choices=inner.split('/')
  if (choices.length<2) throw Error('Invalid exercise: '+line)
  const seen=new Set()
  for (const c of choices) {
    if (!c || c.trim()!==c || seen.has(c.toLowerCase())) throw Error('Invalid options in: '+line)
    seen.add(c.toLowerCase())
  }
  return [left+'___'+right,...choices]
}
function expand(text,n) {
  return text.replace(/[@%#&^*]/g,s=>words[s][n])
}
function makeQuestion(slug,level,line,i,n,rule,lang,cue) {
  const [stem,correct,...wrongs]=parse(expand(line,n))
  const wrong=wrongs[0]
  rule=cue?cue[lang]:itemFeedback(slug,stem,correct,wrong,rule,lang)
  const full=stem.replace('___',correct)
  const family=slug+'-f'+(i+1)
  const q={id:family+'-'+(n+1),family,tests:slug,status:'draft',explanation:full+' — '+rule}
  const bad=stem.replace('___',wrong)
  // Keep the entire context visible for judgements about meaning, register
  // or multiple sentences. A valid alternative may express a different claim.
  const semantic=(level==='C2' && i<6) || /:|→|[.?!]\s/.test(stem) ||
    ['adjective-order','mandative','hedging','reciprocal','modal-nuance','verb-meaning'].includes(slug)
  const format=(n+i)%5
  const bare=/^[a-zA-Z'-]+$/
  if (format===3 && !semantic && bare.test(correct) && bare.test(wrong) && !stem.includes(':')) {
    const wrong_token=stem.split('___')[0].trim().split(/\s+/).filter(Boolean).length
    const punctuation=bad.split(/\s+/)[wrong_token].slice(wrong.length)
    return {...q,type:'error-id',prompt:bad,wrong_token,accept:punctuation?[correct,correct+punctuation]:[correct]}
  }
  if (format===2 && !semantic && !full.includes("→")) {
    // Preserve each phrase internally. Present each block once, in a different order.
    const tokens=full.split(/\s+/)
    const width=Math.max(1,Math.ceil(tokens.length/5))
    const parts=[]
    for(let k=0;k<tokens.length;k+=width)parts.push(tokens.slice(k,k+width).join(' '))
    const mixed=parts.slice()
    for(let j=mixed.length-1;j>0;j--){
      const k=(i*7+n*3+slug.length+j)%j
      ;[mixed[j],mixed[k]]=[mixed[k],mixed[j]]
    }
    if (mixed.join(' ')!==full) return {...q,type:'gap',task:'order',prompt:mixed.join(' / ')+' → ___',accept:[full]}
  }
  const pairOpts=(n+i+slug.length+Math.floor(n/3))%2?[wrong,correct]:[correct,wrong]
  if (format===4 && !semantic && bare.test(correct) && bare.test(wrong)) {
    return {...q,type:'gap',task:'transform',prompt:stem+' ('+wrong+' → '+correct[0]+'…)',accept:[correct]}
  }
  if (format===1 && !semantic) {
    return {...q,type:'gap',prompt:stem+' ('+pairOpts.join(' / ')+')',accept:[correct]}
  }
  const opts=[correct,...wrongs]
  if (opts.length===2) {
    if ((n+i+slug.length+Math.floor(n/3))%2) opts.reverse()
  } else {
    for (let j=opts.length-1;j>0;j--) {
      const k=(n*5+i*7+slug.length+j*3)%(j+1)
      ;[opts[j],opts[k]]=[opts[k],opts[j]]
    }
  }
  const answer=opts.indexOf(correct)
  const distractors=Object.fromEntries(opts.map((_,idx)=>[idx,rule]).filter(([idx])=>idx!==answer))
  return {...q,type:'mcq',prompt:stem,options:opts,answer,distractors}
}
export function makeLevel(level, curriculum, pilot, source, contrasts, notes, cues) {
  const rows=curriculum.filter(row=>row.level===level)
  const path=rows.map(({slug,chapter})=>({slug,chapter}))
  const chapterNames=chapters[level]
  const lines=source.trim().split(/\r?\n/)
  const size=level==='C2'?12:8
  if(lines.length!==rows.length*size || new Set(path.map(r=>r.chapter)).size!==chapterNames.length) throw Error(level)
  const result={level,path,chapterNames,it:{},en:{},exam:{}}
  const seen=new Set()
  for (const [k,row] of rows.entries()) {
    const {slug,objective,example,prerequisites}=row
    const [id,english]=lines[k*size].split('|')
    if(id!==slug||!english||!lines[k*size+size-1].startsWith('!'))throw Error(slug)
    const targeted=cues?.get(slug)
    if(level==="C2" && targeted?.length!==size-2)throw Error("Missing practice cues for "+slug)
    const frames=lines.slice(k*size+1,k*size+size-1)
    const exam=lines[k*size+size-1].slice(1).split('|').map(parse)
    if(exam.length!==4)throw Error(slug)
    result.exam[slug]=exam
    const samples=[]
    for(const frame of frames){
      for(let n=0;n<variants[level];n++){
        const [stem,a]=parse(expand(frame,n))
        samples.push(stem.replace('___',a))
      }
    }
    for (const text of [...samples,...exam.map(([p,a])=>p.replace('___',a))]) {
      if(seen.has(text))throw Error(slug+' repeated: '+text)
      seen.add(text)
    }
    for(const lang of ['it','en']){
      const rule=lang==='it'?pilot[slug].rule:english
      const questions=frames.flatMap((f,i)=>Array.from({length:variants[level]},(_,n)=>makeQuestion(slug,level,f,i,n,rule,lang,targeted?.[i])))
      const title=lang==='it'?objective:titles[slug] ?? slug.replaceAll('-',' ').replace(/^./,s=>s.toUpperCase())
      result[lang][slug]={slug,title,status:'draft',prerequisites:prerequisites.split(' ').filter(Boolean),
        corpo:[rule,pilot[slug][lang]].filter(Boolean).join('\n\n')+'\n\n> '+example+'\n\n> '+pilot[slug].model+'\n\n'+
          '> '+contrasts[slug]+'\n\n'+notes.get(slug)[lang],questions}
    }
  }
  return result
}

// A1 source IDs are append-only. The first 16 or 12 items in each
// original bank repeat four or two patterns. Other tasks keep their own IDs.
export function a1Families(questions,groups){
  if(groups!==2&&groups!==4)throw Error('Missing A1 family specification')
  const width=groups===4?4:6
  const keys=new Map()
  return questions.map(q=>{
    const number=Number(q.id.split('-').at(-1))
    if(!Number.isInteger(number)||number<1)throw Error(q.id)
    if(number>width*groups)return {...q,family:q.id}
    const family=q.tests+'-base-'+Math.ceil(number/width)
    const answer=q.options?q.options[q.answer]:q.accept[0]
    if(keys.has(family)&&keys.get(family)!==answer)throw Error('Check A1 group: '+family)
    keys.set(family,answer)
    return {...q,family}
  })
}
