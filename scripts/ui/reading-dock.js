import './select-menu.js'
import { LANG_FLAGS, langDisplay } from './locales-meta.js'
import { createFlagSvg } from './flag-icons.js'
export function readingDock({allLocales,selected,explainReady,choose,onOpen,add,settings,persistSettings,appearance,language}){
const systemTheme=matchMedia('(prefers-color-scheme: dark)')
const floatingControls=document.createElement('div')
floatingControls.className='floating-controls'
const langPicker=document.createElement('details')
langPicker.className='language-picker'
const langSummary=document.createElement('summary')
const langSearch=document.createElement('input')
langSearch.type='search'
langSearch.placeholder='Search · Cerca'
langSearch.setAttribute('aria-label','Search languages')
const langOptions=document.createElement('div')
langOptions.className='language-options'
langPicker.append(langSummary,langSearch,langOptions)
floatingControls.append(langPicker)
document.body.append(floatingControls)
function listLangOptions(){
  langOptions.replaceChildren()
  const term=langSearch.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  for(const [lcode,lname] of Object.entries(allLocales)){
    const display=langDisplay(lcode,lname)
    if(!(display+' '+lcode).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term))continue
    const b=document.createElement('button')
    b.type='button'
    b.lang=lcode
    if(lcode===selected())b.setAttribute('aria-current','true')
    const labelWrap=add(b,'span','','pg-flag-label')
    labelWrap.append(createFlagSvg(lcode),document.createTextNode(' '+display))
    if(!explainReady.has(lcode)){
      const pill=add(b,'span','EN','lang-fallback-pill')
      pill.title='English fallback'
    }
    b.onclick=()=>{
      langPicker.open=false
      langSummary.focus()
      choose(lcode)
    }
    langOptions.append(b)
  }
}
function renderLangPicker(){
  const rawName=allLocales[selected()]||selected().toUpperCase()
  const displayName=langDisplay(selected(),rawName)
  langSummary.replaceChildren()
  langSummary.append(createFlagSvg(selected(),'pg-flag-svg is-dock'))
  const label=language()==='it'
    ?'Lingua dell’interfaccia e delle spiegazioni'
    :'Interface & explanation language'
  langSummary.setAttribute('aria-label',label+': '+displayName)
  langSummary.title=label+': '+displayName
  listLangOptions()
}
langSearch.oninput=listLangOptions
langPicker.ontoggle=()=>{if(langPicker.open){onOpen();langSearch.value='';listLangOptions();langSearch.focus()}}
langPicker.onkeydown=e=>{
  if(e.key==='Escape'){langPicker.open=false;langSummary.focus()}
  const rows=Array.from(langOptions.querySelectorAll('button'))
  const index=rows.indexOf(document.activeElement)
  if(e.key==='Enter'&&document.activeElement===langSearch){e.preventDefault();rows[0]?.click()}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    const next=index+(e.key==='ArrowDown'?1:-1)
    ;(rows[next]||langSearch).focus()
  }
}
document.addEventListener('click',e=>{
  if(!langPicker.contains(e.target))langPicker.open=false
})
const READING_ERGO_STYLE_ID='pg-reading-ergonomics-style'
const READING_ERGO_LABELS={
  it:{
    trigger:'Ergonomia di lettura',
    line:'Interlinea ampia',
    letter:'Spaziatura lettere',
    font:'Font sans-serif leggibile',
    reset:'Ripristina predefiniti',
  },
  en:{
    trigger:'Reading ergonomics',
    line:'Increased line spacing',
    letter:'Increased letter spacing',
    font:'Legible sans-serif mode',
    reset:'Reset defaults',
  },
}
function ensureErgonomicsStyle(){
  if(typeof document==='undefined'||document.getElementById(READING_ERGO_STYLE_ID))return
  const style=document.createElement('style')
  style.id=READING_ERGO_STYLE_ID
  style.textContent=[
    'html[data-reading-line="wide"] body,html[data-reading-line="wide"] p,html[data-reading-line="wide"] li{line-height:1.85 !important}',
    'html[data-reading-letter="wide"] body{letter-spacing:0.04em !important;word-spacing:0.12em !important}',
    'html[data-reading-font="sans"]{--font-serif:var(--font-sans,system-ui,-apple-system,sans-serif)}',
    'html[data-reading-font="sans"] body,html[data-reading-font="sans"] h1,html[data-reading-font="sans"] h2,html[data-reading-font="sans"] h3{font-family:var(--font-sans,system-ui,-apple-system,sans-serif) !important}',
    '.floating-controls .reading-ergonomics{position:relative}',
    '.floating-controls .reading-ergonomics summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:2.1rem;height:2.1rem;padding:0 .5rem;border:1px solid var(--rule);border-radius:999px;background:var(--surface);color:var(--ink);font:700 .82rem/1 var(--font-sans,system-ui,sans-serif)}',
    '.floating-controls .reading-ergonomics summary::-webkit-details-marker{display:none}',
    '.floating-controls .reading-ergonomics summary:hover{border-color:var(--accent);color:var(--accent)}',
    '.floating-controls .reading-ergonomics-panel{position:absolute;inset-inline-start:0;bottom:calc(100% + .45rem);z-index:40;min-width:14.5rem;max-width:calc(100vw - 2rem);padding:.75rem .85rem;border:1px solid var(--rule);border-radius:.75rem;background:var(--card);color:var(--ink);box-shadow:0 8px 24px rgba(0,0,0,.14);display:grid;gap:.55rem}',
    '.floating-controls .reading-ergo-option{display:flex;align-items:center;gap:.5rem;font:500 .86rem/1.3 var(--font-sans,system-ui,sans-serif);cursor:pointer;color:var(--ink)}',
    '.floating-controls .reading-ergo-option input{accent-color:var(--accent);width:1rem;height:1rem;margin:0;cursor:pointer}',
    '.floating-controls .reading-ergo-reset{margin-top:.15rem;padding:.35rem .6rem;border:1px solid var(--rule);border-radius:.45rem;background:var(--surface);color:var(--muted);font:600 .8rem/1.2 var(--font-sans,system-ui,sans-serif);cursor:pointer;text-align:center}',
    '.floating-controls .reading-ergo-reset:hover{border-color:var(--accent);color:var(--accent)}',
  ].join('\n')
  document.head.append(style)
}
const READING_STORAGE_KEY='polyglotta.reading.v1'
function persistReadingFallback(nextSettings){
  try{
    const prev=JSON.parse(localStorage.getItem(READING_STORAGE_KEY)||'null')||{}
    localStorage.setItem(READING_STORAGE_KEY,JSON.stringify(Object.assign({},prev,nextSettings)))
  }catch{}
}
const themeToggle=document.createElement('button')
themeToggle.type='button'
themeToggle.className='theme-toggle'
floatingControls.append(themeToggle)
ensureErgonomicsStyle()
const readingPanel=document.createElement('details')
readingPanel.className='reading-ergonomics'
const readingSummary=document.createElement('summary')
readingSummary.textContent='Aa'
const readingOptions=document.createElement('div')
readingOptions.className='reading-ergonomics-panel'
readingOptions.setAttribute('role','group')
function ergoLabels(){
  return language()==='it'?READING_ERGO_LABELS.it:READING_ERGO_LABELS.en
}
const ergoDefs=[
  {key:'lineSpacing',attr:'readingLine',value:'wide'},
  {key:'letterSpacing',attr:'readingLetter',value:'wide'},
  {key:'legibleFont',attr:'readingFont',value:'sans'},
]
const ergoInputs={}
for(const def of ergoDefs){
  const label=document.createElement('label')
  label.className='reading-ergo-option'
  const input=document.createElement('input')
  input.type='checkbox'
  input.dataset.ergonomics=def.key
  input.checked=!!settings[def.key]
  const span=document.createElement('span')
  label.append(input,span)
  readingOptions.append(label)
  ergoInputs[def.key]={input,span}
  input.addEventListener('change',()=>{
    settings[def.key]=input.checked
    applyReadingErgonomics()
    persistSettings()
    persistReadingFallback({[def.key]:input.checked})
    appearance()
  })
}
const ergoReset=document.createElement('button')
ergoReset.type='button'
ergoReset.className='reading-ergo-reset'
ergoReset.addEventListener('click',()=>{
  const patch={}
  for(const def of ergoDefs){
    settings[def.key]=false
    patch[def.key]=false
  }
  applyReadingErgonomics()
  persistSettings()
  persistReadingFallback(patch)
  appearance()
})
readingOptions.append(ergoReset)
readingPanel.append(readingSummary,readingOptions)
floatingControls.append(readingPanel)
readingPanel.addEventListener('keydown',e=>{
  if(e.key==='Escape'){readingPanel.open=false;readingSummary.focus()}
})
document.addEventListener('click',e=>{
  if(!readingPanel.contains(e.target))readingPanel.open=false
})
function applyReadingErgonomics(){
  const labels=ergoLabels()
  readingSummary.setAttribute('aria-label',labels.trigger)
  readingSummary.title=labels.trigger
  readingOptions.setAttribute('aria-label',labels.trigger)
  ergoInputs.lineSpacing.span.textContent=labels.line
  ergoInputs.letterSpacing.span.textContent=labels.letter
  ergoInputs.legibleFont.span.textContent=labels.font
  ergoReset.textContent=labels.reset
  for(const def of ergoDefs){
    const active=!!settings[def.key]
    ergoInputs[def.key].input.checked=active
    if(active)document.documentElement.dataset[def.attr]=def.value
    else delete document.documentElement.dataset[def.attr]
  }
}
function effectiveTheme(){
  const raw=settings.theme||'auto'
  if(raw==='paper'||raw==='light'||raw==='night')return raw
  return systemTheme.matches?'night':'light'
}
function applyThemeUI(){
  const active=effectiveTheme()
  const isNight=active==='night'
  document.documentElement.dataset.theme=active
  document.documentElement.dataset.size=settings.size||100
  document.documentElement.classList.toggle('quiet',!!settings.focus)
  applyReadingErgonomics()
  themeToggle.textContent=isNight?'☀':'☾'
  const label=language()==='it'?(isNight?'Tema chiaro':'Tema scuro'):(isNight?'Light theme':'Dark theme')
  themeToggle.setAttribute('aria-label',label)
  themeToggle.title=label
}
themeToggle.onclick=()=>{
  const next=effectiveTheme()==='night'?'light':'night'
  settings.theme=next
  applyThemeUI()
  persistSettings()
  appearance()
}

return {langPicker,renderLangPicker,applyThemeUI,effectiveTheme,readingPanel,applyReadingErgonomics}
}
