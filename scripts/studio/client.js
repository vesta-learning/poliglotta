import {groupBy} from '../ui/compat.js'
import {el, trapFocus} from '../ui/dom.js'
import '../ui/ux-polish.js'
import {levelRoute, changesView, restoreLevelRoute, slugifySegment, buildLevelUrl, publicStudyUrl, parseLevelSubpath} from '../ui/level-nav.mjs'
import {chapterStages} from './stages.js'
import {finalQueue,finalSize,buildLevelAssessmentPool,pickLevelAssessment,evaluateLevelReadiness} from './assessment.js'
import {renderInteractiveQuestion,renderDidacticFeedback,renderProvenancePill,renderStatusPill} from './question-ui.js'
import {readingDock} from '../ui/reading-dock.js'
import {renderRichBlocks, createAudioButton, setPronunciations} from './rich-content.js'
import {renderSourcesBlock} from './rich-content.js'
import {COURSE_CATALOG, COURSE_LABEL_I18N, COURSE_SOON_I18N, courseBaseLabel} from '../ui/courses.mjs'
import {STORAGE_KEYS, getApiOrigin, readSessionToken, readWindowFallback, writeWindowFallback, readReadingSettings, readUiLang, writeUiLang} from '../ui/storage.js'
import {LICENSE_LABELS, PROJECT_LABELS, RESOURCES_LABELS, RULES_LABELS} from '../ui/footer-copy.mjs'
import {MISSING_LABEL_I18N, SKIP_LINK_I18N} from '../ui/locales-meta.js'
import {UI_STRINGS, CONTRIBUTE_CTA, SNACKBAR_MESSAGES} from './ui-strings.js'
import {renderLevelHub, renderAssessmentsView, renderVocabularyView, renderListeningView, readFlagMap, saveFlagMap} from './level-hub.js'
import {journal, downloadJSON} from './contributions.js'
import {calendar,completeSession} from './rotation.js'
import {studyReport,observe,evidence} from './scorecard.js'
import {chapterQueue, chapterSize, practice, chunks, backup, mergeProgress, previewProgressImport, reviewQueue, analyzeChapterMistakes, migrateCurriculumState} from './session.js'
import {correggi} from '@poliglotta/core'

const $ = selector => document.querySelector(selector)
const main = $('main')
const data = window.__PG_STUDIO_DATA__ || JSON.parse($('#data')?.textContent || 'null')
if(!data || typeof data!=='object' || !Array.isArray(data.path)) throw Error('Studio course data is missing or invalid')
const isHttp = location.protocol==='http:'||location.protocol==='https:'
const levelMatch = isHttp
  ? (location.pathname.match(/^(\/[a-z]{2}\/(?:a1|a2|b1|b2|c1|c2))(?=\/|$)/i)
    || location.pathname.match(/^(.*?\/[a-z]{2}\/(?:a1|a2|b1|b2|c1|c2))(?=\/|$)/i))
  : null
const levelBasePath = levelMatch ? levelMatch[1] : ''
const levelRootHref = isHttp && levelBasePath ? (location.origin+levelBasePath+'/') : location.href
const siteRoot = isHttp && levelBasePath ? levelBasePath.replace(/\/[a-z]{2}\/(?:a1|a2|b1|b2|c1|c2)$/i,'') : ''
const resolveFromLevel = rel => {
  try { return new URL(rel, levelRootHref).href } catch { return rel }
}
const resolvedClips = Object.fromEntries(
  Object.entries(data.clips||{}).map(([k,v]) => [k, resolveFromLevel(v)])
)
setPronunciations(resolvedClips)
const courseCode = data.course || 'en'
const targetLang = courseCode
const level=data.level
const code=level.toLowerCase()
const fileSection=!isHttp && location.pathname.match(/\/(grammar|vocabulary|listening|assessments)\/index\.html$/)?.[1]
const sitePrefix = isHttp ? (siteRoot||'')+'/' : fileSection?'../../../':'../../'
const coursePrefix = isHttp ? (siteRoot||'')+'/'+courseCode+'/' : fileSection?'../../':'../'
let remoteExerciseIndex = null
let remoteExerciseIndexPromise = null
function loadGlobalExerciseIndex(){
  if(remoteExerciseIndex)return Promise.resolve(remoteExerciseIndex)
  if(remoteExerciseIndexPromise)return remoteExerciseIndexPromise
  if(!isHttp||typeof fetch!=='function')return Promise.resolve([])
  remoteExerciseIndexPromise=fetch(sitePrefix+'downloads/exercise-index.json')
    .then(res=>{if(!res.ok)throw Error('Index unavailable');return res.json()})
    .then(rows=>{remoteExerciseIndex=Array.isArray(rows)?rows:[];return remoteExerciseIndex})
    .catch(()=>{remoteExerciseIndexPromise=null;return null})
  return remoteExerciseIndexPromise
}
const homeLink=$('header a.logo')
if(isHttp&&homeLink)homeLink.href=sitePrefix+'index.html'
const courseCrumb=$('header a.languages')
if(isHttp&&courseCrumb)courseCrumb.href=coursePrefix+'index.html'
const favLink=$('link[rel="icon"]')
if(isHttp&&favLink)favLink.href=sitePrefix+'favicon.svg'
const courseMeta = data.courseMeta || {
  code: 'en', native: 'English', it: 'Inglese', en: 'English',
  introIt: 'Grammatica inglese', introEn: 'English grammar',
  readyLevels: ['a1','a2','b1','b2','c1','c2'],
  downloadsHref: '../../downloads/index.html?level='+code,
}
const chapters = groupBy(data.path, item => item.chapter)
const chapterNames = data.chapterNames || ['Introductions','Objects','Habits','Conversation','People and things','Home and shopping','A day in your life','Actions']
const names = Object.fromEntries([...chapters.keys()].map((name,i) => [name,chapterNames[i]]))
const chapterBySlug = Object.fromEntries(data.path.map(item => [item.slug, item.chapter]))
const chapterSlug = ch => slugifySegment(names[ch] || ch)
const chapterBySeg = Object.fromEntries([...chapters.keys()].map(ch => [chapterSlug(ch), ch]))
const routeCtx = { chapterBySlug, chapterBySeg, chapterSlug, scenarios: data.scenarios || {} }
const routeUrl = st => (isHttp && levelBasePath) ? buildLevelUrl(levelBasePath, st, routeCtx) : undefined
const stages=chapterStages(chapters,data.en,data.chapterMeta)
const displayOrder=stages.flatMap(([,entries])=>entries.map(e=>e.chapter))
const studyPath=displayOrder.flatMap(chapter=>chapters.get(chapter))
const key = courseCode==='en' ? ('polyglotta.studio.'+code+'.v1') : ('polyglotta.studio.'+courseCode+'.'+code+'.v1')
const explainKey=STORAGE_KEYS.explainEn
const readRawUi=readUiLang
function readUiPref(){
  const u=readRawUi()
  return u==='it'?'it':'en'
}
function readExplainPref(){
  let e=''
  try{e=localStorage.getItem(explainKey)||''}catch{}
  if(!e)e=readWindowFallback().explainEn||''
  return e==='it'||e==='en'?e:''
}
function writeExplainPref(lang){
  if(lang!=='it'&&lang!=='en')return
  try{localStorage.setItem(explainKey,lang)}catch{}
  writeWindowFallback({explainEn:lang})
}
const allLocales = data.allLocales && Object.keys(data.allLocales).length
  ? data.allLocales
  : { it: 'Italiano', en: 'English' }
const explainAssets = data.explainAssets && typeof data.explainAssets === 'object' ? data.explainAssets : {}
const explainReady = new Set(['it', 'en', ...Object.keys(explainAssets)])
const loadedExplains = {}
const loadingExplains = new Set()
const browserLang = (navigator.language || 'en').split('-')[0].toLowerCase()
const initialRawUi = readRawUi()
let selectedUi = initialRawUi && Object.hasOwn(allLocales, initialRawUi)
  ? initialRawUi
  : Object.hasOwn(allLocales, browserLang)
    ? browserLang
    : 'en'
const resolvedExplain = selectedUi === 'it' ? 'it' : 'en'
let state = {lang:resolvedExplain, page:'hub', scores:{}, attempts:{}, tests:{}}
function ensureExplainLocale(locale){
  if(!locale || locale==='it' || locale==='en')return
  const file=explainAssets[locale]
  if(!file || loadedExplains[locale] || loadingExplains.has(locale))return
  if(!isHttp || typeof fetch!=='function')return
  loadingExplains.add(locale)
  fetch(sitePrefix+'assets/'+file)
    .then(res=>{if(!res.ok)throw Error('Explain asset unavailable');return res.json()})
    .then(map=>{
      if(map && typeof map==='object'){
        loadedExplains[locale]=map
        if(selectedUi===locale)render()
      }
    })
    .catch(()=>{})
    .finally(()=>{loadingExplains.delete(locale)})
}
let raw,blocked=false
try {
  raw=localStorage.getItem(key)
  const saved = JSON.parse(raw)
  if (saved && saved.version === JSON.stringify(data.path)) {
    state = saved
  }
  else if(raw!==null){
    const upgraded = migrateCurriculumState(saved, data.path)
    if (upgraded) {
      state = upgraded.state
      try {
        const nextRaw = JSON.stringify(state)
        localStorage.setItem(key, nextRaw)
        raw = nextRaw
      } catch {
        blocked = true
      }
    } else {
      blocked = true
    }
  }
} catch {blocked=true}
// Always keep displayed language in sync with the active UI/explanation selection.
state.lang = resolvedExplain
writeExplainPref(state.lang)
ensureExplainLocale(selectedUi)
state.pending ??= []
state.applications ??= {}
const resetSession=state.run && (state.run.revision ? state.run.revision!==data.quizRevision : level!=='A1')
if(resetSession){
  delete state.run
  state.page='map'
}
const t = key => {
  if(key==='intro')return state.lang==='it'?courseMeta.introIt:courseMeta.introEn
  if(key==='level')return (courseMeta[state.lang]||courseMeta.native).toUpperCase()+'   /   '+(state.lang==='it'?'LIVELLO ':'LEVEL ')+level
  if(key==='result')return (state.lang==='it'?'RISULTATO   /   ':'RESULT   /   ')+(courseMeta[state.lang]||courseMeta.native).toUpperCase()+' '+level
  return data.ui[state.lang][key].replace('{level}',level).replace('{chapters}',chapters.size)
}
const title = chapter => state.lang==='it'?chapter:(names[chapter]||chapter)
const lesson = slug => {
  const base=data[state.lang][slug]
  if(!base)return base
  if(selectedUi && selectedUi!=='it' && selectedUi!=='en'){
    const tr=loadedExplains[selectedUi]?.[slug]
    if(tr && tr.corpo){
      return {
        ...base,
        title: tr.title || base.title,
        corpo: tr.corpo,
        status: tr.status || 'draft',
        dir: tr.dir || (selectedUi==='ar'?'rtl':'ltr'),
        _translated: selectedUi,
      }
    }
  }
  return base
}
window.addEventListener('poliglotta:storage-error',()=>{$('#warning').textContent=t('storage')})
function save() {
  state.version = JSON.stringify(data.path)
  try {
    if(blocked||localStorage.getItem(key)!==raw){$('#warning').textContent=t('collision');return}
    const next=JSON.stringify(state)
    if(next===raw)return
    localStorage.setItem(key,next)
    raw=next
    const lastKey=courseCode==='en'?'polyglotta.last.v1':'polyglotta.last.'+courseCode+'.v1'
    const last=JSON.stringify({level:code})
    if(localStorage.getItem(lastKey)!==last)localStorage.setItem(lastKey,last)
    window.dispatchEvent(new Event('poliglotta:progress'))
  }
  catch { $('#warning').textContent = t('storage') }
}
function add(parent,tag,text='',cls='') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = cls
  parent.append(node)
  return node
}
const line = (tag,text,cls) => add(main,tag,text,cls)
const actions = () => line('div','','actions')
function button(parent,label,click,cls='') {
  const b = add(parent,'button',label,cls)
  b.type = 'button'
  b.onclick = click
  return b
}
function progress(done,total) {
  const bar = line('progress')
  bar.max = total
  bar.value = done
  bar.setAttribute('aria-label',t('progress'))
}
const ideas=journal(key+'.ideas',()=>$('#warning').textContent=t('collision'))
function exportIdeas(){
  downloadJSON('ideas-'+code,{format:'polyglotta-ideas-1',items:ideas.read()})
}
let voteGeneration=0
let cloudVotesCache={}
let votesHydratedToken=''
function readVotes(){
  if(!readSessionToken())return {}
  return cloudVotesCache
}
function saveVotes(votes){
  cloudVotesCache=votes&&typeof votes==='object'&&!Array.isArray(votes)?votes:{}

}
function syncMyVotesFromCloud(force=false){
  const token=readSessionToken()
  if(token!==votesHydratedToken){
    voteGeneration++
    cloudVotesCache={}
  }
  if(!token){
    votesHydratedToken=''
    cloudVotesCache={}
    window.dispatchEvent(new Event('poliglotta:votes'))
    return
  }
  if(!force&&votesHydratedToken===token)return
  if(typeof fetch!=='function')return
  votesHydratedToken=token
  const generation=++voteGeneration
  fetch(getApiOrigin()+'/api/votes/me',{
    method:'GET',
    headers:{Authorization:'Bearer '+token,Accept:'application/json'},
  }).then(res=>{
    if(!res.ok)throw Error()
    return res.json()
  }).then(payload=>{
    if(readSessionToken()!==token||generation!==voteGeneration)return
    if(payload&&payload.votes&&typeof payload.votes==='object'){
      saveVotes(payload.votes)
      window.dispatchEvent(new Event('poliglotta:votes'))
    }
  }).catch(()=>{
    if(votesHydratedToken===token)votesHydratedToken=''
  })
}
syncMyVotesFromCloud()
window.addEventListener('poliglotta:session',()=>syncMyVotesFromCloud(true))
function sendVote(recordId,vote,rating){
  const token=readSessionToken()
  if(!token||typeof fetch!=='function')return Promise.resolve(false)
  if(vote==='clear'||rating===0){
    return fetch(getApiOrigin()+'/api/votes?record_id='+encodeURIComponent(recordId),{
      method:'DELETE',
      headers:{Authorization:'Bearer '+token,Accept:'application/json'},
    }).then(r=>r.ok).catch(()=>false)
  }
  const payload={record_id:recordId,vote}
  if(typeof rating==='number')payload.rating=rating
  return fetch(getApiOrigin()+'/api/votes',{
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},
    body:JSON.stringify(payload)
  }).then(r=>{
    if(r.status===401)window.poliglottaOpenAccount?.('login')
    return r.ok
  }).catch(()=>false)
}
function ratingFaceSvg(score){
  const eyeLeft=['circle',{cx:'9',cy:'10',r:'1',fill:'currentColor',stroke:'none'}]
  const eyeRight=['circle',{cx:'15',cy:'10',r:'1',fill:'currentColor',stroke:'none'}]
  const face=['circle',{cx:'12',cy:'12',r:'9'}]
  const mouths={
    1:['path',{d:'M8 16.5c1-2 2.5-3 4-3s3 1 4 3'}],
    2:['path',{d:'M8.5 16c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8'}],
    3:['line',{x1:'8.5',y1:'15',x2:'15.5',y2:'15'}],
    4:['path',{d:'M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2'}],
    5:['path',{d:'M7.8 14c1 2.2 2.5 3.3 4.2 3.3s3.2-1.1 4.2-3.3Z'}],
  }
  return svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'vote-icon'},[
    face,eyeLeft,eyeRight,mouths[score]||mouths[3]
  ])
}
function voteChoices(it){
  return [
    {score:1,vote:'bad',cls:'vote-1',label:it?'Molto confuso':'Very confusing'},
    {score:2,vote:'bad',cls:'vote-2',label:it?'Confuso':'Confusing'},
    {score:3,vote:'neutral',cls:'vote-3',label:it?'Neutro':'Neutral'},
    {score:4,vote:'good',cls:'vote-4',label:it?'Utile':'Useful'},
    {score:5,vote:'good',cls:'vote-5',label:it?'Molto utile':'Very useful'},
  ]
}
function normalizeVoteScore(entry){
  if(entry&&typeof entry==='object'&&typeof entry.rating==='number')return entry.rating
  if(entry==='good')return 4
  if(entry==='bad')return 2
  if(entry==='neutral')return 3
  return 0
}
function voteBar(recordId,container,opts={}){
  if(!recordId||!container)return null
  const it=state.lang==='it'
  const section=opts.bare?container:add(container,'section','','feedback-section')
  if(!opts.bare){
    add(section,'h3',it?'Lascia un feedback':'Leave feedback','feedback-heading')
  }
  const row=add(section,'div','','feedback-bar-row')
  const wrap=add(row,'div','','vote-bar')
  wrap.setAttribute('role','group')
  wrap.setAttribute('aria-label',it?'Valuta questa lezione':'Rate this lesson')
  wrap.dataset.voteBar=recordId
  const choices=voteChoices(it)
  const btns=choices.map(ch=>{
    const elBtn=button(wrap,'',()=>pick(ch),'vote-btn '+ch.cls)
    elBtn.append(ratingFaceSvg(ch.score))
    add(elBtn,'span',ch.label)
    return {ch,el:elBtn}
  })
  let authNote=null
  let syncActive=()=>{
    const activeScore=normalizeVoteScore(readVotes()[recordId])
    for(const {ch,el} of btns){
      const active=ch.score===activeScore
      el.classList.toggle('is-active',active)
      el.setAttribute('aria-pressed',String(active))
    }
  }
  function showAuthHint(){
    if(!authNote)return
    authNote.textContent=it?'Accedi o registrati per votare o inviare un feedback.':'Sign in or register to rate or send feedback.'
    authNote.hidden=false
  }
  async function pick(ch){
    if(!readSessionToken()){
      showAuthHint()
      window.poliglottaOpenAccount?.('login')
      return
    }
    if(authNote)authNote.hidden=true
    const token=readSessionToken()
    const clear=normalizeVoteScore(readVotes()[recordId])===ch.score
    for(const {el} of btns)el.disabled=true
    const saved=await sendVote(recordId,clear?'clear':ch.vote,clear?0:ch.score)
    for(const {el} of btns)el.disabled=false
    if(token!==readSessionToken())return
    if(!saved){
      authNote.textContent=it?'Voto non salvato. Riprova tra poco.':'Rating not saved. Try again shortly.'
      authNote.hidden=false
      return
    }
    const votes={...readVotes()}
    if(clear)delete votes[recordId]
    else votes[recordId]={vote:ch.vote,rating:ch.score}
    saveVotes(votes)
    voteGeneration++
    window.dispatchEvent(new Event('poliglotta:votes'))
    if(!clear&&typeof opts.onRate==='function')opts.onRate(ch)
  }
  let onVotesChange=()=>{
    syncActive()
    if(authNote&&readSessionToken())authNote.hidden=true
  }
  window.addEventListener('poliglotta:votes',onVotesChange)
  window.addEventListener('poliglotta:viewchange',()=>window.removeEventListener('poliglotta:votes',onVotesChange),{once:true})
  syncActive()
  if(opts.withToggle===false){
    authNote=add(section,'small','','feedback-auth-note')
    authNote.hidden=true
    return {section,row,wrap,showAuthHint}
  }
  authNote=add(section,'small','','feedback-auth-note')
  authNote.hidden=true
  return {section,row,wrap,showAuthHint}
}
function feedbackSection(recordId,container){
  if(!recordId||!container)return null
  const it=state.lang==='it'
  const revision=data.revisions?.[recordId]||data.revision||'v1'
  const section=add(container,'section','','feedback-section')
  add(section,'h3',it?'Lascia un feedback':'Leave feedback','feedback-heading')
  let panelOpen=false
  const toggleBtn=document.createElement('button')
  toggleBtn.type='button'
  toggleBtn.className='feedback-toggle-btn'
  toggleBtn.setAttribute('aria-expanded','false')
  toggleBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['path',{d:'M12 20h9'}],
    ['path',{d:'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'}],
  ]))
  add(toggleBtn,'span',it?'Suggerisci correzione':'Suggest edit')
  const {row}=voteBar(recordId,section,{
    bare:true,
    withToggle:false,
    onRate:()=>{
      setOpen(true,true)
    }
  })
  row.append(toggleBtn)
  const panel=buildContributionPanel(recordId,revision,section)
  panel.hidden=true
  function setOpen(next,scroll=false){
    panelOpen=Boolean(next)
    panel.hidden=!panelOpen
    toggleBtn.setAttribute('aria-expanded',String(panelOpen))
    toggleBtn.classList.toggle('is-open',panelOpen)
    if(panelOpen&&scroll){
      requestAnimationFrame(()=>panel.scrollIntoView?.({behavior:'smooth',block:'nearest'}))
    }
  }
  toggleBtn.onclick=()=>setOpen(!panelOpen,!panelOpen)
  return section
}
function buildContributionPanel(id,revision,parent){
  const it=state.lang==='it'
  const panel=add(parent,'div','','contribution-panel')
  const meta=add(panel,'div','','contribution-meta')
  add(meta,'code',id,'contribution-id')
  const note=add(meta,'span','','contribution-note')
  note.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['rect',{x:'4',y:'11',width:'16',height:'10',rx:'2'}],
    ['path',{d:'M8 11V7a4 4 0 0 1 8 0v4'}],
  ]))
  add(note,'span',it?'Bozza salvata sul dispositivo. Invia per condividerla con la redazione. Evita dati personali.':'Draft saved on this device. Send to share with editors. Avoid personal details.')
  const matches=x=>x.id===id&&x.revision===revision
  const old=ideas.read().find(matches)
  const input=add(panel,'textarea')
  input.rows=3
  input.placeholder=t('correction')
  input.setAttribute('aria-label',input.placeholder)
  input.maxLength=2000
  input.value=old?.text||''
  const bar=add(panel,'div','','actions contribution-actions')
  const history=[]
  const status=add(panel,'small','','contribution-status')
  status.role='status'
  function edit(next){
    const others=ideas.read().filter(x=>!matches(x))
    if(next)others.push(next)
    status.textContent=ideas.write(others)?t('stored'):t('collision')
    undo.disabled=!history.length
    refresh()
  }
  input.oninput=()=>{
    history.push(ideas.read().find(matches))
    if(history.length>50)history.shift()
    const text=input.value
    edit(text.trim()?{uid:crypto.randomUUID(),id,revision,text,vote:old?.vote||0}:null)
  }
  const undo=button(meta,'↶',()=>{
    const prev=history.pop()
    input.value=prev?.text||''
    edit(prev)
  })
  undo.title=t('undoIdea')
  undo.setAttribute('aria-label',undo.title)
  undo.disabled=true
  const exp=button(bar,'',exportIdeas,'contribution-export')
  exp.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}],
  ]))
  add(exp,'span',it?'Esporta contributi':'Export contributions')
  let sent='', busy=false
  const send=button(bar,'',async()=>{
    const token=readSessionToken()
    if(!token)return window.poliglottaOpenAccount('login')
    const text=input.value.trim()
    if(!text||busy||sent===text)return
    busy=true
    refresh()
    try{
      const response=await fetch(getApiOrigin()+'/api/reports',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({domandaId:id,messaggio:'['+courseCode.toUpperCase()+' · '+state.lang+' · '+revision+'] '+text})
      })
      if(response.status===401)window.poliglottaOpenAccount('login')
      if(!response.ok||!(await response.json()).success)throw Error()
      sent=text
      status.textContent=it?'Inviata alla redazione':'Sent to editors'
    }catch{
      status.textContent=it?'Invio fallito. Riprova.':'Could not send. Try again.'
    }finally{busy=false;refresh()}
  },'primary contribution-send')
  send.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['path',{d:'M22 2 11 13'}],
    ['path',{d:'M22 2 15 22 11 13 2 9 22 2z'}],
  ]))
  const sendLabel=add(send,'span','')
  function refresh(){
    const auth=!!readSessionToken()
    sendLabel.textContent=auth?(it?'Invia':'Send'):(it?'Invia · Accedi':'Send · Sign in')
    send.disabled=busy||(auth&&(!input.value.trim()||input.value.trim()===sent))
  }
  send.dataset.sendIdea=''
  send.refresh=refresh
  refresh()
  return panel
}
function shareButton(shareTitle,shareText){
  const url=publicStudyUrl(courseCode,level,state,routeCtx)
  const it=state.lang==='it'
  const wrap=document.createElement('details')
  wrap.className='share-menu'
  const summary=document.createElement('summary')
  summary.className='share-btn'
  summary.setAttribute('aria-label',it?'Apri menu di condivisione':'Open share menu')
  summary.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['circle',{cx:'18',cy:'5',r:'3'}],
    ['circle',{cx:'6',cy:'12',r:'3'}],
    ['circle',{cx:'18',cy:'19',r:'3'}],
    ['line',{x1:'8.59',y1:'13.51',x2:'15.42',y2:'17.49'}],
    ['line',{x1:'15.41',y1:'6.51',x2:'8.59',y2:'10.49'}],
  ]))
  add(summary,'span',it?'Condividi':'Share')
  const pop=document.createElement('div')
  pop.className='share-popover'
  pop.setAttribute('role','menu')
  wrap.append(summary,pop)

  const copyBtn=document.createElement('button')
  copyBtn.type='button'
  copyBtn.className='share-item'
  copyBtn.setAttribute('role','menuitem')
  copyBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['rect',{x:'9',y:'9',width:'13',height:'13',rx:'2'}],
    ['path',{d:'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'}],
  ]))
  const copyIdle=it?'Copia link':'Copy link'
  const copiedLabel=it?'Link copiato!':'Copied!'
  const copyLabel=add(copyBtn,'span',copyIdle)
  let resetTimer=0
  function flashCopied(){
    copyLabel.textContent=copiedLabel
    copyBtn.classList.add('is-copied')
    if(resetTimer)clearTimeout(resetTimer)
    resetTimer=setTimeout(()=>{
      copyLabel.textContent=copyIdle
      copyBtn.classList.remove('is-copied')
    },2000)
  }
  copyBtn.onclick=async()=>{
    try{
      if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){
        await navigator.clipboard.writeText(url)
        flashCopied()
        return
      }
    }catch{}
    try{
      const temp=document.createElement('input')
      temp.value=url
      temp.setAttribute('readonly','')
      temp.style.position='fixed'
      temp.style.opacity='0'
      document.body.append(temp)
      temp.select()
      document.execCommand('copy')
      temp.remove()
      flashCopied()
    }catch{}
  }
  pop.append(copyBtn)

  function makeLink(label,children,target='_blank'){
    const a=document.createElement('a')
    a.className='share-item'
    a.setAttribute('role','menuitem')
    if(target){
      a.target=target
      a.rel='noopener noreferrer'
    }
    a.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},children))
    add(a,'span',label)
    a.addEventListener('click',()=>{wrap.open=false})
    pop.append(a)
    return a
  }
  const tgLink=makeLink('Telegram',[['path',{d:'M22 2 11 13'}],['path',{d:'M22 2 15 22 11 13 2 9 22 2z'}]])
  const waLink=makeLink('WhatsApp',[['path',{d:'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z'}]])
  const xLink=makeLink('X',[['path',{d:'M4 4l16 16M20 4 4 20'}]])
  const mailLink=makeLink('Email',[['rect',{x:'2',y:'4',width:'20',height:'16',rx:'2'}],['path',{d:'m22 7-10 6L2 7'}]],'')

  if(typeof navigator.share==='function'){
    const nativeBtn=document.createElement('button')
    nativeBtn.type='button'
    nativeBtn.className='share-item'
    nativeBtn.setAttribute('role','menuitem')
    nativeBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
      ['path',{d:'M12 3v12'}],
      ['path',{d:'m7 8 5-5 5 5'}],
      ['path',{d:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4'}],
    ]))
    add(nativeBtn,'span',it?'Condividi con dispositivo…':'Share via device…')
    nativeBtn.onclick=async()=>{
      wrap.open=false
      try{
        await navigator.share({title:shareTitle,text:shareText,url})
      }catch(err){
        if(err&&err.name==='AbortError')return
      }
    }
    pop.append(nativeBtn)
  }

  function refreshUrls(){
    const encUrl=encodeURIComponent(url)
    const encText=encodeURIComponent(shareText||shareTitle)
    const encCombo=encodeURIComponent((shareText||shareTitle)+' '+url)
    tgLink.href='https://t.me/share/url?url='+encUrl+'&text='+encText
    waLink.href='https://wa.me/?text='+encCombo
    xLink.href='https://twitter.com/intent/tweet?url='+encUrl+'&text='+encText
    mailLink.href='mailto:?subject='+encodeURIComponent(shareTitle)+'&body='+encCombo
  }
  refreshUrls()
  wrap.addEventListener('toggle',()=>{if(wrap.open)refreshUrls()})
  wrap.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&wrap.open){
      wrap.open=false
      summary.focus()
    }
  })
  const onDocClick=e=>{
    if(wrap.open&&!wrap.contains(e.target))wrap.open=false
  }
  document.addEventListener('click',onDocClick)
  window.addEventListener('poliglotta:viewchange',()=>document.removeEventListener('click',onDocClick),{once:true})
  return wrap
}
window.addEventListener('poliglotta:session',()=>document.querySelectorAll('[data-send-idea]').forEach(b=>b.refresh()))
function suggest(id){
  const revision=data.revisions?.[id]||data.revision||'v1'
  const it=state.lang==='it'
  const panel=line('details','','contribution')
  add(panel,'summary',it?'Suggerisci correzione':'Suggest edit')
  panel.ontoggle=()=>{
    if(panel.open){
      requestAnimationFrame(()=>panel.scrollIntoView({behavior:'smooth',block:'center'}))
    }
  }
  buildContributionPanel(id,revision,panel)
}
const controls=$('.header-controls')||$('header')
function svgIcon(tag,attrs,children){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  for(const [ctag,cattrs] of children){
    const c=document.createElementNS('http://www.w3.org/2000/svg',ctag)
    for(const [k,v] of Object.entries(cattrs))c.setAttribute(k,v)
    el.append(c)
  }
  return el
}
const downloads=add(document.body,'footer','','site-footer')
const footerLinks=add(downloads,'div','','footer-links')
const footerSep=()=>{const s=add(footerLinks,'span','','footer-sep');s.setAttribute('aria-hidden','true');return s}
const projLink=add(footerLinks,'a','','footer-link')
projLink.href=sitePrefix+'project/index.html'
projLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'},[['circle',{cx:'12',cy:'12',r:'9'}],['polygon',{points:'16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76'}]]))
const projLinkText=add(projLink,'span',PROJECT_LABELS.it)
const resLink=add(footerLinks,'a','','footer-link')
resLink.href=sitePrefix+'resources/index.html'
resLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'},[['ellipse',{cx:'12',cy:'5',rx:'8',ry:'3'}],['path',{d:'M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3'}]]))
const resLinkText=add(resLink,'span',RESOURCES_LABELS.it)
footerSep()
const rulesLink=add(footerLinks,'a','','footer-link')
rulesLink.href=sitePrefix+'rules/index.html'
rulesLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'},[['path',{d:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'}],['polyline',{points:'14 2 14 8 20 8'}],['line',{x1:'8',y1:'13',x2:'16',y2:'13'}],['line',{x1:'8',y1:'17',x2:'13',y2:'17'}]]))
const rulesLinkText=add(rulesLink,'span',RULES_LABELS.it)
const licenseLink=add(footerLinks,'a','','footer-link')
licenseLink.href=sitePrefix+'licenses/index.html'
licenseLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'},[['path',{d:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'}],['path',{d:'m9 12 2 2 4-4'}]]))
const licenseLinkText=add(licenseLink,'span',LICENSE_LABELS.it)
footerSep()
const ghLink=add(footerLinks,'a','','footer-link')
ghLink.href='https://github.com/vesta-learning/poliglotta'
ghLink.target='_blank';ghLink.rel='noopener noreferrer'
ghLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'currentColor'},[['path',{d:'M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z'}]]))
add(ghLink,'span','GitHub')
const authorLink=add(footerLinks,'a','','footer-link')
authorLink.href='https://pierspad.com'
authorLink.target='_blank';authorLink.rel='noopener noreferrer'
const authorImg=add(authorLink,'img','','footer-avatar')
authorImg.src=sitePrefix+'pierspad.webp'
authorImg.alt=''
authorImg.width=16;authorImg.height=16;authorImg.loading='lazy'
add(authorLink,'span','pierspad')
const snapshotName='poliglotta-'+(courseCode==='en'?'':courseCode+'-')+code+'.json'
const exportBackup=()=>exportFile(snapshotName,backup(state,code,courseCode,readFlagMap(vocabKey),readFlagMap(listeningKey)),'application/json')

let searchOrigin='hub'
let focusVocabCardId=new URLSearchParams(location.search).get('card')||null
let routing=false
function go(page,slug=state.slug) {
  if(page==='contribute')return location.assign(sitePrefix+'contribute/index.html')
  if(page==='search'&&(state.page==='hub'||state.page==='map'||state.page==='vocabulary'))searchOrigin=state.page
  const previous=history.state
  const changed=changesView(state,page,slug)
  if(routing&&changed){
    const chapter=page==='quiz' && state.run?.mode==='chapter' ? state.run.scope : page==='scenario' ? state.scenario?.chapter : null
    const first=chapters.get(chapter)?.[0]
    const anchor=state.page==='map' && (first ? document.getElementById('chapter-'+first.slug) :
      document.activeElement?.closest('.chapter-card')?.querySelector('[id^="chapter-"]'))
    const offset=anchor ? {anchor:anchor.id,top:anchor.getBoundingClientRect().top} : {}
    history.replaceState({...previous,anchor:null,...offset,y:window.scrollY},'')
  }
  state.page=page
  state.slug=slug
  if(routing&&changed){
    const nextUrl=routeUrl(state)
    if(nextUrl)history.pushState({...levelRoute(state),from:previous?.page},'',nextUrl)
    else history.pushState({...levelRoute(state),from:previous?.page},'')
  }
  render()
}
function backTo(page,slug){
  if(history.state?.from===page)history.back()
  else go(page,slug)
}
window.addEventListener('popstate',({state:entry})=>{
  if(!entry?.page)return
  restoreLevelRoute(state,entry)
  render()
  const anchor=entry.anchor && document.getElementById(entry.anchor)
  const top=anchor ? window.scrollY+anchor.getBoundingClientRect().top-entry.top : entry.y||0
  window.scrollTo({top,behavior:'instant'})
})
function testSize(items){
  return courseCode==='en'?chapterSize(items.length):items.reduce((n,r)=>n+Math.min(2,data.exam[r.slug]?.length||0),0)
}
function shuffle(items) {
  const copy = items.slice()
  for (let i=copy.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1))
    ;[copy[i],copy[j]] = [copy[j],copy[i]]
  }
  return copy
}
function nextReadyLevel(){
  const list=Array.isArray(courseMeta.readyLevels)?courseMeta.readyLevels:[]
  const order=['a1','a2','b1','b2','c1','c2']
  const idx=order.indexOf(code)
  if(idx<0)return ''
  for(let i=idx+1;i<order.length;i++){
    if(list.includes(order[i]))return order[i]
  }
  return ''
}
function levelFinalQuestionCount(){
  return data.path.length&&data.exam[data.path[0].slug]?.length>=4
    ? finalSize(data.path.length)
    : data.path.reduce((s,r)=>s+(data.en[r.slug]?.questions?.length||0),0)
}
function normalizeSearchText(str){
  return String(str??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
}
function appendHighlighted(parent,text,tokens){
  const raw=String(text??'')
  if(!tokens.length||!raw){parent.append(document.createTextNode(raw));return}
  const escaped=tokens.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).filter(Boolean)
  if(!escaped.length){parent.append(document.createTextNode(raw));return}
  const re=new RegExp('('+escaped.join('|')+')','ig')
  let last=0,m
  while((m=re.exec(raw))!==null){
    if(m.index>last)parent.append(document.createTextNode(raw.slice(last,m.index)))
    const mark=document.createElement('mark')
    mark.textContent=m[0]
    parent.append(mark)
    last=re.lastIndex
    if(m[0].length===0)break
  }
  if(last<raw.length)parent.append(document.createTextNode(raw.slice(last)))
}
let cachedSearchIndex=null
let pendingVocabulary
function loadVocabularyIndex(){
  if(!data.vocabularyAsset||data.allVocabulary)return null
  if(pendingVocabulary)return pendingVocabulary
  pendingVocabulary=new Promise(resolve=>{
    const script=document.createElement('script')
    script.src=sitePrefix+'assets/'+data.vocabularyAsset
    const finish=()=>{
      script.remove()
      pendingVocabulary=null
      const rows=window.__PG_VOCABULARY__
      if(Array.isArray(rows)){
        data.allVocabulary=rows
        delete window.__PG_VOCABULARY__
        cachedSearchIndex=null
        resolve(true)
      }else resolve(false)
    }
    script.onload=finish
    script.onerror=finish
    document.head.appendChild(script)
  })
  return pendingVocabulary
}
function getSearchIndex(){
  if(cachedSearchIndex)return cachedSearchIndex
  const catalog=new Map(data.curriculum.map(row=>[row.slug,row]))
  const grammarItems=data.curriculum.map(row=>({
    type:'grammar',
    level:row.level,
    chapter:row.chapter,
    title:row.objective,
    example:row.example||'',
    slug:row.slug,
    prereqLabels:row.prerequisites?row.prerequisites.split(' ').map(id=>catalog.get(id)?.objective).filter(Boolean):[],
    titleNorm:normalizeSearchText(row.objective),
    chapterNorm:normalizeSearchText(row.chapter),
    slugNorm:normalizeSearchText(row.slug),
    haystack:normalizeSearchText([row.level,row.chapter,row.objective,row.example,row.slug,row.prerequisites].join(' ')),
  }))
  const vocabSource=Array.isArray(data.allVocabulary)&&data.allVocabulary.length
    ? data.allVocabulary
    : (data.levelModules?.vocabulary||[]).map(v=>({...v,level}))
  const vocabItems=vocabSource.map(v=>({
    type:'vocab',
    level:v.level||level,
    chapter:v.pos,
    title:v.word,
    meaningIt:v.it||'',
    meaningEn:v.en||'',
    example:v.example||'',
    slug:v.id,
    titleNorm:normalizeSearchText(v.word),
    chapterNorm:normalizeSearchText(v.pos),
    slugNorm:normalizeSearchText(v.id),
    haystack:normalizeSearchText([v.level||level,v.word,v.it,v.en,v.pos,v.example].join(' ')),
  }))
  cachedSearchIndex=[...grammarItems,...vocabItems]
  return cachedSearchIndex
}
function scoreSearchItem(item,tokens){
  let score=0
  for(const tok of tokens){
    if(!item.haystack.includes(tok))return -1
    if(item.titleNorm.startsWith(tok))score+=100
    else if(item.titleNorm.includes(tok))score+=60
    else if(item.slugNorm.includes(tok))score+=45
    else if(item.chapterNorm.includes(tok))score+=25
    else score+=10
  }
  if(item.level===level)score+=5
  return score
}
function exerciseCode(ref){return ref.bankId||ref.id||ref.slug+'-exam-'+ref.index}
function openExercise(ref){
  if(state.run&&!confirm(t('replace')))return
  state.run={id:Date.now(),revision:data.quizRevision,mode:'exercise',scope:ref.slug,queue:[ref],answers:[],position:0}
  go('quiz',ref.slug)
}
function findExercise(id){
  return [
    ...(data.assessmentBank||[]).map(item=>({slug:item.slug,bankId:item.id,flip:item.type==='mcq'?false:undefined})),
    ...data.path.flatMap(({slug})=>[
      ...data.en[slug].questions.map(q=>({slug,id:q.id})),
      ...(data.exam[slug]||[]).map((_,index)=>({slug,index,flip:false}))
    ])
  ].find(ref=>exerciseCode(ref)===id)
}
function searchView() {
  const it=state.lang==='it'
  let index=getSearchIndex()
  const hasVocab=index.some(x=>x.type==='vocab')
  const levelsList=[...new Set(data.curriculum.map(row=>row.level))]
  let activeLevel=''
  let activeScope='all'

  const topbar=line('div','','lesson-topbar scenario-topbar')
  const backTarget=searchOrigin==='map'?'map':searchOrigin==='vocabulary'?'vocabulary':'hub'
  const backLabel=backTarget==='map'?u('learningPath'):backTarget==='vocabulary'?u('vocabShort'):level
  button(topbar,'← '+backLabel,()=>backTo(backTarget),'lesson-back')
  const indexCount=add(topbar,'span',u('search')+' · '+index.length,'lesson-pill')

  const panel=line('div','','search-panel')
  add(panel,'h1',u('searchTitle'))

  const inputWrap=add(panel,'div','','search-input-wrap')
  inputWrap.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'search-input-icon'},[
    ['circle',{cx:'11',cy:'11',r:'7'}],
    ['line',{x1:'16.5',y1:'16.5',x2:'21',y2:'21'}],
  ]))
  const search=add(inputWrap,'input','','search-input')
  search.type='search'
  search.placeholder=u('searchPlaceholder')
  search.setAttribute('aria-label',u('searchTitle'))
  const clearBtn=button(inputWrap,'×',()=>{
    search.value=''
    clearBtn.hidden=true
    filter()
    search.focus({preventScroll:true})
  },'search-clear-btn')
  clearBtn.hidden=true
  clearBtn.setAttribute('aria-label',it?'Svuota ricerca':'Clear search')

  const filterBar=add(panel,'div','','search-filter-bar')
  const levelPills=add(filterBar,'div','','search-pills')
  levelPills.setAttribute('role','group')
  const makeLevelPill=(lbl,val)=>{
    const b=button(levelPills,lbl,()=>{
      activeLevel=val
      for(const el of levelPills.querySelectorAll('button')){
        const active=el.dataset.levelVal===activeLevel
        el.classList.toggle('is-active',active)
        el.setAttribute('aria-pressed',String(active))
      }
      filter()
    },'search-pill'+(val===activeLevel?' is-active':''))
    b.dataset.levelVal=val
    if(val)b.dataset.level=val.toLowerCase()
    b.setAttribute('aria-pressed',String(val===activeLevel))
    return b
  }
  makeLevelPill(u('searchAllLevels'),'')
  for(const lvl of levelsList)makeLevelPill(lvl,lvl)

  if(hasVocab){
    const scopeTabs=add(filterBar,'div','','vocab-mode-tabs search-scope-tabs')
    scopeTabs.setAttribute('role','tablist')
    const makeScope=(lbl,val)=>{
      const b=button(scopeTabs,lbl,()=>{
        activeScope=val
        for(const el of scopeTabs.querySelectorAll('button')){
          const active=el.dataset.scopeVal===activeScope
          el.classList.toggle('is-active',active)
          el.setAttribute('aria-selected',String(active))
        }
        filter()
      },'vocab-tab'+(val===activeScope?' is-active':''))
      b.dataset.scopeVal=val
      b.setAttribute('role','tab')
      b.setAttribute('aria-selected',String(val===activeScope))
      return b
    }
    makeScope(u('searchAllScope'),'all')
    makeScope(u('grammar'),'grammar')
    makeScope(u('vocabShort'),'vocab')
  }

  const summary=add(panel,'p','','search-summary')
  summary.setAttribute('role','status')
  const results=add(panel,'div','','search-results')

  function renderResultCard(item,tokens){
    const isLink=(item.type==='grammar'||item.type==='vocab')&&item.level!==level
    const card=isLink?add(results,'a','','search-result-card'):button(results,'',()=>{
      if(item.type==='vocab'){
        focusVocabCardId=item.slug
        go('vocabulary')
      }else{
        go('lesson',item.slug)
      }
    },'search-result-card')
    if(isLink)card.href=item.type==='vocab'?vocabCardUrl(item):lessonUrl(item)
    const body=add(card,'div','','search-result-body')
    const meta=add(body,'div','','search-result-meta')
    const lvlBadge=add(meta,'span',item.level,'search-level-badge')
    lvlBadge.dataset.level=item.level.toLowerCase()
    add(meta,'span',item.type==='vocab'?u('vocabShort')+' · '+item.chapter:item.chapter,'search-result-chapter')
    const titleEl=add(body,'strong','','search-result-title')
    if(item.type==='vocab'){
      appendHighlighted(titleEl,item.title,tokens)
      const meaning=it?item.meaningIt:item.meaningEn
      if(meaning){
        const mSpan=add(titleEl,'span',' — ','search-result-sep')
        mSpan.setAttribute('aria-hidden','true')
        appendHighlighted(titleEl,meaning,tokens)
      }
    }else{
      appendHighlighted(titleEl,item.title,tokens)
    }
    if(item.example){
      const ex=add(body,'p','','search-result-example')
      ex.lang=targetLang
      appendHighlighted(ex,item.example,tokens)
    }
    if(item.prereqLabels?.length){
      add(body,'small',(it?'Prima: ':'After: ')+item.prereqLabels.join(' · '),'search-result-prereq')
    }
    add(card,'span','→','search-result-arrow')
  }

  function resetSearchFilters(){
    search.value=''
    activeLevel=''
    activeScope='all'
    for(const el of levelPills.querySelectorAll('button')){
      const active=el.dataset.levelVal===''
      el.classList.toggle('is-active',active)
      el.setAttribute('aria-pressed',String(active))
    }
    for(const el of filterBar.querySelectorAll('.search-scope-tabs button')){
      const active=el.dataset.scopeVal==='all'
      el.classList.toggle('is-active',active)
      el.setAttribute('aria-selected',String(active))
    }
    filter()
    search.focus({preventScroll:true})
  }

  loadVocabularyIndex()?.then(ok=>{
    if(!ok||!search.isConnected)return
    index=getSearchIndex()
    indexCount.textContent=u('search')+' · '+index.length
    filter()
  })
  function filter(){
    const rawTerm=search.value.trim()
    clearBtn.hidden=!rawTerm
    const tokens=normalizeSearchText(rawTerm).split(/\s+/).filter(Boolean)
    const pool=index.filter(item=>{
      if(activeLevel&&item.level!==activeLevel)return false
      if(activeScope!=='all'&&item.type!==activeScope)return false
      return true
    })
    const exactExercise=findExercise(rawTerm)
    const exercisePool=Array.isArray(data.exerciseIndex)?data.exerciseIndex:(remoteExerciseIndex||[])
    const otherExercises=exercisePool.filter(item=>item.id===rawTerm&&(item.course!==courseCode||item.level!==level))
    if(isHttp&&!exactExercise&&!data.curriculum.some(row=>row.slug===rawTerm)&&!Array.isArray(data.exerciseIndex)&&!remoteExerciseIndex&&!remoteExerciseIndexPromise&&/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(rawTerm)){
      loadGlobalExerciseIndex().then(rows=>{if(rows&&search.isConnected&&search.value.trim()===rawTerm)filter()})
    }
    if(exactExercise||otherExercises.length){
      results.replaceChildren()
      summary.textContent=rawTerm
      if(exactExercise)button(results,rawTerm+' · '+lesson(exactExercise.slug).title,()=>openExercise(exactExercise),'search-result-card')
      for(const item of otherExercises){
        const link=add(results,'a',item.course.toUpperCase()+' · '+item.level+' · '+item.id,'search-result-card')
        link.href=sitePrefix+item.course+'/'+item.level.toLowerCase()+'/index.html?exercise='+encodeURIComponent(item.id)
      }
      return
    }
    const scored=[]
    for(const item of pool){
      const s=tokens.length?scoreSearchItem(item,tokens):0
      if(s>=0)scored.push({item,score:s})
    }
    if(tokens.length)scored.sort((a,b)=>b.score-a.score)
    const maxShown=tokens.length||activeLevel||activeScope!=='all'?120:40
    const shown=scored.slice(0,maxShown)
    summary.textContent=u('searchResultsCount').replace('{n}',String(scored.length)).replace('{total}',String(index.length))
    results.replaceChildren()
    if(!shown.length){
      add(results,'p',u('searchNoResults'),'search-empty')
      const emptyActions=add(results,'div','','actions search-empty-actions')
      button(emptyActions,it?'Azzera filtri':'Reset filters',resetSearchFilters,'search-reset-btn')
      const suggestions=[...new Set([...chapters.keys()].map(ch=>title(ch)).filter(Boolean))].slice(0,4)
      if(suggestions.length){
        const chipRow=add(results,'div','','search-pills search-suggestion-chips')
        chipRow.setAttribute('role','group')
        chipRow.setAttribute('aria-label',it?'Suggerimenti rapidi':'Quick suggestions')
        for(const label of suggestions){
          button(chipRow,label,()=>{
            search.value=label
            activeLevel=''
            activeScope='all'
            for(const el of levelPills.querySelectorAll('button')){
              const active=el.dataset.levelVal===''
              el.classList.toggle('is-active',active)
              el.setAttribute('aria-pressed',String(active))
            }
            for(const el of filterBar.querySelectorAll('.search-scope-tabs button')){
              const active=el.dataset.scopeVal==='all'
              el.classList.toggle('is-active',active)
              el.setAttribute('aria-selected',String(active))
            }
            filter()
            search.focus({preventScroll:true})
          },'search-pill')
        }
      }
      return
    }
    for(const {item} of shown)renderResultCard(item,tokens)
  }

  panel.addEventListener('keydown',e=>{
    const items=[...results.querySelectorAll('.search-result-card')]
    if(e.key==='Escape'){
      if(search.value){
        e.preventDefault()
        search.value=''
        filter()
        search.focus({preventScroll:true})
      }else{
        e.preventDefault()
        go(backTarget)
      }
      return
    }
    if(e.key==='ArrowDown'&&items.length){
      const idx=items.indexOf(document.activeElement)
      if(document.activeElement===search){e.preventDefault();items[0].focus()}
      else if(idx>=0&&idx<items.length-1){e.preventDefault();items[idx+1].focus()}
    }else if(e.key==='ArrowUp'){
      const idx=items.indexOf(document.activeElement)
      if(idx===0){e.preventDefault();search.focus()}
      else if(idx>0){e.preventDefault();items[idx-1].focus()}
    }
  })

  search.oninput=filter
  filter()
  requestAnimationFrame(()=>search.focus({preventScroll:true}))
}

function scorecard() {
  const stats=studyReport(studyPath,data.en,state)
  const done=stats.chapters.reduce((sum,r)=>sum+r.complete,0)
  const total=data.path.length
  const pct=total?Math.round((done/total)*100):0
  const questions=Object.values(data.en).flatMap(item=>item.questions)
  const {first,delayed}=evidence(questions,state)
  const pctStr=res=>res.total?Math.round((res.correct/res.total)*100)+'%':'—'
  const ratio=res=>res.total?res.correct+' / '+res.total:t('empty')
  const it=state.lang==='it'

  const placement=placementRow()
  if(placement){
    const guide=line('section','','map-progress-card')
    add(guide,'strong',(it?'Test di livello · ':'Placement test · ')+placement.correct+' / '+placement.total)
    for(const slug of placement.review.filter(x=>Object.hasOwn(data.en,x)))
      button(guide,'● '+lesson(slug).title,()=>go('lesson',slug),'review-dot')
  }
  // Hero card with SVG donut ring chart
  const hero=line('section','','sc-hero')
  const ringWrap=add(hero,'div','','sc-ring')
  const R=50, C=2*Math.PI*R
  const offset=C*(1-pct/100)
  const ringSvg=svgIcon('svg',{viewBox:'0 0 120 120','aria-hidden':'true',class:'sc-donut'},[
    ['circle',{cx:'60',cy:'60',r:String(R),fill:'none',stroke:'var(--line)','stroke-width':'10'}],
    ['circle',{cx:'60',cy:'60',r:String(R),fill:'none',stroke:'var(--accent)','stroke-width':'10','stroke-linecap':'round','stroke-dasharray':String(C),'stroke-dashoffset':String(offset),transform:'rotate(-90 60 60)'}],
  ])
  ringWrap.append(ringSvg)
  const ringLabel=add(ringWrap,'div','','sc-ring-label')
  add(ringLabel,'span',pct+'%','sc-ring-pct')
  add(ringLabel,'small',done+' / '+total)

  const heroBody=add(hero,'div','','sc-hero-body')
  add(heroBody,'div',t('level'),'meta')
  add(heroBody,'h1',t('scorecard'))
  add(heroBody,'p',it
    ?done+' su '+total+' lezioni praticate in '+stats.chapters.length+' capitoli.'
    :done+' of '+total+' lessons practised across '+stats.chapters.length+' chapters.')
  const heroActions=add(heroBody,'div','','actions')
  if(stats.action==='resume'){
    const rBtn=button(heroActions,t('study'),()=>go('quiz'),'primary')
    rBtn.title=t('resume')
    rBtn.setAttribute('aria-label',t('study')+' · '+t('resume'))
  }
  if(stats.action==='review') button(heroActions,t('retry'),()=>start('review'),'primary')
  if(stats.action==='scheduled')button(heroActions,t('due')+' · '+stats.rotation.due.length,()=>start('scheduled'),'primary')
  if(stats.action==='chapter') button(heroActions,t('chapter')+' · '+title(stats.ready),()=>start('chapter',stats.ready),'primary')
  if(stats.action==='lesson'&&stats.next){
    const sBtn=button(heroActions,t('study'),()=>go('lesson',stats.next),'primary')
    sBtn.title=t('study')+' · '+lesson(stats.next).title
    sBtn.setAttribute('aria-label',sBtn.title)
  }
  if(stats.action==='final'&&total>0) button(heroActions,t('final'),()=>start('final'),'primary')
  if(stats.action==='done'&&total>0) add(heroActions,'span',t('done'),'sc-badge sc-badge-good')
  if(state.tests.final) add(heroActions,'span',t('last')+' · '+state.tests.final,'sc-badge')

  heroActions.append(shareButton(
    'Poliglotta · '+level+' · '+t('scorecard'),
    it?done+' su '+total+' lezioni completate in '+(courseMeta.it||courseMeta.native)+' '+level+'.':done+' of '+total+' lessons completed in '+(courseMeta.en||courseMeta.native)+' '+level+'.'
  ))
  // 4 KPI summary cards with inline SVG icons
  const kpis=line('div','','sc-kpis')
  const kpiIcon=(paths)=>svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},paths)
  const makeKpi=(iconPaths,label,value,sub,accent=false)=>{
    const card=add(kpis,'div','','sc-kpi'+(accent?' sc-kpi-accent':''))
    const head=add(card,'div','','sc-kpi-head')
    head.append(kpiIcon(iconPaths))
    add(head,'span',label)
    add(card,'div',value,'sc-kpi-val')
    add(card,'small',sub)
  }
  makeKpi(
    [['path',{d:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'}]],
    t('lessons'),done+' / '+total,pct+'% '+(it?'completato':'complete')
  )
  makeKpi(
    [['circle',{cx:'12',cy:'12',r:'9'}],['circle',{cx:'12',cy:'12',r:'5'}],['circle',{cx:'12',cy:'12',r:'1.5'}]],
    t('first'),pctStr(first),ratio(first)
  )
  makeKpi(
    [['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M12 7v5l3 2'}]],
    t('delayed'),pctStr(delayed),ratio(delayed)
  )
  makeKpi(
    [['rect',{x:'3',y:'4',width:'18',height:'18',rx:'2'}],['path',{d:'M16 2v4M8 2v4M3 10h18'}]],
    t('agenda'),
    String(stats.rotation.due.length),
    stats.rotation.due.length
      ?t('dueNow')
      :(stats.rotation.future.length+(it?' programmati':' scheduled')),
    stats.rotation.due.length>0
  )

  // Scheduled reviews panel
  if(stats.rotation.due.length||stats.rotation.future.length){
    const agenda=line('details','','sc-panel')
    agenda.open=stats.rotation.due.length>0
    add(agenda,'summary',t('agenda')+' · '+stats.rotation.due.length+' '+t('dueNow'))
    const fmt=new Intl.DateTimeFormat(state.lang,{dateStyle:'medium',timeStyle:'short'})
    for(const slug of stats.rotation.due){
      button(agenda,'→ '+lesson(slug).title,()=>go('lesson',slug),'link')
    }
    for(const {slug,due} of stats.rotation.future){
      add(agenda,'div',fmt.format(due)+' · '+lesson(slug).title,'sc-agenda-row')
    }
  }

  // Applications overview (A2-C2)
  if(data.applications){
    const tried=Object.values(data.applications).filter(item=>state.applications[item.slug]?.revision===item.revision)
    const missed=tried.filter(item=>!state.applications[item.slug].ok)
    const appBar=line('div','','sc-app-strip')
    const appLeft=add(appBar,'div')
    add(appLeft,'strong',t('application')+' · '+tried.length+' / '+data.path.length)
    if(missed.length)add(appLeft,'small',missed.length+(it?' da rivedere':' to review'),'bad')
    for(const item of missed){
      button(appBar,t('review')+' · '+lesson(item.slug).title,()=>apply(item.slug),'sc-badge sc-badge-bad')
    }
  }

  // Chapter visual progress bars
  add(line('div','','sc-section-head'),'h2',it?'Avanzamento per capitolo':'Progress by chapter')
  const grid=line('div','','sc-chapters')
  stats.chapters.forEach((row,idx)=>{
    const cpct=row.total?Math.round((row.complete/row.total)*100):0
    const card=add(grid,'article','','sc-chapter-card')
    const head=add(card,'div','','sc-ch-head')
    const titleWrap=add(head,'div','','sc-ch-title')
    add(titleWrap,'span',String(idx+1).padStart(2,'0'),'sc-ch-num')
    add(titleWrap,'h3',title(row.chapter))
    add(head,'span',row.complete+' / '+row.total+' · '+cpct+'%','sc-ch-pct')

    const track=add(card,'div','','sc-bar-track')
    const fill=add(track,'div','','sc-bar-fill')
    fill.style.width=cpct+'%'

    const badges=add(card,'div','','sc-ch-badges')
    add(badges,'span',t('seen')+' · '+row.seen+' / '+row.bank,'sc-badge')
    if(row.grouped)add(badges,'span',t('frames')+' · '+row.frames+' / '+row.groups,'sc-badge')
    add(badges,'span',t('chapterTest')+' · '+(row.test||t('empty')),'sc-badge'+(row.test?' sc-badge-good':''))
    if(row.pending.length){
      add(badges,'span',t('retry')+' · '+row.pending.length,'sc-badge sc-badge-bad')
    }
    const chHistory=Array.isArray(state.testHistory?.[row.chapter])?state.testHistory[row.chapter]:[]
    if(chHistory.length>1){
      const recent=chHistory.slice(-4).map(e=>String(e.score||'').replace(/\s+/g,'')).filter(Boolean)
      if(recent.length>1){
        add(card,'small',(it?'Storico prove: ':'Test history: ')+recent.join(' → '),'sc-ch-history')
      }
    }

    const drill=add(card,'details','','sc-ch-drill')
    add(drill,'summary',it?'Vedi lezioni del capitolo':'View chapter lessons')
    for(const {slug} of chapters.get(row.chapter)){
      const isPending=row.pending.includes(slug)
      const isDone=!!state.scores[slug]
      const btn=button(drill,'',()=>go('lesson',slug),'sc-lesson-row')
      add(btn,'span',isPending?'!':isDone?'✓':'○','sc-status '+(isPending?'bad':isDone?'good':'muted'))
      add(btn,'span',lesson(slug).title)
      add(btn,'span',state.scores[slug]||t('empty'),'sc-lesson-score')
    }
  })

  // Collapsible methodology details (clean dashboard by default)
  const notes=line('details','','sc-notes')
  add(notes,'summary',it?'Come vengono calcolati questi dati':'How these metrics work')
  add(notes,'p',t('limits'))
  add(notes,'p',t(level==='A1'?'itemBasis':'frameBasis'))
  add(notes,'p',t('timing'))
  if(data.applications)add(notes,'p',t('applyInfo'))
}

function btnIcon(parent,paths,label,click,cls=''){
  const b=button(parent,'',click,cls)
  b.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},paths))
  add(b,'span',label)
  return b
}

function tools(){
  const it=state.lang==='it'
  const head=line('div','','tools-head')
  add(head,'div',t('level'),'meta')
  add(head,'h1',it?'Anki e backup dei progressi':'Anki & progress backup')
  const grid=line('div','','tools-grid')

  function flipCard(label,backLabel,enabled=true){
    const card=add(grid,'div','','anki-flip-card')
    const inner=add(card,'div','','anki-flip-inner')
    const front=add(inner,'article','','tools-card anki-face anki-face-front')
    const back=add(inner,'article','','tools-card anki-face anki-face-back')
    const head=add(front,'div','','tools-card-head anki-back-head')
    const title=add(head,'div','','tools-card-head-left')
    const preview=add(back,'div','','tools-card-head anki-back-head')
    add(preview,'h2',backLabel)
    const show=button(head,label+' ↻',()=>flip(true),'anki-flip-btn')
    const hide=button(preview,it?'Torna':'Back',()=>flip(false),'anki-flip-btn')
    show.disabled=!enabled
    back.inert=true
    function flip(next){
      card.classList.toggle('is-flipped',next)
      front.inert=next
      back.inert=!next
      ;(next?hide:show).focus({preventScroll:true})
    }
    card.onclick=e=>{
      if(!enabled||e.target.closest('button,a,input,select,label,code,pre')||window.getSelection()?.toString())return
      flip(back.inert)
    }
    return {front,back,title}
  }

  const {front,back,title:ankiTitleLeft}=flipCard(it?'Esempio':'Example',it?'Nota Anki':'Anki note',data.path.length>0)
  ankiTitleLeft.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['path',{d:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20'}],['path',{d:'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'}]]))
  add(ankiTitleLeft,'h2',it?'Esporta regole per Anki (TSV)':'Export rules for Anki (TSV)')
  const steps=add(front,'ol','','tools-steps')
  for(const s of it?[
    'Importa il file TSV in Anki (File → Importa).',
    'Mappa colonna 1 → ID, 2 → Fronte, 3 → Retro, 4 → Tag.'
  ]:[
    'Import the TSV file in Anki (File → Import).',
    'Map Column 1 → ID, Column 2 → Front, Column 3 → Back, Column 4 → Tags.'
  ])add(steps,'li',s)
  add(front,'p',it
    ?'La colonna 1 è un ID stabile: reimportando aggiorni le regole sul posto senza azzerare gli intervalli di ripasso.'
    :'Column 1 is a stable ID so re-importing updates rules in place without resetting review intervals.',
    'tools-id-note')

  const ankiActions=add(front,'div','','actions')
  const dlAnki=btnIcon(ankiActions,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],
    it?'Scarica mazzo Anki · '+level+' (TSV)':'Download Anki deck · '+level+' (TSV)',
    ()=>download(),'primary')
  dlAnki.disabled=!data.path.length
  const guideLink=add(front,'a',it?'Guida alla configurazione di Anki →':'Anki setup guide →','tools-guide-link')
  guideLink.href=isHttp?(sitePrefix+'anki-guide/index.html'):'../../anki-guide/index.html'

  const sampleSlug=data.path[0]?.slug
  if(sampleSlug){
    const sampleInfo=lesson(sampleSlug)
    const sampleBack=sampleInfo.corpo.replace(/^>\s*/gm,'').replace(/\s+/g,' ').trim()
    const truncatedBack=sampleBack.length>220?sampleBack.slice(0,220).trimEnd()+'…':sampleBack
    const previewFields=[
      ['Field 1 · ID',courseCode+'-'+code+'-'+sampleSlug+'-'+state.lang,'is-meta'],
      ['Field 2 · '+(it?'Fronte':'Front'),sampleInfo.title,'is-body'],
      ['Field 3 · '+(it?'Retro':'Back'),truncatedBack,'is-body'],
      ['Field 4 · '+(it?'Tag':'Tags'),'Poliglotta::'+(courseMeta.en||courseMeta.native)+'::'+level+'::'+sampleSlug,'is-meta'],
    ]
    const fieldGrid=add(back,'div','','anki-field-grid')
    for(const [label,val,valCls] of previewFields){
      const row=add(fieldGrid,'div','','anki-field')
      add(row,'span',label,'anki-field-label')
      add(row,'div',val,'anki-field-val '+valCls)
    }
  }

  const {front:bak,back:details,title:bakTitle}=flipCard(it?'Dettagli':'Details',it?'Cosa contiene il backup':'Backup contents')
  bakTitle.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['ellipse',{cx:'12',cy:'5',rx:'8',ry:'3'}],['path',{d:'M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3'}]]))
  add(bakTitle,'h2',it?'Backup dei progressi':'Progress backup')
  add(bak,'p',it?'I progressi si salvano su questo dispositivo. Se accedi, si sincronizzano automaticamente.':'Progress is saved on this device. Sign in for automatic sync.')
  add(details,'p',it?'Salva punteggi, tentativi e ripassi di questo livello in JSON. I punteggi locali hanno precedenza. Sono esclusi test in corso, placement e bozze.':'Save scores, attempts and reviews for this level as JSON. Local scores take precedence. Active tests, placement and drafts are excluded.')

  const localSub=add(bak,'div','','tools-subsection')
  const bakActions=add(localSub,'div','','actions')
  btnIcon(bakActions,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],
    it?'Esporta JSON':'Export JSON',
    exportBackup,'primary')
  const input=add(bakActions,'input')
  input.type='file';input.accept='.json';input.hidden=true
  btnIcon(bakActions,[['path',{d:'M12 21V9m-5 5 5-5 5 5M4 5h16'}]],t('import'),()=>input.click())
  btnIcon(details,[['path',{d:'M18 20V10M12 20V4M6 20v-6'}]],t('statsDump'),()=>downloadJSON('stats-'+code,{
    format:'polyglotta-study-1',level,revision:data.quizRevision,
    rows:data.path.flatMap(({slug})=>data.en[slug].questions.map(({id,family})=>({
      slug,id,revision:data.revisions[id],family:family||id,attempts:state.attempts[id]||0,firstCorrect:state.first?.[id]?.ok??null
    })))
  }))
  if(ideas.read().length)button(details,t('exportIdeas'),exportIdeas)
  const previewHost=add(localSub,'div','','tools-import-preview-host')
  const status=add(localSub,'p','','tools-status')
  status.setAttribute('role','status')
  let pendingImport=null
  const clearPreview=()=>{
    pendingImport=null
    previewHost.replaceChildren()
  }
  const showImportPreview=(preview,rawText)=>{
    pendingImport=rawText
    previewHost.replaceChildren()
    const card=add(previewHost,'div','','tools-import-preview')
    card.setAttribute('role','region')
    card.setAttribute('aria-label',it?'Anteprima importazione':'Import preview')
    add(card,'strong',it?'Anteprima importazione':'Import preview')
    const list=add(card,'ul','','tools-steps')
    const rows=[
      [it?'Punteggi':'Scores',preview.newScores+' '+(it?'nuovi':'new')+' · '+preview.keptScores+' '+(it?'mantenuti':'kept')],
      [it?'Test':'Tests',preview.newTests+' '+(it?'nuovi':'new')+' · '+preview.keptTests+' '+(it?'mantenuti':'kept')],
      [it?'Tentativi':'Attempts',preview.newAttempts+' '+(it?'nuovi/aggiornati':'new/higher')],
      [it?'Ripassi':'Pending',preview.newPending+' '+(it?'nuovi':'new')],
      [u('listeningShort'),String(preview.newListening)],
      [it?'Vocabolario':'Vocab',preview.newVocab+' '+(it?'nuovi':'new')+' · '+preview.keptVocab+' '+(it?'mantenuti':'kept')],
    ]
    for(const [label,val] of rows)add(list,'li',label+': '+val)
    if(!preview.hasChanges){
      add(card,'p',it?'Nessun nuovo dato rispetto ai progressi locali.':'No new items compared to local progress.','tools-id-note')
    }
    const btns=add(card,'div','','actions')
    button(btns,it?'Applica import':'Apply import',()=>{
      if(!pendingImport)return
      try{
        const currentVocab=readFlagMap(vocabKey)
        const baseState=Object.keys(currentVocab).length?{...state,vocab:currentVocab}:state
        const merged=mergeProgress(baseState,pendingImport,data.path,data.en,code,courseCode,data.assessmentBank)
        if(merged.vocab){
          if(!saveFlagMap(vocabKey,merged.vocab))return
          delete merged.vocab
        }
        if(merged.listening){
          if(!saveFlagMap(listeningKey,{...merged.listening,...readFlagMap(listeningKey)}))return
          delete merged.listening
        }
        state=merged
        clearPreview()
        render()
        go('tools')
        const s=main.querySelector('.tools-status')
        if(s)s.textContent=t('imported')
      }catch{
        clearPreview()
        status.textContent=t('invalid')
      }
    },'primary')
    button(btns,it?'Annulla':'Cancel',()=>{
      clearPreview()
      status.textContent=it?'Importazione annullata.':'Import cancelled.'
    })
  }
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    status.textContent=''
    clearPreview()
    try{
      if(file.size>4000000)throw Error()
      const progress=await file.text()
      const localVocab=readFlagMap(vocabKey)
      const previewState=Object.keys(localVocab).length?{...state,vocab:localVocab}:state
      const preview=previewProgressImport({...previewState,listening:readFlagMap(listeningKey)},progress,data.path,data.en,code,courseCode,data.assessmentBank)
      showImportPreview(preview,progress)
    }catch{
      clearPreview()
      status.textContent=t('invalid')
    }
    input.value=''
  }

}

function placementRow(){
  try{return JSON.parse(localStorage.getItem('polyglotta.placement.'+courseCode+'.v1'))?.results.find(r=>r.level===level)}catch{}
}
function contribute(){
  // Keep old level-specific URLs usable without maintaining a second guide.
  location.replace(sitePrefix+'contribute/index.html')
}

function courseDisplayName(){
  const locKey=courseCode==='de'?'german':'english'
  return data.localeUi?.[selectedUi]?.[locKey]||courseMeta[state.lang]||courseMeta.native
}
function missingBanner(parent, hasTranslation){
  if(hasTranslation)return
  if(!selectedUi || (hasTranslation===undefined && explainReady.has(selectedUi)))return
  const uiCode=selectedUi.toUpperCase()
  const ban=add(parent,'div','','missing-banner')
  const base=u('missingBanner').replace('{lang}',uiCode)
  const suffix=readSessionToken()?'':(selectedUi==='it'?' (accesso richiesto)':'')
  add(ban,'span','⚠ '+base+suffix+'.')
  const btnLabel=u('missingAction').replace('{lang}',uiCode)
  const btn=button(ban,btnLabel,()=>{
    if(!readSessionToken()){
      if(typeof window.poliglottaOpenAccount==='function')window.poliglottaOpenAccount('login')
      return
    }
    go('contribute')
  },'missing-suggest-btn')
  btn.title=btnLabel
}
const vocabKey='polyglotta.vocab.'+courseCode+'.'+code+'.v1'
const listeningKey='polyglotta.listening.'+courseCode+'.'+code+'.v1'
function assessmentItems(){
  const result=displayOrder.filter(chapter=>chapters.get(chapter)?.some(({slug})=>data.exam[slug]?.length))
    .map(scope=>({mode:'chapter',scope,label:title(scope),size:testSize(chapters.get(scope))}))
  const finalCount=levelFinalQuestionCount()
  if(finalCount>0)result.push({mode:'final',scope:'final',label:u('finalTest'),size:finalCount})
  return result
}
function openAssessment(item){
  if(state.run?.mode===item.mode&&state.run.scope===item.scope&&state.run.position<state.run.queue.length)
    return go('quiz')
  if(state.run?.recorded)delete state.run
  start(item.mode,item.scope)
}
function startReadiness({mode='standard',size=50,form='fresh'}={}){
  if (state.run && !confirm(t('replace'))) return
  const pool=buildLevelAssessmentPool(data)
  const {queue}=pickLevelAssessment({pool,path:data.path,attempts:state.attempts,size,form,shuffle})
  if(!queue.length)return go('assessments')
  state.run={id:Date.now(),revision:data.quizRevision,mode:'readiness',scope:'readiness-'+size+'-'+form,meta:{mode,size,form},queue,answers:[],position:0}
  go('quiz')
}
const hubCtx=()=>({
  data,state,selectedUi,sitePrefix,coursePrefix,isHttp,courseCode,courseMeta,courseDisplayName,level,targetLang,vocabKey,listeningKey,studyPath,
  assessmentItems,openAssessment,startReadiness,focusVocabCardId,clearFocusVocabCard:()=>{focusVocabCardId=null},
  add,line,button,go,render,missingBanner,placementRow,
  btnIcon,svgIcon,u,lesson,createAudioButton:()=>null,exportFile,
})
const levelHub=()=>renderLevelHub(hubCtx())
const vocabularyView=()=>renderVocabularyView(hubCtx())
const listeningView=()=>renderListeningView(hubCtx())
function map() {
  const it=state.lang==='it'
  const isUntranslated=Boolean(selectedUi&&!explainReady.has(selectedUi))
  const missText=missingLabel[selectedUi]||'Translation missing'
  if(state.run&&state.run.position>=state.run.queue.length)delete state.run
  const placement=placementRow()
  const credited=new Set(placement?.credited)
  const covered=x=>state.scores[x.slug]||credited.has(x.slug)
  const done = data.path.filter(covered).length
  const total = data.path.length
  const pct = total?Math.round((done/total)*100):0
  const levelFinalSize=data.path.length&&data.exam[data.path[0].slug]?.length>=4
    ? finalSize(data.path.length)
    : data.path.reduce((s,r)=>s+(data.en[r.slug]?.questions?.length||0),0)

  const mast=line('div','','map-hero')
  const allGrammarReviewed = total > 0 && data.path.every(x => {
    const st = data.en?.[x.slug]?.status || data.it?.[x.slug]?.status
    return st === 'reviewed' || st === 'verified'
  })
  const mastHead=add(mast,'div','','map-hero-head')
  add(mastHead,'h1',t('intro'))
  mastHead.append(renderStatusPill(allGrammarReviewed ? 'verified' : 'draft', 0, selectedUi))
  missingBanner(mast)

  const actionBar=add(mast,'div','','map-action-bar')

  const buttons = add(actionBar,'div','','actions map-actions-center')
  const firstTarget=list=>list.find(x=>!covered(x))||list[0]
  const next=firstTarget(studyPath)
  const hasRun=Boolean(state.run&&state.run.position<state.run.queue.length)
  const studyBtn=btnIcon(
    buttons,
    [['polygon',{points:'6 4 20 12 6 20 6 4'}]],
    u('study'),
    ()=>hasRun?go('quiz'):(next?go('lesson',next.slug):null),
    'primary'
  )
  studyBtn.dataset.agentAction='study-next'
  studyBtn.disabled=!hasRun&&!next
  if(hasRun){
    studyBtn.title=u('resume')
    studyBtn.setAttribute('aria-label',u('study')+' · '+u('resume'))
  }else if(next){
    studyBtn.title=u('study')+' · '+lesson(next.slug).title
    studyBtn.setAttribute('aria-label',studyBtn.title)
  }
  const progBtn=btnIcon(buttons,[['path',{d:'M18 20V10M12 20V4M6 20v-6'}]],u('myProgress'),()=>go('scorecard'))
  progBtn.dataset.agentAction='open-progress'
  const toolsBtn=btnIcon(buttons,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],u('ankiBackup'),()=>go('tools'))
  toolsBtn.dataset.agentAction='open-tools'
  const finalLabel=levelFinalSize?(u('finalTest')+' · '+levelFinalSize):u('finalTest')
  const finalBtn=btnIcon(buttons,[['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M9 12l2 2 4-4'}]],finalLabel,()=>start('final'))
  finalBtn.disabled=!levelFinalSize
  if(data.curriculum.length){
    const searchBtn=btnIcon(buttons,[['circle',{cx:'11',cy:'11',r:'7'}],['line',{x1:'16.5',y1:'16.5',x2:'21',y2:'21'}]],u('search'),()=>go('search'))
    searchBtn.dataset.agentAction='open-search'
    searchBtn.title=u('searchTitle')+' (Ctrl+K)'
  }
  if (state.pending.length) button(buttons,t('retry')+' · '+state.pending.length,()=>start('review'))
  const due=calendar(state.schedule,state.pending).due
  if(due.length)button(buttons,t('due')+' · '+due.length,()=>start('scheduled'))


  // Prominent full-width progress bar card
  const barCard=add(mast,'div','','map-progress-card')
  const barTop=add(barCard,'div','','map-progress-top')
  add(barTop,'span',done+' / '+total+' '+(credited.size?u('lessonsCovered'):u('lessonsPractised'))+' · '+chapters.size+' '+u('chapters'))
  add(barTop,'strong',pct+'%','map-progress-pct')
  const track=add(barCard,'div','','sc-bar-track map-bar-track')
  const fill=add(track,'div','','sc-bar-fill')
  fill.style.width=pct+'%'

  if(hasRun){
    const r=state.run
    const runLabel=r.mode==='final'?t('final'):r.mode==='chapter'?title(r.scope):(lesson(r.scope)?.title||u('practice'))
    const banner=add(mast,'div','','session-banner')
    add(banner,'span',(it?'Sessione in sospeso · ':'Paused session · ')+runLabel+' ('+(r.position+1)+' / '+r.queue.length+')')
    const bActs=add(banner,'div','','session-banner-actions')
    button(bActs,it?'Riprendi':'Resume',()=>go('quiz'),'primary')
    button(bActs,it?'Scarta':'Discard',()=>{delete state.run;render()})
  }

  if(total===0){
    const empty=line('section','','map-empty-card')
    add(empty,'p',it?'Lezioni in preparazione per questo livello.':'Lessons are being prepared for this level.')
    const backLink=add(empty,'a',it?'← Torna ai livelli':'← Back to levels','lesson-back')
    backLink.href=isHttp?(coursePrefix+'index.html'):'../index.html'
    return
  }

  // Main layout: stage-grouped 2-column chapter cards on LEFT, sticky Contents on RIGHT
  const book=line('div','','book-right')
  const stagesWrap=add(book,'div','','stages-wrap')
  const toc=add(book,'nav','','contents-right')
  toc.setAttribute('aria-label',u('contents'))
  add(toc,'h2',u('contents'))

  const headings=new Map()
  const review=new Set(placement?.review)
  if(placement)add(barCard,'small',(it?'Test di livello':'Placement test')+' · '+Math.round(100*placement.correct/placement.total)+'% · ◇ '+credited.size+(it?' argomenti riconosciuti, sempre ripetibili':' topics credited, always available for practice'))
  if(review.size)add(stagesWrap,'small',it?'● Argomenti da ripassare dopo il test di livello':'● Review these topics after the placement test','review-dot')
  stages.forEach(([, entries], sIdx)=>{
    const stage=add(stagesWrap,'div','','stage-group')
    const sHead=add(stage,'div','','stage-head')
    add(sHead,'span',u('stage')+' '+(sIdx+1),'stage-pill')
    if(entries.length>1){
      add(sHead,'span',entries.length+' '+u('parallelPaths'),'stage-note')
    } else if(sIdx===0){
      add(sHead,'span',u('foundations'),'stage-note')
    }
    const stageItems=entries.flatMap(e=>chapters.get(e.chapter))
    const stageTarget=firstTarget(stageItems)
    const sPlay=btnIcon(sHead,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],u('study'),()=>go('lesson',stageTarget.slug),'stage-play-btn')
    sPlay.title=u('study')+' · '+u('stage')+' '+(sIdx+1)+' ('+lesson(stageTarget.slug).title+')'
    sPlay.setAttribute('aria-label',sPlay.title)
    const isTriple=entries.length===3
    const grid=add(stage,'div','','chapters-grid'+(entries.length===1?' single':isTriple?' triple':''))
    entries.forEach(({chapter,deps}, idx)=>{
      const items=chapters.get(chapter)
      const chDone=items.filter(covered).length
      const chPct=items.length?Math.round((chDone/items.length)*100):0
      const chNum=String(displayOrder.indexOf(chapter)+1).padStart(2,'0')
      const card=add(grid,'section','','chapter-card is-clickable'+(isTriple&&idx===2?' span-two':''))
      card.dataset.agentId='chapter-'+chNum

      const cHead=add(card,'div','','chapter-card-head')
      const chTarget=firstTarget(items)
      card.onclick=e=>{
        if(e.target&&e.target.closest('button, a, summary, input, select'))return
        go('lesson',chTarget.slug)
      }
      const chTitleBtn=button(cHead,'',()=>go('lesson',chTarget.slug),'chapter-card-title chapter-title-btn')
      chTitleBtn.title=u('study')+' · '+title(chapter)+' ('+lesson(chTarget.slug).title+')'
      chTitleBtn.setAttribute('aria-label',chTitleBtn.title)
      add(chTitleBtn,'span',chNum,'chapter-num')
      const chLabel=isUntranslated?('⚑ '+missText):title(chapter)
      const heading=add(chTitleBtn,'h2',chLabel,isUntranslated?'missing':'')
      if(isUntranslated)heading.title=title(chapter)+' ('+selectedUi.toUpperCase()+')'
      heading.id='chapter-'+items[0].slug
      heading.tabIndex=-1
      headings.set(chapter,heading)
      const chReviewed=items.length>0&&items.every(x=>{
        const st=data.en?.[x.slug]?.status||data.it?.[x.slug]?.status
        return st==='reviewed'||st==='verified'
      })
      const cMeta=add(cHead,'div','','chapter-card-meta')
      if(!chReviewed)cMeta.append(renderStatusPill('draft',0,selectedUi))
      add(cMeta,'span',chDone+' / '+items.length+' · '+chPct+'%','chapter-count')

      const cTrack=add(card,'div','','sc-bar-track chapter-bar')
      const cFill=add(cTrack,'div','','sc-bar-fill')
      cFill.style.width=chPct+'%'

      if(deps.length){
        const req=add(card,'div','','chapter-prereq')
        add(req,'span',u('after')+': '+(isUntranslated?('⚑ '+missText):deps.map(title).join(', ')))
      }

      const list=add(card,'div','','chapter-lessons')
      for(const {slug} of items){
        const result=state.scores[slug]
        const row=button(list,'',()=>go('lesson',slug),'chapter-lesson-row')
        row.dataset.agentId='lesson-'+slug
        if(review.has(slug)){
          const mark=add(row,'span','●','review-dot')
          mark.title=it?'Da ripassare dopo il test di livello':'Review after placement test'
          mark.setAttribute('aria-label',mark.title)
        }else add(row,'span',result?'✓':credited.has(slug)?'◇':'○','sc-status '+(result?'good':'muted'))
        const lessonLabel=isUntranslated?('⚑ '+missText):lesson(slug).title
        const lessonSpan=add(row,'span',lessonLabel,isUntranslated?'missing':'')
        if(isUntranslated)lessonSpan.title=lesson(slug).title+' ('+selectedUi.toUpperCase()+')'
        add(row,'span',result||'→',result?'chapter-lesson-score':'chapter-lesson-arrow')
      }

      const foot=add(card,'div','','chapter-card-foot')
      if(data.scenarios?.[chapter]){
        const ctxBtn=btnIcon(
          foot,
          [['path',{d:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'}]],
          u('inContext'),
          ()=>{
            state.scenario={chapter,flip:Math.random()<0.5}
            go('scenario')
          },
          'chapter-foot-btn chapter-context-btn',
        )
        ctxBtn.title=it
          ?'Esercizio situazionale breve: applica le regole del capitolo in un contesto reale (senza punteggio)'
          :'Short real-life scenario applying this chapter’s rules (unscored)'
      }
      const chTestCount=testSize(items)
      if(chTestCount>0){
        btnIcon(
          foot,
          [['rect',{x:'4',y:'3',width:'16',height:'18',rx:'2'}],['path',{d:'m8 10 2 2 5-5M8 16h8'}]],
          u('chapterTest')+' · '+chTestCount,
          ()=>start('chapter',chapter),
          'chapter-foot-btn chapter-test-btn',
        )
      }
      if(state.tests[chapter])add(foot,'span',state.tests[chapter],'sc-badge sc-badge-good')
    })
  })

  // Populate right-side Contents sidebar in stage-aligned sequential order
  displayOrder.forEach((chapter, idx)=>{
    const items=chapters.get(chapter)
    const chDone=items.filter(covered).length
    const n=String(idx+1).padStart(2,'0')
    const heading=headings.get(chapter)
    const jump=button(toc,'',()=>{
      heading.focus({preventScroll:true})
      heading.scrollIntoView({block:'center',behavior:'smooth'})
    })
    add(jump,'span',n)
    const tocLabel=isUntranslated?('⚑ '+missText):title(chapter)
    const tocSpan=add(jump,'span',tocLabel,isUntranslated?'missing':'')
    if(isUntranslated)tocSpan.title=title(chapter)+' ('+selectedUi.toUpperCase()+')'
    add(jump,'small',chDone+'/'+items.length)
  })
}
const lessonUrl=row=>'../'+row.level.toLowerCase()+'/index.html#'+row.slug
const vocabCardUrl=item=>isHttp
  ? sitePrefix+courseCode+'/'+item.level.toLowerCase()+'/vocabulary/?card='+encodeURIComponent(item.slug)
  : '../'+item.level.toLowerCase()+'/index.html?view=vocabulary&card='+encodeURIComponent(item.slug)
function apply(slug){
  const chapter=data.path.find(row=>row.slug===slug).chapter
  state.scenario={chapter,application:slug,revision:data.applications[slug].revision,flip:Math.random()<0.5}
  go('scenario',slug)
}
function scenario(){
  const it=state.lang==='it'
  const target=state.scenario.application
  const chapter=state.scenario.chapter
  const item=target?data.applications[target]:data.scenarios[chapter]
  if(target&&state.scenario.revision!==item.revision){
    state.scenario.revision=item.revision
    delete state.scenario.choice
  }
  const {slug,prompt,answer,alternative}=item
  const options=state.scenario.flip?[alternative,answer]:[answer,alternative]
  const chIdx=displayOrder.indexOf(chapter)
  const chNum=String(chIdx+1).padStart(2,'0')
  const totalCh=String(displayOrder.length).padStart(2,'0')
  const chapterItems=chapters.get(chapter)||[]
  const placement=placementRow()
  const credited=new Set(placement?.credited)
  const covered=x=>state.scores[x.slug]||credited.has(x.slug)
  const chTarget=chapterItems.find(x=>!covered(x))||chapterItems[0]

  const topbar=line('div','','lesson-topbar scenario-topbar')
  const backBtn=button(topbar,target?('← '+lesson(slug).title):('← '+u('learningPath')),()=>target?backTo('lesson',slug):backTo('map'),'lesson-back')
  backBtn.dataset.agentAction='scenario-back'
  add(topbar,'span',target?t('application'):(t('scenario')+' · '+chNum+' / '+totalCh),'lesson-pill')

  const card=line('section','','scenario-card')
  add(card,'div',level+' · '+chNum+' · '+title(chapter),'meta')
  add(card,'h1',target?(t('application')+' · '+lesson(slug).title):(title(chapter)+' — '+t('scenario')))
  add(card,'p',t(target?'applyInfo':'unscored'),'scenario-lead')
  const promptRow=add(card,'div','','sentence-row')
  add(promptRow,'p',prompt,'sentence').lang=targetLang
  const choices=add(card,'div','','actions scenario-options')
  const selected=state.scenario.choice
  for(const option of options){
    const cls='option'+(selected?(option===answer?' is-correct':(option===selected?' is-wrong':'')):'')
    const b=button(choices,option,()=>{
      state.scenario.choice=option
      history.replaceState({...history.state,scenario:state.scenario},'')
    if(target)state.applications[slug]={revision:item.revision,ok:option===answer}
      render()
    },cls)
    b.lang=targetLang
    b.disabled=!!selected
  }
  if(selected){
    const ok=selected===answer
    const fb=add(card,'div','','scenario-feedback '+(ok?'is-good':'is-bad'))
    add(fb,'strong',(ok?t('correct'):t('review'))+' · '+selected,ok?'good':'bad')
    add(fb,'blockquote',prompt.replace('___',answer)).lang=targetLang
    add(fb,'p',item[state.lang])
    const fbActions=add(fb,'div','','actions scenario-feedback-actions')
    button(fbActions,(it?'Ripassa la regola: ':'Review rule: ')+lesson(slug).title,()=>go('lesson',slug),'link')
    button(fbActions,it?'Riprova':'Try again',()=>{
      delete state.scenario.choice
      state.scenario.flip=Math.random()<0.5
      history.replaceState({...history.state,scenario:state.scenario},'')
      render()
    })
  }
  voteBar(target?(slug+'-apply'):(item.slug+'-scenario'),card)

  const nav=line('div','','actions scenario-actions')
  if(target){
    button(nav,'← '+lesson(slug).title,()=>backTo('lesson',slug),'primary')
    button(nav,t('scorecard'),()=>go('scorecard'))
    button(nav,'← '+u('learningPath'),()=>backTo('map'))
  }else{
    if(chTarget){
      button(nav,'▶ '+u('study')+' · '+title(chapter),()=>go('lesson',chTarget.slug),'primary')
    }
    button(nav,u('chapterTest')+' · '+testSize(chapterItems),()=>start('chapter',chapter))
    button(nav,'← '+u('learningPath'),()=>backTo('map'))
  }

  if(target){
    const pos=studyPath.findIndex(x=>x.slug===slug)
    if(studyPath[pos-1]||studyPath[pos+1]){
      const pager=line('nav','','lesson-pager')
      pager.setAttribute('aria-label',it?'Navigazione tra lezioni':'Lesson navigation')
      if(studyPath[pos-1]){
        const prevBtn=button(pager,'',()=>go('lesson',studyPath[pos-1].slug),'lesson-pager-card lesson-pager-prev')
        prevBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M19 12H5m6 6-6-6 6-6'}]]))
        const txt=add(prevBtn,'span','','lesson-pager-text')
        add(txt,'small',it?'Lezione precedente':'Previous lesson')
        add(txt,'strong',lesson(studyPath[pos-1].slug).title)
      }
      if(studyPath[pos+1]){
        const nextBtn=button(pager,'',()=>go('lesson',studyPath[pos+1].slug),'lesson-pager-card lesson-pager-next')
        const txt=add(nextBtn,'span','','lesson-pager-text')
        add(txt,'small',it?'Lezione successiva':'Next lesson')
        add(txt,'strong',lesson(studyPath[pos+1].slug).title)
        nextBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
      }
    }
  }else if(chIdx>0||(chIdx>=0&&chIdx<displayOrder.length-1)){
    const pager=line('nav','','lesson-pager')
    pager.setAttribute('aria-label',it?'Situazioni del livello':'Level contexts')
    if(chIdx>0){
      const prevCh=displayOrder[chIdx-1]
      const prevBtn=button(pager,'',()=>{
        state.scenario={chapter:prevCh,flip:Math.random()<0.5}
        go('scenario')
      },'lesson-pager-card lesson-pager-prev')
      prevBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M19 12H5m6 6-6-6 6-6'}]]))
      const txt=add(prevBtn,'span','','lesson-pager-text')
      add(txt,'small',it?'Situazione precedente':'Previous context')
      add(txt,'strong',String(chIdx).padStart(2,'0')+' · '+title(prevCh))
    }
    if(chIdx>=0&&chIdx<displayOrder.length-1){
      const nextCh=displayOrder[chIdx+1]
      const nextBtn=button(pager,'',()=>{
        state.scenario={chapter:nextCh,flip:Math.random()<0.5}
        go('scenario')
      },'lesson-pager-card lesson-pager-next')
      const txt=add(nextBtn,'span','','lesson-pager-text')
      add(txt,'small',it?'Situazione successiva':'Next context')
      add(txt,'strong',String(chIdx+2).padStart(2,'0')+' · '+title(nextCh))
      nextBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
    }
  }
}

function writing(slug,card){
  const host=main.querySelector('.lesson-article')||main
  const panel=add(host,'details','','lesson-writing-card writing')
  add(panel,'summary',t('writing'))
  panel.lang='it'
  add(panel,'p',card.prompt).lang='en'
  const choices=add(panel,'div','','actions')
  const result=add(panel,'p')
  result.role='status'
  const key='polyglotta.editor.v1.writing.'+slug
  const mark=key+'.result'
  const feedback=ok=>{
    result.lang=state.lang
    result.textContent=(ok?t('correct'):t('answer')+' · '+card.answer)+' · '+card.checkNotes[state.lang]
  }
  for(const answer of shuffle([card.answer,card.alternative])){
    button(choices,answer,()=>{
      const ok=answer===card.answer
      feedback(ok)
      try{localStorage.setItem(mark,ok?'ok':'retry')}catch{$('#warning').textContent=t('storage')}
    }).lang='en'
  }
  const input=add(add(panel,'label',card.task),'textarea')
  input.rows=4
  input.lang='en'
  const hint=add(panel,'small','Il testo rimane nel browser. Svuota il campo per cancellarlo.')
  let previous=null
  try{
    previous=localStorage.getItem(key)
    input.value=previous||''
    const status=localStorage.getItem(mark)
    if(status)feedback(status==='ok')
  }catch{hint.textContent=t('storage')}
  input.oninput=()=>{
    try{
      if(localStorage.getItem(key)!==previous)throw Error()
      if(input.value)localStorage.setItem(key,input.value)
      else localStorage.removeItem(key)
      previous=input.value||null
    }catch{hint.textContent=t('collision')}
  }
  const solution=add(panel,'details')
  add(solution,'summary','Confronta con una possibile risposta')
  add(solution,'blockquote',card.model).lang=targetLang
  add(solution,'p',card.writingNotes[state.lang]).lang=state.lang
}
let activeAnchorCleanup=null
window.addEventListener('poliglotta:viewchange',()=>{
  if(activeAnchorCleanup){activeAnchorCleanup();activeAnchorCleanup=null}
})
function read() {
  const slug = state.slug
  const info = lesson(slug)
  const pos = studyPath.findIndex(item => item.slug === slug)
  const chapterName = studyPath[pos].chapter
  const chapterLessons = chapters.get(chapterName)
  const chapterDone = chapterLessons.filter(item => state.scores[item.slug]).length

  const hasTranslation = Boolean(info._translated) || selectedUi === 'it' || selectedUi === 'en'
  const layout = line('div','','lesson-layout')
  layout.lang=info._translated || state.lang
  layout.dir=info.dir || (layout.lang==='ar'?'rtl':'ltr')
  const sidebar = add(layout,'aside','','lesson-sidebar')
  const toc = add(sidebar,'details','','lesson-toc')
  toc.open = false
  const tocSummary = add(toc,'summary')
  tocSummary.setAttribute('aria-label',state.lang==='it'?'Indice delle lezioni del capitolo':'Chapter lesson index')
  tocSummary.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-toc-icon'},[
    ['line',{x1:'4',y1:'6',x2:'20',y2:'6'}],
    ['line',{x1:'4',y1:'12',x2:'20',y2:'12'}],
    ['line',{x1:'4',y1:'18',x2:'14',y2:'18'}],
  ]))
  add(tocSummary,'span',title(chapterName),'lesson-toc-label')
  add(tocSummary,'span',chapterDone+' / '+chapterLessons.length,'lesson-toc-count')
  tocSummary.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-toc-chevron'},[
    ['polyline',{points:'6 9 12 15 18 9'}],
  ]))
  toc.addEventListener('toggle',()=>layout.classList.toggle('is-toc-open',toc.open))
  const tocList = add(toc,'div','','lesson-toc-list')
  chapterLessons.forEach((item, idx) => {
    const jump = button(tocList,'',()=>go('lesson',item.slug),'lesson-toc-item')
    add(jump,'span',String(idx+1).padStart(2,'0'),'lesson-toc-num')
    add(jump,'span',lesson(item.slug).title)
    add(jump,'span',state.scores[item.slug]?'✓':'','lesson-toc-done')
    if(item.slug===slug)jump.setAttribute('aria-current','page')
  })

  const article = add(layout,'article','','lesson-article')
  missingBanner(article, hasTranslation)
  const headerRow = add(article,'div','','lesson-header-row')
  add(headerRow,'h1',info.title)
  const topbarMeta = add(headerRow,'div','','lesson-topbar-meta')
  topbarMeta.append(renderStatusPill(info.status, Array.isArray(info.sources) ? info.sources.length : 0, selectedUi))
  const countText = state.lang==='it'
    ? 'Lezione '+(pos+1)+' di '+data.path.length
    : 'Lesson '+(pos+1)+' of '+data.path.length
  add(topbarMeta,'span',countText,'lesson-pill')
  topbarMeta.append(shareButton(
    'Poliglotta · '+level+' · '+info.title,
    state.lang==='it'?'Studia "'+info.title+'" in '+(courseMeta.it||courseMeta.native)+' '+level+' su Poliglotta.':'Study "'+info.title+'" in '+(courseMeta.en||courseMeta.native)+' '+level+' on Poliglotta.'
  ))

  if(info.prerequisites.length){
    const prereqs = add(article,'div','','lesson-prereqs')
    add(prereqs,'span',state.lang==='it'?'Prima ripassa:':'Prerequisites:')
    for(const prev of info.prerequisites){
      if(lesson(prev)){
        button(prereqs,lesson(prev).title,()=>go('lesson',prev),'lesson-prereq-chip')
      }else{
        const row=data.curriculum.find(item=>item.slug===prev)
        const a=add(prereqs,'a',row.level+' · '+row.objective,'lesson-prereq-chip')
        a.href=lessonUrl(row)
      }
    }
  }

  renderRichBlocks(article,info.corpo,{targetLang,uiLang:state.lang,isLesson:true,enableAudio:false})
  if(Array.isArray(info.sources)&&info.sources.length>0){
    renderSourcesBlock(article,{sources:info.sources,body:info.corpo||'',lang:state.lang,onPropose:()=>go('contribute')})
  }

  const lessonCode = (s) => {
    const row = data.path.find(x => x.slug === s)
    if (!row) return ''
    const chIdx = displayOrder.indexOf(row.chapter)
    const chList = chapters.get(row.chapter) || []
    const lIdx = chList.findIndex(x => x.slug === s)
    if (chIdx < 0 || lIdx < 0) return ''
    return level + ' · ' + (chIdx + 1) + '.' + (lIdx + 1)
  }

  const cta = add(article,'div','','lesson-cta-card')
  const ctaHead = add(cta,'div','','lesson-cta-head')
  ctaHead.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-cta-icon'},[['circle',{cx:'12',cy:'12',r:'9'}],['circle',{cx:'12',cy:'12',r:'5'}],['circle',{cx:'12',cy:'12',r:'1.5',fill:'currentColor'}]]))
  add(ctaHead,'h2',state.lang==='it'?'Metti in pratica':'Practise this rule')
  const bar = add(cta,'div','','actions')
  const total=info.questions.length
  const batch=Math.min(10,total)
  const count=batch===total ? String(total) : batch+(state.lang==='it'?' su ':' of ')+total
  btnIcon(bar,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],t('practice')+' · '+count,()=>start('practice',slug),'primary')
  if(data.applications)button(bar,t('application'),()=>apply(slug))
  if(state.run)button(bar,t('continueSession'),()=>go('quiz'))
  const ankiBtn=btnIcon(
    bar,
    [['polygon',{points:'12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5'}]],
    state.lang==='it'?'Esporta per Anki (TSV)':'Export for Anki (TSV)',
    ()=>download(slug),
    'lesson-anki-btn',
  )
  ankiBtn.title=state.lang==='it'?'Scarica il mazzo Anki in formato TSV per questa lezione':'Download Anki TSV deck for this lesson'

  if(data.writing)writing(slug,data.writing[slug])

  feedbackSection(slug,article)

  const nextLvl=nextReadyLevel()
  const finalCount=levelFinalQuestionCount()
  const hasPrev=Boolean(studyPath[pos-1])
  const pager = add(article,'nav','','lesson-pager'+(hasPrev?' has-prev':''))
  pager.setAttribute('aria-label',state.lang==='it'?'Navigazione tra lezioni':'Lesson navigation')
  if(hasPrev){
    const prevSlug=studyPath[pos-1].slug
    const prevCode=lessonCode(prevSlug)
    const prevBtn=button(pager,'',()=>go('lesson',prevSlug),'lesson-pager-card lesson-pager-prev')
    prevBtn.setAttribute('aria-label',(state.lang==='it'?'Lezione precedente: ':'Previous lesson: ')+(prevCode?prevCode+' · ':'')+lesson(prevSlug).title)
    prevBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M19 12H5m6 6-6-6 6-6'}]]))
    const txt=add(prevBtn,'span','','lesson-pager-text')
    add(txt,'small',prevCode||(state.lang==='it'?'Precedente':'Previous'))
    add(txt,'strong',lesson(prevSlug).title)
  }
  const srcBtn=button(pager,'',()=>go('contribute'),'lesson-pager-card lesson-pager-sources')
  srcBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-sources-icon'},[['path',{d:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'}]]))
  add(srcBtn,'span',state.lang==='it'?'Suggerisci fonti':'Suggest sources','lesson-pager-sources-label')
  if(studyPath[pos+1]){
    const nextSlug=studyPath[pos+1].slug
    const nextCode=lessonCode(nextSlug)
    const nextBtn=button(pager,'',()=>go('lesson',nextSlug),'lesson-pager-card lesson-pager-next')
    nextBtn.setAttribute('aria-label',(state.lang==='it'?'Lezione successiva: ':'Next lesson: ')+(nextCode?nextCode+' · ':'')+lesson(nextSlug).title)
    const txt=add(nextBtn,'span','','lesson-pager-text')
    add(txt,'small',nextCode||(state.lang==='it'?'Successiva':'Next'))
    add(txt,'strong',lesson(nextSlug).title)
    nextBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
  }else if(nextLvl){
    const nextLink=add(pager,'a','','lesson-pager-card lesson-pager-next')
    nextLink.href=coursePrefix+nextLvl+'/'+(isHttp?'grammar/':'index.html?view=map')
    const txt=add(nextLink,'span','','lesson-pager-text')
    add(txt,'small',state.lang==='it'?'Prossimo livello':'Next level')
    add(txt,'strong',nextLvl.toUpperCase())
    nextLink.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
  }else if(finalCount>0){
    const nextBtn=button(pager,'',()=>start('final'),'lesson-pager-card lesson-pager-next')
    const txt=add(nextBtn,'span','','lesson-pager-text')
    add(txt,'small',state.lang==='it'?'Completamento livello':'Finish level')
    add(txt,'strong',u('finalTest'))
    nextBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
  }
}
function start(mode,scope='final') {
  if (state.run && !confirm(t('replace'))) return
  const queue=[]
  if (mode==='review'||mode==='scheduled') {
    const topics=mode==='review'?state.pending:calendar(state.schedule,state.pending).due
    if(!topics.length)return go('scorecard')
    for (const slug of topics.slice(0,5)) {
      for (const q of practice(shuffle(lesson(slug).questions),state.attempts,2)) queue.push({slug,id:q.id})
    }
  } else if (mode==='practice') {
    const candidates = shuffle(lesson(scope).questions)
    for (const q of practice(candidates,state.attempts)) queue.push({slug:scope,id:q.id})
  } else if(mode==='final'){
    if(data.path.length&&data.exam[data.path[0].slug]?.length>=4){
      queue.push(...finalQueue(data.path,data.en,shuffle))
    }else{
      for(const {slug} of shuffle(data.path)){
        for(const q of data.en[slug].questions)queue.push({slug,id:q.id})
      }
    }
    if(!queue.length)return go('map')
  } else {
    queue.push(...chapterQueue(chapters.get(scope),data.exam,data.en,state.attempts,shuffle,Boolean(state.tests[scope])))
    if(!queue.length)return go('map')
  }
  state.run = {id:Date.now(),revision:data.quizRevision,mode,scope,queue:shuffle(queue),answers:[],position:0}
  go('quiz')
}
function question(ref) {
  if (ref.bankId) {
    const found = (data.assessmentBank || []).find(item => item.id === ref.bankId)
    if (found) return found
  }
  if (ref.id) {
    const found = lesson(ref.slug).questions.find(q=>q.id===ref.id)
    if (!found) return null
    return found.provenance ? found : {...found, provenance:{source:'poliglotta',license:'CC-BY-4.0',bank:'curriculum-practice-v1'}}
  }
  const [prompt,correct,...wrongs] = data.exam[ref.slug][ref.index]
  const feedback=data.examNotes?.[ref.slug+'-exam-'+ref.index]?.[state.lang]
  let options, answer
  if (wrongs.length <= 1) {
    answer = Number(ref.flip)
    options = ref.flip?[wrongs[0],correct]:[correct,wrongs[0]]
  } else {
    options = [...wrongs]
    answer = (ref.index + (ref.flip ? 1 : 0) + ref.slug.length) % (options.length + 1)
    options.splice(answer, 0, correct)
  }
  return {type:'mcq',prompt,answer,options,
    provenance:{source:'poliglotta',license:'CC-BY-4.0',bank:'curriculum-exam-v1'},
    explanation:prompt.replace('___',correct)+' — '+(feedback||lesson(ref.slug).corpo.split('\n\n')[0])}
}
function buildQuizHint(q,ref) {
  const isIt = state.lang==='it'
  const source = lesson(ref.slug)
  const category = chapterBySlug[ref.slug] ? title(chapterBySlug[ref.slug]) : ''
  let target = ''
  if (q.type==='mcq') target = String(q.options?.[q.answer] ?? '')
  else if (Array.isArray(q.accept) && q.accept.length) target = String(q.accept[0] ?? '')
  else if (typeof q.answer==='string') target = q.answer
  const trimmed = target.trim()
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const leaksTarget = text => Boolean(trimmed && new RegExp('(^|[^\\p{L}\\p{N}])'+escaped+'([^\\p{L}\\p{N}]|$)','iu').test(text))
  const parts = []
  if (source?.title && !leaksTarget(source.title)) {
    parts.push((isIt?'Argomento: ':'Topic: ')+source.title)
  }
  if (category && category!==source?.title && !leaksTarget(category)) {
    parts.push((isIt?'Categoria: ':'Category: ')+category)
  }
  if (q.type==='error-id') {
    parts.push(isIt?'Cerca la parola da correggere nella frase.':'Look for the word that needs correction in the sentence.')
  } else if (trimmed.length>=3) {
    const words = trimmed.split(/\s+/).length
    const firstChar = trimmed[0]
    const wordNote = isIt
      ? words+(words===1?' parola':' parole')
      : words+(words===1?' word':' words')
    parts.push((isIt?'Inizia per «':'Starts with "')+firstChar+(isIt?'» (':'" (')+wordNote+')')
  } else if (trimmed.length>0) {
    const words = trimmed.split(/\s+/).length
    const wordNote = isIt
      ? words+(words===1?' parola':' parole')
      : words+(words===1?' word':' words')
    parts.push((isIt?'Lunghezza: ':'Length: ')+wordNote)
  }
  return parts.length
    ? parts.join(' · ')
    : (isIt?'Rileggi la regola e la struttura della frase.':'Review the rule and sentence structure.')
}
function respond(value) {
  const r = state.run
  if (r.answers.length>r.position) return
  const ref = r.queue[r.position]
  const q = question(ref)
  const grade = correggi(q,{...q,distractors:q.distractors||{}},value,data.rules)
  const ok = grade.corretto
  if (ref.id && r.mode!=='retry') observe(state,ref.id,ok)
  if (ref.id) state.attempts[ref.id] = (state.attempts[ref.id]||0)+1
  if (ref.bankId) state.attempts[ref.bankId] = (state.attempts[ref.bankId]||0)+1
  delete r.draft
  r.answers.push({ok,value,...(grade.esitiSpazi?{esitiSpazi:grade.esitiSpazi}:{})})
  if ((!ref.id && !ref.bankId) || r.mode==='final'||r.mode==='chapter'||r.mode==='readiness'||r.mode==='exercise') r.position++
  render()
}
function quiz() {
  const r = state.run
  if (r.position===r.queue.length) return report(r)
  const isIt = state.lang==='it'
  const ref = r.queue[r.position]
  const q = question(ref)
  if(!q){r.position++;return render()}
  const isExam = r.mode==='final' || r.mode==='chapter' || r.mode==='readiness'
  const isPractice = !isExam && r.mode!=='retry'
  const origin=history.state?.from
  const fallback=r.mode==='practice'?'lesson':r.mode==='readiness'?'assessments':'map'
  const topRow = line('div','','lesson-topbar quiz-topbar')
  button(topRow,'← '+(isIt?'Indietro':'Back'),()=>{
    if(origin)history.back()
    else go(fallback,fallback==='lesson'?r.scope:state.slug)
  },'lesson-back')
  const modeLabel = r.mode==='exercise'?lesson(ref.slug).title:r.mode==='retry'?(isIt?'Ripassa gli errori':'Retry missed'):r.mode==='readiness'?((r.meta?.form||'fresh').toUpperCase()+' · '+u('assessments')):isPractice?lesson(ref.slug).title:r.mode==='final'?t('final'):title(r.scope)
  add(topRow,'span',modeLabel,'lesson-pill')

  const progressRow = line('div','','quiz-progress-row')
  add(progressRow,'span',level+' · '+exerciseCode(ref),'meta')
  add(progressRow,'strong',(r.position+1)+' / '+r.queue.length,'quiz-progress-counter')
  progress(r.position,r.queue.length)
  const response = r.answers[r.position]
  const announcer = line('div','','sr-only quiz-announce')
  announcer.setAttribute('role','status')
  announcer.setAttribute('aria-live','polite')
  announcer.setAttribute('aria-atomic','true')
  const progressText = (isIt?'Domanda ':'Question ')+(r.position+1)+(isIt?' di ':' of ')+r.queue.length
  announcer.textContent = response
    ? progressText+' · '+(response.ok?(isIt?'Corretto':'Correct'):(isIt?'Da rivedere':'To review'))
    : progressText

  if (response) {
    renderDidacticFeedback(main,q,response,{
      lang:state.lang,
      targetLang,
      lesson:lesson(ref.slug),
      audioFactory:()=>null,
      onOpenLesson:()=>go('lesson',ref.slug),
    })
    voteBar(q.id||ref.bankId||ref.slug+'-exam-'+ref.index,main)
    const nextBtn=button(main,t('next'),()=>{r.position++;render()},'primary quiz-next-btn')
    nextBtn.focus()
  } else {
    renderInteractiveQuestion(main,q,{
      lang:state.lang,
      targetLang,
      draft:r.draft,
      onDraft:next=>{r.draft=next;save()},
      onSubmit:value=>respond(value),
      audioFactory:()=>null,
    })
    const hintText = !isExam ? buildQuizHint(q,ref) : ''
    if (hintText) {
      const hintWrap = line('div','','quiz-hint')
      const hintBody = document.createElement('p')
      hintBody.className='quiz-hint-text'
      hintBody.hidden=true
      hintBody.textContent=hintText
      const hintBtn = button(hintWrap,isIt?'Mostra indizio':'Show hint',()=>{
        const show = hintBody.hidden
        hintBody.hidden=!show
        hintBtn.setAttribute('aria-expanded',String(show))
        hintBtn.textContent=show?(isIt?'Nascondi indizio':'Hide hint'):(isIt?'Mostra indizio':'Show hint')
      },'link quiz-hint-toggle')
      hintBtn.setAttribute('aria-expanded','false')
      hintWrap.append(hintBody)
    }
  }
}
function report(r) {
  const okCount = r.answers.filter(a=>a.ok).length
  const totalCount = r.queue.length
  const score = okCount+' / '+totalCount
  const isPractice = r.mode==='practice'
  const isRetry = r.mode==='retry'
  const isReadiness = r.mode==='readiness'
  const resolvedItems = r.queue.map(ref=>({...question(ref),slug:ref.slug,chapter:chapterBySlug[ref.slug]||''}))
  const evalSummary = (r.mode==='final'||isReadiness||r.mode==='chapter')
    ? evaluateLevelReadiness(resolvedItems,r.answers,data.path)
    : null
  if (isPractice) state.scores[r.scope]=score
  else if (r.mode==='chapter'||r.mode==='final') {
    state.tests[r.scope]=score
    if(!r.recorded){
      state.testHistory??={}
      const list=Array.isArray(state.testHistory[r.scope])?state.testHistory[r.scope].slice():[]
      list.push({score,ok:okCount,total:totalCount,at:Date.now()})
      state.testHistory[r.scope]=list.slice(-20)
    }
  }
  if(!r.recorded){
    if((r.mode==='final'||isReadiness)&&evalSummary){
      state.readiness??=[]
      state.readiness.push({
        mode:r.mode==='final'?'final':(r.meta?.mode||'standard'),
        form:r.mode==='final'?'fresh':(r.meta?.form||'fresh'),
        score,
        ok:okCount,
        total:totalCount,
        pct:evalSummary.pct,
        status:evalSummary.status,
        at:Date.now(),
      })
      state.readiness=state.readiness.slice(-30)
    }
    if(!isRetry&&r.mode!=='exercise'){
      state.pending=reviewQueue(state.pending,r)
      completeSession(state,r)
    }else{
      r.recorded=true
    }
  }
  const missed = r.queue.filter((_,i)=>r.answers[i]&&!r.answers[i].ok)
  const isIt = state.lang==='it'
  const hero = line('section','','report-hero')
  const heroTop = add(hero,'div','','report-hero-top')
  add(heroTop,'div',t('result'),'meta')
  if(evalSummary){
    const sLbl = evalSummary.status==='ready'?u('statusReady'):evalSummary.status==='borderline'?u('statusBorderline'):u('statusNeedsWork')
    add(heroTop,'span',sLbl,'report-verdict-pill is-'+evalSummary.status)
  }
  add(hero,'h1',score+(evalSummary?' · '+evalSummary.pct+'%':''))
  add(hero,'p',evalSummary
    ? (isIt
        ? 'Soglia di idoneità: almeno 85% totale e 80% nelle prove attive (drag, riordino e produzione scritta).'
        : 'Readiness threshold: at least 85% overall and 80% on active items (drag, ordering, and written production).')
    : t('session'))

  if(evalSummary){
    const breakdown = add(hero,'div','','report-breakdown')
    const buckets = [
      [isIt?'Riconoscimento (MCQ / select)':'Recognition (MCQ / select)',evalSummary.categories.recognition],
      [isIt?'Controllato (drag / riordino)':'Controlled (drag / order)',evalSummary.categories.controlled],
      [isIt?'Produzione (gap / error-id)':'Production (gap / error-id)',evalSummary.categories.production],
    ]
    for(const [lbl,stat] of buckets){
      if(!stat.total)continue
      const item=add(breakdown,'div','','report-break-card')
      const bHead=add(item,'div','','report-break-head')
      add(bHead,'span',lbl)
      add(bHead,'strong',`${stat.correct}/${stat.total} · ${stat.pct}%`)
      const track=add(item,'div','','sc-bar-track')
      const fill=add(track,'div','','sc-bar-fill')
      fill.style.width=stat.pct+'%'
    }
    const provStrip=add(hero,'div','','readiness-provenance-strip')
    const pChip=add(provStrip,'span','','readiness-prov-chip')
    pChip.append(renderProvenancePill({source:'poliglotta'},state.lang))
    add(pChip,'span',`${evalSummary.bySource.poliglotta.correct}/${evalSummary.bySource.poliglotta.total}`,'readiness-prov-count')
    if(evalSummary.bySource.universalcefr.total>0){
      const uChip=add(provStrip,'span','','readiness-prov-chip is-separate')
      uChip.append(renderProvenancePill({source:'universalcefr'},state.lang))
      add(uChip,'span',`${evalSummary.bySource.universalcefr.correct}/${evalSummary.bySource.universalcefr.total}`,'readiness-prov-count')
    }
  }

  const nav = actions()
  if (missed.length>0) {
    const retryMissedLabel = (isIt?'Ripassa gli errori':'Retry missed')+' ('+missed.length+')'
    button(nav,retryMissedLabel,()=>{
      state.run={
        id:Date.now(),
        revision:data.quizRevision,
        mode:'retry',
        scope:r.scope,
        queue:shuffle(missed.map(ref=>({...ref}))),
        answers:[],
        position:0,
      }
      go('quiz')
    },'primary')
  }
  if(isReadiness){
    const nextFormMap={fresh:'set-a','set-a':'set-b','set-b':'set-c','set-c':'fresh'}
    const nextForm=nextFormMap[r.meta?.form||'fresh']||'fresh'
    button(nav,(isIt?'Nuovo test · ':'New test · ')+nextForm.toUpperCase(),()=>{
      delete state.run
      startReadiness({mode:r.meta?.mode||'standard',size:r.meta?.size||50,form:nextForm})
    })
  }
  const fromAssessments=history.state?.from==='assessments'||isReadiness
  button(nav,fromAssessments?u('assessments'):t('map'),()=>{delete state.run;go(fromAssessments?'assessments':'map')},missed.length?'':'primary')
  button(nav,t('agenda'),()=>{delete state.run;go('scorecard')})
  if (isPractice) {
    if(data.applications)button(nav,t('application'),()=>{delete state.run;apply(r.scope)})
    const pos = studyPath.findIndex(x=>x.slug===r.scope)
    const next = studyPath[pos+1]
    const chapter = studyPath[pos].chapter
    if (next?.chapter===chapter) button(nav,t('continue'),()=>{delete state.run;go('lesson',next.slug)})
    else button(nav,t('chapterTest'),()=>{delete state.run;start('chapter',chapter)})
  }
  if (r.mode==='chapter') {
    const chIdx=displayOrder.indexOf(r.scope)
    if(chIdx>=0&&chIdx<displayOrder.length-1){
      const nextCh=displayOrder[chIdx+1]
      const firstInNext=chapters.get(nextCh)?.[0]
      if(firstInNext){
        button(nav,(isIt?'Capitolo successivo · ':'Next chapter · ')+title(nextCh),()=>{delete state.run;go('lesson',firstInNext.slug)})
      }
    }
  }
  if (r.mode==='final'||isReadiness) {
    const nextLvl=nextReadyLevel()
    if(nextLvl){
      const nextLink=add(nav,'a',(isIt?'Prossimo livello · ':'Next level · ')+nextLvl.toUpperCase()+' →','lesson-back'+(evalSummary?.status==='ready'?' is-promoted':''))
      nextLink.href=coursePrefix+nextLvl+'/'+(isHttp?'grammar/':'index.html?view=map')
    }
  }
  if (state.pending.length) button(nav,t('retry'),()=>{delete state.run;start('review')})
  const mistakeGroups = analyzeChapterMistakes(r)
  if (mistakeGroups.length) {
    const analysis = line('section','','chapter-analysis')
    add(analysis,'h2',isIt?'Errori per argomento':'Mistakes by topic')
    const list = add(analysis,'ul','','chapter-analysis-list')
    for (const {slug,count,total} of mistakeGroups) {
      const row = add(list,'li','','chapter-analysis-item')
      button(row,lesson(slug)?.title||slug,()=>{delete state.run;go('lesson',slug)},'link')
      const countLabel = isIt
        ? count+(count===1?' errore':' errori')+' / '+total
        : count+(count===1?' mistake':' mistakes')+' / '+total
      add(row,'span',' · '+countLabel,'bad')
    }
  }
  const showCorrect=r.mode==='final'||r.mode==='chapter'||isReadiness||r.mode==='exercise'
  const solved=showCorrect&&r.answers.some(a=>a.ok)?document.createElement('details'):null
  if(solved){
    solved.className='report-solved-drawer'
    add(solved,'summary',t('solutions'))
  }
  r.answers.forEach((answer,i)=>{
    if (answer.ok&&!solved) return
    const ref=r.queue[i], q=question(ref)
    if(!q)return
    const host=answer.ok?solved:main
    renderDidacticFeedback(host,q,answer,{
      lang:state.lang,
      targetLang,
      lesson:lesson(ref.slug),
      audioFactory:()=>null,
      onOpenLesson:()=>{delete state.run;go('lesson',ref.slug)},
    })
  })
  if(solved)main.append(solved)
}
function download(only) {
  const clean=s=>String(s??'').replace(/[\t\r\n]+/g,' ').trim()
  const lines=['#separator:tab','#html:false','#tags column:4']
  for (const {slug} of data.path) {
    if(only&&only!==slug)continue
    const info=lesson(slug)
    lines.push([courseCode+'-'+code+'-'+slug+'-'+state.lang,info.title,info.corpo,'Poliglotta::'+(courseMeta.en||courseMeta.native)+'::'+level+'::'+slug].map(clean).join('\t'))
  }
  exportFile('polyglotta-'+(courseCode==='en'?'':courseCode+'-')+code+'-'+(only?only+'-':'')+state.lang+'.tsv',lines.join('\n')+'\n','text/tab-separated-values')
}
function exportFile(name,content,type) {
  const link=add(document.body,'a')
  link.download=name
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const settingsKey=STORAGE_KEYS.reading
let settings=readReadingSettings()
const nativeLang=$('#lang')
if(nativeLang)nativeLang.remove()
const {langPicker,renderLangPicker,applyThemeUI,effectiveTheme}=readingDock({
  allLocales,selected:()=>selectedUi,language:()=>state.lang,explainReady,add,settings,persistSettings,appearance:()=>{},
  onOpen:()=>{},
  choose(lcode){
      selectedUi=lcode
      writeUiLang(lcode)
      state.lang=lcode==='it'?'it':'en'
      writeExplainPref(state.lang)
      ensureExplainLocale(lcode)
      if(!explainReady.has(lcode)){
        try{sessionStorage.removeItem('polyglotta.langNoticeDismissed')}catch{}
      }
      render()
  }
})
const uiStrings=UI_STRINGS
const u=(key)=>uiStrings[selectedUi]?.[key]??uiStrings[state.lang]?.[key]??uiStrings.en[key]
const missingLabel=MISSING_LABEL_I18N
const contributeCta=CONTRIBUTE_CTA
const snackbarMessages=SNACKBAR_MESSAGES
const courseSwitcher=document.createElement('label')
courseSwitcher.className='course-switcher'
const courseLabelEl=add(courseSwitcher,'span','','course-switcher-label')
const courseSelectEl=add(courseSwitcher,'select','','course-switcher-select')
courseSelectEl.dataset.currentCourse=courseCode
for(const c of COURSE_CATALOG){
  const label=c.flag+' '+c.native
  const opt=add(courseSelectEl,'option',label)
  opt.value=c.code
  if(c.code===courseCode)opt.selected=true
  if(!c.ready){opt.disabled=true;opt.dataset.soonBase=label}
}
courseSelectEl.onchange=()=>{
  const next=courseSelectEl.value
  if(!next||next===courseCode)return
  const targetCourse=COURSE_CATALOG.find(c=>c.code===next)
  if(targetCourse?.readyLevels?.includes(code)){
    if(isHttp){
      const viewPath=state.page==='hub'?'':state.page==='vocabulary'?'vocabulary/':state.page==='listening'?'listening/':state.page==='assessments'?'assessments/':'grammar/'
      location.href=sitePrefix+next+'/'+code+'/'+viewPath
    }else{
      const viewSuffix=state.page==='hub'?'':state.page==='vocabulary'?'?view=vocabulary':state.page==='listening'?'?view=listening':state.page==='assessments'?'?view=assessments':'?view=grammar'
      location.href='../../'+next+'/'+code+'/index.html'+viewSuffix
    }
  }else{
    location.href=sitePrefix+next+'/index.html'
  }
}
function syncCourseSwitcher(){
  const lbl=COURSE_LABEL_I18N[selectedUi]||COURSE_LABEL_I18N.en
  courseLabelEl.textContent=lbl
  courseSelectEl.setAttribute('aria-label',lbl.replace(/[:：\s]+$/,''))
  courseSelectEl.querySelectorAll('option[data-soon-base]').forEach(opt=>{
    opt.textContent=opt.dataset.soonBase
  })
}
controls.prepend(courseSwitcher)
const contributeNavBtn=document.createElement('button')
contributeNavBtn.type='button'
contributeNavBtn.className='contribute-nav-btn'
contributeNavBtn.hidden=true
contributeNavBtn.onclick=()=>go('contribute')
controls.append(contributeNavBtn)
const noticeHost=document.createElement('div')
noticeHost.className='lang-snackbar'
noticeHost.setAttribute('role','status')
noticeHost.setAttribute('aria-live','polite')
noticeHost.hidden=true
document.body.append(noticeHost)
let snackbarTimer=null
function renderLangNotice(){
  if(snackbarTimer){clearTimeout(snackbarTimer);snackbarTimer=null}
  const missing=Boolean(selectedUi&&!explainReady.has(selectedUi))
  contributeNavBtn.hidden=!missing
  if(missing){
    contributeNavBtn.textContent=contributeCta[selectedUi]||'Want to contribute?'
    contributeNavBtn.title=contributeNavBtn.textContent
  }
  let dismissed=false
  try{dismissed=sessionStorage.getItem('polyglotta.langNoticeDismissed.'+selectedUi)==='1'}catch{}
  if(!missing||dismissed||state.lang!=='en'){
    noticeHost.hidden=true
    noticeHost.replaceChildren()
    return
  }
  noticeHost.hidden=false
  noticeHost.replaceChildren()
  const langName=allLocales[selectedUi]||selectedUi.toUpperCase()
  const msg=snackbarMessages[selectedUi]||('Explanations in '+langName+' ('+selectedUi.toUpperCase()+') are coming soon — showing English temporarily.')
  add(noticeHost,'span',msg)
  const cta=button(noticeHost,contributeCta[selectedUi]||'Want to contribute?',()=>{
    if(snackbarTimer){clearTimeout(snackbarTimer);snackbarTimer=null}
    noticeHost.hidden=true
    go('contribute')
  },'lang-snackbar-cta')
  cta.setAttribute('aria-label',contributeCta[selectedUi]||'Want to contribute?')
  const closeBtn=button(noticeHost,'×',()=>{
    if(snackbarTimer){clearTimeout(snackbarTimer);snackbarTimer=null}
    try{sessionStorage.setItem('polyglotta.langNoticeDismissed.'+selectedUi,'1')}catch{}
    noticeHost.hidden=true
  },'lang-snackbar-close')
  closeBtn.setAttribute('aria-label','Dismiss notice')
  snackbarTimer=setTimeout(()=>{
    noticeHost.hidden=true
    snackbarTimer=null
  },7000)
}
function persistSettings(){
  try{localStorage.setItem(settingsKey,JSON.stringify(settings))}catch{$('#warning').textContent=t('storage')}
  writeWindowFallback({theme:settings.theme})
}
function syncThemeFromStorage(){
  for(const key of Object.keys(settings))delete settings[key]
  Object.assign(settings,readReadingSettings())
  applyThemeUI()
}
window.addEventListener('pageshow',syncThemeFromStorage)
window.addEventListener('storage',syncThemeFromStorage)
function render() {
  langPicker.open=false
  applyThemeUI()
  renderLangPicker()
  renderLangNotice()
  syncCourseSwitcher()
  main.dataset.page=state.page
  main.dataset.agentPage=state.page
  document.documentElement.lang = selectedUi
  document.documentElement.dir = selectedUi === 'ar' ? 'rtl' : 'ltr'
  const skipEl=document.querySelector('.skip-link')
  if(skipEl)skipEl.textContent=SKIP_LINK_I18N[selectedUi]||SKIP_LINK_I18N.en
  document.documentElement.dataset.uiLang = selectedUi
  projLinkText.textContent = PROJECT_LABELS[selectedUi] || PROJECT_LABELS.it
  resLinkText.textContent = RESOURCES_LABELS[selectedUi] || RESOURCES_LABELS.it
  rulesLinkText.textContent = RULES_LABELS[selectedUi] || RULES_LABELS.it
  licenseLinkText.textContent = LICENSE_LABELS[selectedUi] || LICENSE_LABELS.it
  window.dispatchEvent(new CustomEvent('poliglotta:lang',{detail:selectedUi}))
  const onHub=state.page==='hub'
  const onMap=state.page==='map'
  const crumbCourse=$('.course-path a.languages')
  if(crumbCourse)crumbCourse.textContent=courseDisplayName()
  const crumbLevel=$('#crumb-level')
  if(crumbLevel){
    crumbLevel.textContent=level
    crumbLevel.disabled=onHub
    crumbLevel.className=onHub?'crumb-current':'crumb-link'
    if(onHub)crumbLevel.setAttribute('aria-current','page')
    else crumbLevel.removeAttribute('aria-current')
    crumbLevel.title=level
    crumbLevel.onclick=()=>{
      if(state.run && state.run.position===state.run.queue.length)delete state.run
      go('hub')
    }
    const secSep=$('#section-separator')
    const secBtn=$('#crumb-section')
    const showChapter=state.page==='lesson'||state.page==='scenario'
    if(secSep&&secBtn){
      const showSection=!onHub&&state.page!=='contribute'
      secSep.hidden=secBtn.hidden=!showSection
      if(showSection){
        const isVocab=state.page==='vocabulary'
        const isListen=state.page==='listening'
        const isAssessment=state.page==='assessments'||(state.page==='quiz'&&history.state?.from==='assessments')
        const isSearch=state.page==='search'
        const isScore=state.page==='scorecard'
        const isTools=state.page==='tools'
        secBtn.textContent=isAssessment?u('assessments'):isVocab?u('vocabShort'):isListen?u('listeningShort'):isSearch?u('search'):isScore?u('myProgress'):isTools?u('ankiBackup'):u('grammar')
        const atSectionRoot=(state.page==='assessments'||onMap||isVocab||isListen||isSearch||isScore||isTools)&&!showChapter
        secBtn.disabled=atSectionRoot
        secBtn.className=atSectionRoot?'crumb-current':'crumb-link'
        if(atSectionRoot)secBtn.setAttribute('aria-current','page')
        else secBtn.removeAttribute('aria-current')
        secBtn.onclick=()=>go(isAssessment?'assessments':isVocab?'vocabulary':isListen?'listening':isSearch?'search':isScore?'scorecard':isTools?'tools':'map')
      }
    }
    const trail=$('#crumb-chapter')
    trail.hidden=$('#chapter-separator').hidden=!showChapter
    if(!trail.hidden){
      trail.className='crumb-current'
      trail.setAttribute('aria-current','page')
      const chapter=state.page==='scenario'?state.scenario?.chapter:data.path.find(x=>x.slug===state.slug)?.chapter
      if(chapter&&chapters.has(chapter)){
        trail.textContent=title(chapter)
        trail.onclick=()=>{
          if(state.run && state.run.position===state.run.queue.length)delete state.run
          go('map')
          const target=document.getElementById('chapter-'+chapters.get(chapter)[0].slug)
          target?.focus()
          target?.scrollIntoView({block:'center'})
        }
      }
    } else {
      trail.removeAttribute('aria-current')
      trail.className=''
    }
  }
  window.dispatchEvent(new Event('poliglotta:viewchange'))
  main.replaceChildren()
  main.className=['hub','map','vocabulary','listening','assessments','scorecard','tools','contribute','search'].includes(state.page)?'':'reading'
  if (state.page==='lesson') read()
  else if (state.page==='quiz') quiz()
  else if(state.page==='scenario'&&data.scenarios[state.scenario?.chapter]) scenario()
  else if(state.page==='scorecard') scorecard()
  else if(state.page==='tools') tools()
  else if(state.page==='contribute') contribute()
  else if(state.page==='search') searchView()
  else if(state.page==='vocabulary') vocabularyView()
  else if(state.page==='listening') listeningView()
  else if(state.page==='assessments') renderAssessmentsView(hubCtx())
  else if(state.page==='map') map()
  else levelHub()
  if(state.page==='quiz'){
    const ref=state.run.queue[state.run.position]
    if(ref)suggest(ref.id||ref.slug+'-exam-'+ref.index)
  }
  if(state.page==='scenario'){
    const slug=state.scenario.application
    suggest(slug?slug+'-apply':data.scenarios[state.scenario.chapter].slug+'-scenario')
  }
  const h = $('h1')
  if(h){
    h.tabIndex=-1
    if (didInitialRender && !main.contains(document.activeElement)) h.focus({preventScroll:true})
  }
  didInitialRender=true
  window.scrollTo(0,0)
  save()
}
let didInitialRender=false
function openShortcutsDialog(){
  const existing=document.querySelector('.pg-shortcuts-dialog')
  if(existing){existing.close();return}
  const trigger=document.activeElement
  const isIt=(typeof ui==='string'?ui:document.documentElement.lang||'it').toLowerCase().startsWith('it')
  const dlg=document.createElement('dialog')
  dlg.className='pg-shortcuts-dialog'
  dlg.setAttribute('aria-label',isIt?'Scorciatoie da tastiera':'Keyboard shortcuts')
  el(dlg,'h2',isIt?'Scorciatoie da tastiera':'Keyboard shortcuts')
  const list=el(dlg,'div','','pg-shortcuts-list')
  const rows=isIt?[
    ['/  ·  Ctrl/Cmd+K','Apri la ricerca'],
    ['?','Mostra o chiudi questa guida'],
    ['Esc','Chiudi finestre, ricerca o tooltip'],
    ['Tab','Salta al contenuto o sposta il focus'],
  ]:[
    ['/  ·  Ctrl/Cmd+K','Open search'],
    ['?','Toggle this shortcut guide'],
    ['Esc','Close dialogs, search, or tooltips'],
    ['Tab','Skip to main content or move focus'],
  ]
  for(const [keys,desc] of rows){
    const row=el(list,'div','','pg-shortcuts-row')
    el(row,'kbd',keys)
    el(row,'span',desc)
  }
  const closeBtn=el(dlg,'button',isIt?'Chiudi':'Close','pg-btn pg-btn-primary')
  closeBtn.type='button'
  closeBtn.onclick=()=>dlg.close()
  const releaseTrap=trapFocus(dlg,trigger)
  dlg.addEventListener('close',()=>{releaseTrap();dlg.remove()})
  document.body.append(dlg)
  if(typeof dlg.showModal==='function')dlg.showModal()
  else dlg.setAttribute('open','')
  closeBtn.focus()
}
document.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){
    if(data.curriculum.length){e.preventDefault();go('search')}
    return
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const tag=(e.target&&e.target.tagName)||''
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||e.target?.isContentEditable)return
  if(e.key==='?'){
    e.preventDefault()
    openShortcutsDialog()
    return
  }
  if(e.key==='/'&&data.curriculum.length){
    e.preventDefault()
    go('search')
  }
})
if(resetSession)$('#warning').textContent=t('updated')
if('scrollRestoration' in history)history.scrollRestoration='manual'
const params=new URLSearchParams(location.search)
const target=location.hash.slice(1)
const view=params.get('view')||target
const subpath=isHttp&&levelBasePath?location.pathname.slice(levelBasePath.length):fileSection?'/'+fileSection+'/':''
const parsedSub=parseLevelSubpath(subpath,routeCtx)
if(params.has('exercise')&&findExercise(params.get('exercise'))){
  openExercise(findExercise(params.get('exercise')))
}else if(params.get('start')==='1'){
  const credited=new Set(placementRow()?.credited)
  const first=studyPath.find(x=>!state.scores[x.slug]&&!credited.has(x.slug))||studyPath[0]
  if(first)go('lesson',first.slug)
  else go('map')
}else if(parsedSub){
  if(parsedSub.page==='scenario'&&parsedSub.chapter){
    state.scenario={chapter:parsedSub.chapter,flip:false,...(parsedSub.application?{application:parsedSub.application}:{})}
    state.page='scenario'
    render()
  }else{
    go(parsedSub.page,parsedSub.slug||state.slug)
  }
}else if(['hub','vocabulary','listening','assessments','map','grammar','scorecard','search','tools','contribute'].includes(view)){
  go(view==='grammar'?'map':view)
}else if(Object.hasOwn(data.en,target))go('lesson',target)
else render()
const initUrl=routeUrl(state)
if(initUrl)history.replaceState({...levelRoute(state),from:history.state?.from},'',initUrl)
else history.replaceState({...levelRoute(state),from:history.state?.from},'',location.pathname)
routing=true
requestAnimationFrame(()=>window.scrollTo(0,0))
