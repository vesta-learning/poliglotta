import {finalSize} from './assessment.js'
import {readingDock} from '../ui/reading-dock.js'
import {simulation} from './simulation.js'
import {versionPanel,archiveView} from './versions.js'
import {inbox} from './contributions.js'
import {packetScope,planReviews,undoReviews,editorialReport,verdicts,verdict,token} from './scorecard.js'

import {format,priority} from './review-ui.js'
const data=JSON.parse(document.querySelector('#data').textContent)
const {pilot,counts,packet,packets=[]}=data
const de=!packet && data.german && localStorage.getItem('polyglotta.review.course')==='de'
const {records,curriculum}=de?data.german:data
const locales={it:'Italiano',en:'English',es:'Español'}
const localeMeta={
  it:{flag:'🇮🇹',label:'🇮🇹 Italiano · Italian'},
  en:{flag:'🇬🇧',label:'🇬🇧 English'},
  es:{flag:'🇪🇸',label:'🇪🇸 Español · Spanish'},
}
const choiceUi=localStorage.getItem('polyglotta.ui')||localStorage.getItem('polyglotta.review.ui')
const ui=Object.hasOwn(locales,choiceUi)?choiceUi:'it'
const t=(it,en,es)=>ui==='es'?es:ui==='en'?en:it
const DEFAULT_API_ORIGIN='https://admin.poliglotta.org'
function getApiBase(){
  try{
    const custom=(localStorage.getItem('polyglotta.apiOrigin')||'').trim()
    if(custom&&/^https?:\/\//i.test(custom))return custom.replace(/\/+$/,'')
  }catch{}
  if(typeof location!=='undefined'&&(location.hostname==='127.0.0.1'||location.hostname==='localhost'))return 'http://127.0.0.1:8791'
  return DEFAULT_API_ORIGIN
}
function getCloudSession(){
  try{
    const raw=localStorage.getItem('polyglotta.session.v1')
    if(!raw)return null
    const parsed=JSON.parse(raw)
    if(!parsed||typeof parsed.token!=='string'||!parsed.token)return null
    const exp=parsed.expiresAt||parsed.expires_at
    if(exp&&Number.isFinite(Date.parse(exp))&&Date.parse(exp)<=Date.now())return null
    return parsed
  }catch{return null}
}
function mapApiVerdict(status,editedPayload){
  if(editedPayload)return 'edited'
  if(status===verdicts[1])return 'correct'
  if(verdicts.slice(2).includes(status))return 'wrong'
  return null
}
async function syncVerdict(record,status,noteText='',editedPayload=null){
  const apiVerdict=mapApiVerdict(status,editedPayload)
  if(!apiVerdict)return {cloud:'skipped',local:'skipped'}
  const fullNote='['+ui+'] '+status+(noteText?': '+noteText:'')
  const payload={
    record_id:record.id,
    verdict:apiVerdict,
    note:fullNote.slice(0,2000),
    ...(editedPayload!==null&&editedPayload!==undefined?{edited_payload:editedPayload}:{}),
  }
  const result={cloud:'none',local:'none'}
  if(!packet&&location.protocol!=='file:'){
    try{
      const lr=await fetch('/verdicts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      result.local=lr.ok?'ok':'error'
    }catch{result.local='error'}
  }
  const session=getCloudSession()
  if(session){
    try{
      const cr=await fetch(getApiBase()+'/api/review/verdict',{
        method:'POST',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},
        body:JSON.stringify(payload),
      })
      result.cloud=cr.ok?'ok':(cr.status===401||cr.status===403?'auth':'error')
    }catch{result.cloud='offline'}
  }
  return result
}
const openCounts=new Map()
let weighted=new Map()
const score=r=>Number((priority(r,notes,openCounts)+(weighted.get(r.id)||0)).toFixed(4))

const main=document.querySelector('main')
const levels=[...new Set(curriculum.map(r=>r.level))]
const byId=new Map(records.map(r=>[r.id,r]))
const storage='polyglotta.editor.v1'+(de?'.de':'')+(packet?'.'+packet.id:'')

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

function currentTabHash(){
  if(activeNavId==='tab-courses')return 'courses'
  if(activeNavId==='tab-users')return 'users'
  if(activeNavId==='tab-tools')return activeSubKey==='guide'?'guide':'archive'
  if(activeNavId==='tab-queue')return activeSubKey==='scorecard'?'scorecard':activeSubKey==='proposals'?'proposals':'reports'
  return 'review'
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
    format(add(parent,'blockquote','','review-quote'),quoteLines.join('\n'))
    quoteLines=[]
  }
  for(const raw of lines){
    const line=raw.trimEnd()
    if(/^\s*>\s?/.test(line)){
      quoteLines.push(line.replace(/^\s*>\s?/,''))
    }else{
      flushQuote()
      if(/^#{1,3} /.test(line))format(add(parent,'h4'),line.replace(/^#+ /,''))
      else if(/^[-+] /.test(line)){
        const list=parent.lastElementChild?.tagName==='UL'?parent.lastElementChild:add(parent,'ul')
        format(add(list,'li'),line.slice(2))
      }else if(line.trim())format(add(parent,'p','','review-text-line'),line)
    }
  }
  flushQuote()
}

function extractLocaleText(record,langCode,options={}){
  const {isLesson=false}=options
  const raw=record?.[langCode]
  if(!raw||!String(raw).trim())return null
  let body=String(raw)
  if(isLesson&&(langCode==='en'||langCode==='es')){
    const nl=body.indexOf('\n')
    if(nl>0&&!/^\s*>/.test(body.slice(0,nl))){
      body=body.slice(nl+1)
    }
  }
  return body.trim()
}

function renderActiveLocale(parent,record,options={}){
  const {isLesson=false,compact=false,onMissingSuggest=null}=options
  const activeBody=extractLocaleText(record,ui,{isLesson})
  const wrap=add(parent,'div','','review-single-lang'+(compact?' review-single-lang-compact':''))
  if(activeBody){
    const col=add(wrap,'div','','review-lang-col')
    col.lang=ui
    add(col,'span',localeMeta[ui].label,'review-lang-badge')
    renderRichText(col,activeBody)
  }else{
    const miss=add(wrap,'div','','review-missing-lang')
    add(miss,'span',localeMeta[ui].flag+' '+t('Traduzione mancante per questa lingua','Translation missing for this language','Falta la traducción para este idioma'))
    if(onMissingSuggest){
      button(miss,t('⚠ Proponi traduzione','⚠ Suggest translation','⚠ Proponer traducción'),onMissingSuggest,'review-missing-btn')
    }
  }
  const others=['it','en','es'].filter(code=>code!==ui&&extractLocaleText(record,code,{isLesson}))
  if(others.length){
    const bar=add(parent,'div','','review-compare-bar')
    add(bar,'span',t('Confronta con:','Compare with:','Comparar con:'),'review-compare-label')
    const selects=[]
    const count=Math.min(2,others.length)
    for(let i=0;i<count;i++){
      const sel=add(bar,'select','','review-compare-select')
      const placeholder=i===0
        ? t('— Nessuna lingua —','— None —','— Ningún idioma —')
        : t('— 2ª lingua —','— 2nd language —','— 2.º idioma —')
      sel.setAttribute('aria-label',i===0
        ? t('Confronta con una lingua','Compare with a language','Comparar con un idioma')
        : t('Confronta con una seconda lingua','Compare with a second language','Comparar con un segundo idioma'))
      const emptyOpt=add(sel,'option',placeholder)
      emptyOpt.value=''
      for(const code of others){
        const opt=add(sel,'option',localeMeta[code].label)
        opt.value=code
      }
      selects.push(sel)
    }
    const grid=add(parent,'div','','review-bilingual review-bilingual-compact review-compare-grid')
    grid.hidden=true
    const syncCompare=()=>{
      const chosen=selects.map(s=>s.value).filter(Boolean)
      if(selects.length===2){
        for(const opt of selects[0].options)opt.disabled=Boolean(opt.value&&opt.value===selects[1].value)
        for(const opt of selects[1].options)opt.disabled=Boolean(opt.value&&opt.value===selects[0].value)
      }
      grid.replaceChildren()
      grid.hidden=!chosen.length
      grid.classList.toggle('is-single',chosen.length===1)
      for(const code of chosen){
        const col=add(grid,'div','','review-lang-col')
        col.lang=code
        add(col,'span',localeMeta[code].label,'review-lang-badge')
        renderRichText(col,extractLocaleText(record,code,{isLesson}))
      }
    }
    for(const sel of selects)sel.addEventListener('change',syncCompare)
  }
}

function verdictTone(status){
  if(status===verdicts[1])return 'is-good'
  if(status===verdicts[2]||status===verdicts[5])return 'is-bad'
  if(status===verdicts[3]||status===verdicts[4])return 'is-warn'
  return 'is-neutral'
}

function verdictBadgeInfo(status){
  if(status===verdicts[1])return {label:'✓ '+status,cls:'is-good'}
  if(status===verdicts[2]||status===verdicts[5])return {label:'✕ '+status,cls:'is-bad'}
  if(status===verdicts[3]||status===verdicts[4])return {label:'! '+status,cls:'is-warn'}
  return {label:t(verdicts[0],'Unread','Sin revisar'),cls:''}
}

function queueSubtabs(){
  return [
    {key:'reports',label:t('Segnalazioni','Reports','Avisos'),action:openReports},
    {key:'proposals',label:t('Proposte','Proposals','Propuestas'),action:openProposals},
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
  simulation({add,button,main,view,review,byId,openCounts,score,de,t})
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
  view(t('Corsi','Courses','Cursos'))
  const courseCode=de?'de':'en'
  const courseLevels=['A1','A2','B1','B2','C1','C2']
  const labels=de?{
    A1:'Pronomi, sein, articoli e frasi di base',
    A2:'Perfekt, modali e vita quotidiana',
    B1:'Frasi secondarie, connettivi e passivo',
    B2:'Argomentazione, stile e sfumature',
    C1:'Registro formale e strutture complesse',
    C2:'Padronanza avanzata e finezza espressiva'
  }:{
    A1:'Presentarsi e parlare della propria giornata',
    A2:'Raccontare esperienze e fare programmi',
    B1:'Formulare ipotesi e riferire discorsi',
    B2:'Cambiare prospettiva e argomentare',
    C1:'Dare rilievo alle idee e collegarle',
    C2:'Precisare il significato e adattare il registro'
  }
  add(main,'p',de
    ? t('Sei percorsi CEFR per il tedesco (anteprima in sviluppo).','Six CEFR German courses (preview in progress).','Seis recorridos MCER de alemán (vista previa).')
    : t('Sei percorsi di studio · Lezioni ed esercizi in italiano e inglese. I progressi restano nel browser.','Six CEFR English courses · Lessons and exercises. Progress stays in your browser.','Seis recorridos MCER de inglés · Lecciones y ejercicios.'))
  const grid=add(main,'div','','portal-courses-grid')
  for(const level of courseLevels){
    const rows=curriculum.filter(r=>r.level===level)
    const box=add(grid,'section','','portal-course-card'+(rows.length?'':' is-upcoming'))
    add(box,'span',level,'volume')
    const heading=add(box,'h2')
    if(!rows.length){
      add(heading,'span',labels[level])
      add(box,'span',t('In preparazione','Coming soon','En preparación'),'portal-course-upcoming')
      continue
    }
    if(de){
      const openBtn=button(heading,labels[level]+' →',()=>review(rows[0].slug),'link')
      openBtn.setAttribute('aria-label',t('Apri in revisione ','Open in review ','Abrir en revisión ')+level+' · '+labels[level])
      add(box,'small',rows.length+' '+t('lezioni di anteprima','preview lessons','lecciones de vista previa'))
    }else{
      const {practice,chapters}=counts[level]
      const courseLink=add(heading,'a',labels[level]+' →')
      courseLink.href=courseCode+'/'+level.toLowerCase()+'/index.html'
      courseLink.setAttribute('aria-label',t('Apri il corso ','Open course ','Abrir el curso ')+level+' · '+labels[level])
      add(box,'small',chapters+' capitoli · '+rows.length+' lezioni · '+practice+' esercizi · '+finalSize(rows.length)+' quesiti finali')
      if(level!=='A1')button(box,'Laboratorio di scrittura · IT · '+rows.filter(r=>progress[r.slug]).length+' / '+rows.length,()=>course(level),'link')
    }
  }
  add(main,'small','Le banche includono varianti delle stesse frasi. Le verifiche non certificano il livello QCER.')
}

function openHub(){
  if(!packet)setNav('')
  view(t('Area Admin & Staff','Admin & Staff Hub','Panel Admin y Staff'))
  const cloudRole=getCloudSession()?.user?.ruolo||getCloudSession()?.user?.role||''
  const isAdmin=!cloudRole||cloudRole==='admin'
  add(main,'p',t(
    'Scegli una sezione per revisionare contenuti, gestire i corsi o amministrare gli utenti.',
    'Choose a section to review content, browse courses, or manage users.',
    'Elige una sección para revisar contenidos, explorar cursos o gestionar usuarios.',
  ))
  const grid=add(main,'div','','admin-hub-grid')
  const tiles=[
    {title:t('Revisione','Review','Revisión'),desc:t('Revisiona lezioni e domande con editor WYSIWYG e scorciatoie da tastiera.','Review lessons and questions with the WYSIWYG editor and keyboard shortcuts.','Revisa lecciones y preguntas con el editor visual.'),action:()=>review()},
    {title:t('Corsi','Courses','Cursos'),desc:t('Panoramica CEFR A1–C2 per tutte le lingue disponibili.','CEFR A1–C2 overview for all available languages.','Vista general MCER A1–C2 para todos los idiomas.'),action:home},
    ...(isAdmin?[{title:t('Utenti','Users','Usuarios'),desc:t('Elenco utenti registrati, ruoli, sospensioni, cronologia modifiche e rollback.','Registered users, roles, suspensions, edit history, and rollbacks.','Usuarios registrados, roles, suspensiones e historial.'),action:openUsers}]:[]),
    {title:t('Coda & Report','Reports & Queue','Informes y Cola'),desc:t('Segnalazioni studenti, proposte comunitarie e scorecard.','Student reports, community proposals, and scorecard.','Avisos, propuestas y scorecard.'),action:openReports},
    {title:t('Strumenti','Tools','Herramientas'),desc:t('Archivio bozze locali e guida editoriale completa.','Local draft archive and editorial guide.','Archivo de borradores y guía editorial.'),action:openArchive},
  ]
  for(const tile of tiles){
    const card=button(grid,'',tile.action,'admin-hub-card')
    add(card,'h2',tile.title)
    add(card,'p',tile.desc)
    add(card,'span','→','admin-hub-arrow')
  }
}

function openUsers(){
  if(!packet)setNav('tab-users')
  view(t('Gestione Utenti','User Management','Gestión de Usuarios'))
  const session=getCloudSession()
  const cloudRole=session?.user?.ruolo||session?.user?.role||''
  if(!session){
    add(main,'p',t(
      'Accedi con un account amministratore (es. admin@poliglotta.org) per visualizzare gli utenti registrati sul database cloud, cambiare ruoli, sospendere o eliminare account.',
      'Sign in with an administrator account (e.g. admin@poliglotta.org) to view registered cloud users, change roles, suspend, or delete accounts.',
      'Inicia sesión con una cuenta de administrador para gestionar los usuarios registrados.',
    ))
    return
  }
  if(cloudRole&&cloudRole!=='admin'){
    add(main,'p',t('Sezione riservata agli amministratori.','Administrator access required.','Sección solo para administradores.'))
    return
  }
  const bar=add(main,'div','','admin-users-bar')
  const qInput=add(bar,'input')
  qInput.type='search'
  qInput.placeholder=t('Cerca email o username…','Search email or username…','Buscar email o usuario…')
  qInput.setAttribute('aria-label',qInput.placeholder)
  const roleFilter=add(bar,'select')
  roleFilter.setAttribute('aria-label',t('Filtra per ruolo','Filter by role','Filtrar por rol'))
  const roleOpts=[['','Tutti i ruoli'],['student','Student'],['contributor','Contributor'],['moderator','Moderator'],['teacher','Teacher'],['editor','Editor'],['admin','Admin']]
  for(const [val,lbl] of roleOpts){const o=add(roleFilter,'option',lbl);o.value=val}
  const refreshBtn=button(bar,t('Aggiorna','Refresh','Actualizar'),()=>loadUsers())
  const status=add(main,'p','','review-status-msg')
  status.setAttribute('role','status')
  const list=add(main,'div','','admin-users-list')

  async function api(path,opts={}){
    const res=await fetch(getApiBase()+path,{
      ...opts,
      headers:{Authorization:'Bearer '+session.token,...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})},
    })
    const data=await res.json().catch(()=>({}))
    return {ok:res.ok,status:res.status,data}
  }

  async function loadUsers(){
    status.textContent=t('Caricamento…','Loading…','Cargando…')
    list.replaceChildren()
    const q=qInput.value.trim()
    const out=await api('/api/admin/users'+(q?'?q='+encodeURIComponent(q):''))
    if(!out.ok){
      status.textContent=out.data?.error||('Errore HTTP '+out.status)
      return
    }
    const wantRole=roleFilter.value
    const users=(out.data?.users||[]).filter(u=>!wantRole||u.ruolo===wantRole)
    status.textContent=users.length+' '+t('utenti trovati','users found','usuarios encontrados')
    if(!users.length){
      add(list,'p',t('Nessun utente corrisponde ai filtri.','No users match filters.','Ningún usuario coincide.'))
      return
    }
    for(const u of users){
      const card=add(list,'section','','admin-user-card')
      const head=add(card,'div','','admin-user-head')
      const meta=add(head,'div','','admin-user-meta')
      add(meta,'strong',u.username||u.email)
      if(u.username)add(meta,'small',u.email)
      if(typeof u.xp==='number')add(meta,'span','Lv.'+(u.level||1)+' · '+u.xp+' XP','review-pill')
      if(u.suspended)add(meta,'span',t('Sospeso','Suspended','Suspendido'),'review-pill review-pill-verdict is-bad')
      const acts=add(head,'div','','admin-user-actions')
      const roleSel=add(acts,'select')
      roleSel.setAttribute('aria-label',t('Ruolo di ','Role for ','Rol de ')+(u.username||u.email))
      for(const rName of ['student','contributor','moderator','teacher','editor','admin']){
        const o=add(roleSel,'option',rName);o.value=rName
      }
      roleSel.value=u.ruolo
      roleSel.onchange=async()=>{
        const prev=u.ruolo
        const res=await api('/api/admin/users/'+encodeURIComponent(u.id)+'/role',{method:'POST',body:JSON.stringify({ruolo:roleSel.value})})
        if(!res.ok){roleSel.value=prev;showToast(res.data?.error||'Errore aggiornamento ruolo','is-bad');return}
        u.ruolo=roleSel.value
        showToast(t('Ruolo aggiornato: ','Role updated: ','Rol actualizado: ')+u.ruolo,'is-good')
      }
      const activityBox=add(card,'div','','admin-user-activity')
      activityBox.hidden=true
      button(acts,t('Attività','Activity','Actividad'),async()=>{
        if(!activityBox.hidden){activityBox.hidden=true;return}
        activityBox.hidden=false
        activityBox.replaceChildren(document.createTextNode(t('Caricamento attività…','Loading activity…','Cargando actividad…')))
        const res=await api('/api/admin/users/'+encodeURIComponent(u.id)+'/activity')
        if(!res.ok){activityBox.textContent=res.data?.error||'Errore';return}
        activityBox.replaceChildren()
        const revs=res.data?.content_revisions||[]
        const verd=res.data?.teacher_verdicts||[]
        const edits=res.data?.editorial_changes||[]
        add(activityBox,'strong',t('Revisioni pubblicate: ','Content revisions: ','Revisiones: ')+revs.length)
        for(const rev of revs){
          const row=add(activityBox,'div','','admin-activity-row')
          add(row,'span',rev.item_slug+' ('+rev.tipo+') · '+rev.created_at+(rev.reverted_at?' · [annullata]':''))
          if(!rev.reverted_at){
            button(row,'Rollback',async()=>{
              const reason=prompt(t('Motivo del rollback:','Rollback reason:','Motivo del rollback:'),'Rollback da console admin')
              if(!reason)return
              const rb=await api('/api/revisions/'+encodeURIComponent(rev.id)+'/rollback',{method:'POST',body:JSON.stringify({reason})})
              if(!rb.ok){showToast(rb.data?.error||'Errore rollback','is-bad');return}
              showToast('Rollback eseguito','is-good')
              activityBox.hidden=true
            },'admin-user-danger')
          }
        }
        add(activityBox,'strong',t('Giudizi revisione: ','Review verdicts: ','Juicios: ')+verd.length)
        for(const v of verd.slice(0,15)){
          add(activityBox,'div',v.record_id+' · '+v.verdict+(v.note?' · '+v.note:''),'admin-activity-row')
        }
        add(activityBox,'strong',t('Proposte editoriali: ','Editorial changes: ','Cambios editoriales: ')+edits.length)
        for(const e of edits.slice(0,15)){
          add(activityBox,'div',e.record_id+' ('+e.source_locale+') · '+e.status+' · '+e.reason,'admin-activity-row')
        }
      })
      if(u.ruolo!=='admin'){
        const suspBtn=button(acts,u.suspended?t('Riattiva','Reinstate','Reactivar'):t('Sospendi','Suspend','Suspender'),async()=>{
          const action=u.suspended?'reinstate':'suspend'
          const reason=prompt(t('Motivo:','Reason:','Motivo:'),action==='suspend'?'Sospensione da console admin':'Riattivazione')
          if(!reason?.trim())return
          const res=await api('/api/editors/'+encodeURIComponent(u.id),{method:'POST',body:JSON.stringify({action,reason:reason.trim()})})
          if(!res.ok){showToast(res.data?.error||'Errore','is-bad');return}
          showToast(action==='suspend'?'Utente sospeso':'Utente riattivato','is-good')
          loadUsers()
        })
        if(!u.suspended)suspBtn.classList.add('admin-user-danger')
        button(acts,t('Elimina','Delete','Eliminar'),async()=>{
          if(!confirm(t('Eliminare definitivamente o anonimizzare questo account?','Delete or anonymize this account?','¿Eliminar o anonimizar esta cuenta?')))return
          const res=await api('/api/admin/users/'+encodeURIComponent(u.id),{method:'DELETE'})
          if(!res.ok){showToast(res.data?.error||'Errore eliminazione','is-bad');return}
          showToast(res.data?.mode==='anonymized'?'Account anonimizzato (storico preservato)':'Account eliminato','is-good')
          loadUsers()
        },'admin-user-danger')
      }
    }
  }
  qInput.onkeydown=e=>{if(e.key==='Enter')loadUsers()}
  roleFilter.onchange=loadUsers
  refreshBtn.onclick=loadUsers
  loadUsers()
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
    if(next?.level===row.level)button(main,t('Avanti →','Next →','Siguiente →'),()=>lesson(next),'primary')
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
    ['3 · Revisione rapida e scorciatoie','In Revisione usa i pulsanti rapidi o la tastiera: G conferma la voce e avanza, X apre il motivo rapido per segnalare un errore, E attiva o annulla la modifica in cima alla scheda, 1–5 impostano lo stato di revisione (0 azzera), Esc chiude il pannello o esce dalla modifica. Le frecce sinistra e destra scorrono le voci.'],
    ['4 · Scrivi una modifica concreta','Esempio: “Accettare anche traveling per l’inglese americano. Verificare che travelling rimanga valido.” Se manca contesto, proponi la frase completa. Sospendere segnala un problema grave ma non oscura nulla online.'],
    ['5 · Conserva i giudizi','Le modifiche alle note si salvano localmente. Esporta il JSON prima di cambiare dispositivo. Importa una copia alla volta. Apri Pareri discordanti per confrontare i testi. Resta attivo quello locale. Annulla ultimo import rimuove le aggiunte ancora invariate fino al prossimo import con aggiunte se il salvataggio locale riesce. Conserva gli originali.'],
    ['Editor e cronologia','Apri Revisione e clicca Modifica (E) in alto a destra. Modifica il testo direttamente nella scheda con grassetto, corsivo, codice, titolo, elenchi, esempi e immagini. Indica il motivo e scegli Salva revisione. Per proporla online, apri Cronologia e scegli Scarica proposta per la redazione. Nel profilo scegli Apri redazione e carica il JSON in Redazione e traduzioni. Un ripristino aggiunge una versione. In Strumenti → Archivio bozze puoi consultare i lavori iniziati, anche su revisioni superate, ed esportare le bozze. Il backup dei pareri è separato.'],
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
      if(groupPacket){
      const link=add(details,'a','Scarica lotto · '+chapter.total+' elementi')
      link.href='review/'+groupPacket.id+'.html'
      link.download=groupPacket.id+'.html'
      link.setAttribute('aria-label','Scarica lotto '+level+' · '+chapter.chapter)
      }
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
  const order=select(strip,'Ordine',[t('Priorità','Priority','Prioridad'),t('Corso','Course','Curso')])
  order.onchange=()=>filter()
  const prevBtn=button(pager,t('← Indietro','← Back','← Atrás'),()=>go(-1))
  const pagerCount=add(pager,'span','0 / 0','review-pager-count')
  const nextBtn=button(pager,t('Avanti →','Next →','Siguiente →'),()=>go(1))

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
  const source=add(filesGroup,'input')
  source.type='file'
  source.accept='.json'
  source.hidden=true
  button(filesGroup,t('Importa priorità cloud','Import cloud priorities','Importar prioridades'),()=>source.click())
  source.onchange=async()=>{
    try{
      const file=source.files[0]
      if(!file||file.size>1000000)throw Error()
      const {queue}=JSON.parse(await file.text())
      const next=new Map()
      for(const row of queue){
        if(!Number.isFinite(row.priority_score))throw Error()
        if(byId.has(row.record_id))next.set(row.record_id,row.priority_score)
      }
      if(!next.size)throw Error()
      weighted=next
      order.selectedIndex=0
      filter()
      message.textContent=next.size+' · Cloud + '+t('locale','local','local')
    }catch{message.textContent='File incompatibile con questo corso.'}
    source.value=''
  }
  button(filesGroup,t('Solo locale','Local only','Solo local'),()=>{weighted.clear();message.textContent='';filter()})
  const comparison=add(deck,'details','','review-conflicts')
  comparison.hidden=true

  const cardSlot=add(deck,'div')
  const hint=add(deck,'p',t(
    'Scorciatoie: G conferma · X segnala errore · E modifica · 1–5 stato · 0 azzera · Esc chiudi · ← / → cambia voce',
    'Shortcuts: G correct · X incorrect · E edit · 1–5 status · 0 reset · Esc close · ← / → navigate',
    'Atajos: G correcto · X incorrecto · E editar · 1–5 estado · 0 restablecer · Esc cerrar · ← / → navegar',
  ),'review-kbd-hint')

  let rows=[],index=0
  let currentConfirm=null,currentWrong=null,currentEdit=null,currentStatusSelect=null,currentStatusReset=null,currentEscape=null

  function updateFilterBadge(){
    const active=(level.selectedIndex?1:0)+(chapter.selectedIndex?1:0)+(type.selectedIndex?1:0)+(status.selectedIndex?1:0)+(search.value.trim()?1:0)
    filterToggle.textContent=t('Filtri','Filters','Filtros')+(active?' · '+active:'')+(drawer.hidden?' ▾':' ▴')
  }
  const origToggle=filterToggle.onclick
  filterToggle.onclick=()=>{origToggle();updateFilterBadge()}

  function count() {
    const done=records.filter(r=>verdicts.slice(1).includes(notes[token(r)]?.status)).length
    const total=records.length
    const pct=total?Math.round((done/total)*100):0
    progressText.textContent=done+' / '+total+t(' revisionati',' reviewed',' revisados')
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
    if(order.selectedIndex===0)rows.sort((a,b)=>score(b)-score(a))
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
    currentConfirm=currentWrong=currentEdit=currentStatusSelect=currentStatusReset=currentEscape=null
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
    add(meta,'span',r.type==='Lezione'?t('Lezione','Lesson','Lección'):r.type==='Pratica'?t('Pratica','Practice','Práctica'):r.type,'review-pill review-pill-type')
    add(meta,'span',r.id+' · '+r.revision.slice(0,8),'review-pill review-pill-id')
    const rank=add(meta,'span',t('Priorità','Priority','Prioridad')+' '+score(r)+' · '+(openCounts.get(r.id)||0)+' ⚑','review-pill')
    rank.title='Locale · +3 per segnalazione aperta, +12 sospensione, +9 errore, +6 ambiguità, +3 livello, −1 conferma'
    if(weighted.has(r.id))add(meta,'span','Cloud '+weighted.get(r.id),'review-pill')
    const headerRight=add(meta,'div','','review-header-right')
    const editBtn=button(headerRight,'',()=>toggleEdit(),'review-edit-toggle')
    editBtn.setAttribute('aria-pressed','false')
    const editIconSvg=()=>{
      const ns='http://www.w3.org/2000/svg'
      const svg=document.createElementNS(ns,'svg')
      svg.setAttribute('viewBox','0 0 24 24')
      svg.setAttribute('fill','none')
      svg.setAttribute('stroke','currentColor')
      svg.setAttribute('stroke-width','2')
      svg.setAttribute('stroke-linecap','round')
      svg.setAttribute('stroke-linejoin','round')
      svg.setAttribute('aria-hidden','true')
      return svg
    }
    const pencilPaths=(crossed)=>{
      const svg=editIconSvg()
      const ns='http://www.w3.org/2000/svg'
      const p1=document.createElementNS(ns,'path')
      p1.setAttribute('d','M12 20h9')
      svg.append(p1)
      const p2=document.createElementNS(ns,'path')
      p2.setAttribute('d','M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z')
      svg.append(p2)
      if(crossed){
        const slash=document.createElementNS(ns,'path')
        slash.setAttribute('d','M3 3l18 18')
        svg.append(slash)
      }
      return svg
    }
    function setEditButtonState(editing){
      editBtn.replaceChildren()
      editBtn.classList.toggle('is-editing',editing)
      editBtn.setAttribute('aria-pressed',String(editing))
      editBtn.append(pencilPaths(editing))
      add(editBtn,'span',editing?t('Annulla modifica','Cancel edit','Cancelar edición'):t('Modifica','Edit','Editar'))
      add(editBtn,'kbd','E')
    }
    setEditButtonState(false)
    const badge=verdictBadgeInfo(currentStatus)
    const verdictPill=add(headerRight,'span',badge.label,'review-pill review-pill-verdict '+badge.cls)

    const translation=r.es?[r.es.split('\n')[0],r.es.slice(r.es.indexOf('\n')+1)]:null
    // Card heading aligned with the active UI language.
    const enFirstLine=r.en?String(r.en).split('\n')[0]:''
    const heading=ui==='es'&&translation?translation[0]:
      ui==='en'&&r.type==='Lezione'&&enFirstLine&&!/^\s*>/.test(enFirstLine)?enFirstLine:row.objective
    const titleEl=add(card,'h2',heading,'review-card-title')
    const titleSlot=add(card,'div','','review-inline-title-slot')
    titleSlot.hidden=true

    let noteInputRef=null
    const focusNote=()=>{if(noteInputRef){noteInputRef.focus();noteInputRef.scrollIntoView({behavior:'smooth',block:'nearest'})}}

    if(r.type==='Lezione'){
      // Single-language layout matching bottom-left UI picker, with optional collapsed compare drawer.
      renderActiveLocale(card,r,{isLesson:true,onMissingSuggest:focusNote})
      if(row.evidence)add(card,'p','Riferimento: '+row.evidence,'review-evidence')
    }else{
      // Questions / exams / production / scenarios: prompt front-and-center.
      const promptEl=add(card,'p',r.prompt,'review-prompt')
      if(r.level&&r.type!=='Produzione')promptEl.lang=de?'de':'en'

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
      if(r.it||r.en||r.es){
        renderActiveLocale(solBody,r,{compact:true,onMissingSuggest:focusNote})
      }
      if(!extractLocaleText(r,ui)){
        const lesson=byId.get(r.slug)
        if(lesson){
          const rule=add(solBody,'details')
          rule.open=true
          add(rule,'summary',t('Regola della lezione · commento specifico incompleto','Lesson rule · incomplete question feedback','Regla de la lección · comentario incompleto'))
          renderActiveLocale(rule,lesson,{isLesson:true,compact:true})
        }
      }
      if(row.evidence){
        add(solBody,'p','Riferimento: '+row.evidence,'review-evidence')
      }
    }

    // Prominent tactile verdict actions bar directly below the card.
    const actions=add(cardSlot,'div','','review-actions')
    actions.style.marginTop='0.95rem'

    function updateVerdictUI(newStatus){
      rank.textContent=t('Priorità','Priority','Prioridad')+' '+score(r)+' · '+(openCounts.get(r.id)||0)+' ⚑'
      const nextBadge=verdictBadgeInfo(newStatus)
      verdictPill.textContent=nextBadge.label
      verdictPill.className='review-pill review-pill-verdict '+nextBadge.cls
      count()
    }

    function toastSynced(baseMsg,tone,res){
      const suffix=res?.cloud==='ok'?' · salvato su Cloudflare':(res?.cloud==='auth'?' · accesso cloud scaduto':'')
      showToast(baseMsg+suffix,tone)
    }

    function confirmGood(){
      const existingNote=notes[key]?.note||''
      notes[key]={status:verdicts[1],note:existingNote}
      persist()
      const syncPromise=syncVerdict(r,verdicts[1],existingNote)
      if(index<rows.length-1){
        showToast('✓ Confermato · prossima voce','is-good')
        index++
        draw()
      }else{
        updateVerdictUI(verdicts[1])
        syncNoteUI()
        showToast('✓ Confermato (ultima voce)','is-good')
      }
      syncPromise.then(res=>{if(res.cloud==='ok')toastSynced('✓ Confermato','is-good',res)})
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
      const noteText=wrongInput.value.trim()
      notes[key]={status:wrongStatus,note:noteText}
      persist()
      const syncPromise=syncVerdict(r,wrongStatus,noteText)
      if(index<rows.length-1){
        showToast('✕ Segnalato ('+wrongStatus+') · prossima voce','is-bad')
        index++
        draw()
      }else{
        updateVerdictUI(wrongStatus)
        syncNoteUI()
        wrongDrawer.hidden=true
        showToast('✕ Segnalato ('+wrongStatus+')','is-bad')
      }
      syncPromise.then(res=>{if(res.cloud==='ok')toastSynced('✕ Segnalato ('+wrongStatus+')','is-bad',res)})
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

    const badBtn=button(actions,'',openWrong,'verdict-bad')
    add(badBtn,'span',t('✕ È sbagliato','✕ Incorrect','✕ Es incorrecto'))
    add(badBtn,'kbd','X')

    const confirmBtn=button(actions,'',confirmGood,'verdict-good')
    add(confirmBtn,'span',t('✓ Conferma: è giusto','✓ Correct','✓ Es correcto'))
    add(confirmBtn,'kbd','G')

    // Secondary status pills (horizontal) & clean optional editorial note.
    const secondary=add(cardSlot,'section','','review-secondary')
    secondary.style.marginTop='0.65rem'
    add(secondary,'span',t('Stato revisione','Review status','Estado de revisión'),'review-section-kicker')
    const pillsRow=add(secondary,'div','','review-verdict-pills')
    pillsRow.setAttribute('role','group')
    pillsRow.setAttribute('aria-label',t('Stato revisione','Review status','Estado de revisión'))
    let activeStatus=notes[key]?.status||verdicts[0]
    const pillButtons=[]

    const noteWrap=add(secondary,'label','','review-note-field')
    add(noteWrap,'span',t('Nota editoriale (facoltativa)','Editorial note (optional)','Nota editorial (opcional)'),'review-note-label')
    const note=add(noteWrap,'textarea')
    noteInputRef=note
    note.placeholder=t('Spiega il problema e proponi una correzione…','Explain the issue and suggest a fix…','Explica el problema y propón una corrección…')
    note.maxLength=3000
    note.rows=3
    note.value=notes[key]?.note||''

    const resetBtn=button(secondary,t('Azzera giudizio','Clear verdict','Borrar juicio'),()=>{
      if(!confirm(t('Azzera il giudizio e la nota su questa scheda?','Clear the verdict and note for this card?','¿Borrar el juicio y la nota de esta ficha?')))return
      delete notes[key]
      persist()
      draw()
    },'review-reset-btn')
    resetBtn.title=t('Riporta questa scheda a «Da leggere» e cancella la nota','Reset this card to Unread and clear the note','Devuelve esta ficha a «Sin revisar» y borra la nota')

    function syncNoteUI(){
      activeStatus=notes[key]?.status||verdicts[0]
      for(const [val,btn] of pillButtons)btn.setAttribute('aria-pressed',String(val===activeStatus))
      note.value=notes[key]?.note||''
      wrongInput.value=note.value
      resetBtn.hidden=(!notes[key]||((activeStatus===verdicts[0])&&!note.value.trim()))
    }

    function applyStatus(st){
      activeStatus=st
      if(st!==verdicts[0]||note.value.trim())notes[key]={status:st,note:note.value}
      else delete notes[key]
      persist()
      updateVerdictUI(verdict(r,notes))
      syncNoteUI()
      if(st!==verdicts[0]){
        syncVerdict(r,st,note.value.trim()).then(res=>{
          if(res.cloud==='ok')toastSynced(st,st===verdicts[1]?'is-good':'is-bad',res)
        })
      }
    }

    verdicts.slice(1).forEach((st,i)=>{
      const num=i+1
      const pb=button(pillsRow,'',()=>{
        applyStatus(activeStatus===st?verdicts[0]:st)
      },'review-verdict-pill '+verdictTone(st))
      add(pb,'kbd',String(num))
      add(pb,'span',st)
      pb.setAttribute('aria-pressed',String(st===activeStatus))
      pillButtons.push([st,pb])
    })

    const selectStatus=(num)=>{
      const st=verdicts[num]
      if(!st)return
      applyStatus(activeStatus===st?verdicts[0]:st)
    }
    const resetStatus=()=>applyStatus(verdicts[0])

    note.oninput=()=>{
      if(activeStatus!==verdicts[0]||note.value)notes[key]={status:activeStatus,note:note.value}
      else delete notes[key]
      wrongInput.value=note.value
      persist()
      updateVerdictUI(verdict(r,notes))
      resetBtn.hidden=(!notes[key]||((activeStatus===verdicts[0])&&!note.value.trim()))
    }
    syncNoteUI()

    // Inline Word-like WYSIWYG draft/version editor (admin console only).
    const versionWrap=document.createElement('div')
    let isEditing=false
    let hiddenBodyNodes=[]

    function toggleEdit(){
      if(!isEditing){
        isEditing=true
        const useTitleInline=r.type==='Lezione'&&Boolean(r.prompt&&String(r.prompt).trim())
        if(useTitleInline){
          titleEl.hidden=true
          titleSlot.hidden=false
        }
        hiddenBodyNodes=[...card.children].slice(3)
        for(const child of hiddenBodyNodes)child.hidden=true
        versionWrap.replaceChildren()
        versionPanel({
          parent:versionWrap,add,button,record:r,renderRichText,ui,
          titleSlot:useTitleInline?titleSlot:null,
          onSaveVersion(entry){
            syncVerdict(r,'Modifica',entry.reason,entry.values).then(res=>{
              if(res.cloud==='ok')showToast('✎ Versione v'+entry.sequence+' salvata su Cloudflare','is-good')
            })
          },
        })
        const panel=versionWrap.querySelector('details')
        if(panel){
          panel.open=true
          const summary=panel.querySelector('summary')
          if(summary)summary.hidden=true
        }
        actions.hidden=true
        wrongDrawer.hidden=true
        currentConfirm=currentWrong=null
        card.append(versionWrap)
        setEditButtonState(true)
        const focusEl=versionWrap.querySelector('.wysiwyg-editor[data-lang="'+ui+'"]')
          ||versionWrap.querySelector('.wysiwyg-editor')
          ||titleSlot.querySelector('.editor-inline-title')
          ||versionWrap.querySelector('textarea:not([hidden])')
          ||versionWrap.querySelector('input[type="text"]')
        focusEl?.focus({preventScroll:true})
      }else{
        const panel=versionWrap.querySelector('details')
        const checkNodes=[...(panel?panel.querySelectorAll('[data-initial]'):[]),...titleSlot.querySelectorAll('[data-initial]')]
        const dirty=checkNodes.some(input=>input.dataset.initial!==input.value)
        if(dirty&&!confirm(t('Chiudere senza salvare una revisione? Le modifiche non salvate andranno perse.','Close without saving a revision? Unsaved changes will be lost.','¿Cerrar sin guardar una revisión? Se perderán los cambios sin guardar.')))return
        isEditing=false
        versionWrap.remove()
        versionWrap.replaceChildren()
        titleSlot.replaceChildren()
        titleSlot.hidden=true
        titleEl.hidden=false
        for(const child of hiddenBodyNodes)child.hidden=false
        hiddenBodyNodes=[]
        actions.hidden=false
        currentConfirm=confirmGood
        currentWrong=openWrong
        setEditButtonState(false)
      }
    }

    currentConfirm=confirmGood
    currentWrong=openWrong
    currentEdit=toggleEdit
    currentStatusSelect=selectStatus
    currentStatusReset=resetStatus
    currentEscape=()=>{
      if(isEditing){toggleEdit();return true}
      if(!wrongDrawer.hidden){wrongDrawer.hidden=true;return true}
      return false
    }
  }

  // Register keyboard shortcuts for Revisione (ignored while typing in form controls or WYSIWYG editor).
  shortcutHandler=e=>{
    if(e.key==='Escape'&&currentEscape){
      if(currentEscape()){e.preventDefault()}
      return
    }
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const target=e.target
    if(target&&(target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable||target.closest?.('[contenteditable="true"]')))return
    const k=e.key.toLowerCase()
    if(k==='g'&&currentConfirm){e.preventDefault();currentConfirm()}
    else if(k==='x'&&currentWrong){e.preventDefault();currentWrong()}
    else if(k==='e'&&currentEdit){e.preventDefault();currentEdit()}
    else if(k>='1'&&k<='5'&&currentStatusSelect){e.preventDefault();currentStatusSelect(Number(k))}
    else if(k==='0'&&currentStatusReset){e.preventDefault();currentStatusReset()}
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

  if(!initial&&sessionStorage.getItem('review-return')){
    const id=sessionStorage.getItem('review-return')
    sessionStorage.removeItem('review-return')
    if(byId.has(id))initial=id
  }
  if(initial&&!byId.has(initial))initial=null
  if(scope.level)level.value=scope.level
  chapterOptions()
  if(scope.chapter)chapter.value=scope.chapter
  if(scope.type)type.value=scope.type
  if(scope.status)status.value=scope.status
  filter(initial)
}


function picker(parent,label,options,value,key){
  const field=add(parent,'select')
  field.setAttribute('aria-label',label)
  let prefix='',last=0
  field.onkeydown=e=>{
    if(e.key==='Enter'&&field.value!==value){e.preventDefault();field.onchange();return}
    if(e.ctrlKey||e.altKey||e.metaKey||e.key.length!==1)return
    const now=Date.now()
    prefix=(now-last<800?prefix:'')+e.key.toLowerCase()
    last=now
    const match=Object.entries(options).find(([code,name])=>code===prefix||name.toLowerCase().split(/ · | /).some(word=>word.startsWith(prefix)))
    if(match){e.preventDefault();field.value=match[0]}
  }
  field.onblur=()=>{if(field.value!==value)field.onchange()}
  for(const [code,name] of Object.entries(options))add(field,'option',name).value=code
  field.value=value
  field.onchange=()=>{
    field.onblur=null
    localStorage.setItem(key,field.value)
    location.hash=currentTabHash()
    location.reload()
  }
  return field
}
const settingsKey='polyglotta.reading.v1'
let settings={}
try{settings=JSON.parse(localStorage.getItem(settingsKey))||{}}catch{}
const dock=readingDock({
  allLocales:locales,selected:()=>ui,language:()=>ui,explainReady:new Set(Object.keys(locales)),add,settings,
  onOpen(){},appearance(){},
  persistSettings(){localStorage.setItem(settingsKey,JSON.stringify(settings))},
  choose(code){
    if(document.querySelector('.review-card-title'))
      sessionStorage.setItem('review-return',localStorage.getItem(storage+'.last')||'')
    localStorage.setItem('polyglotta.ui',code)
    location.hash=currentTabHash()
    location.reload()
  }
})
dock.renderLangPicker()
dock.applyThemeUI()
if(!packet){
  const end=document.querySelector('.portal-header-end')
  const courseWrap=document.createElement('div')
  courseWrap.className='portal-course-picker'
  const courseTooltip=t(
    'Lingua del corso in revisione (la lingua dell’interfaccia si cambia in basso a sinistra)',
    'Course language under review (change the UI language at bottom-left)',
    'Idioma del curso en revisión (el idioma de la interfaz se cambia abajo a la izquierda)',
  )
  courseWrap.title=courseTooltip
  add(courseWrap,'span',t('Corso:','Course:','Curso:'),'portal-course-label')
  const courseSelect=picker(courseWrap,t('Lingua del corso in revisione','Course language under review','Idioma del curso en revisión'),{en:'🇬🇧 English',de:'🇩🇪 Deutsch · German'},de?'de':'en','polyglotta.review.course')
  courseSelect.title=courseTooltip
  end.prepend(courseWrap)
  const logoutBtn=end.querySelector('.portal-logout-btn')
  if(logoutBtn){
    const logoutLabel=t('Esci','Sign out','Salir')
    const logoutSpan=logoutBtn.querySelector('span')
    if(logoutSpan)logoutSpan.textContent=logoutLabel
    logoutBtn.title=t('Esci dalla sessione','Sign out of session','Cerrar sesión')
    logoutBtn.setAttribute('aria-label',logoutLabel)
  }
  const logoutForm=end.querySelector('.portal-logout')
  if(logoutForm){
    logoutForm.addEventListener('submit',()=>{
      try{localStorage.removeItem('polyglotta.session.v1')}catch{}
    })
  }
  const cloudRole=getCloudSession()?.user?.ruolo||getCloudSession()?.user?.role||''
  const usersTabBtn=document.querySelector('#tab-users')
  if(usersTabBtn&&cloudRole&&cloudRole!=='admin'){
    usersTabBtn.hidden=true
  }
  for(const [i,b] of document.querySelectorAll('.portal-nav button').entries())
    b.textContent=t(b.textContent,['Review','Courses','Reports','Tools','Users'][i],['Revisión','Cursos','Informes','Herramientas','Usuarios'][i])
}
async function start(){
if(!packet&&location.protocol!=='file:'){
  try{
    const {reports}=await (await fetch('/reports')).json()
    for(const x of reports)if(x.status==='open')openCounts.set(x.domanda_id,(openCounts.get(x.domanda_id)||0)+1)
  }catch{showToast('Segnalazioni locali non disponibili')}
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
  const usersBtn=document.querySelector('#tab-users')
  if(usersBtn)usersBtn.onclick=openUsers

  const logoEl=document.querySelector('.portal-header .logo')
  if(logoEl){
    logoEl.style.cursor='pointer'
    logoEl.title=t('Torna alla home Admin','Back to Admin Hub','Volver al inicio')
    logoEl.onclick=openHub
  }
  const cloudRole=getCloudSession()?.user?.ruolo||getCloudSession()?.user?.role||''
  if(location.hash==='#users'&&(!cloudRole||cloudRole==='admin'))openUsers()
  else if(location.hash==='#hub')openHub()
  else if(location.hash==='#admin'||location.hash==='#guide')openGuide()
  else if(location.hash==='#archive')openArchive()
  else if(location.hash==='#scorecard')openScorecard()
  else if(location.hash==='#proposals')openProposals()
  else if(location.hash==='#reports'||location.hash==='#queue')openReports()
  else if(location.hash==='#courses'||location.hash==='#corsi')home()
  else if(location.hash==='#review')review()
  else openHub()
}

}
start()
