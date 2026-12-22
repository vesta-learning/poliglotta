// Starter German (A1) preview course generator so learners can test a second language right away.
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const LESSONS = [
  {
    id: 'de-pronouns',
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
.de-hero{padding-block:1rem 1.5rem;border-bottom:1px solid var(--rule);margin-bottom:1.75rem}
.de-eyebrow{font-size:.8rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:.4rem}
.de-hero h1{font:normal clamp(2rem,4vw,3rem)/1.1 var(--font-serif);margin:0 0 .5rem}
.de-hero p{margin:0;color:var(--muted);max-width:60ch}
.de-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
.de-card{background:var(--card);border:1px solid var(--rule);border-radius:.75rem;padding:1.25rem;display:grid;gap:.65rem}
.de-cat{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
.de-card h2{font:normal 1.3rem/1.25 var(--font-serif);margin:0}
.de-card p{margin:0;color:var(--muted);font-size:.94rem;line-height:1.5}
.de-ex{background:var(--surface);border-left:3px solid var(--accent);border-radius:.35rem;padding:.55rem .8rem;font-size:.9rem}
.de-ex strong{display:block;color:var(--ink)}
.de-quiz{border-top:1px solid var(--rule);padding-top:.75rem;display:grid;gap:.5rem}
.de-opts{display:flex;flex-wrap:wrap;gap:.45rem}
.de-opts button{font:600 .88rem var(--font-sans);padding:.4rem .8rem;border:1px solid var(--rule);border-radius:.45rem;background:var(--surface);color:var(--ink);cursor:pointer}
.de-opts button.is-ok{border-color:#2a9d5c;background:#2a9d5c22;color:#2a9d5c}
.de-opts button.is-bad{border-color:#c94236;background:#c9423622;color:#c94236}
.de-res{font-size:.85rem;font-weight:600;min-height:1.1rem}
@media(max-width:52rem){.de-grid{grid-template-columns:1fr}}
`
  const payload = JSON.stringify({ lessons: LESSONS, locales }).replaceAll('<', '\\u003c')
  const client = `(function(){
var d=JSON.parse(document.getElementById('de-data').textContent)
var flags={ar:'🇸🇦',de:'🇩🇪',en:'🇬🇧',es:'🇪🇸',fr:'🇫🇷',hi:'🇮🇳',it:'🇮🇹',ja:'🇯🇵',ko:'🇰🇷',nl:'🇳🇱',pl:'🇵🇱',pt:'🇵🇹',ru:'🇷🇺',tr:'🇹🇷',zh:'🇨🇳'}
var enNames={ar:'Arabic',de:'German',en:'English',es:'Spanish',fr:'French',hi:'Hindi',it:'Italian',ja:'Japanese',ko:'Korean',nl:'Dutch',pl:'Polish',pt:'Portuguese',ru:'Russian',tr:'Turkish',zh:'Chinese'}
function readUi(){try{return localStorage.getItem('polyglotta.ui')||''}catch(e){return ''}}
var ui=readUi()||(navigator.language||'en').split('-')[0]
if(!d.locales[ui])ui='en'
function isIt(){return ui==='it'}
function render(){
 document.documentElement.lang=isIt()?'it':'en'
 document.getElementById('de-title').textContent=isIt()?'Tedesco · Anteprima A1':'German · A1 Preview'
 document.getElementById('de-sub').textContent=isIt()?'Cinque regole essenziali per provare un secondo corso su Poliglotta.':'Five core starter rules to test a second language course on Poliglotta.'
 var grid=document.getElementById('de-grid')
 grid.replaceChildren()
 d.lessons.forEach(function(l){
  var c=document.createElement('article');c.className='de-card'
  var cat=document.createElement('span');cat.className='de-cat';cat.textContent=l.category
  var h=document.createElement('h2');h.textContent=isIt()?l.titleIt:l.titleEn
  var p=document.createElement('p');p.textContent=isIt()?l.bodyIt:l.bodyEn
  var ex=document.createElement('div');ex.className='de-ex'
  var s=document.createElement('strong');s.textContent=l.exampleDe
  var tr=document.createElement('span');tr.textContent=isIt()?l.exampleIt:l.exampleEn
  ex.append(s,tr)
  var q=document.createElement('div');q.className='de-quiz'
  var qt=document.createElement('div');qt.textContent=l.question
  var opts=document.createElement('div');opts.className='de-opts'
  var res=document.createElement('div');res.className='de-res'
  l.options.forEach(function(o,idx){
   var b=document.createElement('button');b.type='button';b.textContent=o
   b.onclick=function(){
    opts.querySelectorAll('button').forEach(function(x){x.classList.remove('is-ok','is-bad')})
    var ok=idx===l.answer
    b.classList.add(ok?'is-ok':'is-bad')
    res.textContent=ok?(isIt()?'Corretto!':'Correct!'):(isIt()?'Riprova — soluzione: ':'Try again — answer: ')+l.options[l.answer]
   }
   opts.append(b)
  })
  q.append(qt,opts,res)
  c.append(cat,h,p,ex,q)
  grid.append(c)
 })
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
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Poliglotta · Deutsch</title><link rel="icon" type="image/svg+xml" href="../favicon.svg"><style>${css}\n${pageCss}</style><script>${themeInit}</script></head><body><header><a class="logo" href="../index.html">Poliglotta</a><span class="crumb" aria-hidden="true">/</span><span class="crumb-current" aria-current="page">🇩🇪 Deutsch</span><div class="header-controls"></div></header><main><section class="de-hero"><div class="de-eyebrow">A1 · Starter Preview</div><h1 id="de-title">German · A1 Preview</h1><p id="de-sub"></p></section><div class="de-grid" id="de-grid"></div></main><footer class="site-footer"><div class="footer-links"><a class="footer-link" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">Poliglotta · GitHub</a><a class="footer-link" href="../downloads/index.html">Download &amp; Dataset</a></div></footer><script type="application/json" id="de-data">${payload}</script><script>${client}</script><script>${accountJs}</script></body></html>`
}
