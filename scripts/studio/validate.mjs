export function validatePilot(rows, pilot) {
  const expected = rows.filter(r=>r.level!=='A1')
  const prompts = new Set()
  if (Object.keys(pilot).length!==expected.length) throw Error('Pilot size differs from syllabus')
  for (const {slug} of expected) {
    const card = pilot[slug]
    if (card?.status!=='draft' ||
        !['rule','prompt','answer','alternative','task','model'].every(k=>typeof card[k]==='string' && card[k].trim()) ||
        card.prompt.split('___').length!==2 || prompts.has(card.prompt) ||
        card.answer.trim().toLowerCase()===card.alternative.trim().toLowerCase()) {
      throw Error('Check pilot card: '+slug)
    }
    prompts.add(card.prompt)
  }
}

// Compare completed test sentences across levels, including both sides of
// the course boundary. This detects lexical copies, not paraphrases.
export function validateSeparation(courses,pilot) {
  const exposed=new Map()
  const key=s=>s.normalize('NFKC').toLowerCase().replace(/[’']/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
  function remember(text,id){
    if(!text)return
    exposed.set(key(text),id)
    for(const sentence of text.split(/(?<=[.!?])\s+/)) exposed.set(key(sentence),id)
  }
  for(const [slug,card] of Object.entries(pilot)){
    remember(card.prompt.replace('___',card.answer),slug+'-check')
    remember(card.model,slug+'-writing')
  }
  for(const course of Object.values(courses)){
    for(const item of Object.values(course.applications||{})){
      remember(item.prompt.replace('___',item.answer),item.slug+'-apply')
    }
    for(const item of Object.values(course.scenarios||{})){
      remember(item.prompt.replace('___',item.answer),item.slug+'-scenario')
    }
    for(const lang of ['en','it']){
      for(const [slug,lesson] of Object.entries(course[lang])){
        for(const paragraph of lesson.corpo.split(/\n+/))remember(paragraph,slug)
        for(const q of lesson.questions){
          remember(q.explanation.split(' — ')[0],q.id)
          if(q.task==='order'){
            for(const answer of q.accept)remember(answer,q.id)
          }else if(q.type!=='error-id'){
            const stem=q.prompt.split(' → ').at(-1).replace(/\s*\([^()]*\)$/,'')
            for(const answer of q.options?[q.options[q.answer]]:q.accept)remember(stem.replace('___',answer),q.id)
          }
        }
      }
    }
  }
  const clashes=[]
  for(const course of Object.values(courses)){
    for(const [slug,rows] of Object.entries(course.exam)){
      if(rows.length!==4)throw Error('Missing test items: '+slug)
      rows.forEach(([prompt,answer,wrong],index)=>{
        const id=slug+'-exam-'+index
        if(prompt.split('___').length!==2||!answer.trim()||!wrong.trim()||answer.trim()===wrong.trim())throw Error('Invalid test: '+id)
        const sentence=key(prompt.replace('___',answer))
        if(exposed.has(sentence))clashes.push(id+' overlaps '+exposed.get(sentence))
        exposed.set(sentence,id)
      })
    }
  }
  if(clashes.length)throw Error(clashes.join('\n'))
  // Ensure newly authored assessmentBank sentences do not duplicate existing practice/exam stems.
  const bankClashes=[]
  for(const course of Object.values(courses)){
    for(const item of course.assessmentBank||[]){
      let full=''
      if(item.type==='mcq')full=item.prompt.replace('___',item.options[item.answer])
      else if(item.type==='multi-gap'){
        let bi=0
        full=item.prompt.replace(/___/g,()=>item.blanks[bi++]?.accept?.[0]||'')
      }else if(item.type==='gap')full=item.prompt.replace('___',item.accept[0])
      else if(item.type==='error-id'){
        const ws=item.prompt.trim().split(/\s+/)
        ws[item.wrong_token]=item.accept[0]
        full=ws.join(' ')
      }
      const sentence=key(full)
      if(sentence && exposed.has(sentence))bankClashes.push(item.id+' overlaps '+exposed.get(sentence))
      else if(sentence)exposed.set(sentence,item.id)
    }
  }
  if(bankClashes.length)throw Error(bankClashes.join('\n'))
}

export function attachScenarios(courses,source) {
  const members=new Map()
  for(const course of Object.values(courses)){
    course.scenarios={}
    for(const {slug,chapter} of course.path)members.set(slug,{course,chapter})
  }
  for(const line of source.trim().split(/\r?\n/)){
    const parts=line.split('|')
    const [slug,prompt,answer,alternative,it,en]=parts
    const target=members.get(slug)
    if(!target||parts.length!==6||parts.some(s=>!s.trim())||
      prompt.split('___').length!==2||answer===alternative||
      Object.hasOwn(target.course.scenarios,target.chapter))throw Error('Invalid scenario: '+slug)
    target.course.scenarios[target.chapter]={slug,prompt,answer,alternative,it,en}
  }
  for(const {course,chapter} of members.values()){
    if(!Object.hasOwn(course.scenarios,chapter))throw Error('Missing scenario: '+chapter)
  }
}

export function applicationBank(path,source){
  const bank={}
  const prompts=new Set()
  const lines=source.trim().split(/\r?\n/)
  if(lines.length!==path.length)throw Error('Application count differs from syllabus')
  for(const [i,line] of lines.entries()){
    const fields=line.split('|')
    const [slug,prompt,answer,alternative,it,en]=fields
    if(fields.length!==6||fields.some(s=>!s.trim()||s!==s.trim())||
      slug!==path[i].slug||prompt.split('___').length!==2||prompts.has(prompt)||
      answer.toLowerCase()===alternative.toLowerCase()||it===en)throw Error('Invalid application: '+slug)
    prompts.add(prompt)
    bank[slug]={slug,prompt,answer,alternative,it,en}
  }
  return bank
}

export function attachFeedback(courses,source){
  const targets=new Map()
  for(const course of Object.values(courses)){
    course.feedback={}
    for(const {slug,chapter} of course.path){
      for(const i of [0,1,2,3])targets.set(slug+'-exam-'+i,{course,chapter})
    }
  }
  for(const line of source.trim().split(/\r?\n/)){
    const parts=line.split('|')
    const [id,it,en]=parts
    if(!targets.has(id)||parts.length!==3||!it.trim()||!en.trim()||it===en)throw Error('Invalid feedback '+id)
    const {course}=targets.get(id)
    if(course.feedback[id])throw Error('Duplicate feedback '+id)
    course.feedback[id]={it,en}
  }
  for(const course of Object.values(courses)){
    const covered=Map.groupBy(Object.keys(course.feedback).filter(id=>/[23]$/.test(id)),id=>targets.get(id).chapter)
    for(const row of course.path)if((covered.get(row.chapter)?.length||0)<2)throw Error('Missing feedback '+row.chapter)
  }
}
