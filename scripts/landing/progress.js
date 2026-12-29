const portalCourse=document.querySelector('.volumes')?.dataset.course
const isGerman=portalCourse==='de'
const germanKey='polyglotta.de.done.v1'
if(document.querySelector('.volumes [data-level]')){
 const rows=[...document.querySelectorAll('.volumes [data-level]')]
 const levels=rows.map(row=>row.dataset.level)
 const totals=rows.map(row=>Number(row.dataset.total))
 const placement=document.querySelector('.placement-link')
 const play=document.createElement('a')
 const update=()=>{
  const it=document.documentElement.lang==='it'
  placement.textContent=placementLabels[document.documentElement.lang]||placementLabels.en
  document.querySelectorAll('[data-level-play]').forEach(el=>{
   const soon=el.dataset.levelSoon==='1'
   const lbl=soon
    ?((it?'Prossimamente · ':'Coming soon · ')+el.dataset.levelPlay)
    :((it?'Studia ':'Study ')+el.dataset.levelPlay)
   el.setAttribute('aria-label',lbl)
   el.title=lbl
  })
  const curTarget=play.dataset.targetLevel||'A1'
  play.setAttribute('aria-label',(it?'Studia ':'Study ')+curTarget)
 }
 update()
 window.addEventListener('poliglotta:lang',update)
 let report
 try{report=JSON.parse(localStorage.getItem('polyglotta.placement.'+portalCourse+'.v1'))}catch{}
 let done=0
 const text=document.createElement('p')
 play.className='study-play'
 play.textContent='▶'
 play.dataset.targetLevel='A1'
 play.setAttribute('aria-label',(document.documentElement.lang==='it'?'Studia ':'Study ')+'A1')
 play.href='a1/index.html?start=1'
 const progress=document.createElement('progress')
 progress.max=totals.reduce((a,b)=>a+b,0)
 progress.setAttribute('aria-label',portalCourse)
 for(const [i,level] of levels.entries()){
  let state={}
  let legacyDe={}
  try{
   const key=isGerman?'polyglotta.studio.de.'+level+'.v1':'polyglotta.studio.'+level+'.v1'
   state=JSON.parse(localStorage.getItem(key))||{}
   if(isGerman&&level==='a1')legacyDe=JSON.parse(localStorage.getItem(germanKey))||{}
  }catch{}
  const result=report?.results?.find(r=>r.level===level.toUpperCase())
  const covered=new Set([...Object.keys(state.scores||{}),...Object.keys(legacyDe),...(result?.credited||[])])
  const count=Math.min(totals[i],covered.size)
  done+=count
  const row=rows[i]
  const bar=document.createElement('progress')
  bar.max=totals[i]||1
  bar.value=count
  bar.setAttribute('aria-label',level.toUpperCase())
  const percent=document.createElement('small')
  percent.textContent=(totals[i]?Math.round(100*count/bar.max):0)+'%'
  if(report?.results?.find(r=>r.level===level.toUpperCase())?.review.length){
    const mark=document.createElement('span')
    mark.className='review-dot'
    mark.textContent='● '
    mark.title=document.documentElement.lang==='it'?'Da ripassare':'Review'
    percent.prepend(mark)
  }
  row.append(bar,percent)
 }
 progress.value=done
 text.textContent=done+' / '+progress.max+' · '+(progress.max?Math.round(100*done/progress.max):0)+'%'
 try{
  const lastKey=isGerman?'polyglotta.last.de.v1':'polyglotta.last.v1'
  const last=JSON.parse(localStorage.getItem(lastKey))
  if(levels.includes(last?.level)&&totals[levels.indexOf(last.level)]>0){
   play.href=last.level+'/index.html?start=1'
   play.dataset.targetLevel=last.level.toUpperCase()
  }
 }catch{}
 const recommendation=report?.next?.toLowerCase()
 if(levels.includes(recommendation)){
  play.href=recommendation+'/index.html?start=1'
  play.dataset.targetLevel=recommendation.toUpperCase()
  const target=rows[levels.indexOf(recommendation)]
  const note=document.createElement('small')
  const refresh=()=>{note.textContent=(document.documentElement.lang==='it'?'Inizia da qui':'Start here')}
  refresh()
  window.addEventListener('poliglotta:lang',refresh)
  target.querySelector('[data-course-title]').after(note)
  note.className='level-recommendation'
 }
 update()
 const host=document.querySelector('main')
 const panel=document.createElement('div')
 panel.className='study-progress'
 panel.append(play,progress,text)
 host.insertBefore(panel,host.querySelector('.volumes'))
}

{
 const section=!!document.querySelector('.volumes')
 const actions=document.getElementById('progress-actions')
 if(actions){
  const download=document.createElement('button')
  download.type='button'
  download.dataset.downloadScope=isGerman?'german':section?'english':'all'
  const updateLabels=()=>{
   const code=document.documentElement.lang||'it'
   const it=code==='it'
   let trMap=null
   try{trMap=JSON.parse(document.getElementById('translations')?.textContent||'null')?.[code]}catch{}
   download.textContent='↓ '+(trMap?.backup||(isGerman?(it?'Salva progressi tedesco (JSON)':'Save German progress (JSON)'):section
    ?(it?'Salva progressi inglese (JSON)':'Save English progress (JSON)')
    :(it?'Salva progressi (JSON)':'Save progress backup (JSON)')))
   download.setAttribute('aria-label',download.textContent)
   const ds=document.querySelector('[data-dataset-label]')
   if(ds)ds.textContent=it?'Dataset e contenuti (GitHub)':'Open dataset (GitHub)'
  }
  updateLabels()
  window.addEventListener('poliglotta:lang',updateLabels)
  download.onclick=()=>{
   const courses={}
   const legacyEnRe=/^polyglotta\.studio\.([a-z0-9]+)\.v1$/
   const multiRe=/^polyglotta\.studio\.([a-z]{2,5})\.([a-z0-9]+)\.v1$/
   const pickBackup=(state,course,lvl)=>{
    const {scores,tests,attempts,pending,first,applications,schedule,testHistory,bookmarks,readiness}=state
    const entry={
     format:'polyglotta-'+course+'-'+lvl+'-1',
     schemaVersion:1,
     scores,tests,attempts,pending,first,applications,schedule,
    }
    if(testHistory&&typeof testHistory==='object'&&Object.keys(testHistory).length)entry.testHistory=testHistory
    if(bookmarks&&typeof bookmarks==='object'&&Object.keys(bookmarks).length)entry.bookmarks=bookmarks
    if(Array.isArray(readiness)&&readiness.length)entry.readiness=readiness
    try{
     const vocab=JSON.parse(localStorage.getItem('polyglotta.vocab.'+course+'.'+lvl+'.v1')||'null')
     if(vocab&&typeof vocab==='object'&&!Array.isArray(vocab)&&Object.keys(vocab).length)entry.vocab=vocab
    }catch{}
    try{
     const listening=JSON.parse(localStorage.getItem('polyglotta.listening.'+course+'.'+lvl+'.v1')||'null')
     if(listening&&typeof listening==='object'&&!Array.isArray(listening)&&Object.keys(listening).length)entry.listening=listening
    }catch{}
    return entry
   }
   for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i)
    if(!key)continue
    let course=null,lvl=null
    const multi=multiRe.exec(key)
    if(multi){course=multi[1];lvl=multi[2]}
    else{
     const legacy=legacyEnRe.exec(key)
     if(legacy){course='en';lvl=legacy[1]}
    }
    if(!course||!lvl)continue
    if(section&&portalCourse&&course!==portalCourse)continue
    try{
     const state=JSON.parse(localStorage.getItem(key))
     if(!state||typeof state!=='object')continue
     courses[course==='en'?lvl:(course+'-'+lvl)]=pickBackup(state,course,lvl)
    }catch{}
   }
   if(!section||isGerman){
    try{courses.de=JSON.parse(localStorage.getItem(germanKey)||'{}')}catch{courses.de={}}
   }
   const link=document.createElement('a')
   link.download='poliglotta-'+(portalCourse||'all')+'-progress.json'
   link.href=URL.createObjectURL(new Blob([JSON.stringify({
    format:'polyglotta-progress-collection-1',
    schemaVersion:1,
    exportedAt:new Date().toISOString(),
    courses,
   },null,2)],{type:'application/json'}))
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  actions.append(download)
  if(isGerman){
   const restore=document.createElement('button')
   const input=document.createElement('input')
   input.type='file'
   input.accept='.json'
   const label=()=>{restore.textContent=document.documentElement.lang==='it'?'Ripristina progressi (JSON)':'Restore progress (JSON)'}
   label()
   window.addEventListener('poliglotta:lang',label)
   restore.onclick=()=>input.click()
   input.onchange=async()=>{
    try{
     if(input.files[0].size>1000000)throw Error()
     const file=JSON.parse(await input.files[0].text())
     if(file.format!=='polyglotta-progress-collection-1'||!file.courses.de)throw Error()
     const done=JSON.parse(localStorage.getItem(germanKey)||'{}')
     for(const [key,value] of Object.entries(file.courses.de)){
      if(!/^de-[a-z0-9-]+$/.test(key)||value!==true)throw Error()
      done[key]=true
     }
     localStorage.setItem(germanKey,JSON.stringify(done))
     location.reload()
    }catch{restore.textContent=document.documentElement.lang==='it'?'File non valido · Riprova':'Invalid file · Retry'}
    input.value=''
   }
   actions.append(restore)
  }
 }
}
