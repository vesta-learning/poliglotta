import './select-menu.js'
const langFlags={ar:'🇸🇦',de:'🇩🇪',en:'🇬🇧',es:'🇪🇸',fr:'🇫🇷',hi:'🇮🇳',it:'🇮🇹',ja:'🇯🇵',ko:'🇰🇷',nl:'🇳🇱',pl:'🇵🇱',pt:'🇵🇹',ru:'🇷🇺',tr:'🇹🇷',zh:'🇨🇳'}
const langEnNames={ar:'Arabic',de:'German',en:'English',es:'Spanish',fr:'French',hi:'Hindi',it:'Italian',ja:'Japanese',ko:'Korean',nl:'Dutch',pl:'Polish',pt:'Portuguese',ru:'Russian',tr:'Turkish',zh:'Chinese'}
function langDisplay(lcode,lname){
  const eng=langEnNames[lcode]
  return eng&&eng.toLowerCase()!==String(lname).toLowerCase()?lname+' · '+eng:lname
}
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
    add(b,'span',(langFlags[lcode]||'🌐')+' '+display)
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
  langSummary.textContent=langFlags[selected()]||'🌐'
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
const themeToggle=document.createElement('button')
themeToggle.type='button'
themeToggle.className='theme-toggle'
floatingControls.append(themeToggle)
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

return {langPicker,renderLangPicker,applyThemeUI,effectiveTheme}
}
