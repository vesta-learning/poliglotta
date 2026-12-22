if(document.querySelector('.volumes a[data-level]')){
 const levels=['a1','a2','b1','b2','c1','c2']
 const totals=[34,36,33,32,25,20]
 let done=0
 const text=document.createElement('p')
 const play=document.createElement('a')
 play.className='study-play'
 play.textContent='▶'
 play.setAttribute('aria-label','Continue')
 play.href='a1/index.html'
 const progress=document.createElement('progress')
 progress.max=180
 progress.setAttribute('aria-label','English')
 for(const [i,level] of levels.entries()){
  let state={}
  try{state=JSON.parse(localStorage.getItem('polyglotta.studio.'+level+'.v1'))||{}}catch{}
  const count=Math.min(totals[i],Object.keys(state.scores||{}).length)
  done+=count
  const row=document.querySelector('.volumes a[data-level="'+level+'"]')
  const bar=document.createElement('progress')
  bar.max=totals[i]
  bar.value=count
  bar.setAttribute('aria-label',level.toUpperCase())
  row.append(bar)
 }
 progress.value=done
 text.textContent=done+' / 180'
 try{
  const last=JSON.parse(localStorage.getItem('polyglotta.last.v1'))
  if(levels.includes(last?.level))play.href=last.level+'/index.html'
 }catch{}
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
  download.dataset.downloadScope=section?'english':'all'
  const updateLabels=()=>{
   const it=document.documentElement.lang==='it'
   download.textContent='↓ '+(section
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
   for(const level of ['a1','a2','b1','b2','c1','c2']){
    try{
     const state=JSON.parse(localStorage.getItem('polyglotta.studio.'+level+'.v1'))
     if(!state)continue
     const {scores,tests,attempts,pending,first,applications,schedule}=state
     courses[level]={format:'polyglotta-en-'+level+'-1',scores,tests,attempts,pending,first,applications,schedule}
    }catch{}
   }
   const link=document.createElement('a')
   link.download='poliglotta-progress.json'
   link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'polyglotta-progress-collection-1',courses},null,2)],{type:'application/json'}))
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  actions.append(download)
 }
}
