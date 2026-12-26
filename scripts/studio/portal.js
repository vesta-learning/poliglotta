import '../ui/ux-polish.js'
import { API_LABELS, CONTRIBUTE_LABELS, LICENSE_LABELS } from '../ui/footer-copy.mjs'
import { createVerdictSync } from './verdict-sync.js'
import { showVerdictConflict } from './conflict-dialog.js'
import {finalSize} from './assessment.js'
import {readingDock} from '../ui/reading-dock.js'
import {STORAGE_KEYS, getApiOrigin as getApiBase, readCloudSession as getCloudSession, readReadingSettings, writeReadingSettings} from '../ui/storage.js'
import {renderRichBlocks} from './rich-content.js'
import {simulation} from './simulation.js'
import {versionPanel,archiveView,latestRecordView} from './versions.js'
import {
  blankBadge,
  clearInvalidState,
  countBlanks,
  flashInvalidFields,
  makeSvgIcon,
  parseBlanksJson,
  renderBlanksPreview,
  renderErrorIdTokenPicker,
  renderMultiBlankEditor,
  renderVerdictPills,
  syncBlanksToCount,
} from './editor-fields.js'
import {inbox} from './contributions.js'
import {renderContribQueue} from './contrib-queue.js'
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
const choiceUi=localStorage.getItem(STORAGE_KEYS.ui)||localStorage.getItem(STORAGE_KEYS.reviewUi)
const ui=Object.hasOwn(locales,choiceUi)?choiceUi:'it'
const apiFooterLabel=document.querySelector('.site-footer [data-key="apiLink"]')
if(apiFooterLabel)apiFooterLabel.textContent=API_LABELS[ui]
const contributeFooterLabel=document.querySelector('.site-footer [data-key="contributeLink"]')
if(contributeFooterLabel)contributeFooterLabel.textContent=CONTRIBUTE_LABELS[ui]
const licenseFooterLabel=document.querySelector('.site-footer [data-key="licenses"]')
if(licenseFooterLabel)licenseFooterLabel.textContent=LICENSE_LABELS[ui]
const t=(it,en,es)=>ui==='es'?es:ui==='en'?en:it
const ROLE_SECTIONS={
  admin:['review','users','queue','contributions','tools'],
  moderator:['users','queue','contributions','tools'],
  teacher:['review','contributions','tools'],
  editor:['review','contributions','tools'],
}
const ROLE_LABELS={
  admin:'Admin',
  moderator:'Moderator',
  teacher:'Teacher',
  editor:'Editor',
  student:'Student',
  contributor:'Contributor',
}
function getActiveRole(){
  const session=getCloudSession()
  const isLocalDev=!session&&(location.hostname==='127.0.0.1'||location.hostname==='localhost')
  const role=session?.user?.ruolo||session?.user?.role||(isLocalDev?'admin':'')
  return {role,roles:session?.user?.ruoli||[role],isLocalDev,session}
}
function canAccess(sectionKey){
  const {roles}=getActiveRole()
  return roles.some(role=>ROLE_SECTIONS[role]?.includes(sectionKey))
}
function makePortalApi(){
  const {session,isLocalDev:isLocal}=getActiveRole()
  return async function api(path,opts={}){
    const url=isLocal?path:(getApiBase()+path)
    const headers={...(isLocal||!session?.token?{}:{Authorization:'Bearer '+session.token}),...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})}
    const res=await fetch(url,{...opts,headers})
    const data=await res.json().catch(()=>({}))
    return {ok:res.ok,status:res.status,data}
  }
}
function mapApiVerdict(status,editedPayload){
  if(editedPayload)return 'edited'
  if(status===verdicts[1])return 'correct'
  if(verdicts.slice(2).includes(status))return 'wrong'
  return null
}
const localVerdicts=createVerdictSync()
const localReviewServer=['127.0.0.1','localhost'].includes(location.hostname)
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
  if(!packet&&localReviewServer){
    try{
      const lr=await localVerdicts.save(payload)
      result.local=lr.ok?'ok':lr.status===409?'conflict':'error'
      if(lr.status===409){
        showVerdictConflict({
          data:lr.data,payload,locale:ui,
          refresh:()=>localVerdicts.read(record.id),
          retry:baseline=>localVerdicts.save(payload,baseline),
        })
        return result
      }
      if(!lr.ok)return result
    }catch{result.local='error';return result}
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
const customItemsKey='polyglotta.custom_items.v1'+(de?'.de':'')
function loadCustomDrafts(){
  try{
    const list=JSON.parse(localStorage.getItem(customItemsKey)||'[]')
    return Array.isArray(list)?list:[]
  }catch{return []}
}
function saveCustomDrafts(list){
  try{localStorage.setItem(customItemsKey,JSON.stringify(list))}catch{}
}
function registerCustomDraft(item){
  if(!item||!item.id||byId.has(item.id))return false
  const next={...item,isCustomDraft:true}
  records.unshift(next)
  byId.set(next.id,next)
  return true
}
function upsertCustomDraftLocal(item){
  const list=loadCustomDrafts().filter(x=>x.id!==item.id)
  list.unshift(item)
  saveCustomDrafts(list)
}
function draftRevisionHash(seed){
  let h=0x811c9dc5
  const s=String(seed||'')
  for(let i=0;i<s.length;i++){
    h^=s.charCodeAt(i)
    h=Math.imul(h,0x01000193)>>>0
  }
  return (h.toString(16).padStart(8,'0')+(Date.now().toString(16))).slice(0,16)
}
if(!packet){
  for(const item of loadCustomDrafts())registerCustomDraft(item)
}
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

let activeDraftDirty=false
let activeDraftCheck=null
function setActiveDraftDirty(dirty,checker=null){
  activeDraftDirty=Boolean(dirty)
  if(checker!==null)activeDraftCheck=checker
  else if(!activeDraftDirty)activeDraftCheck=null
}
function hasUnsavedDraft(){
  if(activeDraftCheck){
    try{
      if(activeDraftCheck())return true
    }catch{}
  }
  return activeDraftDirty
}
let draftDiscardAction=null
let discardDialogPromise=null
async function confirmLeaveDraft(){
  if(!hasUnsavedDraft())return true
  if(discardDialogPromise)return false
  discardDialogPromise=new Promise(resolve=>{
    const dialog=add(document.body,'dialog','','editor-discard-dialog')
    add(dialog,'h2',t('Scartare le modifiche?','Discard changes?','¿Descartar cambios?'))
    add(dialog,'p',t('Le modifiche non salvate andranno perse.','Unsaved changes will be lost.','Se perderán los cambios sin guardar.'))
    const controls=add(dialog,'div','','editor-submit-actions')
    button(controls,t('Continua a modificare','Continue editing','Seguir editando'),()=>dialog.close('keep'),'portal-btn-secondary')
    button(controls,t('Scarta modifiche','Discard changes','Descartar cambios'),()=>dialog.close('discard'),'primary')
    dialog.addEventListener('close',()=>{
      const discard=dialog.returnValue==='discard'
      dialog.remove()
      resolve(discard)
    },{once:true})
    dialog.showModal()
  })
  const ok=await discardDialogPromise
  discardDialogPromise=null
  if(ok){
    if(draftDiscardAction&&!draftDiscardAction())return false
    draftDiscardAction=null
    setActiveDraftDirty(false,null)
  }
  return ok
}
window.addEventListener('beforeunload',e=>{
  if(hasUnsavedDraft()){e.preventDefault();e.returnValue=''}
})

let activeNavId=''
let activeSubKey=''
let navFromPopstate=false
let adminBooted=false
const portalHeaderEl=document.querySelector('.portal-header')
const adminCrumbNav=document.createElement('nav')
adminCrumbNav.className='course-path portal-breadcrumbs'
adminCrumbNav.setAttribute('aria-label',t('Percorso','Breadcrumb','Ruta'))
adminCrumbNav.hidden=Boolean(packet)
if(!packet&&portalHeaderEl){
  const logoAnchor=portalHeaderEl.querySelector('.logo')
  if(logoAnchor)logoAnchor.after(adminCrumbNav)
}
function setBreadcrumbs(trail=[]){
  if(packet||!adminCrumbNav)return
  adminCrumbNav.replaceChildren()
  if(!trail.length){adminCrumbNav.hidden=true;return}
  adminCrumbNav.hidden=false
  trail.forEach((item,idx)=>{
    const sep=add(adminCrumbNav,'span','/','crumb')
    sep.setAttribute('aria-hidden','true')
    const isLast=idx===trail.length-1
    if(isLast||!item.action){
      const cur=add(adminCrumbNav,'span',item.label,'crumb-current')
      cur.setAttribute('aria-current','page')
    }else{
      const link=button(adminCrumbNav,item.label,async()=>{
        if(!await confirmLeaveDraft())return
        item.action()
      },'crumb-link')
      link.setAttribute('type','button')
    }
  })
}
function pushAdminRoute(hash){
  if(packet||navFromPopstate||typeof history==='undefined'||!hash)return
  if(!adminBooted){
    history.replaceState({adminHash:hash},'',hash)
    return
  }
  if(location.hash!==hash){
    history.pushState({adminHash:hash},'',hash)
  }
}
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
      const b=button(subtabsNav,'',async()=>{
        if(!await confirmLeaveDraft())return
        item.action()
      },'portal-subtab-btn')
      if(Array.isArray(item.icon)&&item.icon.length){
        b.append(makeSvgIcon(item.icon,'portal-subtab-icon',{strokeWidth:'1.85'}))
      }
      add(b,'span',item.label)
      if(item.key===subKey)b.setAttribute('aria-current','page')
    }
  }else{
    subtabsNav.hidden=true
  }
}

function currentTabHash(){
  if(activeNavId==='tab-users')return 'users'
  if(activeNavId==='tab-tools')return activeSubKey==='guide'?'guide':'archive'
  if(activeNavId==='tab-queue')return activeSubKey==='scorecard'?'scorecard':activeSubKey==='proposals'?'proposals':activeSubKey==='contributions'?'contributions':'reports'
  return 'review'
}

if(!packet){
  const logo=document.querySelector('.portal-header .logo')
  const homeLink=document.createElement('a')
  homeLink.className='logo'
  homeLink.href='#hub'
  homeLink.setAttribute('aria-label',t('Area Admin','Admin Hub','Panel Admin'))
  homeLink.append(...logo.childNodes)
  logo.replaceWith(homeLink)
  homeLink.onclick=async e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    if(!await confirmLeaveDraft())return
    history.replaceState(null,'','#hub')
    openHub()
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
  renderRichBlocks(parent,text,{targetLang:de?'de':'en',uiLang:ui==='it'?'it':'en',isLesson:false})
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
    {key:'reports',icon:['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z','M4 22v-7'],label:t('Segnalazioni','Reports','Avisos'),action:openReports},
    {key:'proposals',icon:['M22 12h-6l-2 3h-4l-2-3H2','M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],label:t('Proposte','Proposals','Propuestas'),action:openProposals},
    {key:'contributions',icon:['M16 3h5v5','M8 3H3v5','M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3','m15 9 6-6'],label:t('Contributi API','API Contributions','Contribuciones API'),action:openContributions},
    {key:'scorecard',icon:['M18 20V10','M12 20V4','M6 20v-6'],label:'Scorecard',action:openScorecard},
  ]
}

function toolsSubtabs(){
  return [
    {key:'archive',icon:['M21 8v13H3V8','M1 3h22v5H1z','M10 12h4'],label:t('Archivio bozze','Draft archive','Archivo'),action:openArchive},
    {key:'guide',icon:['M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'],label:t('Guida','Guide','Guía'),action:openGuide},
  ]
}

async function openReports(){
  if(!await confirmLeaveDraft())return
  if(!packet&&!canAccess('queue')){
    setNav('')
    view(t('Accesso limitato','Restricted access','Acceso restringido'))
    add(main,'div',t('Questa sezione è riservata a moderatori e amministratori.','This section is restricted to moderators and administrators.','Esta sección es solo para moderadores y administradores.'),'portal-empty')
    return
  }
  pushAdminRoute('#reports')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Coda & Report','Queue & Reports','Cola e Informes'),action:openReports},{label:t('Segnalazioni','Reports','Avisos')}])
  setNav('tab-queue',queueSubtabs(),'reports')
  simulation({add,button,main,view,review,byId,openCounts,score,de,t})
}

async function openProposals(){
  if(!await confirmLeaveDraft())return
  if(!packet&&!canAccess('queue')){
    setNav('')
    view(t('Accesso limitato','Restricted access','Acceso restringido'))
    add(main,'div',t('Questa sezione è riservata a moderatori e amministratori.','This section is restricted to moderators and administrators.','Esta sección es solo para moderadores y administradores.'),'portal-empty')
    return
  }
  pushAdminRoute('#proposals')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Coda & Report','Queue & Reports','Cola e Informes'),action:openReports},{label:t('Proposte','Proposals','Propuestas')}])
  setNav('tab-queue',queueSubtabs(),'proposals')
  inbox({main,records,byId,add,button,review,view})
}

async function openScorecard(){
  if(!await confirmLeaveDraft())return
  if(!packet&&!canAccess('queue')){
    setNav('')
    view(t('Accesso limitato','Restricted access','Acceso restringido'))
    add(main,'div',t('Questa sezione è riservata a moderatori e amministratori.','This section is restricted to moderators and administrators.','Esta sección es solo para moderadores y administradores.'),'portal-empty')
    return
  }
  pushAdminRoute('#scorecard')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Coda & Report','Queue & Reports','Cola e Informes'),action:openReports},{label:'Scorecard'}])
  setNav('tab-queue',queueSubtabs(),'scorecard')
  scorecard()
}

async function openContributions(){
  if(!await confirmLeaveDraft())return
  const {role,session}=getActiveRole()
  if(!packet&&!canAccess('contributions')){
    setNav('')
    view(t('Accesso limitato','Restricted access','Acceso restringido'))
    add(main,'div',t('Questa sezione è riservata a docenti, moderatori e amministratori. I moderatori possono consultare i contributi.','This section is restricted to teachers, moderators, and administrators. Moderators have read-only access.','Esta sección es solo para docentes, moderadores y administradores. Los moderadores tienen acceso de lectura.'),'portal-empty')
    return
  }
  const activeUser=session?.user?{...session.user,ruolo:role}:(role?{ruolo:role}:null)
  pushAdminRoute('#contributions')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Contributi API','API Contributions','Contribuciones API')}])
  setNav('tab-queue',canAccess('queue')?queueSubtabs():[],'contributions')
  renderContribQueue({main,add,button,view,api:makePortalApi(),user:activeUser,t})
}

async function openArchive(){
  if(!await confirmLeaveDraft())return
  pushAdminRoute('#archive')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Strumenti','Tools','Herramientas'),action:openArchive},{label:t('Archivio bozze','Draft archive','Archivo')}])
  setNav('tab-tools',toolsSubtabs(),'archive')
  archiveView({main,byId,add,button,review,view})
}

async function openGuide(){
  if(!await confirmLeaveDraft())return
  pushAdminRoute('#guide')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Strumenti','Tools','Herramientas'),action:openArchive},{label:t('Guida','Guide','Guía')}])
  setNav('tab-tools',toolsSubtabs(),'guide')
  guide()
}

function makeHubIcon(paths){
  return makeSvgIcon(paths,'admin-hub-icon',{strokeWidth:'1.9'})
}

async function openHub(){
  if(!await confirmLeaveDraft())return
  pushAdminRoute('#hub')
  setBreadcrumbs([{label:'Admin'}])
  if(!packet)setNav('')
  view('')
  const {role,roles,isLocalDev}=getActiveRole()
  const headBar=add(main,'div','','admin-hub-head-bar')
  const h=add(headBar,'h1',t('Area Admin & Staff','Admin & Staff Hub','Panel Admin y Staff'))
  h.tabIndex=-1
  h.focus({preventScroll:true})
  if(role||isLocalDev){
    const badgeLabel=isLocalDev
      ? t('Locale · Admin','Local · Admin','Local · Admin')
      : t('Ruolo: ','Role: ','Rol: ')+roles.map(role=>ROLE_LABELS[role]||role).join(', ')
    add(headBar,'span',badgeLabel,'admin-role-pill')
  }
  const allTiles=[
    {key:'review',icon:['M12 20h9','M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],title:t('Revisione','Review','Revisión'),desc:t('Revisiona lezioni e domande con editor WYSIWYG e scorciatoie da tastiera.','Review lessons and questions with the WYSIWYG editor and keyboard shortcuts.','Revisa lecciones y preguntas con el editor visual.'),action:()=>review()},
    {key:'users',icon:['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2','M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z','M22 21v-2a4 4 0 0 0-3-3.87','M16 3.13a4 4 0 0 1 0 7.75'],title:t('Utenti','Users','Usuarios'),desc:t('Elenco utenti registrati, ruoli, sospensioni, cronologia modifiche e rollback.','Registered users, roles, suspensions, edit history, and rollbacks.','Usuarios registrados, roles, suspensiones e historial.'),action:openUsers},
    {key:'queue',icon:['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z','M4 22v-7'],title:t('Coda & Report','Reports & Queue','Informes y Cola'),desc:t('Segnalazioni studenti, proposte comunitarie e scorecard.','Student reports, community proposals, and scorecard.','Avisos, propuestas y scorecard.'),action:openReports},
    {key:'contributions',icon:['M16 3h5v5','M8 3H3v5','M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3','m15 9 6-6'],title:t('Contributi API','API Contributions','Contribuciones API'),desc:t('Revisiona contributi della comunità e AI con verifica CC BY 4.0 ed Elo.','Review community and AI submissions with CC BY 4.0 checks and Elo.','Revisa aportes de la comunidad e IA con CC BY 4.0 y Elo.'),action:openContributions},
    {key:'tools',icon:['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'],title:t('Strumenti','Tools','Herramientas'),desc:t('Archivio bozze locali e guida editoriale completa.','Local draft archive and editorial guide.','Archivo de borradores y guía editorial.'),action:openArchive},
  ]
  const tiles=allTiles.filter(tile=>canAccess(tile.key))
  if(!tiles.length){
    add(main,'div',t(
      'Questa area richiede permessi staff (teacher, moderator, editor o admin). Chiedi a un amministratore di aggiornare il tuo ruolo.',
      'This area requires staff permissions (teacher, moderator, editor, or admin). Ask an administrator to update your role.',
      'Esta área requiere permisos de staff. Pide a un administrador que actualice tu rol.',
    ),'portal-empty')
    return
  }
  const grid=add(main,'div','','admin-hub-grid')
  for(const tile of tiles){
    const card=button(grid,'',tile.action,'admin-hub-card')
    card.setAttribute('aria-label',tile.title)
    const head=add(card,'div','','admin-hub-head')
    head.append(makeHubIcon(tile.icon))
    add(head,'h2',tile.title)
  }
}

const TIER_META=[
  {level:1,ring:'ring-slate',it:'Apprendista',en:'Apprentice'},
  {level:2,ring:'ring-copper',it:'Esploratore',en:'Explorer'},
  {level:3,ring:'ring-emerald',it:'Revisore',en:'Reviewer'},
  {level:4,ring:'ring-gold',it:'Mentore',en:'Mentor'},
  {level:5,ring:'ring-royal',it:'Maestro',en:'Master'},
]
function tierInfo(lvl){
  const n=Math.max(1,Math.min(5,Math.floor(Number(lvl)||1)))
  return TIER_META[n-1]
}
const ROLE_ICONS={
  admin:['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z','m9 12 2 2 4-4'],
  moderator:['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z','M4 22v-7'],
  teacher:['M22 10 12 5 2 10l10 5 10-5z','M6 12v5c3 3 9 3 12 0v-5'],
  editor:['M12 20h9','M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
  contributor:['M12 3l2.6 5.3L20.5 9l-4.2 4.1 1 5.8L12 16l-5.3 2.9 1-5.8L3.5 9l5.9-.7L12 3z'],
  student:['M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'],
}
function roleIconSvg(role){
  return makeSvgIcon(ROLE_ICONS[role]||ROLE_ICONS.student,'admin-role-icon',{strokeWidth:'1.9'})
}
async function openUsers(){
  if(!await confirmLeaveDraft())return
  if(!packet)setNav('tab-users')
  view(t('Gestione Utenti','User Management','Gestión de Usuarios'))
  const {session,roles,isLocalDev:isLocal}=getActiveRole()
  const canEdit=roles.includes('admin')
  if(!session&&!isLocal){
    add(main,'div',t(
      'Accedi come amministratore o moderatore per consultare gli utenti. Gli amministratori possono cambiare ruoli, sospendere o eliminare account.',
      'Sign in as an administrator or moderator to view users. Administrators can change roles, suspend or delete accounts.',
      'Inicia sesión como administrador o moderador para ver los usuarios. Los administradores pueden gestionar las cuentas.',
    ),'portal-empty')
    return
  }
  if(!canAccess('users')){
    add(main,'div',t('Sezione riservata ad amministratori e moderatori.','Administrator or moderator access required.','Sección reservada a administradores y moderadores.'),'portal-empty')
    return
  }

  let activeRoleFilter=''
  let searchTimer=0
  const bar=add(main,'div','','admin-users-bar')
  const qInput=add(bar,'input')
  qInput.type='search'
  qInput.placeholder=t('Cerca username, email, ruolo o livello…','Search username, email, role, or level…','Buscar usuario, email, rol…')
  qInput.setAttribute('aria-label',qInput.placeholder)
  const statusFilter=add(bar,'select')
  statusFilter.setAttribute('aria-label',t('Filtra per stato','Filter by status','Filtrar por estado'))
  for(const [val,lbl] of [['',t('Tutti gli stati','All statuses','Todos')],['active',t('Attivi','Active','Activos')],['suspended',t('Sospesi','Suspended','Suspendidos')]]){
    const o=add(statusFilter,'option',lbl);o.value=val
  }
  const refreshBtn=button(bar,t('Aggiorna','Refresh','Actualizar'),()=>loadUsers())
  if(isLocal&&canEdit){
    button(bar,t('+ Utente di test','+ Test user','+ Usuario de prueba'),async()=>{
      const uname=prompt(t('Username (es. marco_test):','Username (e.g. marco_test):','Usuario:'),'marco_test')
      if(!uname)return
      const res=await api('/local-users',{method:'POST',body:JSON.stringify({username:uname,ruolo:'student'})})
      if(!res.ok){showToast(res.data?.error||'Errore creazione utente','is-bad');return}
      showToast(t('Utente di test creato','Test user created','Usuario de prueba creado'),'is-good')
      loadUsers()
    },'primary')
  }

  // Role filter pills with icons
  const rolePills=add(main,'div','','admin-role-pills')
  rolePills.setAttribute('role','group')
  rolePills.setAttribute('aria-label',t('Filtra per ruolo','Filter by role','Filtrar por rol'))
  const roleFilterItems=[['','Tutti',null],['admin','Admin','admin'],['editor','Editor','editor'],['teacher','Teacher','teacher'],['moderator','Moderator','moderator'],['contributor','Contributor','contributor'],['student','Student','student']]
  for(const [val,lbl,iconRole] of roleFilterItems){
    const pill=button(rolePills,'',()=>{
      activeRoleFilter=val
      for(const el of rolePills.querySelectorAll('button')){
        const active=el.dataset.roleVal===activeRoleFilter
        el.classList.toggle('is-active',active)
        el.setAttribute('aria-pressed',String(active))
      }
      loadUsers()
    },'admin-role-filter-pill'+(val===activeRoleFilter?' is-active':''))
    pill.dataset.roleVal=val
    pill.setAttribute('aria-pressed',String(val===activeRoleFilter))
    if(iconRole)pill.append(roleIconSvg(iconRole))
    add(pill,'span',lbl)
  }

  const status=add(main,'p','','review-status-msg')
  status.setAttribute('role','status')
  const list=add(main,'div','','admin-users-list')

  // Dedicated modal dialog for User Activity
  const actDialog=add(main,'dialog','','admin-activity-dialog')
  actDialog.setAttribute('aria-label',t('Attività utente','User activity','Actividad del usuario'))
  actDialog.addEventListener('click',e=>{if(e.target===actDialog)actDialog.close()})

  async function api(path,opts={}){
    const url=isLocal?path:(getApiBase()+path)
    const headers={...(isLocal?{}:{Authorization:'Bearer '+session.token}),...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})}
    const res=await fetch(url,{...opts,headers})
    const data=await res.json().catch(()=>({}))
    return {ok:res.ok,status:res.status,data}
  }

  async function openActivityModal(u){
    actDialog.replaceChildren()
    const shell=add(actDialog,'div','','admin-act-shell')
    const tier=tierInfo(u.level||1)
    const head=add(shell,'div','','admin-act-head')
    const headLeft=add(head,'div','','admin-user-identity')
    const initial=((u.username||u.email||'U').replace(/^@+/,'')[0]||'U').toUpperCase()
    const ring=add(headLeft,'span',initial,'avatar-ring avatar-ring-lg '+tier.ring)
    ring.setAttribute('aria-hidden','true')
    const idMeta=add(headLeft,'div','','admin-user-id-meta')
    add(idMeta,'h2',u.username||u.email)
    const badgeLine=add(idMeta,'div','','admin-user-badges')
    for(const role of u.ruoli||[u.ruolo]){
      const rBadge=add(badgeLine,'span','','admin-role-badge role-'+role)
      rBadge.append(roleIconSvg(role))
      add(rBadge,'span',ROLE_LABELS[role]||role)
    }
    add(badgeLine,'span','Lv.'+tier.level+' '+t(tier.it,tier.en,tier.en)+' · '+(u.xp||0)+' XP · '+t('Reputazione','Reputation','Reputación'),'review-pill')
    if(u.suspended)add(badgeLine,'span',t('Sospeso','Suspended','Suspendido'),'review-pill review-pill-verdict is-bad')
    const closeBtn=button(head,'×',()=>actDialog.close(),'admin-act-close')
    closeBtn.setAttribute('aria-label',t('Chiudi','Close','Cerrar'))

    const bodyBox=add(shell,'div','','admin-act-body')
    add(bodyBox,'p',t('Caricamento attività…','Loading activity…','Cargando actividad…'),'review-status-msg')
    if(!actDialog.open)actDialog.showModal()

    const basePath=isLocal?'/local-users':'/api/admin/users'
    const res=await api(basePath+'/'+encodeURIComponent(u.id)+'/activity')
    bodyBox.replaceChildren()
    if(!res.ok){
      add(bodyBox,'p',res.data?.error||'Errore caricamento attività','editor-validation-banner')
      return
    }
    const revs=res.data?.content_revisions||[]
    const verd=res.data?.teacher_verdicts||[]
    const edits=res.data?.editorial_changes||[]
    const votesCount=Number(res.data?.votes_count)||0

    const kpis=add(bodyBox,'div','','admin-act-kpis')
    for(const [lbl,val] of [
      [t('Revisioni','Revisions','Revisiones'),revs.length],
      [t('Giudizi','Verdicts','Juicios'),verd.length],
      [t('Proposte','Proposals','Propuestas'),edits.length],
      [t('Voti dati','Votes cast','Votos'),votesCount],
    ]){
      const k=add(kpis,'div','','admin-act-kpi')
      add(k,'strong',String(val))
      add(k,'span',lbl)
    }

    const addSection=(titleText,rows,renderRow)=>{
      const sec=add(bodyBox,'section','','admin-act-section')
      add(sec,'h3',titleText+' ('+rows.length+')')
      if(!rows.length){
        add(sec,'p',t('Nessuna attività registrata.','No recorded activity.','Sin actividad.'),'admin-act-empty')
        return
      }
      const ul=add(sec,'div','','admin-act-timeline')
      for(const item of rows)renderRow(ul,item)
    }

    addSection(t('Revisioni pubblicate','Content revisions','Revisiones'),revs,(ul,rev)=>{
      const row=add(ul,'div','','admin-activity-row')
      add(row,'span',rev.item_slug+' ('+rev.tipo+') · '+(rev.created_at||'').slice(0,16).replace('T',' ')+(rev.reverted_at?' · [annullata]':''))
      if(canEdit&&!rev.reverted_at&&!isLocal){
        button(row,'Rollback',async()=>{
          const reason=prompt(t('Motivo del rollback:','Rollback reason:','Motivo del rollback:'),'Rollback da console admin')
          if(!reason)return
          const rb=await api('/api/revisions/'+encodeURIComponent(rev.id)+'/rollback',{method:'POST',body:JSON.stringify({reason})})
          if(!rb.ok){showToast(rb.data?.error||'Errore rollback','is-bad');return}
          showToast('Rollback eseguito','is-good')
          openActivityModal(u)
        },'admin-user-danger')
      }
    })
    addSection(t('Giudizi di revisione','Review verdicts','Juicios'),verd,(ul,v)=>{
      const row=add(ul,'div','','admin-activity-row')
      const left=add(row,'div','','admin-act-item-main')
      add(left,'code',v.record_id)
      const tone=v.verdict==='correct'?'is-good':v.verdict==='wrong'?'is-bad':'is-warn'
      add(left,'span',v.verdict,'review-pill review-pill-verdict '+tone)
      if(v.note)add(left,'span',v.note,'admin-act-note')
      add(row,'small',(v.created_at||'').slice(0,16).replace('T',' '),'version-card-time')
    })
    addSection(t('Proposte editoriali','Editorial changes','Cambios editoriales'),edits,(ul,e)=>{
      const row=add(ul,'div','','admin-activity-row')
      const left=add(row,'div','','admin-act-item-main')
      add(left,'code',e.record_id)
      add(left,'span',e.status,'review-pill')
      if(e.reason)add(left,'span',e.reason,'admin-act-note')
      add(row,'small',(e.created_at||'').slice(0,16).replace('T',' '),'version-card-time')
    })
  }

  async function loadUsers(){
    status.textContent=t('Caricamento…','Loading…','Cargando…')
    list.replaceChildren()
    const q=qInput.value.trim()
    const basePath=isLocal?'/local-users':'/api/admin/users'
    const out=await api(basePath+(q?'?q='+encodeURIComponent(q):''))
    if(!out.ok){
      status.textContent=out.data?.error||('Errore HTTP '+out.status)
      return
    }
    const wantStatus=statusFilter.value
    const users=(out.data?.users||[]).filter(u=>{
      if(activeRoleFilter&&!(u.ruoli||[u.ruolo]).includes(activeRoleFilter))return false
      if(wantStatus==='active'&&u.suspended)return false
      if(wantStatus==='suspended'&&!u.suspended)return false
      return true
    })
    status.textContent=users.length+' '+t('utenti trovati','users found','usuarios encontrados')
    if(!users.length){
      add(list,'p',isLocal
        ? t('Nessun utente corrisponde ai filtri. Usa "+ Utente di test" per crearne uno.','No matching users in local DB. Click "+ Test user" to create one.','No hay usuarios que coincidan.')
        : t('Nessun utente corrisponde ai filtri.','No users match filters.','Ningún usuario coincide.'),'portal-empty')
      return
    }
    for(const u of users){
      const tier=tierInfo(u.level||1)
      const card=add(list,'section','','admin-user-card'+(u.suspended?' is-suspended':''))
      const head=add(card,'div','','admin-user-head')

      // Avatar ring + identity + role & tier badges
      const identity=add(head,'div','','admin-user-identity')
      const initial=((u.username||u.email||'U').replace(/^@+/,'')[0]||'U').toUpperCase()
      const ring=add(identity,'span',initial,'avatar-ring '+tier.ring)
      ring.title='Lv.'+tier.level+' · '+t(tier.it,tier.en,tier.en)+' ('+(u.xp||0)+' XP)'
      ring.setAttribute('aria-hidden','true')

      const idMeta=add(identity,'div','','admin-user-id-meta')
      const nameRow=add(idMeta,'div','','admin-user-name-row')
      add(nameRow,'strong',u.username||u.email)
      const statusDot=add(nameRow,'span','', 'admin-status-dot'+(u.suspended?' is-suspended':' is-active'))
      statusDot.title=u.suspended?t('Sospeso','Suspended','Suspendido'):t('Attivo','Active','Activo')
      if(u.username)add(idMeta,'small',u.email,'admin-user-email')

      const badges=add(idMeta,'div','','admin-user-badges')
      for(const role of u.ruoli||[u.ruolo]){
      const roleBadge=add(badges,'span','','admin-role-badge role-'+role)
      roleBadge.append(roleIconSvg(role))
      add(roleBadge,'span',ROLE_LABELS[role]||role)
    }
      const xpBadge=add(badges,'span','','review-pill admin-xp-pill')
      xpBadge.append(makeSvgIcon(['M12 2l3.1 6.3L22 9.3l-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1z'],'admin-role-icon'))
      add(xpBadge,'span','Lv.'+tier.level+' '+t(tier.it,tier.en,tier.en)+' · '+(u.xp||0)+' XP · '+t('Reputazione','Reputation','Reputación'))
      if(u.suspended)add(badges,'span',t('Sospeso','Suspended','Suspendido'),'review-pill review-pill-verdict is-bad')

      // Action buttons (Activity modal + Suspend + Delete)
      const acts=add(head,'div','','admin-user-actions')
      const actBtn=button(acts,'',()=>openActivityModal(u),'portal-btn-secondary')
      actBtn.append(makeSvgIcon(['M3 12h4l3-8 4 16 3-8h4'],'admin-role-icon'))
      add(actBtn,'span',t('Attività','Activity','Actividad'))

      if(canEdit&&!(u.ruoli||[u.ruolo]).includes('admin')){
        const suspBtn=button(acts,u.suspended?t('Riattiva','Reinstate','Reactivar'):t('Sospendi','Suspend','Suspender'),async()=>{
          const action=u.suspended?'reinstate':'suspend'
          const reason=prompt(t('Motivo:','Reason:','Motivo:'),action==='suspend'?'Sospensione da console admin':'Riattivazione')
          if(!reason?.trim())return
          const suspPath=isLocal?(basePath+'/'+encodeURIComponent(u.id)+'/suspend'):('/api/editors/'+encodeURIComponent(u.id))
          const res=await api(suspPath,{method:'POST',body:JSON.stringify({action,reason:reason.trim()})})
          if(!res.ok){showToast(res.data?.error||'Errore','is-bad');return}
          showToast(action==='suspend'?'Utente sospeso':'Utente riattivato','is-good')
          loadUsers()
        })
        if(!u.suspended)suspBtn.classList.add('admin-user-danger')
        button(acts,t('Elimina','Delete','Eliminar'),async()=>{
          if(!confirm(t('Eliminare definitivamente o anonimizzare questo account?','Delete or anonymize this account?','¿Eliminar o anonimizar esta cuenta?')))return
          const res=await api(basePath+'/'+encodeURIComponent(u.id),{method:'DELETE'})
          if(!res.ok){showToast(res.data?.error||'Errore eliminazione','is-bad');return}
          showToast(res.data?.mode==='anonymized'?'Account anonimizzato (storico preservato)':'Account eliminato','is-good')
          loadUsers()
        },'admin-user-danger')
      }

      if(!canEdit)continue
      // Role assignment
      const editRow=add(card,'div','','admin-user-edit-row')
      const roleWrap=add(editRow,'fieldset','','admin-role-select')
      add(roleWrap,'legend',t('Ruoli','Roles','Roles'))
      const roleInputs=[]
      for(const rName of ['student','contributor','moderator','teacher','editor','admin']){
        const label=add(roleWrap,'label','','admin-role-chip')
        const input=add(label,'input')
        input.type='checkbox'
        input.value=rName
        input.checked=(u.ruoli||[u.ruolo]).includes(rName)
        roleInputs.push(input)
        label.append(roleIconSvg(rName))
        add(label,'span',ROLE_LABELS[rName]||rName)
      }

      const saveUserBtn=button(editRow,t('Salva modifiche','Save changes','Guardar'),async()=>{
        const nextRoles=roleInputs.filter(input=>input.checked).map(input=>input.value)
        if(!nextRoles.length){showToast(t('Seleziona almeno un ruolo','Select at least one role','Selecciona al menos un rol'),'is-bad');return}
        if(isLocal){
          const res=await api(basePath+'/'+encodeURIComponent(u.id)+'/update',{
            method:'POST',
            body:JSON.stringify({ruoli:nextRoles}),
          })
          if(!res.ok){showToast(res.data?.error||'Errore aggiornamento','is-bad');return}
          showToast(t('Profilo utente aggiornato','User updated','Usuario actualizado'),'is-good')
          loadUsers()
        }else{
          const res=await api(basePath+'/'+encodeURIComponent(u.id)+'/role',{method:'POST',body:JSON.stringify({ruoli:nextRoles})})
          if(!res.ok){showToast(res.data?.error||'Errore aggiornamento ruolo','is-bad');return}
          showToast(t('Ruoli aggiornati','Roles updated','Roles actualizados'),'is-good')
          loadUsers()
        }
      },'primary admin-user-save-btn')
      saveUserBtn.disabled=false
    }
  }
  qInput.oninput=()=>{
    clearTimeout(searchTimer)
    searchTimer=setTimeout(loadUsers,200)
  }
  qInput.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(searchTimer);loadUsers()}}
  statusFilter.onchange=loadUsers
  refreshBtn.onclick=loadUsers
  loadUsers()
}

async function packetGuide(){
  if(!await confirmLeaveDraft())return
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
  view('')
  const head=add(main,'div','','portal-page-head')
  const titleWrap=add(head,'div','','portal-page-title')
  const h=add(titleWrap,'h1','Guida admin')
  h.tabIndex=-1
  h.focus({preventScroll:true})
  add(titleWrap,'p','Riferimento rapido per revisione, ruoli staff e strumenti editoriali.','portal-page-sub')
  if(canAccess('review'))button(head,'Inizia la revisione →',()=>review(),'primary')

  const grid=add(main,'div','','portal-guide-grid')

  const flowCard=add(grid,'section','','portal-guide-card')
  add(flowCard,'h2','Flusso di revisione')
  const flowList=add(flowCard,'ol','','portal-guide-list')
  for(const step of [
    'Apri Revisione e leggi la scheda prima della soluzione.',
    'Scegli Conferma (G) oppure segnala un errore (X) con nota. Le modifiche si salvano separatamente.',
    'Solo la conferma umana approva modifiche nei corsi pubblici.',
  ])add(flowList,'li',step)

  const kbdCard=add(grid,'section','','portal-guide-card')
  add(kbdCard,'h2','Scorciatoie da tastiera')
  const kbdList=add(kbdCard,'div','','portal-kbd-list')
  for(const [key,desc] of [
    ['G','Conferma e avanza'],
    ['X','Segnala errore'],
    ['E','Modifica / Annulla'],
    ['1–5','Stato di revisione'],
    ['0','Azzera stato'],
    ['Esc','Chiudi pannello'],
    ['← / →','Voce prec. / succ.'],
  ]){
    const row=add(kbdList,'div','','portal-kbd-row')
    add(row,'kbd',key,'pg-kbd')
    add(row,'span',desc)
  }

  const editorCard=add(grid,'section','','portal-guide-card')
  add(editorCard,'h2','Editor e cronologia')
  const edList=add(editorCard,'ul','','portal-guide-list')
  for(const item of [
    'Editor WYSIWYG inline per grassetto, corsivo, titoli, esempi e immagini.',
    'Indicatore ● Modificato per confrontare o ripristinare il testo originale.',
    'Motivo della modifica obbligatorio per salvare ogni versione.',
  ])add(edList,'li',item)

  const rolesCard=add(grid,'section','','portal-guide-card')
  add(rolesCard,'h2','Ruoli staff')
  const rolesList=add(rolesCard,'div','','portal-kbd-list')
  for(const [roleName,access] of [
    ['Admin','Accesso completo, gestione e assegnazione dei ruoli'],
    ['Moderator','Utenti (sola lettura), Coda & Report, Strumenti'],
    ['Teacher','Revisione, Contributi, Strumenti'],
    ['Editor','Revisione, Contributi API, Strumenti e proposte di modifica (senza pubblicazione diretta)'],
    ['Contributor','Studio e contributi; ruolo ottenibile con cinque voti confermati da altri revisori'],
    ['Student','Studio e voti'],
  ]){
    const row=add(rolesList,'div','','portal-role-row')
    add(row,'span',roleName,'portal-role-tag')
    add(row,'span',access)
  }

  const queueCard=add(grid,'section','','portal-guide-card')
  add(queueCard,'h2','Coda, lotti e proposte')
  const qList=add(queueCard,'ul','','portal-guide-list')
  for(const item of [
    'Segnalazioni: consulta i problemi. Gli amministratori possono risolverli.',
    'Proposte: importa contributi JSON, confronta voti e lotti IA (max 20).',
    'Scorecard: scarica lotti di capitolo offline per revisori fidati.',
  ])add(qList,'li',item)

  const rulesCard=add(grid,'section','','portal-guide-card')
  add(rulesCard,'h2','Regole editoriali')
  const rList=add(rulesCard,'ul','','portal-guide-list')
  for(const item of [
    'Le bozze restano locali nel browser fino all’esportazione.',
    'Non includere dati personali, CV o credenziali nei file JSON.',
    'I pareri automatici o AI restano sempre consultivi. I ruoli possono essere combinati e il voto usa il peso singolo più alto.',
  ])add(rList,'li',item)
}

function scorecard() {
  view('')
  const report=editorialReport(records,curriculum,notes)
  const pctTotal=report.total?Math.round((report.read/report.total)*100):0

  const head=add(main,'div','','portal-page-head')
  const titleWrap=add(head,'div','','portal-page-title')
  const h=add(titleWrap,'h1','Scorecard editoriale')
  h.tabIndex=-1
  h.focus({preventScroll:true})
  button(head,'↓ Esporta JSON',()=>{
    const a=add(document.body,'a')
    a.download='polyglotta-scorecard.json'
    a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    a.click()
    a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  },'portal-btn-secondary')

  const kpis=add(main,'div','','portal-kpi-grid')
  const kpiRead=add(kpis,'div','','portal-kpi-card')
  add(kpiRead,'span','Revisionati','portal-kpi-label')
  const kpiReadVal=add(kpiRead,'div','','portal-kpi-value')
  add(kpiReadVal,'strong',report.read+' / '+report.total)
  add(kpiReadVal,'span',pctTotal+'%','portal-kpi-pct')
  const totalBar=add(kpiRead,'div','','review-progress-bar')
  const totalFill=add(totalBar,'div','','review-progress-fill')
  totalFill.style.width=pctTotal+'%'

  const kpiOpen=add(kpis,'div','','portal-kpi-card')
  add(kpiOpen,'span','Da approfondire','portal-kpi-label')
  add(kpiOpen,'strong',String(report.open),'portal-kpi-num'+(report.open?' is-warn':''))

  const kpiStale=add(kpis,'div','','portal-kpi-card')
  add(kpiStale,'span','Note versioni prec.','portal-kpi-label')
  add(kpiStale,'strong',String(report.stale),'portal-kpi-num')

  function panel(box,stats,level,chapter){
    const pct=stats.total?Math.round((stats.read/stats.total)*100):0
    const meta=add(box,'div','','scorecard-meter-meta')
    add(meta,'span',stats.read+' / '+stats.total+' con parere · '+stats.open+' da approfondire')
    add(meta,'strong',pct+'%')
    const barWrap=add(box,'div','','review-progress-bar')
    barWrap.setAttribute('role','progressbar')
    barWrap.setAttribute('aria-label','Elementi con parere · '+level+' '+(chapter||''))
    barWrap.setAttribute('aria-valuemin','0')
    barWrap.setAttribute('aria-valuemax',String(stats.total))
    barWrap.setAttribute('aria-valuenow',String(stats.read))
    const fill=add(barWrap,'div','','review-progress-fill scorecard-fill')
    fill.style.width=pct+'%'
    const buttons=add(box,'div','','portal-chip-actions')
    for(const status of [...verdicts.slice(2).reverse(),verdicts[0],verdicts[1]]) {
      const n=stats.counts[status]
      if(n)button(buttons,status+' · '+n,()=>review(null,{level,chapter,status}),'portal-chip-btn'+(status==='Sospendere'?' is-bad':''))
    }
  }

  if(data.questionStats?.rows?.length){
    const qStats=data.questionStats
    const qSection=add(main,'section','','portal-qstats-card')
    const qHead=add(qSection,'div','','portal-qstats-head')
    const qTitle=add(qHead,'div','','portal-qstats-title')
    add(qTitle,'h2',t('Banca domande per livello e tipologia','Question bank by level & type','Banco de preguntas por nivel y tipo'))
    let activeLang='all'
    const filterRow=add(qHead,'div','','portal-qstats-filters')
    const tableWrap=add(qSection,'div','','portal-qstats-wrap')
    const renderQStats=()=>{
      tableWrap.replaceChildren()
      const table=add(tableWrap,'table','','portal-qstats-table')
      const thead=add(table,'thead')
      const hr=add(thead,'tr')
      for(const col of [
        t('Corso','Course','Curso'),
        t('Livello','Level','Nivel'),
        'MCQ 3-4',
        'MCQ 2',
        'MG drag',
        'MG select',
        'Gap',
        t('Riordino','Order','Orden'),
        t('Trasforma','Transform','Transforma'),
        'Error-ID',
        t('Bank ass.','Ass. bank','Banco ev.'),
        t('Totale','Total','Total'),
        t('Gap rilevati','Gaps','Huecos'),
      ])add(hr,'th',col)
      const tbody=add(table,'tbody')
      const filteredRows=activeLang==='all'?qStats.rows:qStats.rows.filter(r=>r.language===activeLang)
      const appendRow=(r,isTotal=false)=>{
        const tr=add(tbody,'tr','',isTotal?'is-total':'')
        add(tr,'td',r.language.toUpperCase(),'portal-qstats-course')
        const lvlTd=add(tr,'td',r.level,'portal-qstats-level')
        if(!isTotal&&/^[A-C][1-2]$/.test(r.level))lvlTd.dataset.level=r.level.toLowerCase()
        for(const val of [r.mcq3Plus,r.mcq2,r.mgBank,r.mgSelect,r.gap,r.order,r.transform,r.errorId,r.assessmentBankCount]){
          const td=add(tr,'td',String(val),'portal-qstats-num'+(val===0?' is-zero':''))
          void td
        }
        add(tr,'td',String(r.total),'portal-qstats-num is-bold')
        add(tr,'td',r.gaps?.length?r.gaps.join(', '):'—','portal-qstats-gaps')
      }
      for(const r of filteredRows)appendRow(r,false)
      const totalRow=activeLang==='all'?qStats.grandTotal:qStats.byLanguage?.[activeLang]
      if(totalRow)appendRow(totalRow,true)
    }
    const langOpts=['all',...(qStats.languages||[])]
    const pillEls=langOpts.map(code=>{
      const label=code==='all'?t('Tutte','All','Todas'):code.toUpperCase()
      const b=button(filterRow,label,()=>{
        activeLang=code
        for(const {el,code:c} of pillEls){
          const active=c===activeLang
          el.classList.toggle('is-active',active)
          el.setAttribute('aria-pressed',String(active))
        }
        renderQStats()
      },'portal-chip-btn'+(code===activeLang?' is-active':''))
      b.setAttribute('aria-pressed',String(code===activeLang))
      return {el:b,code}
    })
    renderQStats()
  }

  const grid=add(main,'div','','portal-scorecard-grid')
  for(const group of report.levels){
    const level=group.level
    const box=add(grid,'section','','scorecard-level-card')
    box.dataset.level=level
    const cardHead=add(box,'div','','scorecard-card-head')
    add(cardHead,'span',level,'volume')
    add(cardHead,'span',group.chapters.length+' capitoli','scorecard-chapters-count')
    panel(box,group,level)
    if(level!=='A1'){
      const items=records.filter(r=>r.level===level&&r.type==='Applicazione')
      const coverage=editorialReport(items,curriculum,notes)
      button(box,'Applicazioni · '+coverage.read+' / '+coverage.total,()=>review(null,{level,type:'Applicazione'}),'portal-chip-btn')
    }
    const details=add(box,'details','','portal-chapters-disclosure')
    add(details,'summary','Capitoli di '+level)
    const chList=add(details,'div','','portal-chapters-list')
    for(const chapter of group.chapters){
      const chRow=add(chList,'div','','portal-chapter-row')
      const chHead=add(chRow,'div','','portal-chapter-head')
      add(chHead,'strong',chapter.chapter)
      const groupPacket=packets.find(p=>p.level===level&&p.chapter===chapter.chapter)
      if(groupPacket){
        const link=add(chHead,'a','↓ Lotto ('+chapter.total+')','portal-chapter-link')
        link.href='review/'+groupPacket.id+'.html'
        link.download=groupPacket.id+'.html'
        link.setAttribute('aria-label','Scarica lotto '+level+' · '+chapter.chapter)
      }
      panel(chRow,chapter,level,chapter.chapter)
    }
  }
}

async function reviewLevels(){
  if(!canAccess('review'))return openHub()
  if(!await confirmLeaveDraft())return
  pushAdminRoute('#review')
  setBreadcrumbs([{label:'Admin',action:openHub},{label:t('Revisione','Review','Revisión')}])
  setNav('tab-review')
  view('')
  const h=add(main,'h1',t('Livelli da revisionare','Review levels','Niveles de revisión'))
  h.tabIndex=-1
  h.focus({preventScroll:true})
  const grid=add(main,'div','','review-level-grid')
  const api=makePortalApi()
  async function renderLevel(levelName){
    const ids=[...new Set(records.filter(r=>r.level===levelName&&!r.isCustomDraft).map(r=>r.id))]
    const card=button(grid,'',()=>review(null,{level:levelName}),'scorecard-level-card review-level-card')
    card.dataset.level=levelName
    add(card,'h2',levelName)
    card.disabled=!ids.length
    const coverage=add(card,'span',t('Copertura revisione','Review coverage','Cobertura de revisión'),'scorecard-meter-meta')
    const meter=add(card,'progress','','review-level-meter')
    meter.max=100
    meter.setAttribute('aria-label',coverage.textContent)
    const confidence=add(card,'span',t('Confidenza ponderata','Weighted confidence','Confianza ponderada'),'scorecard-meter-meta')
    const confidenceMeter=add(card,'progress','','review-level-meter review-level-confidence')
    confidenceMeter.max=100
    confidenceMeter.setAttribute('aria-label',confidence.textContent)
    if(!ids.length){
      coverage.textContent+= ' · 0 / 0'
      confidence.textContent+= ' · —'
      meter.hidden=confidenceMeter.hidden=true
      return
    }
    const items=[]
    try{
      for(let offset=0;offset<ids.length;offset+=100){
        const params=new URLSearchParams(ids.slice(offset,offset+100).map(id=>['record_id',id]))
        const result=localReviewServer
          ? await fetch('/verdicts/confidence?'+params).then(async response=>({ok:response.ok,data:await response.json()}))
          : await api('/api/review/verdict?'+params)
        if(!result.ok||!Array.isArray(result.data?.items)||result.data.items.length!==Math.min(ids.length-offset,100))throw Error('Confidence unavailable')
        items.push(...result.data.items)
      }
      const reviewed=items.filter(item=>Number(item.correct_verdicts)+Number(item.wrong_verdicts)>0).length
      meter.value=Math.round(1000*reviewed/ids.length)/10
      coverage.textContent+=' · '+reviewed+' / '+ids.length+' ('+meter.value+'%)'
      const evidenced=items.filter(item=>Number(item.correct_verdicts||0)+Number(item.wrong_verdicts||0)+Number(item.good_weight||0)+Number(item.bad_weight||0)>0)
      if(!evidenced.length){
        confidenceMeter.value=0
        confidenceMeter.hidden=true
        confidence.textContent+=' · '+t('Non verificato (0 valutati)','Unverified (0 rated)','Sin verificar (0 evaluados)')
      }else{
        confidenceMeter.value=Math.round(evidenced.reduce((sum,item)=>sum+Number(item.reliability_score),0)/evidenced.length)
        confidence.textContent+=' · '+confidenceMeter.value+'% ('+evidenced.length+'/'+ids.length+')'
      }
    }catch{
      const unavailable=t('Non disponibile','Unavailable','No disponible')
      coverage.textContent+=' · '+unavailable
      confidence.textContent+=' · '+unavailable
      meter.hidden=confidenceMeter.hidden=true
    }
  }
  await Promise.all(['A1','A2','B1','B2','C1','C2'].map(renderLevel))
}

async function review(initial,scope={}) {
  if(!packet&&!initial&&!Object.keys(scope).length&&!sessionStorage.getItem('review-return'))return reviewLevels()
  if(!packet&&!canAccess('review'))return openHub()
  if(!await confirmLeaveDraft())return
  if(!packet){
    const lvl=scope.level||''
    pushAdminRoute(lvl?'#review/'+encodeURIComponent(lvl):'#review')
    setBreadcrumbs(lvl
      ? [{label:'Admin',action:openHub},{label:t('Revisione','Review','Revisión'),action:reviewLevels},{label:lvl}]
      : [{label:'Admin',action:openHub},{label:t('Revisione','Review','Revisión')}])
  }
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

  if(!packet)button(deck,t('← Livelli','← Levels','← Niveles'),reviewLevels,'portal-btn-secondary')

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

  const newItemBtn=!packet?button(strip,t('+ Nuovo elemento','+ New item','+ Nuevo elemento'),()=>openNewItemAuthoring(),'primary review-new-item-btn'):null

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

  async function filter(target) {
    if(!await confirmLeaveDraft())return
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

  async function go(delta){
    const next=index+delta
    if(next<0||next>=rows.length)return
    if(!await confirmLeaveDraft())return
    setActiveDraftDirty(false,null)
    index=next
    draw()
  }

  async function openNewItemAuthoring(){
    if(!await confirmLeaveDraft())return
    cardSlot.replaceChildren()
    hint.hidden=true
    currentConfirm=currentWrong=currentEdit=currentStatusSelect=currentStatusReset=null
    currentEscape=()=>{confirmLeaveDraft().then(ok=>{if(ok)draw()});return true}

    const card=add(cardSlot,'article','','review-card review-authoring-card')
    setActiveDraftDirty(false,null)
    card.addEventListener('input',()=>setActiveDraftDirty(true))
    const head=add(card,'div','','review-header-meta')
    add(head,'span',t('Nuovo elemento in bozza','New draft item','Nuevo elemento en borrador'),'review-pill review-pill-type review-draft-pill')
    const headRight=add(head,'div','','review-header-right')
    button(headRight,t('← Torna alla revisione','← Back to review','← Volver a revisión'),async()=>{if(!await confirmLeaveDraft())return;draw()},'portal-btn-secondary')

    add(card,'h2',t('Crea un nuovo esercizio o lezione','Create a new exercise or lesson','Crear nuevo ejercicio o lección'),'review-card-title')

    const metaGrid=add(card,'div','','editor-meta-grid')

    const levelWrap=add(metaGrid,'label','','editor-field')
    add(levelWrap,'span',t('Livello *','Level *','Nivel *'),'review-field-label')
    const levelSel=add(levelWrap,'select')
    for(const lv of levels)add(levelSel,'option',lv).value=lv
    levelSel.value=level.selectedIndex?level.value:(levels[0]||'A1')

    const chWrap=add(metaGrid,'label','','editor-field')
    add(chWrap,'span',t('Capitolo *','Chapter *','Capítulo *'),'review-field-label')
    const chSel=add(chWrap,'select')

    const topicWrap=add(metaGrid,'label','','editor-field')
    add(topicWrap,'span',t('Lezione / Argomento *','Lesson / Topic *','Lección / Tema *'),'review-field-label')
    const topicSel=add(topicWrap,'select')

    const typeWrap=add(metaGrid,'label','','editor-field')
    add(typeWrap,'span',t('Tipo *','Type *','Tipo *'),'review-field-label')
    const typeSel=add(typeWrap,'select')
    for(const ty of ['Pratica','Capitolo','Finale','Applicazione','Situazione','Produzione','Lezione'])add(typeSel,'option',ty).value=ty

    const fmtWrap=add(metaGrid,'label','','editor-field')
    add(fmtWrap,'span',t('Formato *','Format *','Formato *'),'review-field-label')
    const fmtSel=add(fmtWrap,'select')
    for(const [val,lbl] of [
      ['mcq','Scelta multipla'],
      ['gap','Completamento (1 o più spazi)'],
      ['error-id','Individua errore'],
      ['production','Produzione libera'],
    ])add(fmtSel,'option',lbl).value=val

    const syncChapters=()=>{
      chSel.replaceChildren()
      const chs=[...new Set(curriculum.filter(r=>r.level===levelSel.value).map(r=>r.chapter))]
      for(const c of chs)add(chSel,'option',c).value=c
      syncTopics()
    }
    const syncTopics=()=>{
      topicSel.replaceChildren()
      const list=curriculum.filter(r=>r.level===levelSel.value&&r.chapter===chSel.value)
      for(const r of list)add(topicSel,'option',r.objective+' ('+r.slug+')').value=r.slug
    }
    levelSel.onchange=syncChapters
    chSel.onchange=syncTopics
    syncChapters()

    const formSplit=add(card,'div','','editor-split-layout')
    const createPreviewPane=add(formSplit,'aside','','editor-live-preview')
    const formRight=add(formSplit,'div','','editor-split-form')
    const formGrid=add(formRight,'div','','editor-grid')

    const titleField=add(formGrid,'div','','editor-field')
    const titleLabel=add(titleField,'label','')
    add(titleLabel,'span','Titolo ')
    add(titleLabel,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const titleInput=add(titleField,'input','','editor-inline-title')
    titleInput.type='text'
    titleInput.maxLength=300
    titleInput.placeholder=t('es. Pronomi soggetto al presente','e.g. Subject pronouns in the present','ej. Pronombres sujeto')
    titleInput.addEventListener('input',()=>clearInvalidState(titleInput))

    const promptField=add(formGrid,'div','','editor-field')
    const promptHead=add(promptField,'div','','editor-field-head')
    const promptLabel=add(promptHead,'label','')
    add(promptLabel,'span','Traccia ')
    add(promptLabel,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const promptToolbar=add(promptField,'div','','editor-prompt-toolbar')
    const blankCounter=add(promptToolbar,'span','Nessuno spazio','editor-blank-counter')
    const insertBlankBtn=button(promptToolbar,'+ Inserisci spazio (___)',()=>{
      const start=promptInput.selectionStart??promptInput.value.length
      const end=promptInput.selectionEnd??start
      const next=promptInput.value.slice(0,start)+' ___ '+promptInput.value.slice(end)
      promptInput.value=next.replace(/\s{2,}/g,' ')
      promptInput.focus()
      clearInvalidState(promptInput)
      syncAuthoringFormat()
    },'editor-mini-btn editor-insert-blank-btn')
    const promptInput=add(promptField,'textarea')
    promptInput.rows=3
    promptInput.maxLength=12000
    promptInput.placeholder='es. She ___ to school while he ___ home.'
    promptInput.addEventListener('input',()=>{
      clearInvalidState(promptInput)
      syncAuthoringFormat()
    })
    const blanksPreview=add(promptField,'div','','editor-blanks-preview')
    blanksPreview.hidden=true

    const multiBlankHost=add(formGrid,'div','','editor-blanks-wrap')
    multiBlankHost.hidden=true
    let blanksState=[]
    let multiAcceptInputs=[]

    const singleAnsField=add(formGrid,'div','','editor-field')
    const singleAnsLbl=add(singleAnsField,'label','')
    add(singleAnsLbl,'span','Risposta corretta ')
    add(singleAnsLbl,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const singleAnsRow=add(singleAnsField,'div','','editor-answer-row')
    const singleAnsInput=add(singleAnsRow,'input')
    singleAnsInput.type='text'
    singleAnsInput.maxLength=2000
    singleAnsInput.placeholder='es. is (o variante1 / variante2)'
    singleAnsInput.addEventListener('input',()=>clearInvalidState(singleAnsInput))
    button(singleAnsRow,'+ Variante',()=>{
      const v=singleAnsInput.value.trimEnd()
      singleAnsInput.value=v?(v.endsWith('/')?v+' ':v+' / '):''
      singleAnsInput.focus()
    },'editor-mini-btn')

    const targetField=add(formGrid,'div','','editor-field')
    const targetLbl=add(targetField,'label','')
    add(targetLbl,'span','Parola errata ')
    add(targetLbl,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const targetInput=add(targetField,'input')
    targetInput.type='text'
    targetInput.maxLength=200
    targetInput.placeholder='Clicca una parola nella traccia qui sotto'
    targetInput.addEventListener('input',()=>clearInvalidState(targetInput))
    const tokenHost=add(targetField,'div','','editor-token-picker')
    targetField.hidden=true

    const singleAltField=add(formGrid,'div','','editor-field')
    add(singleAltField,'label','Opzioni / distrattori')
    const altList=add(singleAltField,'div','','editor-options-list')
    let altItems=['']
    const renderAltRows=()=>{
      altList.replaceChildren()
      altItems.forEach((val,idx)=>{
        const row=add(altList,'div','','editor-option-row')
        const inp=add(row,'input')
        inp.type='text'
        inp.value=val
        inp.placeholder='Distrattore '+(idx+1)
        inp.oninput=()=>{altItems[idx]=inp.value}
        const rm=button(row,'✕',()=>{
          if(altItems.length<=1){altItems[0]='';renderAltRows();return}
          altItems.splice(idx,1)
          renderAltRows()
        },'editor-opt-btn editor-opt-remove')
        rm.disabled=altItems.length<=1
      })
      button(altList,'+ Aggiungi opzione',()=>{
        altItems.push('')
        renderAltRows()
        const inputs=altList.querySelectorAll('input')
        inputs[inputs.length-1]?.focus()
      },'editor-add-opt-btn')
    }
    renderAltRows()

    const explainItField=add(formGrid,'div','','editor-field')
    const explainItLbl=add(explainItField,'label','')
    add(explainItLbl,'span','🇮🇹 Spiegazione (Italiano) ')
    add(explainItLbl,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const explainItInput=add(explainItField,'textarea')
    explainItInput.rows=3
    explainItInput.maxLength=12000
    explainItInput.placeholder='Spiega perché la risposta è corretta e perché gli altri distrattori non lo sono.'
    explainItInput.addEventListener('input',()=>clearInvalidState(explainItInput))

    const explainEnField=add(formGrid,'div','','editor-field')
    add(explainEnField,'label','🇬🇧 Explanation (English · opzionale)')
    const explainEnInput=add(explainEnField,'textarea')
    explainEnInput.rows=2
    explainEnInput.maxLength=12000

    const submitPanel=add(formRight,'section','','editor-submit-panel')
    const reasonWrap=add(submitPanel,'label','','editor-reason-label')
    const reasonTitle=add(reasonWrap,'span','Motivo di creazione ')
    add(reasonTitle,'span','*','editor-required-mark').setAttribute('aria-hidden','true')
    const reasonInput=add(reasonWrap,'input')
    reasonInput.type='text'
    reasonInput.maxLength=300
    reasonInput.required=true
    reasonInput.placeholder='es. Nuova domanda per rafforzare il contrasto past simple / continuous'
    reasonInput.addEventListener('input',()=>clearInvalidState(reasonInput))

    const errBanner=add(submitPanel,'p','','editor-validation-banner')
    errBanner.role='alert'
    errBanner.hidden=true

    const submitActions=add(submitPanel,'div','','editor-submit-actions')

    const syncAuthoringFormat=()=>{
      const isLes=typeSel.value==='Lezione'
      const fmt=isLes?'lesson':fmtSel.value
      fmtWrap.hidden=isLes
      promptToolbar.hidden=isLes||fmt==='production'||fmt==='error-id'
      const bCount=isLes?0:countBlanks(promptInput.value)
      blankCounter.textContent=bCount===0?'Nessuno spazio':bCount===1?'1 spazio':`${bCount} spazi · Multi-blank`
      blankCounter.classList.toggle('is-multi',bCount>=2)

      const isMulti=!isLes&&fmt!=='production'&&fmt!=='error-id'&&bCount>=2
      targetField.hidden=isLes||fmt!=='error-id'
      if(isLes){
        promptField.hidden=true
        singleAnsField.hidden=true
        singleAltField.hidden=true
        multiBlankHost.hidden=true
        blanksPreview.hidden=true
        return
      }
      promptField.hidden=false
      if(isMulti){
        blanksState=syncBlanksToCount(blanksState,bCount,singleAnsInput.value,altItems.filter(Boolean).join(' · '))
        singleAnsField.hidden=true
        singleAltField.hidden=true
        multiBlankHost.hidden=false
        const {acceptInputs}=renderMultiBlankEditor({
          parent:multiBlankHost,add,button,prompt:promptInput.value,blanks:blanksState,
          onChange:()=>renderBlanksPreview(blanksPreview,promptInput.value,blanksState),
        })
        multiAcceptInputs=acceptInputs
        renderBlanksPreview(blanksPreview,promptInput.value,blanksState)
      }else{
        multiBlankHost.hidden=true
        multiBlankHost.replaceChildren()
        blanksPreview.hidden=true
        multiAcceptInputs=[]
        singleAnsField.hidden=false
        singleAltField.hidden=fmt!=='mcq'
      }
      if(!targetField.hidden){
        const pickTok=(tok)=>{
          targetInput.value=tok
          clearInvalidState(targetInput)
          renderErrorIdTokenPicker({parent:tokenHost,add,button,prompt:promptInput.value,currentTarget:tok,onPick:pickTok})
        }
        renderErrorIdTokenPicker({parent:tokenHost,add,button,prompt:promptInput.value,currentTarget:targetInput.value,onPick:pickTok})
      }
    }
    const renderCreatePreview=()=>{
      createPreviewPane.replaceChildren()
      const pHead=add(createPreviewPane,'div','','editor-preview-head')
      add(pHead,'span',t('Anteprima studente (in tempo reale)','Live student preview','Vista previa en vivo'),'editor-preview-kicker')
      const paper=add(createPreviewPane,'div','','editor-preview-student')
      const isLes=typeSel.value==='Lezione'
      const fmt=isLes?'lesson':fmtSel.value
      const targetLang=de?'de':'en'
      add(paper,'h2',titleInput.value.trim()||t('Titolo bozza…','Draft title…','Título borrador…'),'editor-preview-title')
      if(!isLes){
        const pText=promptInput.value.trim()
        const bCnt=countBlanks(pText)
        const isMulti=fmt!=='production'&&fmt!=='error-id'&&bCnt>=2
        const sentenceEl=add(paper,'p','','sentence editor-preview-sentence')
        if(fmt!=='production')sentenceEl.lang=targetLang
        if(!pText){
          sentenceEl.textContent=t('Scrivi la traccia per vedere l’anteprima…','Enter the prompt to preview…','Escribe el enunciado…')
        }else if(isMulti){
          const parts=pText.split('___')
          for(let i=0;i<parts.length;i++){
            if(parts[i])sentenceEl.append(document.createTextNode(parts[i]))
            if(i<parts.length-1)add(sentenceEl,'span',blankBadge(i)+' ___','editor-blank-slot-badge')
          }
          const mWrap=add(paper,'div','','editor-preview-multi-blanks')
          blanksState.forEach((b,bi)=>{
            const grp=add(mWrap,'div','','editor-preview-blank-group')
            add(grp,'span',blankBadge(bi),'editor-preview-blank-label')
            const acc=(b.accept||[]).filter(s=>s&&s.trim())
            const opts=(b.options||[]).filter(s=>s&&s.trim())
            for(const a of acc)add(grp,'span','✓ '+a,'editor-preview-option is-correct')
            for(const o of opts)add(grp,'span',o,'editor-preview-option')
          })
        }else{
          sentenceEl.textContent=pText
          if(fmt==='mcq'){
            const primary=singleAnsInput.value.split(' / ').map(s=>s.trim()).filter(Boolean)[0]||''
            const opts=[primary,...altItems.map(s=>s.trim())].filter(Boolean).sort()
            if(opts.length){
              const optRow=add(paper,'div','','editor-preview-options')
              for(const opt of opts){
                const isCorrect=primary&&opt.toLowerCase()===primary.toLowerCase()
                add(optRow,'span',(isCorrect?'✓ ':'')+opt,'editor-preview-option'+(isCorrect?' is-correct':''))
              }
            }
          }
        }
      }
      const expText=explainItInput.value.trim()||explainEnInput.value.trim()
      if(expText){
        const expBox=add(paper,'div','','editor-preview-explanation')
        add(expBox,'span',t('Spiegazione','Explanation','Explicación'),'editor-preview-exp-label')
        renderRichBlocks(expBox,expText,{targetLang,uiLang:ui==='en'?'en':'it',isLesson:isLes})
      }
    }
    card.addEventListener('input',renderCreatePreview)
    card.addEventListener('change',renderCreatePreview)
    renderCreatePreview()
    typeSel.onchange=()=>{syncAuthoringFormat();renderCreatePreview()}
    fmtSel.onchange=()=>{syncAuthoringFormat();renderCreatePreview()}
    syncAuthoringFormat()

    button(submitActions,'✓ Crea elemento in bozza',async()=>{
      const invalidEls=[]
      const isLes=typeSel.value==='Lezione'
      const fmt=isLes?'lesson':fmtSel.value
      const promptVal=promptInput.value.trim()
      const bCount=isLes?0:countBlanks(promptVal)
      const isMulti=!isLes&&fmt!=='production'&&fmt!=='error-id'&&bCount>=2

      if(!titleInput.value.trim())invalidEls.push(titleInput)
      if(!isLes&&!promptVal)invalidEls.push(promptInput)
      if(isMulti){
        blanksState.forEach((b,idx)=>{
          const hasAcc=(b.accept||[]).some(a=>a&&a.trim())
          if(!hasAcc&&multiAcceptInputs[idx])invalidEls.push(multiAcceptInputs[idx])
        })
      }else if(!isLes&&!singleAnsInput.value.trim()){
        invalidEls.push(singleAnsInput)
      }
      if(!isLes&&fmt==='error-id'&&!targetInput.value.trim())invalidEls.push(targetInput)
      if(!explainItInput.value.trim())invalidEls.push(explainItInput)
      if(!reasonInput.value.trim())invalidEls.push(reasonInput)

      if(invalidEls.length){
        errBanner.textContent=t('Compila tutti i campi obbligatori evidenziati in rosso.','Complete all required fields highlighted in red.','Completa todos los campos obligatorios.')
        errBanner.hidden=false
        showToast(errBanner.textContent,'is-bad')
        flashInvalidFields(invalidEls)
        return
      }

      const slug=topicSel.value
      const id=slug+'-draft-'+Math.random().toString(36).slice(2,8)
      const answerVal=isMulti
        ? blanksState.map(b=>b.accept.join(' / ')).join(' | ')
        : singleAnsInput.value.trim()
      const altVal=isMulti
        ? blanksState.map(b=>(b.options||[]).join(' · ')).filter(Boolean).join(' | ')
        : (fmt==='mcq'?altItems.map(s=>s.trim()).filter(Boolean).join(' · '):'')
      const item={
        id,
        slug,
        level:levelSel.value,
        type:typeSel.value,
        format:fmt,
        title:titleInput.value.trim(),
        prompt:isLes?titleInput.value.trim():promptVal,
        answer:isLes?'':answerVal,
        alternative:altVal,
        ...(isMulti?{blanks:blanksState.map(b=>({accept:[...b.accept],...(b.options?.length?{options:[...b.options]}:{})}))}:{}),
        ...(fmt==='error-id'?{target:targetInput.value.trim()}:{}),
        it:explainItInput.value.trim(),
        en:explainEnInput.value.trim()||explainItInput.value.trim(),
        revision:draftRevisionHash(id+titleInput.value+promptVal),
        isCustomDraft:true,
        createdReason:reasonInput.value.trim(),
        createdAt:new Date().toISOString(),
      }
      upsertCustomDraftLocal(item)
      registerCustomDraft(item)
      if(location.protocol!=='file:'){
        try{
          await fetch('/items/new',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...item,reason:item.createdReason})})
        }catch{}
      }
      const session=getCloudSession()
      if(session){
        syncVerdict(item,'Modifica',item.createdReason,item).catch(()=>{})
      }
      showToast(t('✓ Nuovo elemento creato in bozza','✓ New draft item created','✓ Nuevo elemento creado'),'is-good')
      setActiveDraftDirty(false,null)
      review(item.id)
    },'primary')
    button(submitActions,t('Annulla','Cancel','Cancelar'),async()=>{if(!await confirmLeaveDraft())return;draw()},'portal-btn-secondary')
    titleInput.focus({preventScroll:true})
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

    if(!packet&&localReviewServer)localVerdicts.capture(r.id).catch(()=>{})
    const row=curriculum.find(x=>x.slug===r.slug)||{chapter:r.level,objective:r.title||r.id,evidence:''}
    const key=token(r)
    const original=notes[key]
    const currentStatus=verdict(r,notes)

    // Spacious editorial review card.
    const card=add(cardSlot,'article','','review-card')

    // Top metadata pills row.
    const meta=add(card,'div','','review-header-meta')
    add(meta,'span',r.level,'review-pill review-pill-level')
    if(r.isCustomDraft)add(meta,'span',t('Nuovo · Bozza','New · Draft','Nuevo · Borrador'),'review-pill review-draft-pill')
    const info=add(meta,'details','','review-info')
    add(info,'summary',r.id)
    const kind=r.type==='Finale'?t('Esame finale','Final exam','Examen final'):r.type
    add(info,'p',[row.chapter,kind,r.id,r.revision.slice(0,8)].join(' · '))
    add(info,'p',t('Segnalazioni aperte','Open reports','Avisos abiertos')+' '+(openCounts.get(r.id)||0)+' · '+t('Priorità locale','Local priority','Prioridad local')+' '+score(r))
    if(weighted.has(r.id))add(info,'p','Cloud '+weighted.get(r.id))

    const translation=r.es?[r.es.split('\n')[0],r.es.slice(r.es.indexOf('\n')+1)]:null
    const enFirstLine=r.en?String(r.en).split('\n')[0]:''
    const defaultHeading=ui==='es'&&translation?translation[0]:
      ui==='en'&&r.type==='Lezione'&&enFirstLine&&!/^\s*>/.test(enFirstLine)?enFirstLine:row.objective
    const baseRecord=r.type==='Lezione'?r:{...r,title:r.title||defaultHeading}
    const {record:viewRec,versionCount}=latestRecordView(baseRecord)

    const headerRight=add(meta,'div','','review-header-right')
    let historyButton
    if(versionCount>0){
      historyButton=button(headerRight,t('Cronologia','History','Historial'),()=>toggleEdit(false,true),'review-pill review-version-pill')
      historyButton.title=t('Apri cronologia delle versioni salvate','Open saved version history','Abrir historial de versiones')
    }
    const editBtn=button(headerRight,'',()=>toggleEdit(),'review-edit-toggle')
    const saveEditBtn=button(headerRight,t('Salva modifica','Save changes','Guardar cambios'),()=>editorSession?.save(),'primary')
    saveEditBtn.hidden=true
    editBtn.setAttribute('aria-pressed','false')
    const pencilPaths=(crossed)=>{
      const paths=['M12 20h9','M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z']
      if(crossed)paths.push('M3 3l18 18')
      return makeSvgIcon(paths)
    }
    function setEditButtonState(editing){
      editBtn.replaceChildren()
      editBtn.classList.toggle('is-editing',editing)
      editBtn.setAttribute('aria-pressed',String(editing))
      editBtn.append(pencilPaths(editing))
      add(editBtn,'span',editing?t('Annulla','Cancel edit','Cancelar edición'):t('Modifica','Edit','Editar'))
      add(editBtn,'kbd','E')
    }
    setEditButtonState(false)
    const badge=verdictBadgeInfo(currentStatus)
    const verdictPill=add(headerRight,'span',badge.label,'review-pill review-pill-verdict '+badge.cls)

    // Card heading reflects latest saved title (or objective).
    const heading=viewRec.type==='Lezione'
      ? (versionCount>0?viewRec.prompt:defaultHeading)
      : (viewRec.title||defaultHeading)
    const titleEl=add(card,'h2',heading,'review-card-title')
    const titleSlot=add(card,'div','','review-inline-title-slot')
    titleSlot.hidden=true

    const readBody=add(card,'div','','review-read-body')

    let noteInputRef=null
    const focusNote=()=>{if(noteInputRef){noteInputRef.focus();noteInputRef.scrollIntoView({behavior:'smooth',block:'nearest'})}}

    if(viewRec.type==='Lezione'){
      // Single-language layout matching bottom-left UI picker, with optional collapsed compare drawer.
      renderActiveLocale(readBody,viewRec,{isLesson:true,onMissingSuggest:focusNote})
      if(row.evidence)add(readBody,'p','Riferimento: '+row.evidence,'review-evidence')
    }else{
      // Questions / exams / production / scenarios: prompt front-and-center.
      const parsedBlanks=Array.isArray(viewRec.blanks)?viewRec.blanks:parseBlanksJson(String(viewRec.blanks||''))
      const isMultiBlank=parsedBlanks.length>=2&&countBlanks(viewRec.prompt)>=2
      if(isMultiBlank){
        const promptEl=add(readBody,'p','','review-prompt')
        if(viewRec.level&&viewRec.type!=='Produzione')promptEl.lang=de?'de':'en'
        const parts=String(viewRec.prompt||'').split('___')
        for(let i=0;i<parts.length;i++){
          if(parts[i])promptEl.append(document.createTextNode(parts[i]))
          if(i<parts.length-1){
            add(promptEl,'span',blankBadge(i)+' ___','editor-blank-slot-badge')
          }
        }
      }else{
        const promptEl=add(readBody,'p',viewRec.prompt,'review-prompt')
        if(viewRec.level&&viewRec.type!=='Produzione')promptEl.lang=de?'de':'en'
      }

      if(!isMultiBlank&&viewRec.alternative){
        const opts=add(readBody,'div','','review-options')
        add(opts,'span','Opzioni','review-options-label')
        const primaryAnswer=String(viewRec.answer||'').split(' / ').map(s=>s.trim()).filter(Boolean)[0]||''
        const items=[primaryAnswer,...String(viewRec.alternative).split(' · ').map(s=>s.trim())].filter(Boolean).sort()
        for(const item of items)add(opts,'span',item,'review-option-chip')
      }

      // Solution & distractors box (open in Admin console for fast review; collapsed in blind offline packet).
      const solBox=add(readBody,'details','','review-solution-box')
      solBox.open=!packet
      add(solBox,'summary',viewRec.type==='Produzione'?'Risposta modello e spiegazioni':'Soluzione e spiegazioni')
      const solBody=add(solBox,'div','','review-solution-body')

      if(isMultiBlank){
        const multiRow=add(solBody,'div','','review-solution-row')
        add(multiRow,'span',t('Spazi e soluzioni (Multi-blank)','Blanks & solutions (Multi-blank)','Espacios y soluciones'),'review-field-label')
        const bGrid=add(multiRow,'div','','editor-blanks-grid')
        parsedBlanks.forEach((b,bi)=>{
          const bc=add(bGrid,'div','','editor-blank-card')
          add(bc,'span',blankBadge(bi)+' Spazio #'+(bi+1),'editor-blank-card-title')
          add(bc,'span',(b.accept||[]).join(' / '),'review-answer-highlight')
          if(b.options?.length){
            const list=add(bc,'div','','review-distractors')
            for(const d of b.options)add(list,'span',d,'review-distractor-chip')
          }
        })
      }else if(viewRec.answer){
        const ansRow=add(solBody,'div','','review-solution-row')
        add(ansRow,'span',viewRec.type==='Produzione'?'Una risposta possibile':'Chiave','review-field-label')
        const ansVariants=String(viewRec.answer).split(' / ').map(s=>s.trim()).filter(Boolean)
        if(ansVariants.length>1){
          const ansList=add(ansRow,'div','','review-distractors')
          ansVariants.forEach((v,vi)=>{
            const badge=add(ansList,'span',(vi===0?'✓ ':'= ')+v,'review-answer-highlight'+(vi>0?' is-variant':''))
            if(vi>0)badge.title=t('Variante accettata','Accepted variant','Variante aceptada')
          })
        }else{
          add(ansRow,'span',viewRec.answer,'review-answer-highlight')
        }
      }
      if(viewRec.target){
        const tRow=add(solBody,'div','','review-solution-row')
        add(tRow,'span','Errore da individuare','review-field-label')
        add(tRow,'p',viewRec.target,'review-text-line')
      }
      if(viewRec.example){
        const exRow=add(solBody,'div','','review-solution-row')
        add(exRow,'span','Esempio','review-field-label')
        add(exRow,'blockquote',viewRec.example,'review-quote')
      }
      if(!isMultiBlank&&viewRec.alternative){
        const altRow=add(solBody,'div','','review-solution-row')
        add(altRow,'span','Distrattori / alternative scartate','review-field-label')
        const list=add(altRow,'div','','review-distractors')
        for(const d of String(viewRec.alternative).split(' · ').filter(Boolean))add(list,'span',d,'review-distractor-chip')
      }
      if(viewRec.it||viewRec.en||viewRec.es){
        renderActiveLocale(solBody,viewRec,{compact:true,onMissingSuggest:focusNote})
      }
      if(!extractLocaleText(viewRec,ui)){
        const lesson=byId.get(viewRec.slug)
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

    // Always-open unified evaluation card: status/vote pills + note + Sbagliato/Giusto buttons underneath.
    const secondary=add(cardSlot,'section','','review-secondary review-eval-card')
    let activeStatus=notes[key]?.status||verdicts[0]

    const verdictCtrl=renderVerdictPills({
      parent:secondary,
      add,
      button,
      verdicts,
      verdictTone,
      selected:activeStatus,
      showKeys:true,
      ariaLabel:t('Stato revisione','Review status','Estado de revisión'),
      onSelect(nextSt){
        applyStatus(nextSt)
      },
    })

    const noteWrap=add(secondary,'label','','review-note-field')
    add(noteWrap,'span',t('Nota editoriale (facoltativa)','Editorial note (optional)','Nota editorial (opcional)'),'review-note-label')
    const note=add(noteWrap,'textarea')
    noteInputRef=note
    note.placeholder=t('Spiega il problema e proponi una correzione…','Explain the issue and suggest a fix…','Explica el problema y propón una corrección…')
    note.maxLength=3000
    note.rows=2
    note.value=notes[key]?.note||''
    let lastSavedNote=note.value

    const secondaryActions=add(secondary,'div','','review-secondary-actions')
    const saveNoteBtn=button(secondaryActions,t('Salva nota','Save note','Guardar nota'),()=>{
      const nextNote=note.value.trim()
      if(activeStatus!==verdicts[0]||nextNote)notes[key]={status:activeStatus,note:nextNote}
      else delete notes[key]
      lastSavedNote=note.value
      saveNoteBtn.hidden=true
      persist()
      updateVerdictUI(verdict(r,notes))
      if(activeStatus!==verdicts[0]){
        syncVerdict(r,activeStatus,nextNote).then(res=>{
          toastSynced(t('✓ Nota editoriale salvata','✓ Editorial note saved','✓ Nota guardada'),'is-good',res)
        })
      }else{
        showToast(t('✓ Nota editoriale salvata','✓ Editorial note saved','✓ Nota guardada'),'is-good')
      }
    },'portal-btn-secondary')
    saveNoteBtn.hidden=true

    const resetBtn=button(secondaryActions,t('Azzera giudizio','Clear verdict','Borrar juicio'),async()=>{
      if(!confirm(t('Azzera il giudizio e la nota su questa scheda?','Clear the verdict and note for this card?','¿Borrar el juicio y la nota de esta ficha?')))return
      delete notes[key]
      persist()
      if(!packet&&localReviewServer){
        try{await fetch('/verdicts/'+encodeURIComponent(r.id),{method:'DELETE'})}catch{}
      }
      draw()
    },'review-reset-btn')
    resetBtn.title=t('Riporta questa scheda a «Da leggere» e cancella la nota','Reset this card to Unread and clear the note','Devuelve esta ficha a «Sin revisar» y borra la nota')

    // Prominent tactile verdict buttons (Sbagliato / Giusto) placed directly underneath inside the evaluation card.
    const actions=add(secondary,'div','','review-actions')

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

    // Inline quick-reason drawer for "Sbagliato".
    const wrongDrawer=add(secondary,'div','','review-wrong-drawer')
    wrongDrawer.hidden=true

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
    add(badBtn,'span',t('Sbagliato','✕ Incorrect','✕ Es incorrecto'))
    add(badBtn,'kbd','X')

    const confirmBtn=button(actions,'',confirmGood,'verdict-good')
    add(confirmBtn,'span',t('Giusto','✓ Correct','✓ Es correcto'))
    add(confirmBtn,'kbd','G')

    function setEvalLocked(locked){
      secondary.classList.toggle('is-editing-locked',locked)
      secondary.hidden=locked
      badBtn.disabled=locked
      confirmBtn.disabled=locked
      note.disabled=locked
      saveNoteBtn.disabled=locked
      resetBtn.disabled=locked
      verdictCtrl.setDisabled(locked)
      const tip=locked?t('Salva o annulla la modifica per valutare','Save or cancel editing to rate','Guarda o cancela la edición para evaluar'):''
      badBtn.title=tip
      confirmBtn.title=tip
    }

    function syncNoteUI(){
      activeStatus=notes[key]?.status||verdicts[0]
      verdictCtrl.setSelected(activeStatus)
      note.value=notes[key]?.note||''
      wrongInput.value=note.value
      lastSavedNote=note.value
      saveNoteBtn.hidden=true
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
      }else if(!packet&&localReviewServer){
        fetch('/verdicts/'+encodeURIComponent(r.id),{method:'DELETE'}).catch(()=>{})
      }
    }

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
      saveNoteBtn.hidden=note.value===lastSavedNote
      resetBtn.hidden=(!notes[key]||((activeStatus===verdicts[0])&&!note.value.trim()))
    }
    syncNoteUI()

    // Side-by-side Live Student Preview (left) + WYSIWYG Editor (right).
    const splitWrap=document.createElement('div')
    splitWrap.className='editor-split-layout'
    const versionWrap=document.createElement('div')
    versionWrap.className='editor-split-form'
    let isEditing=false
    let previewLang=ui==='en'?'en':'it'

    function renderStudentPreview(host,draftRec){
      host.replaceChildren()
      const head=add(host,'div','','editor-preview-head')
      add(head,'span',t('Anteprima studente (in tempo reale)','Live student preview','Vista previa en vivo'),'editor-preview-kicker')
      const langTabs=add(head,'div','','portal-segmented editor-preview-lang-tabs')
      for(const code of ['it','en']){
        const b=button(langTabs,code.toUpperCase(),()=>{
          previewLang=code
          renderStudentPreview(host,draftRec)
        },'portal-seg-btn')
        b.setAttribute('aria-pressed',String(previewLang===code))
      }

      const paper=add(host,'div','','editor-preview-student')
      const isLes=draftRec.type==='Lezione'
      const targetLang=de?'de':'en'
      const titleText=isLes
        ? (draftRec.prompt||heading)
        : (draftRec.title||heading)
      add(paper,'h2',titleText,'editor-preview-title')

      if(isLes){
        const bodyMd=extractLocaleText(draftRec,previewLang,{isLesson:true})||extractLocaleText(draftRec,'it',{isLesson:true})||''
        const bodyHost=add(paper,'div','','editor-preview-body reading')
        renderRichBlocks(bodyHost,bodyMd,{targetLang,uiLang:previewLang,isLesson:true})
      }else{
        const promptText=String(draftRec.prompt||'')
        const parsedB=Array.isArray(draftRec.blanks)?draftRec.blanks:parseBlanksJson(String(draftRec.blanks||''))
        const isMulti=parsedB.length>=2&&countBlanks(promptText)>=2
        const sentenceEl=add(paper,'p','','sentence editor-preview-sentence')
        if(draftRec.type!=='Produzione')sentenceEl.lang=targetLang
        if(isMulti){
          const parts=promptText.split('___')
          for(let i=0;i<parts.length;i++){
            if(parts[i])sentenceEl.append(document.createTextNode(parts[i]))
            if(i<parts.length-1)add(sentenceEl,'span',blankBadge(i)+' ___','editor-blank-slot-badge')
          }
          const mWrap=add(paper,'div','','editor-preview-multi-blanks')
          parsedB.forEach((b,bi)=>{
            const grp=add(mWrap,'div','','editor-preview-blank-group')
            add(grp,'span',blankBadge(bi),'editor-preview-blank-label')
            const acc=(b.accept||[]).filter(s=>s&&s.trim())
            const opts=(b.options||[]).filter(s=>s&&s.trim())
            for(const a of acc){
              const chip=add(grp,'span','✓ '+a,'editor-preview-option is-correct')
              chip.lang=targetLang
            }
            for(const o of opts){
              const chip=add(grp,'span',o,'editor-preview-option')
              chip.lang=targetLang
            }
          })
        }else{
          sentenceEl.textContent=promptText
        }

        if(!isMulti&&draftRec.alternative){
          const primaryAns=String(draftRec.answer||'').split(' / ').map(s=>s.trim()).filter(Boolean)[0]||''
          const opts=[primaryAns,...String(draftRec.alternative).split(' · ').map(s=>s.trim())].filter(Boolean).sort()
          const optRow=add(paper,'div','','editor-preview-options')
          for(const opt of opts){
            const isCorrect=primaryAns&&opt.toLowerCase()===primaryAns.toLowerCase()
            const chip=add(optRow,'span',(isCorrect?'✓ ':'')+opt,'editor-preview-option'+(isCorrect?' is-correct':''))
            chip.lang=targetLang
          }
        }

        const expText=String(draftRec[previewLang]||draftRec.it||draftRec.en||'').trim()
        if(expText){
          const expBox=add(paper,'div','','editor-preview-explanation')
          add(expBox,'span',previewLang==='it'?'Spiegazione':'Explanation','editor-preview-exp-label')
          renderRichBlocks(expBox,expText,{targetLang,uiLang:previewLang,isLesson:false})
        }
      }
    }

    let editorSession=null
    function toggleEdit(forceClose=false,openHistory=false){
      if(!isEditing&&!forceClose){
        const scrollY=window.scrollY
        isEditing=true
        card.classList.add('is-editing')
        info.open=false
        info.hidden=verdictPill.hidden=true
        if(historyButton)historyButton.hidden=true
        currentStatusSelect=currentStatusReset=null
        titleEl.hidden=true
        titleSlot.hidden=false
        readBody.hidden=true
        splitWrap.replaceChildren()
        const previewPane=add(splitWrap,'aside','','editor-live-preview')
        splitWrap.append(versionWrap)
        versionWrap.replaceChildren()
        versionWrap.append(titleSlot)
        const panelHost=add(versionWrap,'div')
        let latestDraft={...viewRec}
        const isVersionFormDirty=()=>{
          const panel=versionWrap.querySelector('details')
          const checkNodes=[...(panel?panel.querySelectorAll('[data-initial]'):[]),...titleSlot.querySelectorAll('[data-initial]')]
          return checkNodes.some(input=>input.dataset.initial!==input.value)
        }
        setActiveDraftDirty(false,isVersionFormDirty)
        renderStudentPreview(previewPane,latestDraft)
        editorSession=versionPanel({
          parent:panelHost,
          add,
          button,
          record:baseRecord,
          renderRichText,
          ui,
          titleSlot,
          verdictTone,
          showToast,
          openHistory,
          onLiveChange(nextDraft){
            latestDraft=nextDraft
            renderStudentPreview(previewPane,latestDraft)
            setActiveDraftDirty(isVersionFormDirty(),isVersionFormDirty)
          },
          onSaveVersion(entry){
            isEditing=false
            draftDiscardAction=null
            setActiveDraftDirty(false,null)
            card.classList.remove('is-editing')
            const syncPromise=syncVerdict(r,'Modifica',entry.reason,{
              ...entry.values,reason:entry.reason,sequence:entry.sequence,
            })
            draw()
            const baseToast=t('Modifica salvata','Changes saved','Cambios guardados')
            showToast(baseToast,'is-good')
            syncPromise.then(res=>{if(res.cloud==='ok')toastSynced(baseToast,'is-good',res)})
          },
        })
        draftDiscardAction=()=>editorSession.discard()
        const panel=panelHost.querySelector('details')
        if(panel){
          panel.open=true
          const summary=panel.querySelector('summary')
          if(summary)summary.hidden=true
        }
        wrongDrawer.hidden=true
        setEvalLocked(true)
        currentConfirm=currentWrong=null
        card.append(splitWrap)
        saveEditBtn.hidden=false
        setEditButtonState(true)
        if(openHistory)versionWrap.querySelector('.version-history-box')?.scrollIntoView({block:'nearest'})
        else window.scrollTo({top:scrollY,behavior:'instant'})
      }else if(isEditing){
        if(!forceClose&&hasUnsavedDraft()){
          confirmLeaveDraft().then(ok=>{if(ok)toggleEdit(true)})
          return
        }
        if(editorSession&&!editorSession.discard())return
        editorSession=null
        draftDiscardAction=null
        setActiveDraftDirty(false,null)
        isEditing=false
        card.classList.remove('is-editing')
        currentStatusSelect=selectStatus
        currentStatusReset=resetStatus
        info.hidden=verdictPill.hidden=false
        if(historyButton)historyButton.hidden=false
        splitWrap.remove()
        splitWrap.replaceChildren()
        versionWrap.replaceChildren()
        titleSlot.replaceChildren()
        titleSlot.hidden=true
        card.insertBefore(titleSlot,readBody)
        titleEl.hidden=false
        readBody.hidden=false
        setEvalLocked(false)
        currentConfirm=confirmGood
        currentWrong=openWrong
        saveEditBtn.hidden=true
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
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return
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

  if(!packet){
    button(filesGroup,t('Azzera giudizi di test locali','Clear local test verdicts','Borrar juicios locales'),async()=>{
      if(!confirm(t('Azzerare tutti i giudizi di revisione locali (browser + database locale)?','Clear all local review verdicts (browser + local database)?','¿Borrar todos los juicios locales?')))return
      notes={}
      batch={}
      undo.disabled=true
      try{
        localStorage.removeItem(storage)
        localStorage.removeItem(storage+'.undo')
        savedNotes=null
      }catch{}
      if(location.protocol!=='file:'){
        try{await fetch('/verdicts/reset',{method:'POST'})}catch{}
      }
      showToast(t('Giudizi di test locali azzerati','Local test verdicts cleared','Juicios locales borrados'),'is-good')
      filter()
    },'admin-user-danger')
  }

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
  field.onchange=async()=>{
    if(!await confirmLeaveDraft()){
      field.value=value
      return
    }
    field.onblur=null
    localStorage.setItem(key,field.value)
    location.hash=currentTabHash()
    location.reload()
  }
  return field
}
const settings=readReadingSettings()
const dock=readingDock({
  allLocales:locales,selected:()=>ui,language:()=>ui,explainReady:new Set(Object.keys(locales)),add,settings,
  onOpen(){},appearance(){},
  persistSettings(){writeReadingSettings(settings)},
  async choose(code){
    if(!await confirmLeaveDraft())return
    if(document.querySelector('.review-card-title'))
      sessionStorage.setItem('review-return',localStorage.getItem(storage+'.last')||'')
    localStorage.setItem(STORAGE_KEYS.ui,code)
    location.hash=currentTabHash()
    location.reload()
  }
})
dock.renderLangPicker()
dock.applyThemeUI()
if(!packet){
  const end=document.querySelector('.portal-header-end')
  const back=add(end,'a','','portal-btn-secondary portal-back-link')
  back.append(makeSvgIcon(['M19 12H5','m12 5-7 7 7 7'],'admin-role-icon'))
  add(back,'span',t('Torna allo studio','Back to study','Volver al estudio'))
  end.prepend(back)
  back.href=localReviewServer?'http://localhost:4173/':'https://poliglotta.org/'
  const courseWrap=document.createElement('div')
  courseWrap.className='portal-course-picker'
  const courseTooltip=t(
    'Lingua del corso in revisione (la lingua dell’interfaccia si cambia in basso a sinistra)',
    'Course language under review (change the UI language at bottom-left)',
    'Idioma del curso en revisión (el idioma de la interfaz se cambia abajo a la izquierda)',
  )
  courseWrap.title=courseTooltip
  const courseSelect=picker(courseWrap,t('Lingua del corso in revisione','Course language under review','Idioma del curso en revisión'),{en:'🇬🇧 English',de:'🇩🇪 Deutsch · German'},de?'de':'en','polyglotta.review.course')
  courseSelect.title=courseTooltip
  if(canAccess('review'))back.after(courseWrap)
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
}
async function start(){
if(!packet&&localReviewServer){
  try{
    const {reports}=await (await fetch('/reports')).json()
    for(const x of reports)if(x.status==='open')openCounts.set(x.domanda_id,(openCounts.get(x.domanda_id)||0)+1)
  }catch{showToast('Segnalazioni locali non disponibili')}
  try{
    const res=await fetch('/items/new')
    if(res.ok){
      const {items=[]}=await res.json()
      for(const item of items)registerCustomDraft(item)
    }
  }catch{}
}

if(packet){
  document.querySelector('#review').onclick=async()=>{if(!await confirmLeaveDraft())return;review()}
  document.querySelector('#help').onclick=async()=>{if(!await confirmLeaveDraft())return;packetGuide()}
  review()
}else{
  const tabMap={
    '#tab-review':()=>review(),
    '#tab-queue':openReports,
    '#tab-tools':openArchive,
    '#tab-users':openUsers,
  }
  for(const [sel,fn] of Object.entries(tabMap)){
    const el=document.querySelector(sel)
    if(el)el.onclick=async()=>{
      if(!await confirmLeaveDraft())return
      fn()
    }
  }

  const logoEl=document.querySelector('.portal-header .logo')
  if(logoEl){
    logoEl.style.cursor='pointer'
    logoEl.title=t('Torna alla home Admin','Back to Admin Hub','Volver al inicio')
    logoEl.onclick=async()=>{
      if(!await confirmLeaveDraft())return
      openHub()
    }
  }
  const dispatchHash=()=>{
    const h=location.hash||''
    if(h==='#'+'users'&&canAccess('users'))openUsers()
    else if(h==='#hub')openHub()
    else if(h==='#admin'||h==='#guide')openGuide()
    else if(h==='#archive')openArchive()
    else if(h==='#scorecard')openScorecard()
    else if(h==='#contributions')openContributions()
    else if(h==='#proposals')openProposals()
    else if(h==='#reports'||h==='#queue')openReports()
    else if(h.startsWith('#review/'))review(null,{level:decodeURIComponent(h.slice(8))})
    else if(h==='#review')reviewLevels()
    else openHub()
  }
  window.addEventListener('popstate',async()=>{
    if(!await confirmLeaveDraft())return
    navFromPopstate=true
    try{await dispatchHash()}finally{navFromPopstate=false}
  })
  dispatchHash()
  adminBooted=true
}

}
start()
