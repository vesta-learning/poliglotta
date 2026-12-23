const portalCourse=document.querySelector('.volumes')?.dataset.course
const isGerman=portalCourse==='de'
const germanKey='polyglotta.de.done.v1'
if(document.querySelector('.volumes a[data-level]')){
 const rows=[...document.querySelectorAll('.volumes a[data-level]')]
 const levels=rows.map(row=>row.dataset.level)
 const totals=rows.map(row=>Number(row.dataset.total))
 const placement=document.querySelector('.placement-link')
 const update=()=>{placement.textContent=document.documentElement.lang==='it'?'Test di livello':'Placement test'}
 update()
 window.addEventListener('poliglotta:lang',update)
 let report
 try{report=JSON.parse(localStorage.getItem('polyglotta.placement.'+portalCourse+'.v1'))}catch{}
 let done=0
 const text=document.createElement('p')
 const play=document.createElement('a')
 play.className='study-play'
 play.textContent='▶'
 play.setAttribute('aria-label','Continue')
 play.href='a1/index.html'
 const progress=document.createElement('progress')
 progress.max=totals.reduce((a,b)=>a+b,0)
 progress.setAttribute('aria-label',portalCourse)
 for(const [i,level] of levels.entries()){
  let state={}
  try{state=JSON.parse(localStorage.getItem(isGerman?germanKey:'polyglotta.studio.'+level+'.v1'))||{}}catch{}
  const result=report?.results?.find(r=>r.level===level.toUpperCase())
  const covered=new Set([...Object.keys(isGerman?state:state.scores||{}),...(result?.credited||[])])
  const count=Math.min(totals[i],covered.size)
  done+=count
  const row=rows[i]
  const bar=document.createElement('progress')
  bar.max=totals[i]||1
  bar.value=count
  bar.setAttribute('aria-label',level.toUpperCase())
  const percent=document.createElement('small')
  percent.textContent=totals[i]?Math.round(100*count/bar.max)+'%':'—'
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
 text.textContent=done+' / '+progress.max+' · '+Math.round(100*done/progress.max)+'%'
 try{
  const last=JSON.parse(localStorage.getItem('polyglotta.last.v1'))
  if(!isGerman&&levels.includes(last?.level))play.href=last.level+'/index.html'
 }catch{}
 const recommendation=report?.next?.toLowerCase()
 if(levels.includes(recommendation)){
  play.href=recommendation+'/index.html?view=map'
  play.setAttribute('aria-label',recommendation.toUpperCase())
  const target=rows[levels.indexOf(recommendation)]
  const note=document.createElement('small')
  const refresh=()=>{note.textContent=(document.documentElement.lang==='it'?'Inizia da qui':'Start here')}
  refresh()
  window.addEventListener('poliglotta:lang',refresh)
  target.querySelector('[data-course-title]').after(note)
  note.className='level-recommendation'
 }
 const host=document.querySelector('main')
 const panel=document.createElement('div')
 panel.className='study-progress'
 panel.append(play,progress,text)
 host.insertBefore(panel,host.querySelector('.volumes'))
}

{
 const section=!!document.querySelector('.volumes')
 const actions=document.getElementById('footer-actions')
 if(actions){
  const download=document.createElement('button')
  download.type='button'
  download.dataset.downloadScope=isGerman?'german':section?'english':'all'
  const updateLabels=()=>{
   const it=document.documentElement.lang==='it'
   download.textContent='↓ '+(isGerman?(it?'Salva progressi tedesco (JSON)':'Save German progress (JSON)'):section
    ?(it?'Salva progressi inglese (JSON)':'Save English progress (JSON)')
    :(it?'Salva progressi (JSON)':'Save progress backup (JSON)'))
   download.setAttribute('aria-label',download.textContent)
   const ds=document.querySelector('[data-dataset-label]')
   if(ds)ds.textContent=it?'Dataset e contenuti (GitHub)':'Open dataset (GitHub)'
  }
  updateLabels()
  window.addEventListener('poliglotta:lang',updateLabels)
  download.onclick=()=>{
   const courses={}
   if(!isGerman)for(const level of ['a1','a2','b1','b2','c1','c2']){
    try{
     const state=JSON.parse(localStorage.getItem('polyglotta.studio.'+level+'.v1'))
     if(!state)continue
     const {scores,tests,attempts,pending,first,applications,schedule}=state
     courses[level]={format:'polyglotta-en-'+level+'-1',scores,tests,attempts,pending,first,applications,schedule}
    }catch{}
   }
   const link=document.createElement('a')
   if(!section||isGerman)courses.de=JSON.parse(localStorage.getItem(germanKey)||'{}')
   link.download='poliglotta-'+(portalCourse||'all')+'-progress.json'
   link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'polyglotta-progress-collection-1',courses},null,2)],{type:'application/json'}))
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
