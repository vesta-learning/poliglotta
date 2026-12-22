import {simulation} from './simulation.js'
import {versionPanel,archiveView} from './versions.js'
import {inbox} from './contributions.js'
import {packetScope,planReviews,undoReviews,editorialReport,verdicts,verdict,token} from './scorecard.js'

const {curriculum,pilot,records,counts,packet,packets=[]}=JSON.parse(document.querySelector('#data').textContent)
const main=document.querySelector('main')
const levels=[...new Set(curriculum.map(r=>r.level))]
const byId=new Map(records.map(r=>[r.id,r]))
const storage='polyglotta.editor.v1'+(packet?'.'+packet.id:'')

let notes={}, progress={}, batch={}, conflicts=[]
let savedNotes,savedStudy,blocked=false
try {
  savedNotes=localStorage.getItem(storage)
  savedStudy=localStorage.getItem(storage+'.study')
  notes=JSON.parse(savedNotes)||{}
  progress=JSON.parse(savedStudy)||{}
  const undo=JSON.parse(localStorage.getItem(storage+'.undo'))
  if(undo?.snapshot===savedNotes){
    for(const id of undo.ids)if(Object.hasOwn(notes,id))batch[id]=notes[id]
  }
} catch {blocked=true}

function persist() {
  try {
    if(blocked||localStorage.getItem(storage)!==savedNotes||localStorage.getItem(storage+'.study')!==savedStudy)throw Error()
    const next=JSON.stringify(notes)
    localStorage.setItem(storage,next)
    savedNotes=next
    const study=JSON.stringify(progress)
    localStorage.setItem(storage+'.study',study)
    savedStudy=study
    const ids=Object.keys(batch).filter(id=>batch[id]===notes[id])
    if(ids.length)localStorage.setItem(storage+'.undo',JSON.stringify({snapshot:next,ids}))
    else localStorage.removeItem(storage+'.undo')
  } catch {
    document.querySelector('#warning').textContent='Salvataggio incompleto o modifiche in un’altra scheda. Esporta i pareri prima di ricaricare.'
  }
}

function add(parent,tag,text='',cls='') {
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  parent.append(node)
  return node
}

function button(parent,label,action,cls='') {
  const b=add(parent,'button',label,cls)
  b.type='button'
  b.onclick=action
  return b
}

const bar=parent=>add(parent,'div','','actions')

// Sub-navigation slot inserted once between header and main so child views can safely call main.replaceChildren().
const subtabsNav=document.createElement('nav')
subtabsNav.className='portal-subtabs'
subtabsNav.setAttribute('aria-label','Sottosezioni')
subtabsNav.hidden=true
main.parentNode.insertBefore(subtabsNav,main)

// Toast notification pill.
const toastEl=document.createElement('div')
toastEl.className='portal-toast'
toastEl.setAttribute('role','status')
toastEl.setAttribute('aria-live','polite')
document.body.append(toastEl)
let toastTimer=null
function showToast(text,tone=''){
  clearTimeout(toastTimer)
  toastEl.textContent=text
  toastEl.className='portal-toast is-visible'+(tone?' is-'+tone:'')
  toastTimer=setTimeout(()=>{toastEl.className='portal-toast'},2200)
}

// Active keyboard shortcut handler (cleaned up when navigating away from Revisione).
let shortcutHandler=null
function detachShortcuts(){
  if(shortcutHandler){
    document.removeEventListener('keydown',shortcutHandler)
    shortcutHandler=null
  }
}

let activeNavId=''
let activeSubKey=''
function setNav(navId,subItems=[],subKey=''){
  activeNavId=navId
  activeSubKey=subKey
  for(const btn of document.querySelectorAll('.portal-nav button')){
    if(btn.id===navId)btn.setAttribute('aria-current','page')
    else btn.removeAttribute('aria-current')
  }
  subtabsNav.replaceChildren()
  if(subItems.length){
    subtabsNav.hidden=false
    for(const item of subItems){
      const b=button(subtabsNav,item.label,item.action)
      if(item.key===subKey)b.setAttribute('aria-current','page')
    }
  }else{
    subtabsNav.hidden=true
  }
}

function view(title,reading=false) {
  detachShortcuts()
  main.replaceChildren()
  main.className=reading?'reading':''
  if(title){
    const h=add(main,'h1',title)
    h.tabIndex=-1
    h.focus({preventScroll:true})
  }
  window.scrollTo(0,0)
}

// Renders text cleanly, turning lines starting with `> ` into styled callout blockquotes (no raw `> `).
function renderRichText(parent,text){
  if(!text)return
  const lines=String(text).split(/\r?\n/)
  let quoteLines=[]
  function flushQuote(){
    if(!quoteLines.length)return
    add(parent,'blockquote',quoteLines.join('\n'),'review-quote')
    quoteLines=[]
  }
  for(const raw of lines){
    const line=raw.trimEnd()
    if(/^\s*>\s?/.test(line)){
      quoteLines.push(line.replace(/^\s*>\s?/,''))
    }else{
      flushQuote()
      if(line.trim())add(parent,'p',line,'review-text-line')
    }
  }
  flushQuote()
}

function renderBilingual(parent,itText,enText,options={}){
  const {itTitle='',extractEnTitle=false,compact=false}=options
  const hasIt=Boolean(itText&&String(itText).trim())
  const hasEn=Boolean(enText&&String(enText).trim())
  if(!hasIt&&!hasEn)return
  const grid=add(parent,'div','','review-bilingual'+(hasIt&&hasEn?'':' is-single')+(compact?' review-bilingual-compact':''))
  if(hasIt){
    const col=add(grid,'div','','review-lang-col')
    col.lang='it'
    add(col,'span','IT · Italiano','review-lang-badge')
    if(itTitle)add(col,'h3',itTitle,'review-col-title')
    renderRichText(col,itText)
  }
  if(hasEn){
    const col=add(grid,'div','','review-lang-col')
    col.lang='en'
    add(col,'span','EN · English','review-lang-badge')
    let body=String(enText)
    if(extractEnTitle){
      const nl=body.indexOf('\n')
      if(nl>0&&!/^\s*>/.test(body.slice(0,nl))){
        add(col,'h3',body.slice(0,nl).trim(),'review-col-title')
        body=body.slice(nl+1)
      }
    }
    renderRichText(col,body)
  }
}

function verdictBadgeInfo(status){
  if(status===verdicts[1])return {label:'✓ '+status,cls:'is-good'}
  if(status===verdicts[2]||status===verdicts[5])return {label:'✕ '+status,cls:'is-bad'}
  if(status===verdicts[3]||status===verdicts[4])return {label:'! '+status,cls:'is-warn'}
  return {label:verdicts[0],cls:''}
}

function queueSubtabs(){
  return [
    {key:'reports',label:'Segnalazioni',action:openReports},
    {key:'proposals',label:'Proposte',action:openProposals},
    {key:'scorecard',label:'Scorecard',action:openScorecard},
  ]
}

function toolsSubtabs(){
  return [
    {key:'archive',label:'Archivio bozze',action:openArchive},
    {key:'guide',label:'Guida',action:openGuide},
  ]
}

function openReports(){
  setNav('tab-queue',queueSubtabs(),'reports')
  simulation({add,button,main,view,review,byId})
}

function openProposals(){
  setNav('tab-queue',queueSubtabs(),'proposals')
  inbox({main,records,byId,add,button,review,view})
}

function openScorecard(){
  setNav('tab-queue',queueSubtabs(),'scorecard')
  scorecard()
}

function openArchive(){
  setNav('tab-tools',toolsSubtabs(),'archive')
  archiveView({main,byId,add,button,review,view})
}

function openGuide(){
  setNav('tab-tools',toolsSubtabs(),'guide')
  guide()
}

function home() {
  if(!packet)setNav('tab-courses')
  view('Corsi')
  add(main,'p','Sei percorsi di studio · Lezioni ed esercizi in italiano e inglese. I progressi restano nel browser.')
  const grid=add(main,'div','','portal-courses-grid')
  const labels={
    A1:'Presentarsi e parlare della propria giornata',
    A2:'Raccontare esperienze e fare programmi',
    B1:'Formulare ipotesi e riferire discorsi',
    B2:'Cambiare prospettiva e argomentare',
    C1:'Dare rilievo alle idee e collegarle',
    C2:'Precisare il significato e adattare il registro'
  }
  for(const level of levels){
    const box=add(grid,'section','','portal-course-card')
    const rows=curriculum.filter(r=>r.level===level)
    const {practice,chapters}=counts[level]
    add(box,'span',level,'volume')
    const heading=add(box,'h2')
    const courseLink=add(heading,'a',labels[level]+' →')
    courseLink.href='en/'+level.toLowerCase()+'/index.html'
    courseLink.setAttribute('aria-label','Apri il corso '+level+' · '+labels[level])
    add(box,'small',chapters+' capitoli · '+rows.length+' lezioni · '+practice+' esercizi · '+rows.length*2+' quesiti finali')
    if(level!=='A1')button(box,'Laboratorio di scrittura · IT · '+rows.filter(r=>progress[r.slug]).length+' / '+rows.length,()=>course(level),'link')
  }
  add(main,'small','Le banche includono varianti delle stesse frasi. Le verifiche non certificano il livello QCER.')
}

function course(level) {
  if(!packet)setNav('tab-courses')
  const rows=curriculum.filter(r=>r.level===level)
  view('Inglese · '+level)
  add(main,'p','La spunta indica una risposta corretta. Ripetendo una scheda ritrovi la stessa domanda. Non è una stima del livello.')
  const next=rows.find(r=>!progress[r.slug])
  if(next)button(main,'Continua · '+next.objective,()=>lesson(next),'primary')
  const grid=add(main,'div','','grid')
  for (const [chapter,unit] of Map.groupBy(rows,r=>r.chapter)) {
    const box=add(grid,'section')
    add(box,'h2',chapter)
    for (const row of unit) {
      const result=progress[row.slug]
      button(box,(result==='ok'?'✓ ':result?'Ripassa · ':'')+row.objective,()=>lesson(row),'link')
    }
  }
}

function lesson(row) {
  if(!packet)setNav('tab-courses')
  const card=pilot[row.slug]
  view(row.objective,true)
  button(main,'← '+row.level+' · '+row.chapter,()=>course(row.level),'link')
  add(main,'p',card.rule)
  add(main,'blockquote',row.example).lang='en'
  add(main,'h2','Prova tu')
  add(main,'p',card.prompt)
  const choices=bar(main)
  const options=[card.answer,card.alternative]
  if(Math.random()<.5)options.reverse()
  for (const option of options) button(choices,option,()=>{
    const ok=option===card.answer
    progress[row.slug]=ok?'ok':'retry'
    persist()
    choices.replaceChildren()
    const feedback=add(choices,'div')
    const result=add(feedback,'p',ok?'Corretto.':'Hai scelto «'+option+'». Risposta prevista: '+card.answer,ok?'good':'bad')
    result.setAttribute('role','status')
    add(feedback,'p',card.prompt.replace('___',card.answer))
    add(feedback,'p',card.rule)
    const next=curriculum[curriculum.indexOf(row)+1]
    if(next?.level===row.level)button(main,'Avanti →',()=>lesson(next),'primary')
    else button(main,'Torna al corso',()=>course(row.level),'primary')
  },'option')
  button(main,'Valuta questa domanda',()=>review(row.slug+'-check'),'link')
  add(main,'hr')
  add(main,'h2','Scrivi tu')
  const label=add(main,'label',card.task)
  const input=add(label,'textarea')
  input.lang='en'
  input.rows=4
  const draftKey=storage+'.writing.'+row.slug
  const hint=add(main,'small','Bozza salvata in questo browser. Cancella il testo per rimuoverla.')
  try{input.value=localStorage.getItem(draftKey)||''}catch{hint.textContent='Archivio non disponibile'}
  input.oninput=()=>{
    try{
      if(input.value)localStorage.setItem(draftKey,input.value)
      else localStorage.removeItem(draftKey)
    }catch{hint.textContent='Salvataggio non riuscito. Copia il testo prima di uscire.'}
  }
  button(main,'Seleziona testo per copiarlo',()=>input.select(),'link')
  const model=add(main,'details')
  add(model,'summary','Confronta con una possibile risposta')
  add(model,'blockquote',card.model).lang='en'
  add(model,'p','Hai conservato il significato, il tempo e il registro richiesti? Formulazioni diverse possono essere corrette.')
  button(main,'Valuta la consegna',()=>review(row.slug+'-writing'),'link')
}

function packetGuide(){
  setNav('help')
  view('Istruzioni per il revisore',true)
  add(main,'h2',packet.level+' · '+packet.chapter)
  for(const text of [
    'Questo file contiene '+records.length+' elementi in bozza. Usa un browser recente. Tutti i giudizi rimangono in questo browser fino all’esportazione.',
    '1. Apri Revisione. Risolvi ogni esercizio prima di mostrare le soluzioni. Verifica entrambe le letture e la naturalezza della frase completa.',
    '2. Seleziona un giudizio. Se ci sono problemi, proponi una correzione e spiegane il motivo. Per le produzioni sono possibili risposte diverse dal modello.',
    '3. Controlla prima di tutto le alternative plausibili, il registro e i prerequisiti. Per procedere usa Avanti o le frecce. Per riprendere apri Filtri e seleziona Da leggere.',
    '4. Esporta i pareri in JSON anche a metà lavoro. Conserva una copia. Restituisci solo il JSON al responsabile, senza inserire dati personali. Il parere non autorizza la pubblicazione.'
  ])add(main,'p',text)
  button(main,'Apri revisione',()=>review(),'primary')
}

function guide() {
  view('Guida admin',true)
  add(main,'p','Questa è la copia di lavoro. Nessun accesso, nessun invio al server. Un parere non modifica i corsi né autorizza una pubblicazione.')
  for (const [title,body] of [
    ['1 · Prova come studente','Apri Corsi, entra in A1, scegli Studies oppure plays? nel capitolo Abitudini e completa dieci domande. Fai anche la verifica di capitolo. Controlla se capisci perché hai sbagliato e dove tornare.'],
    ['Scorecard · Scegli il lavoro','Apri Coda & Report → Scorecard, scegli un livello e un capitolo. Parti dalle sospensioni, poi esamina le ambiguità e le correzioni. Esporta i conteggi per confrontare due sessioni. Per conservare le note usa Esporta pareri nei filtri di Revisione.'],
    ['Lotti offline','Da Scorecard espandi un livello e scarica il file del capitolo. Contiene anche le soluzioni. Consegnalo solo al revisore scelto. Per acquisire i pareri importa il JSON in Revisione e controlla i conflitti. Il file non prova chi lo ha compilato.'],
    ['2 · Assegna un lotto','Un docente competente nella lingua può controllare un solo capitolo. Concordate chi esamina quali ID. Per ogni livello distinguete testo inglese e spiegazione italiana. Non inviare CV, documenti o credenziali assieme ai pareri.'],
    ['3 · Revisione rapida e scorciatoie','In Revisione usa i pulsanti rapidi o la tastiera: 1 conferma la voce e avanza, 2 apre il motivo rapido per segnalare un errore, 3 apre la modifica strutturata. Le frecce sinistra e destra scorrono le voci.'],
    ['4 · Scrivi una modifica concreta','Esempio: “Accettare anche traveling per l’inglese americano. Verificare che travelling rimanga valido.” Se manca contesto, proponi la frase completa. Sospendere segnala un problema grave ma non oscura nulla online.'],
    ['5 · Conserva i giudizi','Le modifiche alle note si salvano localmente. Esporta il JSON prima di cambiare dispositivo. Importa una copia alla volta. Apri Pareri discordanti per confrontare i testi. Resta attivo quello locale. Annulla ultimo import rimuove le aggiunte ancora invariate fino al prossimo import con aggiunte se il salvataggio locale riesce. Conserva gli originali.'],
    ['Bozze e cronologia','Apri Revisione e scegli Modifica (3). Modifica i campi, indica il motivo e registra la versione. Un ripristino aggiunge una versione. In Strumenti → Archivio bozze puoi consultare i lavori iniziati, anche su revisioni superate, ed esportare le bozze. Il backup dei pareri è separato.'],
    ['Voti dei revisori','In Coda & Report → Proposte importa i contributi di uno studente. Condividi lo stesso JSON con i revisori autorizzati. Ciascuno può restituire un file di voti tramite Confronta i voti dei revisori. Gli alias non certificano la provenienza.'],
    ['Lotti Codex','In Coda & Report → Proposte seleziona fino a 20 voci, apri Lotti Codex e scarica il documento privato. Affidalo a Codex con le istruzioni della roadmap. Importa il lotto compilato entro 72 ore nello stesso browser. Un incarico può essere revocato. Ogni parere resta consultivo.'],
    ['6 · Decidi cosa rendere disponibile','Fai correggere gli elementi contestati, ripeti la prova su frasi nuove, chiedi una conferma umana sulla versione finale. La promozione nei contenuti pubblici è ancora un passaggio editoriale separato. Non caricare questa cartella sul dominio.'],
    ['7 · Account e comunità','Il prototipo Worker /admin è separato e non condivide queste note. Non usarlo per invitare persone reali. Prima del lancio servono ruoli per lingua, revoca, storico, ripristino, gestione delle segnalazioni e regole sulla privacy.']
  ]) {
    add(main,'h2',title)
    add(main,'p',body)
  }
  button(main,'Inizia la revisione',()=>review(),'primary')
}

function scorecard() {
  view('Scorecard editoriale')
  const report=editorialReport(records,curriculum,notes)
  add(main,'p','I pareri riguardano la versione corrente. Anche un parere favorevole richiede conferma editoriale. Nessun comando pubblica il materiale.')
  add(main,'h2',report.read+' / '+report.total+' con parere · '+report.open+' da approfondire')
  add(main,'p',report.stale+' note di altre versioni escluse dai conteggi e conservate nel backup.')
  const controls=bar(main)
  button(controls,'Esporta conteggi JSON',()=>{
    const a=add(document.body,'a')
    a.download='polyglotta-scorecard.json'
    a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  })
  add(main,'p','Per iniziare scegli un capitolo e apri Da leggere. Gli approfondimenti includono correzioni, ambiguità, dubbi sul livello e sospensioni.')
  function panel(box,stats,level,chapter){
    const meter=add(box,'progress')
    meter.max=stats.total
    meter.value=stats.read
    meter.setAttribute('aria-label','Elementi con parere · '+level+' '+(chapter||''))
    add(box,'div',stats.read+' / '+stats.total+' con parere · '+stats.open+' da approfondire')
    const buttons=bar(box)
    for(const status of [...verdicts.slice(2).reverse(),verdicts[0],verdicts[1]]) {
      const n=stats.counts[status]
      if(n)button(buttons,status+' · '+n,()=>review(null,{level,chapter,status}),status==='Sospendere'?'bad':'')
    }
  }
  const grid=add(main,'div','','grid')
  for(const group of report.levels){
    const box=add(grid,'section')
    const level=group.level
    add(box,'h2',level+' · '+group.chapters.length+' capitoli')
    panel(box,group,level)
    if(level!=='A1'){
      const items=records.filter(r=>r.level===level&&r.type==='Applicazione')
      const coverage=editorialReport(items,curriculum,notes)
      button(box,'Applicazioni con parere · '+coverage.read+' / '+coverage.total,()=>review(null,{level,type:'Applicazione'}),'link')
    }
    const details=add(box,'details')
    add(details,'summary','Apri i capitoli di '+level)
    for(const chapter of group.chapters){
      add(details,'h3',chapter.chapter)
      const groupPacket=packets.find(p=>p.level===level&&p.chapter===chapter.chapter)
      const link=add(details,'a','Scarica lotto · '+chapter.total+' elementi')
      link.href='review/'+groupPacket.id+'.html'
      link.download=groupPacket.id+'.html'
      link.setAttribute('aria-label','Scarica lotto '+level+' · '+chapter.chapter)
      panel(details,chapter,level,chapter.chapter)
    }
  }
}

function review(initial,scope={}) {
  setNav(packet?'review':'tab-review')
  view('')
  const deck=add(main,'div','','review-deck')

  if(packet){
    const head=add(deck,'div','','review-deck-heading')
    const h=add(head,'h1',packet.level+' · '+packet.chapter)
    h.tabIndex=-1
    h.focus({preventScroll:true})
    add(head,'span','Lotto '+packet.id+' · '+packet.revision.slice(0,8),'review-packet-meta')
  }

  // Slim progress + pager + collapsible filters toggle strip.
  const strip=add(deck,'div','','review-strip')
  const progressWrap=add(strip,'div','','review-progress-wrap')
  const progressLabel=add(progressWrap,'div','','review-progress-label')
  const progressText=add(progressLabel,'span')
  const progressPct=add(progressLabel,'strong')
  const progressBar=add(progressWrap,'div','','review-progress-bar')
  progressBar.setAttribute('role','progressbar')
  progressBar.setAttribute('aria-valuemin','0')
  progressBar.setAttribute('aria-valuemax',String(records.length))
  const progressFill=add(progressBar,'div','','review-progress-fill')

  const pager=add(strip,'div','','review-pager')
  const prevBtn=button(pager,'← Indietro',()=>go(-1))
  const pagerCount=add(pager,'span','0 / 0','review-pager-count')
  const nextBtn=button(pager,'Avanti →',()=>go(1))

  const filterToggle=button(strip,'Filtri ▾',()=>{
    const open=drawer.hidden
    drawer.hidden=!open
    filterToggle.setAttribute('aria-expanded',String(open))
  },'review-filter-toggle')
  filterToggle.setAttribute('aria-expanded','false')

  // Collapsible filters & backup drawer.
  const drawer=add(deck,'div','','portal-filters-drawer')
  drawer.hidden=true
  const filtersGrid=add(drawer,'div','','portal-filters-grid')

  function select(parent,label,items) {
    const field=add(parent,'select')
    field.setAttribute('aria-label',label)
    for (const item of items) add(field,'option',item)
    return field
  }
  const level=select(filtersGrid,'Livello',['Tutti i livelli',...levels])
  const chapter=select(filtersGrid,'Capitolo',['Tutti i capitoli'])
  function chapterOptions(){
    while(chapter.options.length>1)chapter.remove(1)
    const chapters=new Set(curriculum.filter(r=>!level.selectedIndex||level.value===r.level).map(r=>r.chapter))
    for(const name of chapters)add(chapter,'option',name)
  }
  const type=select(filtersGrid,'Tipo',['Tutti i tipi','Lezione','Pratica','Produzione','Applicazione','Situazione','Capitolo','Finale'])
  const status=select(filtersGrid,'Giudizio',['Tutti i giudizi',...verdicts])
  const search=add(filtersGrid,'input','','portal-filters-search')
  search.type='search'
  search.placeholder='Cerca ID, capitolo, obiettivo o frase'
  search.setAttribute('aria-label',search.placeholder)

  const toolsRow=add(drawer,'div','','portal-filters-tools')
  const filesGroup=add(toolsRow,'div','','portal-filters-tools-group')
  const filterActionsGroup=add(toolsRow,'div','','portal-filters-tools-group')

  const message=add(deck,'p','','review-status-msg')
  message.setAttribute('role','status')
  const comparison=add(deck,'details','','review-conflicts')
  comparison.hidden=true

  const cardSlot=add(deck,'div')
  const hint=add(deck,'p','Scorciatoie: 1 conferma · 2 segnala errore · 3 modifica · ← / → cambia voce','review-kbd-hint')

  let rows=[],index=0
  let currentConfirm=null,currentWrong=null,currentEdit=null

  function updateFilterBadge(){
    const active=(level.selectedIndex?1:0)+(chapter.selectedIndex?1:0)+(type.selectedIndex?1:0)+(status.selectedIndex?1:0)+(search.value.trim()?1:0)
    filterToggle.textContent=(active?'Filtri · '+active:'Filtri')+(drawer.hidden?' ▾':' ▴')
  }
  const origToggle=filterToggle.onclick
  filterToggle.onclick=()=>{origToggle();updateFilterBadge()}

  function count() {
    const done=records.filter(r=>verdicts.slice(1).includes(notes[token(r)]?.status)).length
    const total=records.length
    const pct=total?Math.round((done/total)*100):0
    progressText.textContent=done+' / '+total+' revisionati'
    progressPct.textContent=pct+'%'
    progressBar.setAttribute('aria-valuenow',String(done))
    progressFill.style.width=pct+'%'
  }

  function filter(target) {
    const term=search.value.toLowerCase().trim()
    const chapterSlugs=new Set(curriculum.filter(r=>r.chapter===chapter.value).map(r=>r.slug))
    const matches=new Set(curriculum.filter(r=>(!chapter.selectedIndex||chapter.value===r.chapter)&&[r.objective,r.chapter,r.slug].join(' ').toLowerCase().includes(term)).map(r=>r.slug))
    rows=records.filter(r=>(!level.selectedIndex||level.value===r.level)&&
      (!type.selectedIndex||type.value===r.type)&&
      (!status.selectedIndex||status.value===verdict(r,notes))&&
      ((!chapter.selectedIndex||chapterSlugs.has(r.slug))&&(matches.has(r.slug)||r.id.toLowerCase().includes(term)||r.prompt.toLowerCase().includes(term))))
    index=Math.max(0,rows.findIndex(r=>r.id===target))
    updateFilterBadge()
    draw()
  }

  function go(delta){
    const next=index+delta
    if(next<0||next>=rows.length)return
    index=next
    draw()
  }

  function draw() {
    count()
    cardSlot.replaceChildren()
    currentConfirm=currentWrong=currentEdit=null
    const r=rows[index]
    prevBtn.disabled=!rows.length||index===0
    nextBtn.disabled=!rows.length||index>=rows.length-1
    pagerCount.textContent=rows.length?(index+1)+' / '+rows.length:'0 / 0'
    hint.hidden=!r
    if(r)try{localStorage.setItem(storage+'.last',r.id)}catch{}
    if(!r){
      const empty=add(cardSlot,'div','','review-card')
      add(empty,'p','Nessun elemento corrisponde ai filtri attuali.')
      button(empty,'Azzera filtri',()=>{
        level.selectedIndex=type.selectedIndex=status.selectedIndex=0
        search.value=''
        chapterOptions()
        filter()
      },'verdict-edit')
      return
    }

    const row=curriculum.find(x=>x.slug===r.slug)
    const key=token(r)
    const original=notes[key]
    const currentStatus=verdict(r,notes)

    // Spacious editorial review card.
    const card=add(cardSlot,'article','','review-card')

    // Top metadata pills row.
    const meta=add(card,'div','','review-header-meta')
    add(meta,'span',r.level,'review-pill review-pill-level')
    add(meta,'span',row.chapter,'review-pill')
    add(meta,'span',r.type,'review-pill review-pill-type')
    add(meta,'span',r.id+' · '+r.revision.slice(0,8),'review-pill review-pill-id')
    const badge=verdictBadgeInfo(currentStatus)
    const verdictPill=add(meta,'span',badge.label,'review-pill review-pill-verdict '+badge.cls)

    // Card heading.
    add(card,'h2',row.objective,'review-card-title')

    if(r.type==='Lezione'){
      // Clean 2-column IT / EN layout with styled callout blockquotes for `> ...` lines.
      renderBilingual(card,r.it,r.en,{itTitle:r.prompt,extractEnTitle:true})
      if(row.evidence)add(card,'p','Riferimento: '+row.evidence,'review-evidence')
    }else{
      // Questions / exams / production / scenarios: prompt front-and-center.
      const promptEl=add(card,'p',r.prompt,'review-prompt')
      if(r.level&&r.type!=='Produzione')promptEl.lang='en'

      if(r.alternative){
        const opts=add(card,'div','','review-options')
        add(opts,'span','Opzioni','review-options-label')
        const items=[r.answer,...String(r.alternative).split(' · ')].filter(Boolean).sort()
        for(const item of items)add(opts,'span',item,'review-option-chip')
      }

      // Solution & distractors box (open in Admin console for fast review; collapsed in blind offline packet).
      const solBox=add(card,'details','','review-solution-box')
      solBox.open=!packet
      add(solBox,'summary',r.type==='Produzione'?'Risposta modello e spiegazioni':'Soluzione e spiegazioni')
      const solBody=add(solBox,'div','','review-solution-body')

      if(r.answer){
        const ansRow=add(solBody,'div','','review-solution-row')
        add(ansRow,'span',r.type==='Produzione'?'Una risposta possibile':'Chiave','review-field-label')
        add(ansRow,'span',r.answer,'review-answer-highlight')
      }
      if(r.target){
        const tRow=add(solBody,'div','','review-solution-row')
        add(tRow,'span','Errore da individuare','review-field-label')
        add(tRow,'p',r.target,'review-text-line')
      }
      if(r.example){
        const exRow=add(solBody,'div','','review-solution-row')
        add(exRow,'span','Esempio','review-field-label')
        add(exRow,'blockquote',r.example,'review-quote')
      }
      if(r.alternative){
        const altRow=add(solBody,'div','','review-solution-row')
        add(altRow,'span','Distrattori / alternative scartate','review-field-label')
        const list=add(altRow,'div','','review-distractors')
        for(const d of String(r.alternative).split(' · ').filter(Boolean))add(list,'span',d,'review-distractor-chip')
      }
      if(r.it||r.en){
        renderBilingual(solBody,r.it,r.en,{compact:true})
      }
      if(row.evidence){
        add(solBody,'p','Riferimento: '+row.evidence,'review-evidence')
      }
    }

    // Prominent tactile verdict actions bar directly below the card.
    const actions=add(cardSlot,'div','','review-actions')
    actions.style.marginTop='0.95rem'

    function updateVerdictUI(newStatus){
      const nextBadge=verdictBadgeInfo(newStatus)
      verdictPill.textContent=nextBadge.label
      verdictPill.className='review-pill review-pill-verdict '+nextBadge.cls
      count()
    }

    function confirmGood(){
      const existingNote=notes[key]?.note||''
      notes[key]={status:verdicts[1],note:existingNote}
      persist()
      if(index<rows.length-1){
        showToast('✓ Confermato · prossima voce','is-good')
        index++
        draw()
      }else{
        updateVerdictUI(verdicts[1])
        showToast('✓ Confermato (ultima voce)','is-good')
      }
    }

    // Inline quick-reason drawer for "È sbagliato".
    const wrongDrawer=add(cardSlot,'div','','review-wrong-drawer')
    wrongDrawer.hidden=true
    wrongDrawer.style.marginTop='0.65rem'

    let wrongStatus=verdicts.slice(2).includes(currentStatus)?currentStatus:verdicts[2]
    const kindsRow=add(wrongDrawer,'div','','review-wrong-kinds')
    const kindButtons=[]
    for(const st of verdicts.slice(2)){
      const kb=button(kindsRow,st,()=>{
        wrongStatus=st
        for(const [val,btn] of kindButtons)btn.setAttribute('aria-pressed',String(val===wrongStatus))
      })
      kb.setAttribute('aria-pressed',String(st===wrongStatus))
      kindButtons.push([st,kb])
    }

    const wrongInput=add(wrongDrawer,'textarea')
    wrongInput.placeholder='Spiega brevemente il problema o la correzione proposta…'
    wrongInput.setAttribute('aria-label','Motivo del problema')
    wrongInput.maxLength=3000
    wrongInput.rows=2
    wrongInput.value=notes[key]?.note||''

    function saveWrong(){
      notes[key]={status:wrongStatus,note:wrongInput.value.trim()}
      persist()
      if(index<rows.length-1){
        showToast('✕ Segnalato ('+wrongStatus+') · prossima voce','is-bad')
        index++
        draw()
      }else{
        updateVerdictUI(wrongStatus)
        wrongDrawer.hidden=true
        showToast('✕ Segnalato ('+wrongStatus+')','is-bad')
      }
    }

    function openWrong(){
      wrongDrawer.hidden=!wrongDrawer.hidden
      if(!wrongDrawer.hidden){
        wrongInput.focus({preventScroll:true})
        wrongDrawer.scrollIntoView({behavior:'smooth',block:'nearest'})
      }
    }

    wrongInput.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey){
        e.preventDefault()
        saveWrong()
      }else if(e.key==='Escape'){
        e.preventDefault()
        wrongDrawer.hidden=true
      }
    }

    const wrongBtns=add(wrongDrawer,'div','','review-wrong-actions')
    button(wrongBtns,'Salva e avanza',saveWrong,'verdict-bad')
    button(wrongBtns,'Annulla',()=>{wrongDrawer.hidden=true})

    const confirmBtn=button(actions,'',confirmGood,'verdict-good')
    add(confirmBtn,'span','✓ Conferma: è giusto')
    add(confirmBtn,'kbd','1')

    const badBtn=button(actions,'',openWrong,'verdict-bad')
    add(badBtn,'span','✕ È sbagliato')
    add(badBtn,'kbd','2')

    const editBtn=button(actions,'',()=>openEdit(),'verdict-edit')
    add(editBtn,'span','✎ Modifica')
    add(editBtn,'kbd','3')

    // Secondary editorial note & full verdict selector (preserves all existing controls).
    const secondary=add(cardSlot,'details','','review-secondary')
    secondary.style.marginTop='0.65rem'
    add(secondary,'summary',notes[key]?.note?'Nota editoriale e parere dettagliato (nota presente)':'Nota editoriale e parere dettagliato')
    const choice=select(bar(secondary),'Parere',verdicts)
    choice.value=notes[key]?.status||verdicts[0]
    const note=add(secondary,'textarea')
    note.setAttribute('aria-label','Nota editoriale')
    note.placeholder='Spiega il problema e proponi una correzione…'
    note.maxLength=3000
    note.rows=4
    note.value=notes[key]?.note||''
    button(secondary,'Ripristina parere iniziale',()=>{
      if(!confirm('Ripristinare il parere presente all’apertura di questa scheda?'))return
      if(original)notes[key]=original
      else delete notes[key]
      persist()
      draw()
    })
    choice.onchange=note.oninput=()=>{
      if(choice.selectedIndex||note.value)notes[key]={status:choice.value,note:note.value}
      else delete notes[key]
      wrongInput.value=note.value
      persist()
      updateVerdictUI(verdict(r,notes))
    }

    // Inline structured draft/version editor (admin console only).
    let versionWrap=null
    if(!packet){
      versionWrap=add(cardSlot,'div')
      versionWrap.style.marginTop='0.65rem'
      versionPanel({parent:versionWrap,add,button,record:r})
    }

    function openEdit(){
      const details=versionWrap?.querySelector('details.versions')
      if(details){
        details.open=true
        details.scrollIntoView({behavior:'smooth',block:'nearest'})
        const field=details.querySelector('textarea,input')
        if(field)field.focus({preventScroll:true})
      }else{
        secondary.open=true
        secondary.scrollIntoView({behavior:'smooth',block:'nearest'})
        note.focus({preventScroll:true})
      }
    }

    currentConfirm=confirmGood
    currentWrong=openWrong
    currentEdit=openEdit
  }

  // Register keyboard shortcuts for Revisione (ignored while typing in form controls).
  shortcutHandler=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const target=e.target
    if(target&&(target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable))return
    if(e.key==='1'&&currentConfirm){e.preventDefault();currentConfirm()}
    else if(e.key==='2'&&currentWrong){e.preventDefault();currentWrong()}
    else if(e.key==='3'&&currentEdit){e.preventDefault();currentEdit()}
    else if(e.key==='ArrowLeft'){e.preventDefault();go(-1)}
    else if(e.key==='ArrowRight'){e.preventDefault();go(1)}
  }
  document.addEventListener('keydown',shortcutHandler)

  // Export / Import / Undo / Resume tools inside collapsible filters drawer.
  button(filesGroup,'Esporta pareri',()=>{
    const link=document.createElement('a')
    link.download='polyglotta-pareri-'+(packet?packet.id+'-':'')+Date.now()+'.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'polyglotta-reviews-1',packet,notes:packet?Object.fromEntries(records.filter(r=>notes[token(r)]).map(r=>[token(r),notes[token(r)]])):notes},null,2)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  })
  const file=add(filesGroup,'input')
  file.type='file'
  file.accept='.json'
  file.hidden=true
  button(filesGroup,'Importa pareri',()=>file.click())
  const undo=button(filesGroup,'Annulla ultimo import',()=>{
    const size=Object.keys(batch).length
    if(!confirm('Rimuovere i pareri dell’ultimo import ancora invariati? Le modifiche successive restano.'))return
    const removed=undoReviews(notes,batch)
    batch={}
    undo.disabled=true
    persist()
    message.textContent=removed+' pareri rimossi. '+(size-removed)+' già modificati o rimossi.'
    filter()
  })
  undo.disabled=!Object.keys(batch).length

  try{
    const last=localStorage.getItem(storage+'.last')
    if(last&&byId.has(last)&&!initial&&!scope.level)button(filesGroup,'Riprendi da '+last,()=>review(last))
  }catch{}

  button(filterActionsGroup,'Aggiorna filtri',()=>filter(rows[index]?.id))
  button(filterActionsGroup,'Azzera filtri',()=>{
    level.selectedIndex=type.selectedIndex=status.selectedIndex=0
    search.value=''
    chapterOptions()
    filter()
  })

  function compare(position=0){
    comparison.hidden=!conflicts.length
    comparison.replaceChildren()
    if(!conflicts.length)return
    const {id,local,incoming}=conflicts[position]
    add(comparison,'summary','Pareri discordanti al momento dell’import · '+conflicts.length)
    const nav=bar(comparison)
    button(nav,'← Precedente',()=>compare(position-1)).disabled=position===0
    add(nav,'small',(position+1)+' / '+conflicts.length)
    button(nav,'Successivo →',()=>compare(position+1)).disabled=position===conflicts.length-1
    add(comparison,'h2',id)
    for(const [label,note] of [['Locale',local],['Nel file',incoming]]){
      add(comparison,'b',label+' · '+note.status)
      add(comparison,'p',note.note||'Nessuna nota','verbatim')
    }
    button(comparison,'Apri elemento in revisione',()=>{
      level.value=byId.get(id).level
      chapterOptions()
      type.selectedIndex=status.selectedIndex=0
      search.value=''
      filter(id)
      cardSlot.scrollIntoView({behavior:'smooth',block:'start'})
    })
    add(comparison,'p','Il parere locale resta attivo. Conserva il file originale. Il confronto dura fino al prossimo import o alla ricarica della pagina.')
  }
  compare()

  file.onchange=async()=>{
    try {
      if(!file.files[0]||file.files[0].size>20000000)throw Error()
      const doc=JSON.parse(await file.files[0].text())
      const origin=packetScope(doc,packet?[packet]:packets,curriculum,byId)
      const plan=planReviews(doc,byId,notes)
      const size=Object.keys(plan.updates).length
      if(size){
        batch=plan.updates
        undo.disabled=false
        Object.assign(notes,batch)
        persist()
      }
      conflicts=plan.conflicts
      compare()
      message.textContent=(origin?origin+' · ':'')+size+' importati. '+plan.duplicates+' identici, '+conflicts.length+' discordanti, '+plan.stale+' di altre revisioni, '+plan.unknown+' sconosciuti.'
      filter()
    } catch {message.textContent='File incompatibile. Nessuna modifica importata.'}
    file.value=''
  }

  level.onchange=()=>{chapterOptions();filter()}
  for(const field of [chapter,type,status])field.onchange=()=>filter()
  search.oninput=()=>filter()

  if(initial)level.value=byId.get(initial).level
  if(scope.level)level.value=scope.level
  chapterOptions()
  if(scope.chapter)chapter.value=scope.chapter
  if(scope.type)type.value=scope.type
  if(scope.status)status.value=scope.status
  filter(initial)
}

if(packet){
  document.querySelector('#review').onclick=()=>review()
  document.querySelector('#help').onclick=packetGuide
  review()
}else{
  document.querySelector('#tab-review').onclick=()=>review()
  document.querySelector('#tab-courses').onclick=home
  document.querySelector('#tab-queue').onclick=openReports
  document.querySelector('#tab-tools').onclick=openArchive

  if(location.hash==='#admin'||location.hash==='#guide')openGuide()
  else if(location.hash==='#archive')openArchive()
  else if(location.hash==='#scorecard')openScorecard()
  else if(location.hash==='#proposals')openProposals()
  else if(location.hash==='#reports'||location.hash==='#queue')openReports()
  else if(location.hash==='#courses'||location.hash==='#corsi')home()
  else if(packets.length||location.hash==='#review')review()
  else home()
}
