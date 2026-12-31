function createFlagSvg(code,cls){
 const shapes=typeof flagShapes!=='undefined'?flagShapes[code]:null
 if(!shapes){
  const fb=document.createElement('span')
  fb.className=cls||'pg-flag-svg'
  fb.textContent=(code||'').toUpperCase()
  return fb
 }
 const ns='http://www.w3.org/2000/svg'
 const svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox','0 0 24 16')
 svg.setAttribute('width','24')
 svg.setAttribute('height','16')
 svg.setAttribute('aria-hidden','true')
 svg.setAttribute('focusable','false')
 svg.setAttribute('class',cls||'pg-flag-svg')
 for(const [tag,attrs] of shapes){
  const node=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v))
  svg.append(node)
 }
 return svg
}
const languages=JSON.parse(document.getElementById('translations').textContent)
const select=document.getElementById('ui')
const flags={ar:'🇸🇦',de:'🇩🇪',en:'🇬🇧',es:'🇪🇸',fr:'🇫🇷',hi:'🇮🇳',it:'🇮🇹',ja:'🇯🇵',ko:'🇰🇷',nl:'🇳🇱',pl:'🇵🇱',pt:'🇵🇹',ru:'🇷🇺',tr:'🇹🇷',zh:'🇨🇳'}
const enNames={ar:'Arabic',de:'German',en:'English',es:'Spanish',fr:'French',hi:'Hindi',it:'Italian',ja:'Japanese',ko:'Korean',nl:'Dutch',pl:'Polish',pt:'Portuguese',ru:'Russian',tr:'Turkish',zh:'Chinese'}
const courseLabels={it:'Corso:',en:'Course:',fr:'Cours :',es:'Curso:',de:'Kurs:',pt:'Curso:',nl:'Cursus:',pl:'Kurs:',ru:'Курс:',tr:'Kurs:',ar:'الدورة:',hi:'कोर्स:',ja:'コース:',ko:'코스:',zh:'课程：'}
const skipLabels={it:'Salta al contenuto',en:'Skip to main content',de:'Zum Inhalt springen',es:'Saltar al contenido',fr:'Aller au contenu',pt:'Ir para o conteúdo',nl:'Naar inhoud springen',pl:'Przejdź do treści',ru:'Перейти к содержимому',tr:'İçeriğe geç',ar:'انتقل إلى المحتوى',hi:'मुख्य सामग्री पर जाएं',ja:'本文へスキップ',ko:'본문으로 건너뛰기',zh:'跳至主要内容'}
const isHttp=location.protocol==='http:'||location.protocol==='https:'
const volumesNav=document.querySelector('nav.volumes')
const pageCourse=volumesNav?.dataset.course||''
if(isHttp){
  if(pageCourse){
    if(!/^\/[a-z]{2}\/(?:index\.html)?$/i.test(location.pathname)){
      history.replaceState(null,'','/'+pageCourse+'/')
    }
  }else if(location.pathname!=='/'&&location.pathname!=='/index.html'){
    history.replaceState(null,'','/')
  }
  document.querySelectorAll('a[href]').forEach(a=>{
    const raw=a.getAttribute('href')||''
    if(!raw||raw.startsWith('/')||raw.startsWith('#')||/^(?:https?:|mailto:|tel:|javascript:)/i.test(raw))return
    if(pageCourse){
      if(raw.startsWith('../'))a.setAttribute('href','/'+raw.slice(3))
      else a.setAttribute('href','/'+pageCourse+'/'+raw.replace(/^\.\//,''))
    }else{
      a.setAttribute('href','/'+raw.replace(/^\.\//,''))
    }
  })
}
const courseSelect=document.querySelector('.course-switcher-select')
if(courseSelect){
 courseSelect.addEventListener('change',()=>{
  const next=courseSelect.value
  if(!next||next===courseSelect.dataset.currentCourse)return
  if(isHttp){
   location.href='/'+next+'/index.html'
   return
  }
  const rootPrefix=courseSelect.closest('[data-course-root]')?.dataset.courseRoot||'..'
  location.href=rootPrefix+'/'+next+'/index.html'
 })
}
function langLabel(code,native){
 const eng=enNames[code]
 return eng&&eng.toLowerCase()!==String(native).toLowerCase()?native+' · '+eng:native
}
function readShared(){
 let s={}
 try{s=JSON.parse(localStorage.getItem('polyglotta.reading.v1'))||{}}catch{}
 if(location.protocol==='file:'&&window.name.startsWith('poliglotta:')){
  try{const w=JSON.parse(window.name.slice(11))||{};if(w.theme)s.theme=w.theme;if(w.size)s.size=w.size}catch{}
 }
 return s
}
function readUiFallback(){
 let u=''
 try{u=localStorage.getItem('polyglotta.ui')||''}catch{}
 if(location.protocol==='file:'&&window.name.startsWith('poliglotta:')){
  try{const w=JSON.parse(window.name.slice(11))||{};if(w.ui)u=w.ui}catch{}
 }
 return u
}
function writeWindowFallback(patch){
 if(location.protocol!=='file:')return
 try{
  const prev=window.name.startsWith('poliglotta:')?JSON.parse(window.name.slice(11))||{}:{}
  window.name='poliglotta:'+JSON.stringify({...prev,...patch})
 }catch{}
}
const picker=document.createElement('details')
picker.className='language-picker'
const summary=document.createElement('summary')
const search=document.createElement('input')
search.type='search'
search.placeholder='Search · Cerca'
search.setAttribute('aria-label','Search languages')
const results=document.createElement('div')
results.className='language-options'
const floating=document.createElement('div')
floating.className='floating-controls'
picker.append(summary,search,results)
select.parentElement.remove()
floating.append(picker)
document.body.append(floating)
function list(){
 results.replaceChildren()
 const term=search.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 for(const [code,t] of Object.entries(languages)){
  const display=langLabel(code,t.name)
  if(!(display+' '+code).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term))continue
  const b=document.createElement('button')
  b.type='button'
  b.append(createFlagSvg(code,'pg-flag-svg'),document.createTextNode(' '+display))
  b.lang=code
  if(code===document.documentElement.lang)b.setAttribute('aria-current','true')
  b.onclick=()=>{
   choose(code)
   picker.open=false
   summary.focus()
   try{localStorage.setItem('polyglotta.ui',code)}catch{}
   writeWindowFallback({ui:code})
  }
  results.append(b)
 }
}
function choose(code){
 if(!Object.hasOwn(languages,code))code='it'
 const t=languages[code]
 const display=langLabel(code,t.name)
 summary.replaceChildren(createFlagSvg(code,'pg-flag-svg is-dock'))
 const langTip=code==='it'?'Lingua dell’interfaccia e delle spiegazioni':'Interface & explanation language'
 summary.title=langTip+': '+display
 summary.setAttribute('aria-label',langTip+': '+display)
 document.documentElement.lang=code
 document.documentElement.dir=code==='ar'?'rtl':'ltr'
 document.querySelectorAll('[data-key]').forEach(node=>{
  node.textContent=t[node.dataset.key]||'⚑ '+code
  node.classList.toggle('missing',!t[node.dataset.key])
 })
 const missingLabel={
  en:'Translation missing',
  it:'Traduzione mancante',
  fr:'Traduction manquante',
  es:'Traducción faltante',
  de:'Übersetzung fehlt',
  pt:'Tradução ausente',
  nl:'Vertaling ontbreekt',
  pl:'Brak tłumaczenia',
  ru:'Перевод отсутствует',
  tr:'Çeviri eksik',
  ar:'الترجمة غير متوفرة',
  hi:'अनुवाद उपलब्ध नहीं',
  ja:'翻訳がありません',
  ko:'번역 없음',
  zh:'缺少翻译'
 }
 const missingText=missingLabel[code]||'Translation missing'
 document.querySelectorAll('[data-course-title],[data-course-intro]').forEach(node=>{
  if(!node.dataset.original)node.dataset.original=node.textContent
  if(node.hasAttribute('data-course-title')){
   const titleIt=node.dataset.titleIt||node.dataset.original
   const titleEn=node.dataset.titleEn||''
   if(code==='it'){
    node.textContent=titleIt
    node.classList.remove('missing')
    node.title=''
   }else if(code==='en'&&titleEn){
    node.textContent=titleEn
    node.classList.remove('missing')
    node.title=''
   }else{
    node.textContent='⚑ '+missingText
    node.classList.add('missing')
    node.title=missingText+' ('+code.toUpperCase()+')'
   }
  }else{
   const translated=code==='it'
   node.textContent=translated?node.dataset.original:'⚑ '+missingText
   node.classList.toggle('missing',!translated)
   node.title=translated?'':missingText+' ('+code.toUpperCase()+')'
  }
 })
 document.title='Poliglotta · '+(document.querySelector('.volumes')?.dataset.course==='de'?t.german:document.querySelector('.volumes')?t.english:t.study)
 const skipLink=document.querySelector('.skip-link')
 if(skipLink)skipLink.textContent=skipLabels[code]||skipLabels.en
 const courseLbl=document.querySelector('[data-course-label]')
 if(courseLbl){
  const lbl=courseLabels[code]||courseLabels.en
  courseLbl.textContent=lbl
  if(courseSelect)courseSelect.setAttribute('aria-label',lbl.replace(/[:：\s]+$/,''))
 }
 if(courseSelect){
  courseSelect.querySelectorAll('option[data-soon-base]').forEach(opt=>{
   opt.textContent=opt.dataset.soonBase
  })
 }
 list()
 window.dispatchEvent(new CustomEvent('poliglotta:lang',{detail:code}))
}
const initialCode=readUiFallback()||navigator.language.split('-')[0]
choose(initialCode)
search.oninput=list
picker.ontoggle=()=>{if(picker.open){search.value='';list();search.focus()}}
picker.onkeydown=e=>{
 if(e.key==='Escape'){picker.open=false;summary.focus()}
  const rows=Array.from(results.querySelectorAll('button'))
  const index=rows.indexOf(document.activeElement)
  if(e.key==='Enter'&&document.activeElement===search){e.preventDefault();rows[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    const next=index+(e.key==='ArrowDown'?1:-1)
    ;(rows[next]||search).focus()
  }
}
document.addEventListener('click',e=>{if(!picker.contains(e.target))picker.open=false})
let settings=readShared()
function applyTheme(){
 document.documentElement.dataset.theme='night'
}
function syncPreferences(){
 settings=readShared()
 const saved=readUiFallback()
 if(saved&&saved!==document.documentElement.lang)choose(saved)
 applyTheme()
}
applyTheme()
window.addEventListener('pageshow',syncPreferences)
window.addEventListener('storage',syncPreferences)
window.addEventListener('poliglotta:lang',applyTheme)
