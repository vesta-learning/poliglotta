// German (Deutsch) A1–C2 CEFR course preview with strict missing-translation markers and clickable suggestions.
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const LEVELS = [
  { code: 'A1', titleEn: 'Foundations · Introductions', titleIt: 'Basi · Presentarsi', prereq: [], ready: true, planned: 5 },
  { code: 'A2', titleEn: 'Everyday situations · Past tenses', titleIt: 'Vita quotidiana · Passato', prereq: ['A1'], ready: false, planned: 18 },
  { code: 'B1', titleEn: 'Independent use · Subordinate clauses', titleIt: 'Autonomia · Subordinate', prereq: ['A2'], ready: false, planned: 20 },
  { code: 'B2', titleEn: 'Complex arguments · Passive & Konjunktiv', titleIt: 'Testi complessi · Passivo e Konjunktiv', prereq: ['B1'], ready: false, planned: 20 },
  { code: 'C1', titleEn: 'Nuance · Academic & nominal style', titleIt: 'Sfumature · Stile nominale', prereq: ['B2'], ready: false, planned: 16 },
  { code: 'C2', titleEn: 'Mastery · Precision & idiomatic control', titleIt: 'Padronanza · Precisione e registro', prereq: ['C1'], ready: false, planned: 14 },
]

const LESSONS = [
  {
    id: 'de-pronouns',
    order: 1,
    level: 'A1',
    prereq: [],
    category: 'Pronouns',
    titleEn: 'Personal pronouns',
    titleIt: 'Pronomi personali',
    bodyEn: 'German distinguishes informal singular (du), informal plural (ihr), and formal (Sie, always capitalized). Er/sie/es match the grammatical gender of the noun.',
    bodyIt: 'Il tedesco distingue il singolare informale (du), il plurale informale (ihr) e il formale (Sie, sempre maiuscolo). Er/sie/es seguono il genere grammaticale del nome.',
    exampleDe: 'Hallo, ich heiße Lukas. Woher kommst du?',
    exampleEn: 'Hello, my name is Lukas. Where do you come from?',
    exampleIt: 'Ciao, mi chiamo Lukas. Da dove vieni?',
    question: '___ wohne in Berlin.',
    options: ['Ich', 'Du', 'Wir'],
    answer: 0,
  },
  {
    id: 'de-sein',
    order: 2,
    level: 'A1',
    prereq: ['de-pronouns'],
    category: 'Verbs',
    titleEn: 'sein (to be) in the present',
    titleIt: 'sein (essere) al presente',
    bodyEn: 'sein is irregular and essential: ich bin, du bist, er/sie/es ist, wir sind, ihr seid, sie/Sie sind.',
    bodyIt: 'sein è irregolare e fondamentale: ich bin, du bist, er/sie/es ist, wir sind, ihr seid, sie/Sie sind.',
    exampleDe: 'Wir sind heute im Büro.',
    exampleEn: 'We are in the office today.',
    exampleIt: 'Oggi siamo in ufficio.',
    question: 'Maria ___ Ärztin.',
    options: ['bin', 'ist', 'seid'],
    answer: 1,
  },
  {
    id: 'de-articles',
    order: 3,
    level: 'A1',
    prereq: ['de-pronouns'],
    category: 'Nouns & Articles',
    titleEn: 'Definite articles (der / die / das)',
    titleIt: 'Articoli determinativi (der / die / das)',
    bodyEn: 'Every German noun has a grammatical gender: der (masculine), die (feminine), das (neuter). Always learn each noun together with its article. Plural uses die.',
    bodyIt: 'Ogni nome tedesco ha un genere grammaticale: der (maschile), die (femminile), das (neutro). Impara sempre il nome insieme al suo articolo. Al plurale si usa die.',
    exampleDe: 'Der Tisch, die Lampe, das Buch.',
    exampleEn: 'The table, the lamp, the book.',
    exampleIt: 'Il tavolo, la lampada, il libro.',
    question: '___ Buch liegt auf dem Tisch.',
    options: ['Der', 'Die', 'Das'],
    answer: 2,
  },
  {
    id: 'de-v2',
    order: 4,
    level: 'A1',
    prereq: ['de-sein'],
    category: 'Word Order',
    titleEn: 'V2 word order in main clauses',
    titleIt: 'Posizione del verbo (V2)',
    bodyEn: 'In a German statement, the conjugated verb always occupies the second slot (V2). If you start with a time expression, the subject moves right after the verb.',
    bodyIt: 'In una frase affermativa tedesca il verbo coniugato occupa sempre la seconda posizione (V2). Se inizi con un complemento di tempo, il soggetto passa subito dopo il verbo.',
    exampleDe: 'Heute lerne ich Deutsch.',
    exampleEn: 'Today I am learning German.',
    exampleIt: 'Oggi studio tedesco.',
    question: 'Morgen ___ wir nach München.',
    options: ['fahren', 'wir fahren', 'nach'],
    answer: 0,
  },
  {
    id: 'de-negation',
    order: 5,
    level: 'A1',
    prereq: ['de-articles', 'de-v2'],
    category: 'Negation',
    titleEn: 'nicht vs. kein',
    titleIt: 'nicht e kein',
    bodyEn: 'Use kein to negate nouns without an article or with ein/eine (like "no / not a"). Use nicht to negate verbs, adjectives, or specific nouns with der/die/das.',
    bodyIt: 'Usa kein per negare nomi senza articolo o con ein/eine. Usa nicht per negare verbi, aggettivi o nomi specifici con der/die/das.',
    exampleDe: 'Ich habe keinen Kaffee. / Ich trinke nicht.',
    exampleEn: 'I have no coffee. / I am not drinking.',
    exampleIt: 'Non ho caffè. / Non bevo.',
    question: 'Ich habe ___ Auto.',
    options: ['nicht', 'kein', 'nein'],
    answer: 1,
  },
]

export async function renderGermanPreview(root = '.') {
  const read = (f) => readFile(join(root, f), 'utf8')
  const css = [
    await read('scripts/ui/tokens.css'),
    await read('scripts/ui/shell.css'),
    await read('scripts/ui/controls.css'),
  ].join('\n')
  const themeInit = (await read('scripts/ui/theme-init.js')).trim()
  const accountJs = (await read('scripts/ui/account.js')).trim()
  const locales = {}
  for (const file of (await readdir(join(root, 'locales'))).sort()) {
    if (/^[a-z]{2}\.json$/.test(file)) locales[file.slice(0, 2)] = JSON.parse(await read('locales/' + file))
  }
  const pageCss = `
.de-hero{padding-block:.75rem 1.25rem;margin-bottom:1.5rem}
.de-eyebrow{font-size:.78rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--accent);margin-bottom:.35rem}
.de-hero h1{font:normal clamp(2.1rem,4.5vw,3.1rem)/1.1 var(--font-serif);margin:0 0 .45rem}
.de-hero p{margin:0;color:var(--muted);max-width:62ch}
.de-progress-row{display:flex;align-items:center;gap:1rem;margin-top:1.15rem}
.de-play{width:2.75rem;height:2.75rem;border:0;border-radius:.55rem;background:var(--accent);color:var(--on-accent);font-size:1.1rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.de-play:hover{filter:brightness(1.08)}
.de-track{flex:1;height:.42rem;border-radius:999px;background:color-mix(in srgb,var(--rule) 65%,var(--panel));overflow:hidden}
.de-fill{height:100%;border-radius:999px;background:var(--accent);transition:width .25s ease}
.de-count{font:600 .86rem var(--font-mono);color:var(--muted);white-space:nowrap}
.de-levels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.95rem;margin-top:1.25rem}
.de-level-card{background:var(--panel);border:1px solid var(--rule);border-radius:.75rem;padding:1.15rem 1.3rem;display:grid;gap:.65rem;text-align:start;cursor:pointer;transition:border-color .15s,background .15s,transform .12s}
.de-level-card:hover:not(:disabled){border-color:var(--accent);background:var(--hover);transform:translateY(-1px)}
.de-level-card:disabled{opacity:.62;cursor:not-allowed}
.de-level-head{display:flex;align-items:baseline;justify-content:space-between;gap:.75rem}
.de-level-left{display:flex;align-items:baseline;gap:.75rem;min-width:0}
.de-level-code{font:italic 1.85rem/1 var(--font-serif);color:var(--accent);flex-shrink:0}
.de-level-title{font:550 .98rem/1.3 var(--font-sans);color:var(--ink)}
.de-level-meta{display:flex;align-items:center;justify-content:space-between;gap:.5rem;font:550 .78rem var(--font-mono);color:var(--muted)}
.de-badge-soon{font:700 .68rem/1 var(--font-mono);text-transform:uppercase;letter-spacing:.05em;padding:.2rem .5rem;border-radius:999px;border:1px solid var(--rule);color:var(--muted);background:var(--surface)}
.de-missing-btn{display:inline-flex;align-items:center;gap:.35rem;font:600 .78rem/1.2 var(--font-mono);color:#e05252;background:color-mix(in srgb,#e05252 10%,var(--panel));border:1px dashed #e05252;border-radius:.45rem;padding:.3rem .6rem;cursor:pointer;width:fit-content;transition:background .15s}
.de-missing-btn:hover{background:color-mix(in srgb,#e05252 18%,var(--panel))}
.de-missing-banner{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.75rem;margin-bottom:1.15rem;padding:.75rem 1rem;border-radius:.65rem;border:1px dashed #e05252;background:color-mix(in srgb,#e05252 9%,var(--panel));color:var(--ink);font-size:.9rem}
.de-path-list{display:grid;gap:.7rem;margin-top:1rem}
.de-lesson-row{display:grid;grid-template-columns:2rem minmax(0,1fr) auto;align-items:center;gap:.85rem;width:100%;padding:.95rem 1.15rem;background:var(--panel);border:1px solid var(--rule);border-radius:.7rem;text-align:start;cursor:pointer;transition:border-color .15s,background .15s}
.de-lesson-row:hover{border-color:var(--accent);background:var(--hover)}
.de-lesson-num{font:italic 1.25rem/1 var(--font-serif);color:var(--accent)}
.de-lesson-body{display:grid;gap:.15rem}
.de-lesson-body strong{font:600 1.02rem/1.25 var(--font-serif);color:var(--ink)}
.de-lesson-body small{font-size:.82rem;color:var(--muted)}
.de-lesson-status{font:700 .78rem var(--font-mono);color:var(--muted)}
.de-lesson-status.is-done{color:#2a9d5c}
.de-topbar{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1.25rem}
.de-back{display:inline-flex;align-items:center;gap:.4rem;font:550 .9rem var(--font-sans);padding:.45rem .85rem;border:1px solid var(--rule);border-radius:.5rem;background:var(--panel);color:var(--ink);cursor:pointer}
.de-back:hover{border-color:var(--accent);background:var(--hover)}
.de-article{background:var(--panel);border:1px solid var(--rule);border-radius:.85rem;padding:1.5rem 1.75rem;display:grid;gap:1.1rem}
.de-article h2{font:normal clamp(1.6rem,3vw,2.2rem)/1.15 var(--font-serif);margin:0}
.de-prereqs{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem;font-size:.82rem;color:var(--muted)}
.de-prereq-chip{font:550 .8rem var(--font-sans);padding:.22rem .6rem;border-radius:999px;border:1px solid var(--rule);background:var(--surface);color:var(--ink);cursor:pointer}
.de-prereq-chip:hover{border-color:var(--accent);color:var(--accent)}
.de-ex{background:var(--surface);border-inline-start:3px solid var(--accent);border-radius:.45rem;padding:.9rem 1.1rem;display:grid;gap:.3rem}
.de-ex strong{font:600 1.15rem/1.35 var(--font-serif);color:var(--ink)}
.de-ex span{color:var(--muted);font-size:.94rem}
.de-quiz{display:grid;gap:.65rem;padding:.95rem 1.1rem;background:var(--surface);border-radius:.65rem}
.de-opts{display:flex;flex-wrap:wrap;gap:.5rem}
.de-opts button{font:600 .9rem var(--font-sans);padding:.48rem .95rem;border:1px solid var(--rule);border-radius:.5rem;background:var(--panel);color:var(--ink);cursor:pointer}
.de-opts button.is-ok{border-color:#2a9d5c;background:#2a9d5c22;color:#2a9d5c}
.de-opts button.is-bad{border-color:#c94236;background:#c9423622;color:#c94236}
.de-res{font-size:.88rem;font-weight:600;min-height:1.15rem}
.de-votes{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.25rem}
.de-vote-btn{min-height:2.25rem;padding:.3rem .8rem;border:1px solid var(--rule);border-radius:999px;background:var(--surface);color:var(--muted);font:550 .82rem var(--font-sans);cursor:pointer}
.de-vote-btn.is-active{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--panel));font-weight:650}
.de-pager{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-top:1.25rem}
.de-pager-card{display:flex;align-items:center;gap:1rem;min-height:4.75rem;padding:1rem 1.25rem;background:var(--panel);border:1px solid var(--rule);border-radius:.75rem;cursor:pointer;text-align:start;transition:border-color .15s,background .15s}
.de-pager-card:hover{border-color:var(--accent);background:var(--hover)}
.de-pager-next{grid-column:2;justify-content:flex-end;text-align:end}
.de-pager-txt{display:grid;gap:.12rem}
.de-pager-txt small{font:600 .72rem var(--font-sans);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.de-pager-txt strong{font:600 1.02rem var(--font-serif);color:var(--ink)}
.de-pager-arrow{font-size:1.55rem;line-height:1;color:var(--accent);flex-shrink:0}
.de-suggest-dialog{width:min(30rem,calc(100vw - 2rem));padding:1.35rem;border:1px solid var(--rule);border-radius:.85rem;background:var(--panel);color:var(--ink);box-shadow:0 24px 60px #0004}
.de-suggest-dialog::backdrop{background:color-mix(in srgb,#0b1220 55%,transparent)}
.de-suggest-dialog h3{margin:0 0 .45rem;font:normal 1.35rem var(--font-serif)}
.de-suggest-dialog textarea{width:100%;min-height:5.5rem;padding:.65rem;font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-radius:.45rem;box-sizing:border-box}
.de-suggest-actions{display:flex;justify-content:flex-end;gap:.55rem;margin-top:.85rem}
.de-suggest-actions button{padding:.45rem .95rem;border-radius:.45rem;border:1px solid var(--rule);background:var(--surface);color:var(--ink);font:600 .88rem var(--font-sans);cursor:pointer}
.de-suggest-actions button.primary{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
@media(max-width:52rem){.de-levels,.de-pager{grid-template-columns:1fr}.de-pager-next{grid-column:1}}
`
  const payload = JSON.stringify({ levels: LEVELS, lessons: LESSONS, locales }).replaceAll('<', '\\u003c')
  const client = `(function(){
var d=JSON.parse(document.getElementById('de-data').textContent)
var flags={ar:'🇸🇦',de:'🇩🇪',en:'🇬🇧',es:'🇪🇸',fr:'🇫🇷',hi:'🇮🇳',it:'🇮🇹',ja:'🇯🇵',ko:'🇰🇷',nl:'🇳🇱',pl:'🇵🇱',pt:'🇵🇹',ru:'🇷🇺',tr:'🇹🇷',zh:'🇨🇳'}
var enNames={ar:'Arabic',de:'German',en:'English',es:'Spanish',fr:'French',hi:'Hindi',it:'Italian',ja:'Japanese',ko:'Korean',nl:'Dutch',pl:'Polish',pt:'Portuguese',ru:'Russian',tr:'Turkish',zh:'Chinese'}
var supported={en:true,it:true}
function readUi(){try{return localStorage.getItem('polyglotta.ui')||''}catch(e){return ''}}
var ui=readUi()||(navigator.language||'en').split('-')[0]
if(!d.locales[ui])ui='en'
var view='levels'
var activeId=''
var doneKey='polyglotta.de.done.v1'
var voteKey='polyglotta.votes.v1'
var suggKey='polyglotta.de.suggestions.v1'
function readJson(k,f){try{return JSON.parse(localStorage.getItem(k)||'null')||f}catch(e){return f}}
function saveJson(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function isSignedIn(){
 var s=readJson('polyglotta.session.v1',null)
 if(!s||!s.token)return false
 var exp=s.expiresAt||s.expires_at
 if(exp&&Number.isFinite(Date.parse(exp))&&Date.parse(exp)<=Date.now())return false
 return true
}
function isMissing(){return !supported[ui]}
function isIt(){return ui==='it'}
function locText(en,it){return isIt()?it:en}
function mk(p,t,txt,cls){var e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;p.append(e);return e}
var dialog=document.createElement('dialog');dialog.className='de-suggest-dialog'
document.body.append(dialog)
function openSuggest(keyLabel,sourceText){
 if(!isSignedIn()){
  if(typeof window.poliglottaOpenAccount==='function'){window.poliglottaOpenAccount('login')}
  return
 }
 dialog.replaceChildren()
 mk(dialog,'h3',locText('Suggest translation ('+ui.toUpperCase()+')','Suggerisci traduzione ('+ui.toUpperCase()+')'))
 var p=mk(dialog,'p',keyLabel);p.style.fontSize='.84rem';p.style.color='var(--muted)';p.style.margin='0 0 .5rem'
 var src=mk(dialog,'p',sourceText);src.style.fontSize='.88rem';src.style.background='var(--surface)';src.style.padding='.5rem .75rem';src.style.borderRadius='.4rem';src.style.margin='0 0 .65rem'
 var ta=mk(dialog,'textarea');ta.placeholder=locText('Enter the '+ui.toUpperCase()+' translation...','Inserisci la traduzione in '+ui.toUpperCase()+'...')
 var st=mk(dialog,'div','');st.style.fontSize='.84rem';st.style.minHeight='1.1rem';st.style.marginTop='.35rem'
 var acts=mk(dialog,'div','','de-suggest-actions')
 var closeB=mk(acts,'button',locText('Cancel','Annulla'));closeB.type='button';closeB.onclick=function(){dialog.close()}
 var sendB=mk(acts,'button',locText('Save suggestion','Salva suggerimento'),'primary');sendB.type='button'
 sendB.onclick=function(){
  var val=ta.value.trim()
  if(!val){st.textContent=locText('Write a translation first.','Scrivi prima una traduzione.');return}
  var all=readJson(suggKey,[])
  all.push({key:keyLabel,locale:ui,text:val,at:new Date().toISOString()})
  saveJson(suggKey,all)
  dialog.close()
 }
 dialog.showModal()
 ta.focus()
}
function missingBadge(parent,keyLabel,sourceText){
 var b=mk(parent,'button','⚠ Missing '+ui.toUpperCase()+' · Click to suggest','de-missing-btn')
 b.type='button'
 b.title=isSignedIn()?'Suggest a '+ui.toUpperCase()+' translation':'Sign in to suggest a '+ui.toUpperCase()+' translation'
 b.onclick=function(e){e.stopPropagation();openSuggest(keyLabel,sourceText)}
 return b
}
function maybeMissingBanner(parent){
 if(!isMissing())return
 var ban=mk(parent,'div','','de-missing-banner')
 mk(ban,'span','⚠ Missing '+ui.toUpperCase()+' translations for German explanations. Click any red marker to suggest one'+(isSignedIn()?'':' (sign in required)')+'.')
 missingBadge(ban,'de.course.overview','German CEFR A1-C2 course explanations')
}
function render(){
 document.documentElement.lang=supported[ui]?ui:'en'
 var root=document.getElementById('de-root')
 root.replaceChildren()
 var done=readJson(doneKey,{})
 var doneCount=d.lessons.filter(function(l){return done[l.id]}).length
 var totalCount=d.lessons.length
 var pct=totalCount?Math.round((doneCount/totalCount)*100):0
 maybeMissingBanner(root)
 if(view==='levels'){
  var hero=mk(root,'section','','de-hero')
  mk(hero,'div','CEFR · A1–C2','de-eyebrow')
  mk(hero,'h1',isMissing()?'Deutsch ['+ui.toUpperCase()+' missing]':locText('German','Tedesco'))
  mk(hero,'p',isMissing()?'Course description missing in '+ui.toUpperCase()+'.':locText('Structured CEFR A1–C2 learning path with ordered prerequisites.','Percorso strutturato QCER A1–C2 con prerequisiti in ordine.'))
  var prow=mk(hero,'div','','de-progress-row')
  var play=mk(prow,'button','▶','de-play');play.type='button';play.setAttribute('aria-label','Study German A1')
  play.onclick=function(){view='path';render()}
  var track=mk(prow,'div','','de-track')
  var fill=mk(track,'div','','de-fill');fill.style.width=pct+'%'
  mk(prow,'span',doneCount+' / '+totalCount,'de-count')
  var grid=mk(root,'div','','de-levels')
  d.levels.forEach(function(lv){
   var card=mk(grid,'button','','de-level-card');card.type='button'
   if(!lv.ready)card.disabled=true
   else card.onclick=function(){view='path';render()}
   var head=mk(card,'div','','de-level-head')
   var left=mk(head,'div','','de-level-left')
   mk(left,'span',lv.code,'de-level-code')
   mk(left,'span',isMissing()?'['+lv.code+'.title missing]':locText(lv.titleEn,lv.titleIt),'de-level-title')
   if(!lv.ready)mk(head,'span',locText('Planned','In arrivo'),'de-badge-soon')
   else mk(head,'span','→','')
   var meta=mk(card,'div','','de-level-meta')
   mk(meta,'span',lv.planned+(lv.ready?' / '+lv.planned+' A1':' planned'))
   if(lv.prereq.length)mk(meta,'span',locText('After: ','Dopo: ')+lv.prereq.join(', '))
  })
 } else if(view==='path'){
  var tb=mk(root,'div','','de-topbar')
  var back=mk(tb,'button','← '+locText('German · Levels','Tedesco · Livelli'),'de-back');back.type='button'
  back.onclick=function(){view='levels';render()}
  mk(tb,'span',doneCount+' / '+totalCount+' · '+pct+'%','de-count')
  var hero2=mk(root,'section','','de-hero')
  mk(hero2,'div','A1 · '+locText('Learning path','Percorso'),'de-eyebrow')
  mk(hero2,'h1',isMissing()?'German A1 ['+ui.toUpperCase()+' missing]':locText('German · A1 Foundations','Tedesco · Basi A1'))
  if(isMissing())missingBadge(hero2,'de.a1.title','German · A1 Foundations')
  var list=mk(root,'div','','de-path-list')
  var byId={};d.lessons.forEach(function(l){byId[l.id]=l})
  d.lessons.forEach(function(l){
   var row=mk(list,'button','','de-lesson-row');row.type='button'
   row.onclick=function(){activeId=l.id;view='lesson';render();window.scrollTo(0,0)}
   mk(row,'span',String(l.order).padStart(2,'0'),'de-lesson-num')
   var b=mk(row,'span','','de-lesson-body')
   mk(b,'strong',isMissing()?'['+l.id+'.title missing]':locText(l.titleEn,l.titleIt))
   var req=l.prereq.length?locText('After: ','Dopo: ')+l.prereq.map(function(id){return isMissing()?id:locText(byId[id].titleEn,byId[id].titleIt)}).join(', '):l.category
   mk(b,'small',req)
   mk(row,'span',done[l.id]?'✓':'→','de-lesson-status'+(done[l.id]?' is-done':''))
  })
 } else {
  var idx=d.lessons.findIndex(function(x){return x.id===activeId})
  if(idx<0)idx=0
  var l=d.lessons[idx]
  var byId={};d.lessons.forEach(function(x){byId[x.id]=x})
  var tb=mk(root,'div','','de-topbar')
  var back=mk(tb,'button','← A1 · '+locText('Learning path','Percorso'),'de-back');back.type='button'
  back.onclick=function(){view='path';render();window.scrollTo(0,0)}
  mk(tb,'span',locText('Lesson ','Lezione ')+(idx+1)+' / '+totalCount,'de-count')
  var art=mk(root,'article','','de-article')
  mk(art,'div',l.category,'de-eyebrow')
  mk(art,'h2',isMissing()?'['+l.id+'.title missing]':locText(l.titleEn,l.titleIt))
  if(isMissing())missingBadge(art,l.id+'.title',l.titleEn)
  if(l.prereq.length){
   var pr=mk(art,'div','','de-prereqs')
   mk(pr,'span',locText('Prerequisites:','Prima ripassa:'))
   l.prereq.forEach(function(pid){
    var chip=mk(pr,'button',isMissing()?pid:locText(byId[pid].titleEn,byId[pid].titleIt),'de-prereq-chip');chip.type='button'
    chip.onclick=function(){activeId=pid;render();window.scrollTo(0,0)}
   })
  }
  if(isMissing()){
   var mp=mk(art,'p','['+l.id+'.body missing in '+ui.toUpperCase()+']');mp.style.color='#e05252'
   missingBadge(art,l.id+'.body',l.bodyEn)
  } else {
   var bp=mk(art,'p',locText(l.bodyEn,l.bodyIt));bp.style.margin='0';bp.style.lineHeight='1.6'
  }
  var ex=mk(art,'div','','de-ex')
  mk(ex,'strong',l.exampleDe)
  if(isMissing()){
   missingBadge(ex,l.id+'.example',l.exampleEn)
  } else {
   mk(ex,'span',locText(l.exampleEn,l.exampleIt))
  }
  var q=mk(art,'div','','de-quiz')
  mk(q,'div',l.question)
  var opts=mk(q,'div','','de-opts')
  var res=mk(q,'div','','de-res')
  l.options.forEach(function(o,oi){
   var b=mk(opts,'button',o);b.type='button'
   b.onclick=function(){
    opts.querySelectorAll('button').forEach(function(x){x.classList.remove('is-ok','is-bad')})
    var ok=oi===l.answer
    b.classList.add(ok?'is-ok':'is-bad')
    if(ok){var dd=readJson(doneKey,{});dd[l.id]=true;saveJson(doneKey,dd)}
    res.textContent=ok?locText('Correct!','Corretto!'):locText('Try again — answer: ','Riprova — soluzione: ')+l.options[l.answer]
   }
  })
  var votes=readJson(voteKey,{})
  var curRating=(votes[l.id]&&typeof votes[l.id]==='object')?votes[l.id].rating:0
  var vb=mk(art,'div','','de-votes')
  ;[[5,'Very useful','Molto utile'],[4,'Useful','Utile'],[3,'Neutral','Neutro'],[2,'Confusing','Confuso'],[1,'Very confusing','Molto confuso']].forEach(function(pair){
   var bt=mk(vb,'button',locText(pair[1],pair[2]),'de-vote-btn'+(curRating===pair[0]?' is-active':''));bt.type='button'
   bt.onclick=function(){
    var all=readJson(voteKey,{})
    all[l.id]={rating:pair[0],vote:pair[0]>=4?'good':pair[0]===3?'neutral':'bad'}
    saveJson(voteKey,all)
    vb.querySelectorAll('button').forEach(function(x){x.classList.remove('is-active')})
    bt.classList.add('is-active')
   }
  })
  var pager=mk(root,'nav','','de-pager')
  if(idx>0){
   var prev=d.lessons[idx-1]
   var pb=mk(pager,'button','','de-pager-card');pb.type='button'
   mk(pb,'span','←','de-pager-arrow')
   var pt=mk(pb,'span','','de-pager-txt')
   mk(pt,'small',locText('Previous lesson','Lezione precedente'))
   mk(pt,'strong',isMissing()?prev.id:locText(prev.titleEn,prev.titleIt))
   pb.onclick=function(){activeId=prev.id;render();window.scrollTo(0,0)}
  }
  if(idx<d.lessons.length-1){
   var nxt=d.lessons[idx+1]
   var nb=mk(pager,'button','','de-pager-card de-pager-next');nb.type='button'
   var nt=mk(nb,'span','','de-pager-txt')
   mk(nt,'small',locText('Next lesson','Lezione successiva'))
   mk(nt,'strong',isMissing()?nxt.id:locText(nxt.titleEn,nxt.titleIt))
   mk(nb,'span','→','de-pager-arrow')
   nb.onclick=function(){activeId=nxt.id;render();window.scrollTo(0,0)}
  }
 }
}
var dock=document.createElement('div');dock.className='floating-controls'
var picker=document.createElement('details');picker.className='language-picker'
var sum=document.createElement('summary');sum.textContent=flags[ui]||'🌐'
var inp=document.createElement('input');inp.type='search';inp.placeholder='Search · Cerca'
var list=document.createElement('div');list.className='language-options'
function fill(){
 list.replaceChildren()
 var term=inp.value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase()
 Object.keys(d.locales).forEach(function(code){
  var n=d.locales[code].name,en=enNames[code]||''
  var label=en&&en.toLowerCase()!==n.toLowerCase()?n+' · '+en:n
  if((label+' '+code).normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().indexOf(term)===-1)return
  var b=document.createElement('button');b.type='button';b.textContent=(flags[code]||'🌐')+' '+label
  if(code===ui)b.setAttribute('aria-current','true')
  b.onclick=function(){ui=code;try{localStorage.setItem('polyglotta.ui',code)}catch(e){};sum.textContent=flags[code]||'🌐';picker.open=false;render();fill()}
  list.append(b)
 })
}
inp.oninput=fill
picker.ontoggle=function(){if(picker.open){inp.value='';fill();inp.focus()}}
document.addEventListener('click',function(e){if(!picker.contains(e.target))picker.open=false})
picker.append(sum,inp,list)
var th=document.createElement('button');th.type='button';th.className='theme-toggle'
var sys=matchMedia('(prefers-color-scheme: dark)')
function readS(){try{return JSON.parse(localStorage.getItem('polyglotta.reading.v1')||'null')||{}}catch(e){return {}}}
function applyT(){var s=readS();var n=s.theme==='night'||(s.theme!=='light'&&s.theme!=='paper'&&sys.matches);document.documentElement.dataset.theme=s.theme==='paper'?'paper':n?'night':'light';th.textContent=n?'☀':'☾'}
th.onclick=function(){var s=readS();var n=s.theme==='night'||(s.theme!=='light'&&s.theme!=='paper'&&sys.matches);s.theme=n?'light':'night';try{localStorage.setItem('polyglotta.reading.v1',JSON.stringify(s))}catch(e){};applyT()}
dock.append(picker,th);document.body.append(dock)
applyT();fill();render()
})()`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Poliglotta · Deutsch</title><link rel="icon" type="image/svg+xml" href="../favicon.svg"><style>${css}\n${pageCss}</style><script>${themeInit}</script></head><body><header><a class="logo" href="../index.html">Poliglotta</a><span class="crumb" aria-hidden="true">/</span><span class="crumb-current" aria-current="page">🇩🇪 Deutsch</span><div class="header-controls"></div></header><main id="de-root"></main><footer class="site-footer"><div class="footer-links"><a class="footer-link" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">Poliglotta · GitHub</a><a class="footer-link" href="../downloads/index.html">Download &amp; Dataset</a></div></footer><script type="application/json" id="de-data">${payload}</script><script>${client}</script><script>${accountJs}</script></body></html>`
}
