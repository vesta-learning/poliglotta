import {chapterStages} from './stages.js'
import {finalQueue,finalSize} from './assessment.js'
import {readingDock} from '../ui/reading-dock.js'
import {journal, downloadJSON} from './contributions.js'
import {calendar,completeSession} from './rotation.js'
import {studyReport,observe,evidence} from './scorecard.js'
import {practice, chunks, backup, mergeProgress, reviewQueue} from './session.js'
import {correggi} from '@poliglotta/core'

const $ = selector => document.querySelector(selector)
const main = $('main')
const data = JSON.parse($('#data').textContent)
const chapters = Map.groupBy(data.path, item => item.chapter)
const level=data.level
const code=level.toLowerCase()
const chapterNames = data.chapterNames || ['Introductions','Objects','Habits','Conversation','People and things','Home and shopping','A day in your life','Actions']
const names = Object.fromEntries([...chapters.keys()].map((name,i) => [name,chapterNames[i]]))
const stages=chapterStages(chapters,data.en,data.chapterMeta)
const displayOrder=stages.flatMap(([,entries])=>entries.map(e=>e.chapter))
const studyPath=displayOrder.flatMap(chapter=>chapters.get(chapter))
const key = 'polyglotta.studio.'+code+'.v1'
function readWindowFallback(){
  if(location.protocol!=='file:'||!window.name.startsWith('poliglotta:'))return {}
  try{return JSON.parse(window.name.slice(11))||{}}catch{return {}}
}
function writeWindowFallback(patch){
  if(location.protocol!=='file:')return
  try{
    window.name='poliglotta:'+JSON.stringify({...readWindowFallback(),...patch})
  }catch{}
}
const explainKey='polyglotta.explain.en.v1'
function readRawUi(){
  let u=''
  try{u=localStorage.getItem('polyglotta.ui')||''}catch{}
  if(!u)u=readWindowFallback().ui||''
  return u
}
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
const explainReady = new Set(['it', 'en'])
const browserLang = (navigator.language || 'en').split('-')[0].toLowerCase()
const initialRawUi = readRawUi()
let selectedUi = initialRawUi && Object.hasOwn(allLocales, initialRawUi)
  ? initialRawUi
  : Object.hasOwn(allLocales, browserLang)
    ? browserLang
    : 'en'
const resolvedExplain = explainReady.has(selectedUi) ? selectedUi : 'en'
let state = {lang:resolvedExplain, page:'map', scores:{}, attempts:{}, tests:{}}
let raw,blocked=false
try {
  raw=localStorage.getItem(key)
  const saved = JSON.parse(raw)
  if (saved && saved.version === JSON.stringify(data.path)) {
    state = saved
  }
  else if(raw!==null)blocked=true
} catch {blocked=true}
// Always keep displayed language in sync with the active UI/explanation selection.
state.lang = resolvedExplain
state.pending ??= []
state.applications ??= {}
const resetSession=state.run && (state.run.revision ? state.run.revision!==data.quizRevision : level!=='A1')
if(resetSession){
  delete state.run
  state.page='map'
}
const t = key => data.ui[state.lang][key].replace('{level}',level).replace('{chapters}',chapters.size)
const title = chapter => state.lang==='it'?chapter:(names[chapter]||chapter)
const lesson = slug => data[state.lang][slug]
function save() {
  state.version = JSON.stringify(data.path)
  try {
    if(blocked||localStorage.getItem(key)!==raw){$('#warning').textContent=t('collision');return}
    const next=JSON.stringify(state)
    localStorage.setItem(key,next)
    raw=next
    localStorage.setItem('polyglotta.last.v1',JSON.stringify({level:code}))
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
const votesKey='polyglotta.votes.v1'
const defaultApiOrigin='https://admin.poliglotta.org'
function readVotes(){
  try{
    const parsed=JSON.parse(localStorage.getItem(votesKey)||'{}')
    return parsed && typeof parsed==='object' && !Array.isArray(parsed)?parsed:{}
  }catch{return {}}
}
function saveVotes(votes){
  try{localStorage.setItem(votesKey,JSON.stringify(votes))}catch{}
}
function readSessionToken(){
  try{
    const parsed=JSON.parse(localStorage.getItem('polyglotta.session.v1')||'null')
    if(!parsed||typeof parsed.token!=='string'||!parsed.token)return ''
    const exp=parsed.expiresAt||parsed.expires_at
    if(exp&&Number.isFinite(Date.parse(exp))&&Date.parse(exp)<=Date.now())return ''
    return parsed.token
  }catch{return ''}
}
function getApiOrigin(){
  try{
    const custom=(localStorage.getItem('polyglotta.apiOrigin')||'').trim()
    if(custom&&/^https?:\/\//i.test(custom))return custom.replace(/\/+$/,'')
  }catch{}
  if(typeof location!=='undefined'&&(location.hostname==='127.0.0.1'||location.hostname==='localhost'))return 'http://127.0.0.1:8791'
  return defaultApiOrigin
}
function sendVote(recordId,vote,rating){
  const token=readSessionToken()
  if(!token||typeof fetch!=='function')return
  const payload={record_id:recordId,vote}
  if(typeof rating==='number')payload.rating=rating
  fetch(getApiOrigin()+'/api/votes',{
    method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},
    body:JSON.stringify(payload)
  }).catch(()=>{})
}
function voteBar(recordId,container){
  if(!recordId||!container)return null
  const it=state.lang==='it'
  const wrap=add(container,'div','','vote-bar')
  wrap.setAttribute('role','group')
  wrap.setAttribute('aria-label',it?'Valuta questa lezione':'Rate this lesson')
  const choices=[
    {score:5,vote:'good',cls:'vote-5',label:it?'Molto utile':'Very useful'},
    {score:4,vote:'good',cls:'vote-4',label:it?'Utile':'Useful'},
    {score:3,vote:'neutral',cls:'vote-3',label:it?'Neutro':'Neutral'},
    {score:2,vote:'bad',cls:'vote-2',label:it?'Confuso':'Confusing'},
    {score:1,vote:'bad',cls:'vote-1',label:it?'Molto confuso':'Very confusing'},
  ]
  const btns=choices.map(ch=>({ch,el:button(wrap,ch.label,()=>pick(ch),'vote-btn '+ch.cls)}))
  function normalize(entry){
    if(entry&&typeof entry==='object'&&typeof entry.rating==='number')return entry.rating
    if(entry==='good')return 4
    if(entry==='bad')return 2
    if(entry==='neutral')return 3
    return 0
  }
  function sync(activeScore){
    for(const {ch,el} of btns){
      const active=ch.score===activeScore
      el.classList.toggle('is-active',active)
      el.setAttribute('aria-pressed',String(active))
    }
  }
  function pick(ch){
    const votes=readVotes()
    votes[recordId]={vote:ch.vote,rating:ch.score}
    saveVotes(votes)
    sync(ch.score)
    sendVote(recordId,ch.vote,ch.score)
  }
  sync(normalize(readVotes()[recordId]))
  return wrap
}
function shareButton(shareTitle,shareText){
  const it=state.lang==='it'
  const idleLabel=it?'Condividi':'Share'
  const copiedLabel=it?'Link copiato!':'Copied!'
  const b=document.createElement('button')
  b.type='button'
  b.className='share-btn'
  b.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['circle',{cx:'18',cy:'5',r:'3'}],
    ['circle',{cx:'6',cy:'12',r:'3'}],
    ['circle',{cx:'18',cy:'19',r:'3'}],
    ['line',{x1:'8.59',y1:'13.51',x2:'15.42',y2:'17.49'}],
    ['line',{x1:'15.41',y1:'6.51',x2:'8.59',y2:'10.49'}],
  ]))
  const label=add(b,'span',idleLabel)
  let resetTimer=0
  function flashCopied(){
    label.textContent=copiedLabel
    b.classList.add('is-copied')
    if(resetTimer)clearTimeout(resetTimer)
    resetTimer=setTimeout(()=>{
      label.textContent=idleLabel
      b.classList.remove('is-copied')
    },2200)
  }
  b.onclick=async()=>{
    const url=location.href
    if(typeof navigator.share==='function'){
      try{
        await navigator.share({title:shareTitle,text:shareText,url})
        return
      }catch(err){
        if(err&&err.name==='AbortError')return
      }
    }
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
  return b
}
window.addEventListener('poliglotta:session',()=>document.querySelectorAll('[data-send-idea]').forEach(b=>b.refresh()))
function suggest(id){
  const revision=data.revisions[id]
  if(!revision)return
  const it=state.lang==='it'
  const panel=line('details','','contribution')
  add(panel,'summary',t('suggest'))
  panel.ontoggle=()=>{
    if(panel.open){
      requestAnimationFrame(()=>panel.scrollIntoView({behavior:'smooth',block:'center'}))
    }
  }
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
        body:JSON.stringify({domandaId:id,messaggio:'[EN · '+state.lang+' · '+revision+'] '+text})
      })
      if(response.status===401)window.poliglottaOpenAccount('login')
      if(!response.ok||!(await response.json()).success)throw Error()
      sent=text
      status.textContent=it?'Inviata alla redazione':'Sent to editors'
    }catch{
      status.textContent=it?'Invio fallito. Riprova.':'Could not send. Try again.'
    }finally{busy=false;refresh()}
  },'primary')
  function refresh(){
    const auth=!!readSessionToken()
    send.textContent=auth?(it?'Invia':'Send'):(it?'Invia · Accedi o registrati':'Send · Sign in or register')
    send.disabled=busy||(auth&&(!input.value.trim()||input.value.trim()===sent))
  }
  send.dataset.sendIdea=''
  send.refresh=refresh
  refresh()
  const exp=button(bar,'',exportIdeas,'contribution-export')
  exp.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}],
  ]))
  add(exp,'span',it?'Esporta contributi':'Export contributions')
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
const ghLink=add(footerLinks,'a','','footer-link')
ghLink.href='https://github.com/vesta-learning/poliglotta'
ghLink.target='_blank';ghLink.rel='noopener noreferrer'
ghLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'currentColor'},[['path',{d:'M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z'}]]))
add(ghLink,'span','Poliglotta · GitHub')
const dlLink=add(footerLinks,'a','','footer-link')
dlLink.href='../../downloads/index.html?level='+code
dlLink.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'},[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]]))
add(dlLink,'span','Download & Dataset')
const footerActions=add(downloads,'div','','footer-actions')
const snapshot=button(footerActions,'',()=>exportFile('polyglotta-'+code+'.json',backup(state,code),'application/json'))
snapshot.className='download'

function go(page,slug=state.slug) {
  state.page = page
  state.slug = slug
  render()
}
function shuffle(items) {
  const copy = items.slice()
  for (let i=copy.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1))
    ;[copy[i],copy[j]] = [copy[j],copy[i]]
  }
  return copy
}
function syllabus() {
  const panel = line('details')
  panel.lang = 'it'
  add(panel,'summary','Curriculum A1–C2 · Italiano')
  add(panel,'p','Piano editoriale di grammatica. Gli esempi illustrano gli obiettivi. Apri una lezione per studiarla nel suo livello.')
  const filters = add(panel,'div','','actions')
  const select = add(filters,'select')
  select.setAttribute('aria-label','Livello')
  add(select,'option','Tutti i livelli').value=''
  for (const level of new Set(data.curriculum.map(row=>row.level))) add(select,'option',level)
  const search = add(filters,'input')
  search.type='search'
  search.placeholder='Cerca una regola, un esempio o un prerequisito'
  search.setAttribute('aria-label','Cerca nel curriculum')
  const summary=add(panel,'p')
  summary.setAttribute('role','status')
  const results=add(panel,'div')
  const catalog=new Map(data.curriculum.map(row=>[row.slug,row]))
  function filter() {
    const term = search.value.trim().toLowerCase()
    const matches=data.curriculum.filter(r=>(!select.value||r.level===select.value) &&
      [r.chapter,r.objective,r.example,r.slug,r.prerequisites].join(' ').toLowerCase().includes(term))
    summary.textContent=matches.length+' / '+data.curriculum.length+' obiettivi'
    results.replaceChildren()
    for (const [chapter, rows] of Map.groupBy(matches,r=>r.level+' · '+r.chapter)) {
      const group=add(results,'details')
      group.open=!!term || !!select.value
      add(group,'summary',chapter+' ('+rows.length+')')
      for (const row of rows) {
        const card=add(group,'section')
        if (row.level===level) button(card,row.objective,()=>go('lesson',row.slug),'link')
        else add(card,'a',row.objective).href=lessonUrl(row)
        add(card,'p',row.example).lang='en'
        if (row.prerequisites) add(card,'div','Prima · '+row.prerequisites.split(' ').map(id=>catalog.get(id).objective).join(' · '))
        add(card,'small','Confronto · '+row.evidence)
      }
    }
  }
  panel.ontoggle=()=>{if (panel.open && !summary.textContent) filter()}
  search.oninput=select.onchange=filter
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

  const topbar=line('div','','lesson-topbar')
  const topbarMeta=add(topbar,'div','','lesson-topbar-meta')
  topbarMeta.append(shareButton(
    'Poliglotta · '+level+' · '+t('scorecard'),
    it?done+' su '+total+' lezioni completate in Inglese '+level+'.':done+' of '+total+' lessons completed in English '+level+'.'
  ))
  add(topbarMeta,'span',t('scorecard'),'lesson-pill')

  const placement=placementRow()
  const guide=line('section','','map-progress-card')
  add(guide,'p',it?'Il cerchio conta le lezioni praticate. Il primo tentativo misura la precisione iniziale. Ripeti a distanza per verificare cosa ricordi.':'The ring counts lessons practised. First attempts show initial accuracy. Try again later to check retention.')
  if(placement){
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
  if(stats.action==='resume') button(heroActions,t('resume'),()=>go('quiz'),'primary')
  if(stats.action==='review') button(heroActions,t('retry'),()=>start('review'),'primary')
  if(stats.action==='scheduled')button(heroActions,t('due')+' · '+stats.rotation.due.length,()=>start('scheduled'),'primary')
  if(stats.action==='chapter') button(heroActions,t('chapter')+' · '+title(stats.ready),()=>start('chapter',stats.ready),'primary')
  if(stats.action==='lesson') button(heroActions,t('study')+' · '+lesson(stats.next).title,()=>go('lesson',stats.next),'primary')
  if(stats.action==='final') button(heroActions,t('final'),()=>start('final'),'primary')
  if(stats.action==='done') add(heroActions,'span',t('done'),'sc-badge sc-badge-good')
  if(state.tests.final) add(heroActions,'span',t('last')+' · '+state.tests.final,'sc-badge')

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
  const topbar=line('div','','lesson-topbar')
  add(topbar,'span','Anki & Backup','lesson-pill')

  const head=line('div','','tools-head')
  add(head,'div',t('level'),'meta')
  add(head,'h1',it?'Anki e backup dei progressi':'Anki & progress backup')
  add(head,'p',it
    ?'Esporta le regole per studiarle con Anki oppure salva e ripristina i tuoi progressi locali.'
    :'Export rules for Anki spaced repetition, or save and restore your local study progress.')

  const grid=line('div','','tools-grid')

  // Card 1: Anki export — interactive flip card revealing the Note Type example on click
  const ankiCard=add(grid,'section','','tools-card anki-flip-card')
  const ankiInner=add(ankiCard,'div','','anki-flip-inner')
  const front=add(ankiInner,'div','','anki-face anki-face-front')
  const back=add(ankiInner,'div','','anki-face anki-face-back')
  const setFlipped=(next)=>{
    ankiCard.classList.toggle('is-flipped',next)
    ankiCard.dataset.flipped=String(next)
  }
  setFlipped(false)
  ankiCard.addEventListener('click',(e)=>{
    if(e.target.closest('button, a, input, select, label'))return
    setFlipped(!ankiCard.classList.contains('is-flipped'))
  })

  const ankiTitle=add(front,'div','','tools-card-head')
  ankiTitle.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['path',{d:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20'}],['path',{d:'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'}]]))
  add(ankiTitle,'h2',it?'Esporta regole per Anki (TSV)':'Export rules for Anki (TSV)')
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
  btnIcon(ankiActions,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],
    it?'Scarica mazzo Anki · '+level+' (TSV)':'Download Anki deck · '+level+' (TSV)',
    ()=>download(),'primary')
  button(ankiActions,it?'Anteprima Note Type ↻':'Preview Note Type ↻',()=>setFlipped(true),'anki-flip-btn')

  const sampleSlug=data.path[0].slug
  const sampleInfo=lesson(sampleSlug)
  const previewHead=add(back,'div','','anki-preview-head anki-back-head')
  add(previewHead,'strong',it?'Tipo di nota · Esempio':'Note type · Example')
  button(previewHead,it?'← Torna all’export':'← Back to export',()=>setFlipped(false),'anki-flip-btn')
  const sampleBack=sampleInfo.corpo.replace(/^>\s*/gm,'').replace(/\s+/g,' ').trim()
  const truncatedBack=sampleBack.length>200?sampleBack.slice(0,200).trimEnd()+'…':sampleBack
  const previewFields=[
    ['Field 1 · ID','en-'+code+'-'+sampleSlug+'-'+state.lang,'is-meta'],
    ['Field 2 · '+(it?'Fronte':'Front'),sampleInfo.title,'is-body'],
    ['Field 3 · '+(it?'Retro':'Back'),truncatedBack,'is-body'],
    ['Field 4 · '+(it?'Tag':'Tags'),'Poliglotta::English::'+level+'::'+sampleSlug,'is-meta'],
  ]
  const fieldGrid=add(back,'div','','anki-field-grid')
  for(const [label,val,valCls] of previewFields){
    const row=add(fieldGrid,'div','','anki-field')
    add(row,'span',label,'anki-field-label')
    add(row,'div',val,'anki-field-val '+valCls)
  }

  // Card 2: Personal progress backup & cloud sync (structured in 2 clean subsections)
  const bak=add(grid,'section','','tools-card')
  const bakTitle=add(bak,'div','','tools-card-head')
  bakTitle.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['ellipse',{cx:'12',cy:'5',rx:'8',ry:'3'}],['path',{d:'M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3'}]]))
  add(bakTitle,'h2',it?'Backup dei progressi':'Progress backup')
  add(bak,'p',it?'Salva punteggi, tentativi e ripassi di questo livello in JSON. I punteggi locali hanno precedenza. Sono esclusi test in corso, placement e bozze.':'Save scores, attempts and reviews for this level as JSON. Local scores take precedence. Active tests, placement and drafts are excluded.')

  const localSub=add(bak,'div','','tools-subsection')
  add(localSub,'span',it?'Backup locale (JSON)':'Local backup (JSON)','tools-sub-kicker')
  const bakActions=add(localSub,'div','','actions')
  btnIcon(bakActions,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],
    it?'Esporta backup '+level+' (JSON)':'Export '+level+' backup (JSON)',
    ()=>exportFile('poliglotta-'+code+'.json',backup(state,code),'application/json'),'primary')
  const input=add(bakActions,'input')
  input.type='file';input.accept='.json';input.hidden=true
  btnIcon(bakActions,[['path',{d:'M12 21V9m-5 5 5-5 5 5M4 5h16'}]],t('import'),()=>input.click())
  btnIcon(bakActions,[['path',{d:'M18 20V10M12 20V4M6 20v-6'}]],t('statsDump'),()=>downloadJSON('stats-'+code,{
    format:'polyglotta-study-1',level,revision:data.quizRevision,
    rows:data.path.flatMap(({slug})=>data.en[slug].questions.map(({id,family})=>({
      slug,id,revision:data.revisions[id],family:family||id,attempts:state.attempts[id]||0,firstCorrect:state.first?.[id]?.ok??null
    })))
  }))
  if(ideas.read().length)button(bakActions,t('exportIdeas'),exportIdeas)
  const status=add(localSub,'p','','tools-status')
  status.setAttribute('role','status')
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    try{
      if(file.size>4000000)throw Error()
      const progress=await file.text()
      state=mergeProgress(state,progress,data.path,data.en,code)
      render()
      go('tools')
      const s=main.querySelector('.tools-status')
      if(s)s.textContent=t('imported')
    }catch{status.textContent=t('invalid')}
    input.value=''
  }

  const cloudSub=add(bak,'div','','tools-subsection')
  add(cloudSub,'span',it?'Cloud & Open Source':'Cloud & Open Source','tools-sub-kicker')
  const cloudRow=add(cloudSub,'div','','tools-cloud-row')
  button(cloudRow,it?'Account e sincronizzazione':'Account & Cloud Sync',()=>{
    if(typeof window.poliglottaOpenAccount==='function')window.poliglottaOpenAccount()
  },'tools-sync-btn')
  const repoBtn=add(cloudRow,'a','','tools-repo-btn')
  repoBtn.href='https://github.com/vesta-learning/poliglotta/tree/main/content'
  repoBtn.target='_blank';repoBtn.rel='noopener noreferrer'
  repoBtn.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'currentColor'},[['path',{d:'M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z'}]]))
  add(repoBtn,'span',it?'Apri contenuti su GitHub':'Open content on GitHub')
}

function placementRow(){
  try{return JSON.parse(localStorage.getItem('polyglotta.placement.en.v1'))?.results.find(r=>r.level===level)}catch{}
}
function contribute(){
  const langName=allLocales[selectedUi]||selectedUi.toUpperCase()
  const top=line('div','','actions')
  button(top,'← '+u('learningPath'),()=>go('map'))
  const head=line('div','','tools-head')
  add(head,'h1',contributeCta[selectedUi]||'Want to contribute?')
  add(head,'p',u('cIntro').replace('{lang}',langName))
  const openAuth=()=>{
    if(typeof window.poliglottaOpenAccount==='function')window.poliglottaOpenAccount('register')
  }
  const grid=line('div','','contribute-grid')

  const manual=add(grid,'section','','tools-card contribute-card')
  add(manual,'span',u('cManualTag'),'lesson-pill')
  add(manual,'h2',u('cManualTitle'))
  const mList=add(manual,'ol','','tools-steps')
  for(const step of u('cManualSteps'))add(mList,'li',step)
  button(manual,u('cManualCta'),openAuth,'primary')

  const llm=add(grid,'section','','tools-card contribute-card')
  add(llm,'span',u('cLlmTag'),'lesson-pill')
  add(llm,'h2',u('cLlmTitle'))
  const lList=add(llm,'ol','','tools-steps')
  for(const step of u('cLlmSteps'))add(lList,'li',step)
  button(llm,u('cLlmCta'),openAuth,'primary')
}

function map() {
  const it=state.lang==='it'
  const isUntranslated=Boolean(selectedUi&&!explainReady.has(selectedUi))
  const missText=missingLabel[selectedUi]||'Translation missing'
  const placement=placementRow()
  const credited=new Set(placement?.credited)
  const covered=x=>state.scores[x.slug]||credited.has(x.slug)
  const done = data.path.filter(covered).length
  const total = data.path.length
  const pct = total?Math.round((done/total)*100):0

  const mast=line('div','','map-hero')
  add(mast,'h1',t('intro'))

  const actionBar=add(mast,'div','','map-action-bar')
  const prevSlot=add(actionBar,'div','','map-rail-prev')
  const rails=document.querySelector('nav.level-rails')
  const prevLink=rails?.querySelector('a[rel="prev"]')
  if(prevLink){
    const c=prevLink.cloneNode(true)
    c.className='map-rail-btn'
    prevSlot.append(c)
  }

  const buttons = add(actionBar,'div','','actions map-actions-center')
  const next=studyPath.find(x=>!covered(x))
  if (state.run){
    const b=btnIcon(buttons,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],u('resume'),()=>go('quiz'),'primary')
    b.dataset.agentAction='resume'
  } else if (next){
    const nextLabel=isUntranslated?('⚑ '+missText):(u('study')+' · '+lesson(next.slug).title)
    const b=btnIcon(buttons,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],nextLabel,()=>go('lesson',next.slug),'primary')
    b.dataset.agentAction='study-next'
  }
  const progBtn=btnIcon(buttons,[['path',{d:'M18 20V10M12 20V4M6 20v-6'}]],u('myProgress'),()=>go('scorecard'))
  progBtn.dataset.agentAction='open-progress'
  const toolsBtn=btnIcon(buttons,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],u('ankiBackup'),()=>go('tools'))
  toolsBtn.dataset.agentAction='open-tools'
  btnIcon(buttons,[['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M9 12l2 2 4-4'}]],u('finalTest')+' · '+finalSize(total),()=>start('final'))
  if (state.pending.length) button(buttons,t('retry')+' · '+state.pending.length,()=>start('review'))
  const due=calendar(state.schedule,state.pending).due
  if(due.length)button(buttons,t('due')+' · '+due.length,()=>start('scheduled'))

  const nextSlot=add(actionBar,'div','','map-rail-next')
  const nextLink=rails?.querySelector('a[rel="next"]')
  if(nextLink){
    const c=nextLink.cloneNode(true)
    c.className='map-rail-btn'
    nextSlot.append(c)
  }

  // Prominent full-width progress bar card
  const barCard=add(mast,'div','','map-progress-card')
  const barTop=add(barCard,'div','','map-progress-top')
  add(barTop,'span',done+' / '+total+' '+(credited.size?u('lessonsCovered'):u('lessonsPractised'))+' · '+chapters.size+' '+u('chapters'))
  add(barTop,'strong',pct+'%','map-progress-pct')
  const track=add(barCard,'div','','sc-bar-track map-bar-track')
  const fill=add(track,'div','','sc-bar-fill')
  fill.style.width=pct+'%'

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
    const isTriple=entries.length===3
    const grid=add(stage,'div','','chapters-grid'+(entries.length===1?' single':isTriple?' triple':''))
    entries.forEach(({chapter,deps}, idx)=>{
      const items=chapters.get(chapter)
      const chDone=items.filter(covered).length
      const chPct=items.length?Math.round((chDone/items.length)*100):0
      const chNum=String(displayOrder.indexOf(chapter)+1).padStart(2,'0')
      const card=add(grid,'section','','chapter-card'+(isTriple&&idx===2?' span-two':''))
      card.dataset.agentId='chapter-'+chNum

      const cHead=add(card,'div','','chapter-card-head')
      const cTitle=add(cHead,'div','','chapter-card-title')
      add(cTitle,'span',chNum,'chapter-num')
      const chLabel=isUntranslated?('⚑ '+missText):title(chapter)
      const heading=add(cTitle,'h2',chLabel,isUntranslated?'missing':'')
      if(isUntranslated)heading.title=title(chapter)+' ('+selectedUi.toUpperCase()+')'
      heading.id='chapter-'+items[0].slug
      heading.tabIndex=-1
      headings.set(chapter,heading)
      add(cHead,'span',chDone+' / '+items.length+' · '+chPct+'%','chapter-count')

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
      button(foot,u('inContext'),()=>{
        state.scenario={chapter,flip:Math.random()<0.5}
        go('scenario')
      },'chapter-foot-btn')
      button(foot,u('chapterTest')+' · '+(items.length*2),()=>start('chapter',chapter),'chapter-foot-btn')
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
function apply(slug){
  const chapter=data.path.find(row=>row.slug===slug).chapter
  state.scenario={chapter,application:slug,revision:data.applications[slug].revision,flip:Math.random()<0.5}
  go('scenario',slug)
}
function scenario(){
  const target=state.scenario.application
  const item=target?data.applications[target]:data.scenarios[state.scenario.chapter]
  if(target&&state.scenario.revision!==item.revision){
    state.scenario.revision=item.revision
    delete state.scenario.choice
  }
  const {slug,prompt,answer,alternative}=item
  const options=state.scenario.flip?[alternative,answer]:[answer,alternative]
  line('div',level+' · '+title(state.scenario.chapter),'meta')
  line('h1',t(target?'application':'scenario'))
  line('p',t(target?'applyInfo':'unscored'))
  line('p',prompt,'sentence').lang='en'
  const choices=actions()
  const selected=state.scenario.choice
  for(const option of options){
    const b=button(choices,option,()=>{
      state.scenario.choice=option
      if(target)state.applications[slug]={revision:item.revision,ok:option===answer}
      render()
    },'option')
    b.lang='en'
    b.disabled=!!selected
  }
  if(selected){
    line('p',(selected===answer?t('correct'):t('review'))+' · '+selected,selected===answer?'good':'bad')
    line('blockquote',prompt.replace('___',answer)).lang='en'
    line('p',item[state.lang])
    button(main,lesson(slug).title,()=>go('lesson',slug),'link')
  }
  const nav=actions()
  if(target){
    if(!selected)button(nav,lesson(slug).title,()=>go('lesson',slug))
    button(nav,t('scorecard'),()=>go('scorecard'))
  }
  button(nav,t('map'),()=>go('map'))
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
  add(solution,'blockquote',card.model).lang='en'
  add(solution,'p',card.writingNotes[state.lang]).lang=state.lang
}
function read() {
  const slug = state.slug
  const info = lesson(slug)
  const pos = studyPath.findIndex(item => item.slug === slug)
  const chapterName = studyPath[pos].chapter
  const chapterLessons = chapters.get(chapterName)
  const chapterDone = chapterLessons.filter(item => state.scores[item.slug]).length

  const topbar = line('div','','lesson-topbar')
  const topbarMeta = add(topbar,'div','','lesson-topbar-meta')
  topbarMeta.append(shareButton(
    'Poliglotta · '+level+' · '+info.title,
    state.lang==='it'?'Studia "'+info.title+'" in Inglese '+level+' su Poliglotta.':'Study "'+info.title+'" in English '+level+' on Poliglotta.'
  ))
  const countText = state.lang==='it'
    ? 'Lezione '+(pos+1)+' di '+data.path.length
    : 'Lesson '+(pos+1)+' of '+data.path.length
  add(topbarMeta,'span',countText,'lesson-pill')

  const layout = line('div','','lesson-layout')
  const sidebar = add(layout,'aside','','lesson-sidebar')
  const toc = add(sidebar,'details','','lesson-toc')
  toc.open = window.matchMedia('(min-width: 56.01rem)').matches
  const tocSummary = add(toc,'summary')
  add(tocSummary,'span',title(chapterName))
  add(tocSummary,'span',chapterDone+' / '+chapterLessons.length,'lesson-toc-count')
  const tocList = add(toc,'div','','lesson-toc-list')
  chapterLessons.forEach((item, idx) => {
    const jump = button(tocList,'',()=>go('lesson',item.slug),'lesson-toc-item')
    add(jump,'span',String(idx+1).padStart(2,'0'),'lesson-toc-num')
    add(jump,'span',lesson(item.slug).title)
    add(jump,'span',state.scores[item.slug]?'✓':'','lesson-toc-done')
    if(item.slug===slug)jump.setAttribute('aria-current','page')
  })

  const article = add(layout,'article','','lesson-article')
  add(article,'h1',info.title)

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

  const blocks = info.corpo.trim().split(/\n\n+/).map(p=>p.trim()).filter(Boolean)
  let sawLead = false
  let sawExampleHeading = false
  for(let i=0;i<blocks.length;i++){
    const block = blocks[i]
    if(block.startsWith('> ')){
      if(!sawExampleHeading){
        add(article,'div',state.lang==='it'?'Esempi commentati':'Examples','lesson-examples-heading')
        sawExampleHeading=true
      }
      const card = add(article,'div','','example-card')
      const row = add(card,'div','','example-card-en')
      add(row,'span',block.slice(2)).lang='en'
      add(row,'span','EN','example-card-badge')
      if(blocks[i+1] && !blocks[i+1].startsWith('> ')){
        const note=add(card,'p',blocks[i+1],'example-card-note')
        const hide=state.lang==='it'?'Nascondi spiegazione':'Hide explanation'
        const show=state.lang==='it'?'Perché?':'Why?'
        const toggle=button(row,hide,()=>{
          note.hidden=!note.hidden
          toggle.textContent=note.hidden?show:hide
          toggle.setAttribute('aria-expanded',String(!note.hidden))
        })
        toggle.setAttribute('aria-expanded','true')
        i++
      }
    }else if(!sawLead){
      add(article,'p',block,'lesson-lead')
      sawLead=true
    }else{
      add(article,'p',block,'lesson-paragraph')
    }
  }

  const cta = add(article,'div','','lesson-cta-card')
  add(cta,'h2',state.lang==='it'?'Metti in pratica':'Practise this rule')
  const bar = add(cta,'div','','actions')
  button(bar,t('practice')+' · 10',()=>start('practice',slug),'primary')
  if(data.applications)button(bar,t('application'),()=>apply(slug))
  if(state.run)button(bar,t('continueSession'),()=>go('quiz'))
  button(bar,t('singleDeck'),()=>download(slug),'link')

  if(data.writing)writing(slug,data.writing[slug])

  voteBar(slug,article)

  if(studyPath[pos-1] || studyPath[pos+1]){
    const pager = add(article,'nav','','lesson-pager')
    pager.setAttribute('aria-label',state.lang==='it'?'Navigazione tra lezioni':'Lesson navigation')
    if(studyPath[pos-1]){
      const prevBtn=button(pager,'',()=>go('lesson',studyPath[pos-1].slug),'lesson-pager-card lesson-pager-prev')
      prevBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M19 12H5m6 6-6-6 6-6'}]]))
      const txt=add(prevBtn,'span','','lesson-pager-text')
      add(txt,'small',state.lang==='it'?'Lezione precedente':'Previous lesson')
      add(txt,'strong',lesson(studyPath[pos-1].slug).title)
    }
    if(studyPath[pos+1]){
      const nextBtn=button(pager,'',()=>go('lesson',studyPath[pos+1].slug),'lesson-pager-card lesson-pager-next')
      const txt=add(nextBtn,'span','','lesson-pager-text')
      add(txt,'small',state.lang==='it'?'Lezione successiva':'Next lesson')
      add(txt,'strong',lesson(studyPath[pos+1].slug).title)
      nextBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M5 12h14m-6-6 6 6-6 6'}]]))
    }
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
    queue.push(...finalQueue(data.path,data.en,shuffle))
  } else {
    for (const {slug} of chapters.get(scope)) {
      for (const index of [0,1]) queue.push({slug,index,flip:Math.random()<0.5})
    }
  }
  state.run = {revision:data.quizRevision,mode,scope,queue:shuffle(queue),answers:[],position:0}
  go('quiz')
}
function question(ref) {
  if (ref.id) return lesson(ref.slug).questions.find(q=>q.id===ref.id)
  const [prompt,correct,wrong] = data.exam[ref.slug][ref.index]
  const feedback=data.examNotes?.[ref.slug+'-exam-'+ref.index]?.[state.lang]
  return {type:'mcq',prompt,answer:Number(ref.flip),options:ref.flip?[wrong,correct]:[correct,wrong],
    explanation:prompt.replace('___',correct)+' — '+(feedback||lesson(ref.slug).corpo.split('\n\n')[0])}
}
function respond(value) {
  const r = state.run
  if (r.answers.length>r.position) return
  const ref = r.queue[r.position]
  const q = question(ref)
  const ok = correggi(q,{...q,distractors:q.distractors||{}},value,data.rules).corretto
  if (ref.id) observe(state,ref.id,ok)
  if (ref.id) state.attempts[ref.id] = (state.attempts[ref.id]||0)+1
  delete r.draft
  r.answers.push({ok,value})
  if (!ref.id || r.mode==='final') r.position++
  render()
}
function quiz() {
  const r = state.run
  if (r.position===r.queue.length) return report(r)
  const ref = r.queue[r.position]
  const q = question(ref)
  const practice = !!ref.id && r.mode!=='final'
  const heading = practice?lesson(ref.slug).title:r.mode==='final'?t('final'):title(r.scope)
  line('div',level+'   /   '+(r.position+1)+' · '+r.queue.length,'meta')
  progress(r.position,r.queue.length)
  line('h1',heading)
  const response = r.answers[r.position]
  if (q.type==='error-id') line('p',t('correctWord'))
  if (q.task) line('p',t(q.task))
  if (q.task!=='order' || response) line('p',q.prompt,'sentence').lang='en'
  if (response) {
    const value = q.type==='mcq'?q.options[response.value]:response.value.replace(/^\d+:/,'')
    line('p',(response.ok?t('correct'):t('review'))+' · '+value,response.ok?'good':'bad')
    if(!response.ok&&q.type==='mcq'){
      const correct=line('div','','example-card')
      add(correct,'strong',state.lang==='it'?'Risposta corretta':'Correct answer')
      add(correct,'p',q.options[q.answer],'example-card-en').lang='en'
      const why=q.distractors?.[response.value]
      if(why&&!q.explanation.includes(why))add(correct,'p',why,'example-card-note')
    }
    line('p',q.explanation)
    if(!response.ok){
      const recap=add(main,'details','','example-card')
      const source=lesson(ref.slug)
      add(recap,'summary',(state.lang==='it'?'Ripassa · ':'Review · ')+source.title)
      const blocks=source.corpo.split(/\n\n+/)
      if(!q.explanation.includes(blocks[0]))add(recap,'p',blocks[0])
      const example=blocks.findIndex(block=>block.startsWith('> '))
      if(example>=0){
        add(recap,'blockquote',blocks[example].slice(2)).lang='en'
        if(blocks[example+1]&&!blocks[example+1].startsWith('> '))add(recap,'p',blocks[example+1])
      }
    }
    voteBar(q.id||ref.slug+'-exam-'+ref.index,main)
    button(main,t('next'),()=>{r.position++;render()},'primary').focus()
  } else if (q.task==='order') {
    const assembled = line('p','…','sentence')
    assembled.lang='en'
    assembled.setAttribute('aria-live','polite')
    const pieces = actions()
    const history = []
    function refresh() {
      assembled.textContent = history.map(b=>b.textContent).join(' ') || '…'
      r.draft={order:history.map(tile=>[...pieces.children].indexOf(tile))}
      save()
      undo.disabled = !history.length
      check.disabled = history.length!==pieces.children.length
    }
    for (const chunk of chunks(q.prompt)) {
      const tile = button(pieces,chunk,()=>{
        history.push(tile)
        tile.disabled=true
        refresh()
      })
      tile.lang='en'
    }
    const bar = actions()
    const undo = button(bar,t('undo'),()=>{
      const tile = history.pop()
      tile.disabled=false
      tile.focus()
      refresh()
    })
    const check = button(bar,t('check'),()=>respond(assembled.textContent),'primary')
    for(const i of r.draft?.order||[]){
      const tile=pieces.children[i]
      if(tile&&!tile.disabled){history.push(tile);tile.disabled=true}
    }
    refresh()
  } else if (q.type==='mcq') {
    const bar = actions()
    q.options.forEach((value,i)=>{button(bar,value,()=>respond(i),'option').lang='en'})
  } else {
    const form = line('form')
    let token
    if (q.type==='error-id') {
      token = add(form,'select')
      token.setAttribute('aria-label',t('word'))
      token.required=true
      add(token,'option',t('selectWord')).value=''
      q.prompt.split(/\s+/).forEach((word,i)=>{add(token,'option',(i+1)+' · '+word).value=String(i)})
    }
    const label = add(form,'label',t('answer'))
    const input = add(label,'input')
    input.required = true
    input.maxLength=80
    input.autocomplete='off'
    input.spellcheck=false
    input.value=r.draft?.text||''
    if(token)token.value=r.draft?.token||''
    form.oninput=form.onchange=()=>{
      r.draft={text:input.value,token:token?.value}
      save()
    }
    const submit = add(form,'button',t('check'),'primary')
    submit.type='submit'
    form.onsubmit=e=>{
      e.preventDefault()
      if (input.value.trim()) respond((token?token.value+':':'')+input.value.trim())
    }
  }
}
function report(r) {
  const score = r.answers.filter(a=>a.ok).length+' / '+r.queue.length
  const practice = r.mode==='practice'
  if (practice) state.scores[r.scope]=score
  else if (r.mode==='chapter'||r.mode==='final') state.tests[r.scope]=score
  if(!r.recorded){
    state.pending=reviewQueue(state.pending,r)
    completeSession(state,r)
  }
  line('div',t('result'),'meta')
  line('h1',score)
  line('p',t('session'))
  const nav = actions()
  button(nav,t('map'),()=>{delete state.run;go('map')},'primary')
  button(nav,t('agenda'),()=>{delete state.run;go('scorecard')})
  if (practice) {
    if(data.applications)button(nav,t('application'),()=>{delete state.run;apply(r.scope)})
    const pos = studyPath.findIndex(x=>x.slug===r.scope)
    const next = studyPath[pos+1]
    const chapter = studyPath[pos].chapter
    if (next?.chapter===chapter) button(nav,t('continue'),()=>{delete state.run;go('lesson',next.slug)})
    else button(nav,t('chapterTest'),()=>{delete state.run;start('chapter',chapter)})
  }
  if (state.pending.length) button(nav,t('retry'),()=>{delete state.run;start('review')})
  const showCorrect=r.mode==='final'||r.mode==='chapter'
  const solved=showCorrect&&r.answers.some(a=>a.ok)?document.createElement('details'):null
  if(solved)add(solved,'summary',t('solutions'))
  r.answers.forEach((answer,i)=>{
    if (answer.ok&&!solved) return
    const ref=r.queue[i], q=question(ref)
    const box=add(answer.ok?solved:main,'section')
    add(box,'div',q.prompt,answer.ok?'good':'bad').lang='en'
    add(box,'small',t('response')+' · '+(q.type==='mcq'?q.options[answer.value]:answer.value.replace(/^\d+:/,'')))
    add(box,'p',q.explanation)
    button(box,lesson(ref.slug).title,()=>{delete state.run;go('lesson',ref.slug)},'link')
  })
  if(solved)main.append(solved)
}
function download(only) {
  const lines=['#separator:tab','#html:false','#tags column:4']
  for (const {slug} of data.path) {
    if(only&&only!==slug)continue
    const info=lesson(slug)
    lines.push(['en-'+code+'-'+slug+'-'+state.lang,info.title,info.corpo.replace(/\s+/g,' '),'Polyglotta::English::'+level+'::'+slug].join('\t'))
  }
  exportFile('polyglotta-'+code+'-'+(only?only+'-':'')+state.lang+'.tsv',lines.join('\n')+'\n','text/tab-separated-values')
}
function exportFile(name,content,type) {
  const link=add(document.body,'a')
  link.download=name
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const settingsKey='polyglotta.reading.v1'
function readSettings(){
  let s={}
  try{s=JSON.parse(localStorage.getItem(settingsKey))||{}}catch{}
  if(location.protocol==='file:'){
    const w=readWindowFallback()
    if(w.theme)s.theme=w.theme
    if(w.size)s.size=w.size
  }
  return s
}
let settings=readSettings()
const nativeLang=$('#lang')
if(nativeLang)nativeLang.remove()
const {langPicker,renderLangPicker,applyThemeUI,effectiveTheme}=readingDock({
  allLocales,selected:()=>selectedUi,language:()=>state.lang,explainReady,add,settings,persistSettings,appearance,
  onOpen:()=>{prefs.open=false},
  choose(lcode){
      selectedUi=lcode
      try{localStorage.setItem('polyglotta.ui',lcode)}catch{}
      writeWindowFallback({ui:lcode})
      if(explainReady.has(lcode)){
        state.lang=lcode
        writeExplainPref(lcode)
      }else{
        state.lang='en'
        writeExplainPref('en')
        try{sessionStorage.removeItem('polyglotta.langNoticeDismissed')}catch{}
      }
      render()
  }
})
const uiStrings={
  en:{learningPath:'Learning path',contents:'Contents',inContext:'In context',chapterTest:'Chapter test',resume:'Resume session',study:'Study',myProgress:'My progress',ankiBackup:'Anki & Backup',finalTest:'Final test',lessonsPractised:'lessons practised',lessonsCovered:'lessons covered',chapters:'chapters',stage:'Stage',parallelPaths:'parallel paths',foundations:'Foundations',after:'After',saveBackup:'↓ Save {level} backup (JSON)',cIntro:'Help bring Poliglotta to {lang} and more languages. Create an account and choose how you want to contribute: manual review or LLM-assisted translations.',cManualTag:'Manual',cManualTitle:'Official Contributor / Reviewer',cManualSteps:['Create a Poliglotta account with your username.','Request contributor or reviewer approval for your language.','Once approved by an admin, review and refine lessons and exercises in the Console.'],cManualCta:'Create account & request access',cLlmTag:'LLM Tokens',cLlmTitle:'Contribute with your LLM',cLlmSteps:['Create an account and get approved as a contributor.','Generate a personal token scoped strictly to translations:read/write from your account dialog.','Pull missing JSON blocks from admin.poliglotta.org/api/agent/translations and submit drafts for human approval (+25 XP each).'],cLlmCta:'Create account to donate LLM tokens'},
  it:{learningPath:'Percorso di studio',contents:'Indice',inContext:'Nel contesto',chapterTest:'Verifica capitolo',resume:'Riprendi sessione',study:'Studia',myProgress:'I miei progressi',ankiBackup:'Anki e Backup',finalTest:'Test finale',lessonsPractised:'lezioni completate',lessonsCovered:'lezioni coperte',chapters:'capitoli',stage:'Fase',parallelPaths:'percorsi in parallelo',foundations:'Basi',after:'Dopo',saveBackup:'↓ Salva backup {level} (JSON)',cIntro:'Aiutaci a portare Poliglotta in {lang} e in nuove lingue. Crea un account e scegli come vuoi contribuire: revisione manuale o traduzioni assistite dal tuo LLM.',cManualTag:'Manuale',cManualTitle:'Contributore / Revisore',cManualSteps:['Registrati su Poliglotta con il tuo username.','Richiedi l’abilitazione come contributore o revisore per la tua lingua.','Un amministratore approva l’account e puoi revisionare o migliorare lezioni ed esercizi nella Console.'],cManualCta:'Crea account e richiedi accesso',cLlmTag:'Token LLM',cLlmTitle:'Contributore con LLM',cLlmSteps:['Crea un account e ottieni l’approvazione come contributore.','Dal profilo genera il tuo token personale limitato a translations:read/write.','Scarica i blocchi JSON mancanti da admin.poliglotta.org/api/agent/translations e invia bozze in attesa di approvazione umana (+25 XP ciascuna).'],cLlmCta:'Crea account per donare token LLM'},
  fr:{learningPath:'Parcours d’apprentissage',contents:'Sommaire',inContext:'En contexte',chapterTest:'Test du chapitre',resume:'Reprendre la session',study:'Étudier',myProgress:'Mes progrès',ankiBackup:'Anki & Sauvegarde',finalTest:'Test final',lessonsPractised:'leçons pratiquées',lessonsCovered:'leçons couvertes',chapters:'chapitres',stage:'Étape',parallelPaths:'parcours parallèles',foundations:'Bases',after:'Après',saveBackup:'↓ Sauvegarder {level} (JSON)',cIntro:'Aidez-nous à traduire Poliglotta en {lang}. Créez un compte et choisissez comment contribuer : révision manuelle ou traductions assistées par votre LLM.',cManualTag:'Manuel',cManualTitle:'Contributeur / Réviseur officiel',cManualSteps:['Créez un compte Poliglotta avec votre nom d’utilisateur.','Demandez l’accès contributeur ou réviseur pour votre langue.','Après validation par un administrateur, révisez les leçons et exercices dans la Console.'],cManualCta:'Créer un compte et demander l’accès',cLlmTag:'Tokens LLM',cLlmTitle:'Contribuer avec votre LLM',cLlmSteps:['Créez un compte et faites-le approuver comme contributeur.','Générez un jeton personnel limité à translations:read/write depuis votre profil.','Récupérez les blocs JSON manquants via admin.poliglotta.org/api/agent/translations et soumettez vos brouillons (+25 XP par validation).'],cLlmCta:'Créer un compte pour donner des tokens LLM'},
  es:{learningPath:'Ruta de estudio',contents:'Contenido',inContext:'En contexto',chapterTest:'Prueba de capítulo',resume:'Reanudar sesión',study:'Estudiar',myProgress:'Mi progreso',ankiBackup:'Anki y Copia',finalTest:'Prueba final',lessonsPractised:'lecciones practicadas',lessonsCovered:'lecciones cubiertas',chapters:'capítulos',stage:'Etapa',parallelPaths:'rutas paralelas',foundations:'Bases',after:'Después de',saveBackup:'↓ Guardar copia {level} (JSON)',cIntro:'Ayuda a llevar Poliglotta a {lang}. Crea una cuenta y elige cómo contribuir: revisión manual o traducciones asistidas por tu LLM.',cManualTag:'Manual',cManualTitle:'Colaborador / Revisor oficial',cManualSteps:['Crea una cuenta de Poliglotta con tu usuario.','Solicita acceso de colaborador o revisor para tu idioma.','Tras la aprobación, revisa lecciones y ejercicios en la Consola.'],cManualCta:'Crear cuenta y solicitar acceso',cLlmTag:'Tokens LLM',cLlmTitle:'Contribuir con tu LLM',cLlmSteps:['Crea una cuenta y solicita el rol de colaborador.','Genera un token personal limitado a translations:read/write en tu perfil.','Descarga los bloques JSON pendientes desde admin.poliglotta.org/api/agent/translations y envía borradores (+25 XP por aprobación).'],cLlmCta:'Crear cuenta para donar tokens LLM'},
  de:{learningPath:'Lernpfad',contents:'Inhalt',inContext:'Im Kontext',chapterTest:'Kapiteltest',resume:'Sitzung fortsetzen',study:'Lernen',myProgress:'Mein Fortschritt',ankiBackup:'Anki & Backup',finalTest:'Abschlusstest',lessonsPractised:'Lektionen geübt',lessonsCovered:'Lektionen abgedeckt',chapters:'Kapitel',stage:'Stufe',parallelPaths:'parallele Pfade',foundations:'Grundlagen',after:'Nach',saveBackup:'↓ Backup {level} speichern (JSON)',cIntro:'Hilf mit, Poliglotta auf {lang} verfügbar zu machen. Erstelle ein Konto und wähle: manuelle Prüfung oder Übersetzungen mit deinem LLM.',cManualTag:'Manuell',cManualTitle:'Offizieller Mitwirkender / Prüfer',cManualSteps:['Erstelle ein Poliglotta-Konto mit deinem Benutzernamen.','Beantrage Zugriff als Mitwirkender oder Prüfer für deine Sprache.','Nach Freigabe prüfst du Lektionen und Übungen in der Konsole.'],cManualCta:'Konto erstellen & anfragen',cLlmTag:'LLM-Tokens',cLlmTitle:'Mit deinem LLM beitragen',cLlmSteps:['Erstelle ein Konto und lasse dich als Mitwirkender freischalten.','Erzeuge im Profil ein Token mit translations:read/write.','Lade fehlende JSON-Blöcke von admin.poliglotta.org/api/agent/translations und sende Entwürfe (+25 XP pro Freigabe).'],cLlmCta:'Konto für LLM-Tokens erstellen'},
  pt:{learningPath:'Trilha de estudo',contents:'Conteúdo',inContext:'No contexto',chapterTest:'Teste do capítulo',resume:'Retomar sessão',study:'Estudar',myProgress:'Meu progresso',ankiBackup:'Anki e Backup',finalTest:'Teste final',lessonsPractised:'lições praticadas',lessonsCovered:'lições cobertas',chapters:'capítulos',stage:'Etapa',parallelPaths:'caminhos paralelos',foundations:'Bases',after:'Após',saveBackup:'↓ Salvar backup {level} (JSON)',cIntro:'Ajude a levar o Poliglotta para {lang}. Crie uma conta e escolha: revisão manual ou traduções com seu LLM.',cManualTag:'Manual',cManualTitle:'Contribuidor / Revisor',cManualSteps:['Crie uma conta Poliglotta.','Solicite aprovação para seu idioma.','Após aprovação, revise lições e exercícios no Console.'],cManualCta:'Criar conta e solicitar acesso',cLlmTag:'Tokens LLM',cLlmTitle:'Contribuir com seu LLM',cLlmSteps:['Crie uma conta de contribuidor.','Gere um token pessoal translations:read/write no perfil.','Baixe os blocos JSON em admin.poliglotta.org/api/agent/translations e envie rascunhos (+25 XP cada).'],cLlmCta:'Criar conta para doar tokens LLM'},
  nl:{learningPath:'Leerpad',contents:'Inhoud',inContext:'In context',chapterTest:'Hoofdstuktest',resume:'Sessie hervatten',study:'Leren',myProgress:'Mijn voortgang',ankiBackup:'Anki & Back-up',finalTest:'Eindtoets',lessonsPractised:'lessen geoefend',lessonsCovered:'lessen gedekt',chapters:'hoofdstukken',stage:'Fase',parallelPaths:'parallelle paden',foundations:'Basis',after:'Na',saveBackup:'↓ Back-up {level} opslaan (JSON)',cIntro:'Help Poliglotta naar {lang} te brengen. Maak een account aan en kies handmatige revisie of LLM-vertalingen.',cManualTag:'Handmatig',cManualTitle:'Officiële bijdrager / reviewer',cManualSteps:['Maak een account aan.','Vraag goedkeuring aan voor jouw taal.','Na goedkeuring beoordeel je lessen in de Console.'],cManualCta:'Account aanmaken',cLlmTag:'LLM-tokens',cLlmTitle:'Bijdragen met je LLM',cLlmSteps:['Word goedgekeurd als bijdrager.','Maak een token aan met translations:read/write.','Stuur ontbrekende JSON-vertalingen in (+25 XP per goedkeuring).'],cLlmCta:'Account voor LLM-tokens'},
  pl:{learningPath:'Ścieżka nauki',contents:'Spis treści',inContext:'W kontekście',chapterTest:'Test rozdziału',resume:'Wznów sesję',study:'Ucz się',myProgress:'Moje postępy',ankiBackup:'Anki i Kopia',finalTest:'Test końcowy',lessonsPractised:'przećwiczonych lekcji',lessonsCovered:'zaliczonych lekcji',chapters:'rozdziały',stage:'Etap',parallelPaths:'równoległe ścieżki',foundations:'Podstawy',after:'Po',saveBackup:'↓ Zapisz kopię {level} (JSON)',cIntro:'Pomóż przetłumaczyć Poliglotta na {lang}. Załóż konto i wybierz pomoc ręczną lub tłumaczenia z własnym LLM.',cManualTag:'Ręcznie',cManualTitle:'Oficjalny współtwórca / recenzent',cManualSteps:['Załóż konto Poliglotta.','Poproś o dostęp dla swojego języka.','Po zatwierdzeniu sprawdzaj lekcje w Konsoli.'],cManualCta:'Załóż konto i poproś o dostęp',cLlmTag:'Tokeny LLM',cLlmTitle:'Wspieraj własnym LLM',cLlmSteps:['Uzyskaj status współtwórcy.','Wygeneruj token translations:read/write w profilu.','Wysyłaj brakujące tłumaczenia JSON (+25 XP za akceptację).'],cLlmCta:'Załóż konto dla tokenów LLM'},
  ru:{learningPath:'Учебный путь',contents:'Содержание',inContext:'В контексте',chapterTest:'Тест главы',resume:'Продолжить сессию',study:'Учить',myProgress:'Мой прогресс',ankiBackup:'Anki и Копия',finalTest:'Итоговый тест',lessonsPractised:'уроков пройдено',lessonsCovered:'уроков зачтено',chapters:'глав',stage:'Этап',parallelPaths:'параллельных путей',foundations:'Основы',after:'После',saveBackup:'↓ Сохранить копию {level} (JSON)',cIntro:'Помогите перевести Poliglotta на {lang}. Создайте аккаунт и выберите ручную проверку или переводы с вашим LLM.',cManualTag:'Вручную',cManualTitle:'Официальный автор / рецензент',cManualSteps:['Создайте аккаунт Poliglotta.','Запросите права для вашего языка.','После одобрения проверяйте уроки в Консоли.'],cManualCta:'Создать аккаунт',cLlmTag:'Токены LLM',cLlmTitle:'Помочь с вашим LLM',cLlmSteps:['Станьте одобренным автором.','Создайте токен translations:read/write в профиле.','Отправляйте переводы JSON (+25 XP за одобрение).'],cLlmCta:'Создать аккаунт для LLM'},
  tr:{learningPath:'Öğrenme yolu',contents:'İçindekiler',inContext:'Bağlamda',chapterTest:'Bölüm testi',resume:'Oturuma devam et',study:'Çalış',myProgress:'İlerlemem',ankiBackup:'Anki ve Yedek',finalTest:'Final testi',lessonsPractised:'ders çalışıldı',lessonsCovered:'ders kapsandı',chapters:'bölüm',stage:'Aşama',parallelPaths:'paralel yol',foundations:'Temeller',after:'Sonrası',saveBackup:'↓ {level} yedeğini kaydet (JSON)',cIntro:'Poliglotta’yı {lang} diline taşımaya yardım et. Hesap oluştur ve manuel inceleme veya LLM çevirisi seç.',cManualTag:'Manuel',cManualTitle:'Resmi katkıda bulunan / inceleyici',cManualSteps:['Poliglotta hesabı oluştur.','Dilin için onay iste.','Onaylandıktan sonra Konsolda içerik incele.'],cManualCta:'Hesap oluştur',cLlmTag:'LLM Token',cLlmTitle:'LLM ile katkıda bulun',cLlmSteps:['Katkıda bulunan olarak onaylan.','Profilden translations:read/write tokeni oluştur.','Eksik JSON çevirilerini gönder (+25 XP).'],cLlmCta:'LLM token için hesap aç'},
  ar:{learningPath:'مسار التعلم',contents:'المحتويات',inContext:'في السياق',chapterTest:'اختبار الفصل',resume:'استئناف الجلسة',study:'ابدأ الدراسة',myProgress:'تقدمي',ankiBackup:'Anki والنسخ الاحتياطي',finalTest:'الاختبار النهائي',lessonsPractised:'دروس تمت ممارستها',lessonsCovered:'دروس مغطاة',chapters:'فصول',stage:'المرحلة',parallelPaths:'مسارات متوازية',foundations:'الأساسيات',after:'بعد',saveBackup:'↓ حفظ نسخة {level} (JSON)',cIntro:'ساعدنا في جلب Poliglotta إلى {lang}. أنشئ حسابًا واختر المراجعة اليدوية أو الترجمة بمساعدة نموذج LLM الخاص بك.',cManualTag:'يدوي',cManualTitle:'مساهم / مراجع رسمي',cManualSteps:['أنشئ حسابًا على Poliglotta.','اطلب الموافقة للغتك.','بعد الموافقة راجع الدروس والتمارين في لوحة التحكم.'],cManualCta:'إنشاء حساب وطلب الوصول',cLlmTag:'رموز LLM',cLlmTitle:'المساهمة باستخدام LLM',cLlmSteps:['احصل على موافقة كمساهم.','أنشئ رمزًا شخصيًا بصلاحية translations:read/write من ملفك.','أرسل ملفات JSON المفقودة للمراجعة البشرية (+25 XP لكل موافقة).'],cLlmCta:'إنشاء حساب للتبرع برموز LLM'},
  hi:{learningPath:'सीखने का मार्ग',contents:'विषय-सूची',inContext:'संदर्भ में',chapterTest:'अध्याय परीक्षण',resume:'सत्र जारी रखें',study:'अध्ययन करें',myProgress:'मेरी प्रगति',ankiBackup:'Anki और बैकअप',finalTest:'अंतिम परीक्षा',lessonsPractised:'पाठ अभ्यास किए गए',lessonsCovered:'पाठ पूरे किए गए',chapters:'अध्याय',stage:'चरण',parallelPaths:'समानांतर मार्ग',foundations:'बुनियादी बातें',after:'इसके बाद',saveBackup:'↓ {level} बैकअप सहेजें (JSON)',cIntro:'Poliglotta को {lang} में लाने में मदद करें। खाता बनाएँ और चुनें: मैन्युअल समीक्षा या अपने LLM से अनुवाद।',cManualTag:'मैन्युअल',cManualTitle:'आधिकारिक योगदानकर्ता / समीक्षक',cManualSteps:['Poliglotta खाता बनाएँ।','अपनी भाषा के लिए स्वीकृति माँगें।','स्वीकृति के बाद कंसोल में पाठों की समीक्षा करें।'],cManualCta:'खाता बनाएँ और पहुँच माँगें',cLlmTag:'LLM टोकन',cLlmTitle:'अपने LLM से योगदान दें',cLlmSteps:['योगदानकर्ता के रूप में स्वीकृत हों।','प्रोफ़ाइल से translations:read/write टोकन बनाएँ।','admin.poliglotta.org/api/agent/translations से JSON ब्लॉक लेकर अनुवाद भेजें (+25 XP प्रत्येक)।'],cLlmCta:'LLM टोकन के लिए खाता बनाएँ'},
  ja:{learningPath:'学習パス',contents:'目次',inContext:'文脈で学ぶ',chapterTest:'章テスト',resume:'セッションを再開',study:'学習する',myProgress:'進捗',ankiBackup:'Anki・バックアップ',finalTest:'最終テスト',lessonsPractised:'レッスン完了',lessonsCovered:'レッスン網羅',chapters:'章',stage:'ステージ',parallelPaths:'並列パス',foundations:'基礎',after:'前提',saveBackup:'↓ {level} バックアップ保存 (JSON)',cIntro:'Poliglotta を {lang} に対応させるお手伝いをお願いします。アカウントを作成し、手動レビューまたは LLM 翻訳を選んでください。',cManualTag:'手動',cManualTitle:'公式コントリビューター／レビュアー',cManualSteps:['ユーザー名でアカウントを作成します。','担当言語の承認をリクエストします。','承認後、コンソールでレッスンをレビューできます。'],cManualCta:'アカウントを作成して申請',cLlmTag:'LLM トークン',cLlmTitle:'LLM で貢献する',cLlmSteps:['コントリビューターとして承認されます。','プロフィールから translations:read/write トークンを発行します。','不足分の JSON を取得して下書きを送信します（承認ごとに +25 XP）。'],cLlmCta:'LLM 貢献用アカウントを作成'},
  ko:{learningPath:'학습 경로',contents:'목차',inContext:'문맥 학습',chapterTest:'단원 테스트',resume:'세션 계속하기',study:'학습하기',myProgress:'내 진도',ankiBackup:'Anki 및 백업',finalTest:'최종 테스트',lessonsPractised:'레슨 학습 완료',lessonsCovered:'레슨 완료',chapters:'단원',stage:'단계',parallelPaths:'병렬 경로',foundations:'기초',after:'선행',saveBackup:'↓ {level} 백업 저장 (JSON)',cIntro:'Poliglotta를 {lang}로 번역하는 데 도움을 주세요. 계정을 만들고 수동 검수 또는 LLM 번역을 선택하세요.',cManualTag:'수동',cManualTitle:'공식 기여자 / 검수자',cManualSteps:['계정을 생성합니다.','해당 언어의 권한을 요청합니다.','승인 후 콘솔에서 레슨을 검수합니다.'],cManualCta:'계정 만들기 및 신청',cLlmTag:'LLM 토큰',cLlmTitle:'LLM으로 기여하기',cLlmSteps:['기여자로 승인받습니다.','프로필에서 translations:read/write 토큰을 발급받습니다.','누락된 JSON을 가져와 번역 초안을 제출합니다(승인당 +25 XP).'],cLlmCta:'LLM 기여 계정 만들기'},
  zh:{learningPath:'学习路径',contents:'目录',inContext:'语境练习',chapterTest:'章节测验',resume:'继续学习',study:'开始学习',myProgress:'学习进度',ankiBackup:'Anki 与备份',finalTest:'最终测试',lessonsPractised:'节课程已练习',lessonsCovered:'节课程已完成',chapters:'章',stage:'阶段',parallelPaths:'并行路径',foundations:'基础',after:'前置',saveBackup:'↓ 保存 {level} 备份 (JSON)',cIntro:'帮助我们将 Poliglotta 翻译成 {lang}。创建账号后可选择人工校对，或使用您自己的 LLM 协助翻译。',cManualTag:'人工',cManualTitle:'官方贡献者 / 校对员',cManualSteps:['使用用户名注册 Poliglotta 账号。','申请您母语的贡献者或校对员权限。','管理员批准后即可在控制台校对课程和练习。'],cManualCta:'注册账号并申请权限',cLlmTag:'LLM Token',cLlmTitle:'使用您的 LLM 贡献翻译',cLlmSteps:['注册账号并获得贡献者批准。','在个人资料中生成仅限 translations:read/write 的个人令牌。','从 admin.poliglotta.org/api/agent/translations 拉取缺失的 JSON 并提交草稿（每条通过 +25 XP）。'],cLlmCta:'注册账号以贡献 LLM Token'},
}
const u=(key)=>uiStrings[selectedUi]?.[key]??uiStrings[state.lang]?.[key]??uiStrings.en[key]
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
const contributeCta={
  en:'Want to contribute?',
  it:'Vuoi contribuire?',
  fr:'Envie de contribuer ?',
  es:'¿Quieres contribuir?',
  de:'Mithelfen?',
  pt:'Quer contribuir?',
  nl:'Meehelpen?',
  pl:'Chcesz pomóc?',
  ru:'Хотите помочь?',
  tr:'Katkıda bulun?',
  ar:'هل تريد المساهمة؟',
  hi:'योगदान देना चाहते हैं?',
  ja:'貢献しませんか？',
  ko:'기여하시겠습니까?',
  zh:'想参与贡献吗？'
}
const snackbarMessages={
  fr:'Les explications en français arrivent bientôt — affichage temporaire en anglais.',
  es:'Las explicaciones en español llegarán pronto — se muestra temporalmente en inglés.',
  de:'Erklärungen auf Deutsch folgen bald — vorübergehend auf Englisch angezeigt.',
  ar:'الشروحات بالعربية ستتوفر قريبًا — يُعرض مؤقتًا بالإنجليزية.',
  hi:'हिन्दी में व्याख्याएँ जल्द आ रही हैं — अभी अंग्रेज़ी में दिखाया जा रहा है।',
  ja:'日本語の解説は近日公開予定です — 一時的に英語で表示しています。',
  zh:'中文讲解即将推出 — 暂时显示英文版。',
  pt:'As explicações em português chegam em breve — exibindo temporariamente em inglês.',
  ru:'Пояснения на русском скоро появятся — временно показан английский.',
  ko:'한국어 설명은 곧 제공될 예정입니다 — 임시로 영어로 표시됩니다.',
  nl:'Uitleg in het Nederlands komt eraan — tijdelijk weergegeven in het Engels.',
  pl:'Wyjaśnienia po polsku wkrótce — tymczasowo wyświetlane po angielsku.',
  tr:'Türkçe açıklamalar yakında geliyor — şimdilik İngilizce gösteriliyor.',
  it:'Le spiegazioni in italiano arriveranno presto — visualizzazione temporanea in inglese.',
}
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
  if(!missing||dismissed){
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
const prefs=document.createElement('details')
prefs.className='prefs'
controls.append(prefs)
prefs.ontoggle=()=>{if(prefs.open)langPicker.open=false}
prefs.onkeydown=e=>{
  if(e.key==='Escape'){prefs.open=false;prefs.querySelector('summary')?.focus()}
}
document.addEventListener('click',e=>{
  if(!prefs.contains(e.target))prefs.open=false
})
function persistSettings(){
  try{localStorage.setItem(settingsKey,JSON.stringify(settings))}catch{$('#warning').textContent=t('storage')}
  writeWindowFallback({theme:settings.theme})
}
function appearance(){
  prefs.replaceChildren()
  const s=add(prefs,'summary','Aa')
  s.setAttribute('aria-label',t('appearance'))
  s.title=t('appearance')
  const panel=add(prefs,'div','','prefs-panel')

  const activeTheme=settings.theme||'auto'
  const activeSize=String(settings.size||100)

  const themeGroup=add(panel,'div','','prefs-group')
  add(themeGroup,'span',t('appearance'),'prefs-kicker')
  const themeGrid=add(themeGroup,'div','','prefs-pills prefs-pills-2')
  themeGrid.setAttribute('role','group')
  themeGrid.setAttribute('aria-label',t('appearance'))
  const themeBtns=[]
  for(const name of ['auto','paper','light','night']){
    const b=button(themeGrid,'',()=>{
      settings.theme=name
      persistSettings()
      syncUI()
    },'prefs-pill')
    add(b,'span','','prefs-swatch swatch-'+name).setAttribute('aria-hidden','true')
    add(b,'span',t(name+'Theme'))
    themeBtns.push([name,b])
  }

  const sizeGroup=add(panel,'div','','prefs-group')
  add(sizeGroup,'span',t('fontSize'),'prefs-kicker')
  const sizeRow=add(sizeGroup,'div','','prefs-pills prefs-pills-4')
  sizeRow.setAttribute('role','group')
  sizeRow.setAttribute('aria-label',t('fontSize'))
  const sizeBtns=[]
  for(const n of [100,112,125,150]){
    const val=String(n)
    const b=button(sizeRow,n+'%',()=>{
      settings.size=val
      persistSettings()
      syncUI()
    },'prefs-pill prefs-pill-center')
    sizeBtns.push([val,b])
  }

  const focus=button(panel,t('quiet'),()=>{
    settings.focus=!settings.focus
    persistSettings()
    syncUI()
  },'prefs-focus-btn')

  function syncUI(){
    const curTheme=settings.theme||'auto'
    const curSize=String(settings.size||100)
    for(const [val,b] of themeBtns)b.setAttribute('aria-pressed',String(val===curTheme))
    for(const [val,b] of sizeBtns)b.setAttribute('aria-pressed',String(val===curSize))
    focus.setAttribute('aria-pressed',String(!!settings.focus))
    applyThemeUI()
  }
  syncUI()
}
function syncThemeFromStorage(){
  for(const key of Object.keys(settings))delete settings[key]
  Object.assign(settings,readSettings())
  appearance()
}
window.addEventListener('pageshow',syncThemeFromStorage)
window.addEventListener('storage',syncThemeFromStorage)
function render() {
  prefs.open=false
  langPicker.open=false
  appearance()
  renderLangPicker()
  renderLangNotice()
  main.dataset.page=state.page
  main.dataset.agentPage=state.page
  document.documentElement.lang = state.lang
  window.dispatchEvent(new CustomEvent('poliglotta:lang',{detail:selectedUi}))
  const onMap=state.page==='map'
  const crumbLevel=$('#crumb-level')
  if(crumbLevel){
    crumbLevel.textContent=level
    crumbLevel.disabled=onMap
    if(onMap)crumbLevel.setAttribute('aria-current','page')
    else crumbLevel.removeAttribute('aria-current')
    crumbLevel.title=t('map')
    crumbLevel.onclick=()=>{
      if(state.run && state.run.position===state.run.queue.length)delete state.run
      go('map')
    }
    const trail=$('#crumb-chapter')
    trail.hidden=$('#chapter-separator').hidden=state.page!=='lesson'
    if(!trail.hidden){
      const chapter=data.path.find(x=>x.slug===state.slug).chapter
      trail.textContent=title(chapter)
      trail.onclick=()=>{
        crumbLevel.click()
        const target=document.getElementById('chapter-'+chapters.get(chapter)[0].slug)
        target?.focus()
        target?.scrollIntoView({block:'center'})
      }
    }
  }
  main.replaceChildren()
  main.className=['map','scorecard','tools','contribute'].includes(state.page)?'':'reading'
  if (state.page==='lesson') read()
  else if (state.page==='quiz') quiz()
  else if(state.page==='scenario'&&data.scenarios[state.scenario?.chapter]) scenario()
  else if(state.page==='scorecard') scorecard()
  else if(state.page==='tools') tools()
  else if(state.page==='contribute') contribute()
  else map()
  snapshot.textContent=u('saveBackup').replace('{level}',level)
  snapshot.setAttribute('aria-label',snapshot.textContent)
  if(state.page==='lesson')suggest(state.slug)
  if(state.page==='quiz'){
    const ref=state.run.queue[state.run.position]
    if(ref)suggest(ref.id||ref.slug+'-exam-'+ref.index)
  }
  if(state.page==='scenario'){
    const slug=state.scenario.application
    suggest(slug?slug+'-apply':data.scenarios[state.scenario.chapter].slug+'-scenario')
  }
  const h = $('h1')
  h.tabIndex=-1
  if (!main.contains(document.activeElement)) h.focus({preventScroll:true})
  window.scrollTo(0,0)
  save()
}
if(resetSession)$('#warning').textContent=t('updated')
if('scrollRestoration' in history)history.scrollRestoration='manual'
const params=new URLSearchParams(location.search)
const target=location.hash.slice(1)
if(params.get('view')==='map'||target==='map'){
  try{history.replaceState(null,'',location.pathname)}catch{}
  go('map')
}
else if(target==='scorecard'){
  try{history.replaceState(null,'',location.pathname)}catch{}
  go('scorecard')
}
else if(target==='tools'){
  try{history.replaceState(null,'',location.pathname)}catch{}
  go('tools')
}
else if (Object.hasOwn(data.en,target)){
  try{history.replaceState(null,'',location.pathname)}catch{}
  go('lesson',target)
}
else render()
requestAnimationFrame(()=>window.scrollTo(0,0))
