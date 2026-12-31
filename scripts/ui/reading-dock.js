import './select-menu.js'
import { LANG_FLAGS, langDisplay } from './locales-meta.js'
import { createFlagSvg } from './flag-icons.js'
export function readingDock({allLocales,selected,explainReady,choose,onOpen,add,settings,persistSettings,appearance,language}){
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
  it:{trigger:'Leggibilità e accessibilità',heading:'Leggibilità e accessibilità',line:'Interlinea ampia',letter:'Spaziatura lettere',font:'Font sans-serif leggibile',dyslexia:'Modalità dislessia (font e guida)',colorblind:'Palette per daltonismo (Okabe-Ito)',highContrast:'Alto contrasto (WCAG AAA)',reducedMotion:'Riduci animazioni',reset:'Ripristina predefiniti'},
  en:{trigger:'Readability & accessibility',heading:'Readability & accessibility',line:'Increased line spacing',letter:'Increased letter spacing',font:'Legible sans-serif mode',dyslexia:'Dyslexia-friendly mode (font & ruler)',colorblind:'Colorblind-safe palette (Okabe-Ito)',highContrast:'High contrast mode (WCAG AAA)',reducedMotion:'Reduce motion & animations',reset:'Reset defaults'},
  de:{trigger:'Lesbarkeit & Barrierefreiheit',heading:'Lesbarkeit & Barrierefreiheit',line:'Größerer Zeilenabstand',letter:'Größerer Zeichenabstand',font:'Gut lesbare Sans-Serif',dyslexia:'Legasthenie-Modus (Schrift & Lineal)',colorblind:'Farbenblind-Palette (Okabe-Ito)',highContrast:'Hoher Kontrast (WCAG AAA)',reducedMotion:'Animationen reduzieren',reset:'Standard wiederherstellen'},
  es:{trigger:'Legibilidad y accesibilidad',heading:'Legibilidad y accesibilidad',line:'Interlineado amplio',letter:'Espaciado de letras',font:'Fuente sans-serif legible',dyslexia:'Modo dislexia (fuente y guía)',colorblind:'Paleta para daltonismo (Okabe-Ito)',highContrast:'Alto contraste (WCAG AAA)',reducedMotion:'Reducir animaciones',reset:'Restablecer'},
  fr:{trigger:'Lisibilité et accessibilité',heading:'Lisibilité et accessibilité',line:'Interligne élargi',letter:'Espacement des lettres',font:'Police sans-serif lisible',dyslexia:'Mode dyslexie (police et guide)',colorblind:'Palette daltonisme (Okabe-Ito)',highContrast:'Contraste élevé (WCAG AAA)',reducedMotion:'Réduire les animations',reset:'Réinitialiser'},
  pt:{trigger:'Legibilidade e acessibilidade',heading:'Legibilidade e acessibilidade',line:'Espaçamento entre linhas',letter:'Espaçamento de letras',font:'Fonte sans-serif legível',dyslexia:'Modo dislexia (fonte e guia)',colorblind:'Paleta para daltonismo (Okabe-Ito)',highContrast:'Alto contraste (WCAG AAA)',reducedMotion:'Reduzir animações',reset:'Repor predefinições'},
  nl:{trigger:'Leesbaarheid & toegankelijkheid',heading:'Leesbaarheid & toegankelijkheid',line:'Ruime regelafstand',letter:'Ruime letterafstand',font:'Leesbaar sans-serif lettertype',dyslexia:'Dyslexiemodus (font & leesliniaal)',colorblind:'Kleurenblind-palet (Okabe-Ito)',highContrast:'Hoog contrast (WCAG AAA)',reducedMotion:'Beweging verminderen',reset:'Standaardwaarden'},
  pl:{trigger:'Czytelność i dostępność',heading:'Czytelność i dostępność',line:'Większa interlinia',letter:'Większe odstępy liter',font:'Czytelny krój bezszeryfowy',dyslexia:'Tryb dysleksji (font i linijka)',colorblind:'Paleta dla daltonistów (Okabe-Ito)',highContrast:'Wysoki kontrast (WCAG AAA)',reducedMotion:'Ogranicz animacje',reset:'Przywróć domyślne'},
  ru:{trigger:'Читаемость и доступность',heading:'Читаемость и доступность',line:'Увеличенный межстрочный интервал',letter:'Межбуквенный интервал',font:'Читаемый шрифт без засечек',dyslexia:'Режим для дислексии',colorblind:'Палитра для дальтонизма (Okabe-Ito)',highContrast:'Высокий контраст (WCAG AAA)',reducedMotion:'Уменьшить анимацию',reset:'Сбросить'},
  tr:{trigger:'Okunabilirlik ve erişilebilirlik',heading:'Okunabilirlik ve erişilebilirlik',line:'Geniş satır aralığı',letter:'Harf aralığı',font:'Okunaklı sans-serif yazı tipi',dyslexia:'Disleksi modu (yazı tipi ve rehber)',colorblind:'Renk körü paleti (Okabe-Ito)',highContrast:'Yüksek kontrast (WCAG AAA)',reducedMotion:'Animasyonları azalt',reset:'Varsayılana dön'},
  ar:{trigger:'القراءة وإمكانية الوصول',heading:'القراءة وإمكانية الوصول',line:'تباعد أسطر واسع',letter:'تباعد الأحرف',font:'خط واضح دون زوائد',dyslexia:'وضع عسر القراءة',colorblind:'لوحة عمى الألوان (Okabe-Ito)',highContrast:'تباين عالٍ (WCAG AAA)',reducedMotion:'تقليل الحركة',reset:'إعادة الضبط'},
  hi:{trigger:'पठनीयता और सुगमता',heading:'पठनीयता और सुगमता',line:'बढ़ी हुई पंक्ति दूरी',letter:'अक्षर दूरी',font:'पठनीय सैंस-सेरिफ़ फ़ॉन्ट',dyslexia:'डिस्लेक्सिया मोड',colorblind:'रंग-अंधता सुरक्षित पैलेट (Okabe-Ito)',highContrast:'उच्च कंट्रास्ट (WCAG AAA)',reducedMotion:'एनीमेशन कम करें',reset:'डिफ़ॉल्ट रीसेट करें'},
  ja:{trigger:'読みやすさとアクセシビリティ',heading:'読みやすさとアクセシビリティ',line:'広い行間',letter:'広い文字間隔',font:'読みやすいゴシック体',dyslexia:'ディスレクシア対応（書体・ガイド）',colorblind:'色覚多様性パレット (Okabe-Ito)',highContrast:'ハイコントラスト (WCAG AAA)',reducedMotion:'アニメーションを減らす',reset:'初期設定に戻す'},
  ko:{trigger:'가독성 및 접근성',heading:'가독성 및 접근성',line:'넓은 줄 간격',letter:'넓은 자간',font:'읽기 쉬운 고딕 글꼴',dyslexia:'난독증 친화 모드',colorblind:'색각 이상 배색 (Okabe-Ito)',highContrast:'고대비 모드 (WCAG AAA)',reducedMotion:'애니메이션 줄이기',reset:'기본값으로 재설정'},
  zh:{trigger:'可读性与无障碍',heading:'可读性与无障碍',line:'宽行距',letter:'宽字距',font:'清晰无衬线字体',dyslexia:'阅读障碍友好模式',colorblind:'色觉友好配色 (Okabe-Ito)',highContrast:'高对比度 (WCAG AAA)',reducedMotion:'减少动态效果',reset:'恢复默认'},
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
    'html[data-reading-dyslexia="on"]{--font-serif:var(--font-sans,system-ui,-apple-system,sans-serif)}',
    'html[data-reading-dyslexia="on"] body,html[data-reading-dyslexia="on"] h1,html[data-reading-dyslexia="on"] h2,html[data-reading-dyslexia="on"] h3{font-family:var(--font-sans,system-ui,-apple-system,sans-serif) !important;line-height:1.9 !important;letter-spacing:0.05em !important;word-spacing:0.16em !important}',
    'html[data-reading-dyslexia="on"] main p{max-width:62ch}',
    'html[data-reading-dyslexia="on"] main p:hover,html[data-reading-dyslexia="on"] main li:hover{background:color-mix(in srgb,var(--accent) 12%,transparent);border-radius:0.25rem}',
    '.floating-controls .reading-ergonomics{position:relative}',
    '.floating-controls .reading-ergonomics summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:2.1rem;height:2.1rem;padding:0 .5rem;border:1px solid var(--rule);border-radius:999px;background:var(--surface);color:var(--ink);font:700 .82rem/1 var(--font-sans,system-ui,sans-serif)}',
    '.floating-controls .reading-ergonomics summary::-webkit-details-marker{display:none}',
    '.floating-controls .reading-ergonomics summary:hover{border-color:var(--accent);color:var(--accent)}',
    '.floating-controls .reading-ergonomics-panel{position:absolute;inset-inline-start:0;bottom:calc(100% + .45rem);z-index:40;min-width:17.5rem;max-width:calc(100vw - 2rem);padding:.85rem .95rem;border:1px solid var(--rule);border-radius:.85rem;background:var(--card);color:var(--ink);box-shadow:0 10px 28px rgba(0,0,0,.28);display:grid;gap:.55rem}',
    '.floating-controls .reading-ergo-head{font:700 .72rem/1.2 var(--font-sans,system-ui,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding-bottom:.25rem}',
    '.floating-controls .reading-ergo-option{display:flex;align-items:center;gap:.55rem;font:500 .85rem/1.3 var(--font-sans,system-ui,sans-serif);cursor:pointer;color:var(--ink);padding:.2rem 0}',
    '.floating-controls .reading-ergo-option input{accent-color:var(--accent);width:1rem;height:1rem;margin:0;cursor:pointer;flex:0 0 auto}',
    '.floating-controls .reading-ergo-option-text{flex:1 1 auto;min-width:0}',
    '.floating-controls .reading-ergo-reset{margin-top:.2rem;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;padding:.45rem .7rem;border:1px solid var(--rule);border-radius:.5rem;background:var(--surface);color:var(--muted);font:600 .8rem/1.2 var(--font-sans,system-ui,sans-serif);cursor:pointer;text-align:center}',
    '.floating-controls .reading-ergo-reset svg{width:.95rem;height:.95rem;flex:0 0 auto}',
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
ensureErgonomicsStyle()
const readingPanel=document.createElement('details')
readingPanel.className='reading-ergonomics'
const readingSummary=document.createElement('summary')
readingSummary.textContent='Aa'
const readingOptions=document.createElement('div')
readingOptions.className='reading-ergonomics-panel'
readingOptions.setAttribute('role','group')
function ergoLabels(){
  const code=String(language()||'en').toLowerCase().slice(0,2)
  return READING_ERGO_LABELS[code]||READING_ERGO_LABELS.en
}
const ergoHeading=document.createElement('div')
ergoHeading.className='reading-ergo-head'
readingOptions.append(ergoHeading)
const ergoDefs=[
  {key:'lineSpacing',labelKey:'line',attr:'readingLine',value:'wide'},
  {key:'letterSpacing',labelKey:'letter',attr:'readingLetter',value:'wide'},
  {key:'legibleFont',labelKey:'font',attr:'readingFont',value:'sans'},
  {key:'dyslexia',labelKey:'dyslexia',attr:'readingDyslexia',value:'on'},
  {key:'colorblind',labelKey:'colorblind',attr:'readingColorblind',value:'on'},
  {key:'highContrast',labelKey:'highContrast',attr:'readingContrast',value:'high'},
  {key:'reducedMotion',labelKey:'reducedMotion',attr:'readingMotion',value:'reduce'},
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
  span.className='reading-ergo-option-text'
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
const resetSvg=document.createElementNS('http://www.w3.org/2000/svg','svg')
resetSvg.setAttribute('viewBox','0 0 24 24')
resetSvg.setAttribute('fill','none')
resetSvg.setAttribute('stroke','currentColor')
resetSvg.setAttribute('stroke-width','2')
resetSvg.setAttribute('stroke-linecap','round')
resetSvg.setAttribute('stroke-linejoin','round')
resetSvg.setAttribute('aria-hidden','true')
const resetP1=document.createElementNS('http://www.w3.org/2000/svg','path')
resetP1.setAttribute('d','M3 12a9 9 0 1 0 3-6.7L3 8')
const resetP2=document.createElementNS('http://www.w3.org/2000/svg','path')
resetP2.setAttribute('d','M3 3v5h5')
resetSvg.append(resetP1,resetP2)
const ergoResetText=document.createElement('span')
ergoReset.append(resetSvg,ergoResetText)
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
  ergoHeading.textContent=labels.heading
  ergoResetText.textContent=labels.reset
  for(const def of ergoDefs){
    ergoInputs[def.key].span.textContent=labels[def.labelKey]
    const active=!!settings[def.key]
    ergoInputs[def.key].input.checked=active
    if(active)document.documentElement.dataset[def.attr]=def.value
    else delete document.documentElement.dataset[def.attr]
  }
}
function effectiveTheme(){
  return 'night'
}
function applyThemeUI(){
  document.documentElement.dataset.theme='night'
  document.documentElement.dataset.size=settings.size||100
  document.documentElement.classList.toggle('quiet',!!settings.focus)
  applyReadingErgonomics()
}

return {langPicker,renderLangPicker,applyThemeUI,effectiveTheme,readingPanel,applyReadingErgonomics}
}
