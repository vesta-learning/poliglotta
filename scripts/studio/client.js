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
const title = chapter => state.lang==='it'?chapter:names[chapter]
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
  add(note,'span',t('ideaInfo'))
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
  }
  input.oninput=()=>{
    history.push(ideas.read().find(matches))
    if(history.length>50)history.shift()
    const text=input.value
    edit(text.trim()?{uid:crypto.randomUUID(),id,revision,text,vote:old?.vote||0}:null)
  }
  const undo=button(bar,t('undoIdea'),()=>{
    const prev=history.pop()
    input.value=prev?.text||''
    edit(prev)
  })
  undo.disabled=true
  const exp=button(bar,'',exportIdeas,'contribution-export')
  exp.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'btn-icon'},[
    ['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}],
  ]))
  add(exp,'span',it?'Esporta contributi':'Export contributions')
}
const controls=$('.header-controls')||$('header')
const previous=[]
const back=button(controls,'←',()=>{
  const item=previous.pop()
  if(item){
    state.page=item.page
    state.slug=item.slug
    state.scenario=item.scenario
    render()
    window.scrollTo(0,item.scroll)
  }
},'header-back')
controls.insertBefore(back,$('#map'))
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
  if(state.page!==page||state.slug!==slug){
    previous.push({page:state.page,slug:state.slug,scenario:state.scenario,scroll:window.scrollY})
    if(previous.length>40)previous.shift()
  }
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
  const stats=studyReport(data.path,data.en,state)
  const done=stats.chapters.reduce((sum,r)=>sum+r.complete,0)
  const total=data.path.length
  const pct=total?Math.round((done/total)*100):0
  const questions=Object.values(data.en).flatMap(item=>item.questions)
  const {first,delayed}=evidence(questions,state)
  const pctStr=res=>res.total?Math.round((res.correct/res.total)*100)+'%':'—'
  const ratio=res=>res.total?res.correct+' / '+res.total:t('empty')
  const it=state.lang==='it'

  const topbar=line('div','','lesson-topbar')
  button(topbar,'← '+level+' · '+t('map'),()=>go('map'),'lesson-back')
  const topbarMeta=add(topbar,'div','','lesson-topbar-meta')
  topbarMeta.append(shareButton(
    'Poliglotta · '+level+' · '+t('scorecard'),
    it?done+' su '+total+' lezioni completate in Inglese '+level+'.':done+' of '+total+' lessons completed in English '+level+'.'
  ))
  add(topbarMeta,'span',t('scorecard'),'lesson-pill')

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

function chapterStages(){
  const chapterList=[...chapters.keys()]
  const slugToChapter=new Map(data.path.map(r=>[r.slug,r.chapter]))
  const deps=new Map()
  for(const ch of chapterList){
    const set=new Set()
    for(const item of chapters.get(ch)){
      const info=lesson(item.slug)
      for(const p of info.prerequisites||[]){
        const pc=slugToChapter.get(p)
        if(pc&&pc!==ch)set.add(pc)
      }
    }
    deps.set(ch,[...set])
  }
  const tierOf=new Map()
  const visiting=new Set()
  function compute(ch){
    if(tierOf.has(ch))return tierOf.get(ch)
    if(visiting.has(ch))return 0
    visiting.add(ch)
    let tier=0
    for(const d of deps.get(ch))tier=Math.max(tier,compute(d)+1)
    visiting.delete(ch)
    tierOf.set(ch,tier)
    return tier
  }
  for(const ch of chapterList)compute(ch)
  const grouped=new Map()
  for(const ch of chapterList){
    const tNum=tierOf.get(ch)
    if(!grouped.has(tNum))grouped.set(tNum,[])
    grouped.get(tNum).push({chapter:ch,deps:deps.get(ch)})
  }
  return [...grouped.entries()].sort((a,b)=>a[0]-b[0])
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
  button(topbar,'← '+level+' · '+t('map'),()=>go('map'),'lesson-back')
  add(topbar,'span','Anki & Backup','lesson-pill')

  const head=line('div','','tools-head')
  add(head,'div',t('level'),'meta')
  add(head,'h1',it?'Anki e backup dei progressi':'Anki & progress backup')
  add(head,'p',it
    ?'Esporta le regole per studiarle con Anki oppure salva e ripristina i tuoi progressi locali.'
    :'Export rules for Anki spaced repetition, or save and restore your local study progress.')

  const grid=line('div','','tools-grid')

  // Card 1: Anki export + concise guide + interactive live note preview
  const anki=add(grid,'section','','tools-card')
  const ankiTitle=add(anki,'div','','tools-card-head')
  ankiTitle.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['path',{d:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20'}],['path',{d:'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'}]]))
  add(ankiTitle,'h2',it?'Esporta regole per Anki (TSV)':'Export rules for Anki (TSV)')
  const steps=add(anki,'ol','','tools-steps')
  for(const s of it?[
    'Importa il file TSV in Anki (File → Importa).',
    'Mappa colonna 1 → ID, 2 → Fronte, 3 → Retro, 4 → Tag.'
  ]:[
    'Import the TSV file in Anki (File → Import).',
    'Map Column 1 → ID, Column 2 → Front, Column 3 → Back, Column 4 → Tags.'
  ])add(steps,'li',s)
  add(anki,'p',it
    ?'La colonna 1 è un ID stabile: reimportando aggiorni le regole sul posto senza azzerare gli intervalli di ripasso.'
    :'Column 1 is a stable ID so re-importing updates rules in place without resetting review intervals.',
    'tools-id-note')

  const ankiActions=add(anki,'div','','actions')
  btnIcon(ankiActions,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],
    it?'Scarica mazzo Anki · '+level+' (TSV)':'Download Anki deck · '+level+' (TSV)',
    ()=>download(),'primary')

  const sampleSlug=data.path[0].slug
  const sampleInfo=lesson(sampleSlug)
  const previewBox=add(anki,'div','','anki-preview')
  const previewHead=add(previewBox,'div','','anki-preview-head')
  add(previewHead,'span',it?'Tipo di nota · Esempio':'Note type · Example')
  const sampleBack=sampleInfo.corpo.replace(/^>\s*/gm,'').replace(/\s+/g,' ').trim()
  const truncatedBack=sampleBack.length>200?sampleBack.slice(0,200).trimEnd()+'…':sampleBack
  const previewFields=[
    ['Field 1 · ID','en-'+code+'-'+sampleSlug+'-'+state.lang,'is-meta'],
    ['Field 2 · '+(it?'Fronte':'Front'),sampleInfo.title,'is-body'],
    ['Field 3 · '+(it?'Retro':'Back'),truncatedBack,'is-body'],
    ['Field 4 · '+(it?'Tag':'Tags'),'Poliglotta::English::'+level+'::'+sampleSlug,'is-meta'],
  ]
  const fieldGrid=add(previewBox,'div','','anki-field-grid')
  for(const [label,val,valCls] of previewFields){
    const row=add(fieldGrid,'div','','anki-field')
    add(row,'span',label,'anki-field-label')
    add(row,'div',val,'anki-field-val '+valCls)
  }

  // Card 2: Personal progress backup & sync
  const bak=add(grid,'section','','tools-card')
  const bakTitle=add(bak,'div','','tools-card-head')
  bakTitle.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},[['ellipse',{cx:'12',cy:'5',rx:'8',ry:'3'}],['path',{d:'M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3'}]]))
  add(bakTitle,'h2',it?'Backup e sincronizzazione progressi':'Progress backup & sync')
  add(bak,'p',it
    ?'Gli ospiti salvano nel browser (localStorage) e possono esportare un backup JSON — ideale per browser in incognito o privati.'
    :'Guests save in their browser (localStorage) and can export a JSON backup — great for private or incognito browsers.')
  const bakActions=add(bak,'div','','actions')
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
  button(bakActions,it?'Accedi / Sincronizza':'Sign in / Sync',()=>{
    if(typeof window.poliglottaOpenAccount==='function')window.poliglottaOpenAccount()
  },'tools-sync-btn')
  if(ideas.read().length)button(bakActions,t('exportIdeas'),exportIdeas)
  const status=add(bak,'p','','tools-status')
  status.setAttribute('role','status')
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    try{
      if(file.size>500000)throw Error()
      const progress=await file.text()
      state=mergeProgress(state,progress,data.path,data.en,code)
      render()
      go('tools')
      const s=main.querySelector('.tools-status')
      if(s)s.textContent=t('imported')
    }catch{status.textContent=t('invalid')}
    input.value=''
  }
  const repoWrap=add(bak,'div','','tools-repo-wrap')
  const repoBtn=add(repoWrap,'a','','tools-repo-btn')
  repoBtn.href='https://github.com/vesta-learning/poliglotta/tree/main/content'
  repoBtn.target='_blank';repoBtn.rel='noopener noreferrer'
  repoBtn.append(svgIcon('svg',{'aria-hidden':'true',viewBox:'0 0 24 24',fill:'currentColor'},[['path',{d:'M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z'}]]))
  add(repoBtn,'span',it?'Apri contenuti su GitHub':'Open content on GitHub')
}

function map() {
  const it=state.lang==='it'
  const done = Object.keys(state.scores).length
  const total = data.path.length
  const pct = total?Math.round((done/total)*100):0

  const mast=line('div','','map-hero')
  add(mast,'div',t('level'),'meta')
  add(mast,'h1',t('intro'))

  const buttons = add(mast,'div','','actions')
  const next = data.path.find(x => !state.scores[x.slug])
  if (state.run){
    const b=btnIcon(buttons,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],t('resume'),()=>go('quiz'),'primary')
    b.dataset.agentAction='resume'
  } else if (next){
    const b=btnIcon(buttons,[['polygon',{points:'6 4 20 12 6 20 6 4'}]],t('study')+' · '+lesson(next.slug).title,()=>go('lesson',next.slug),'primary')
    b.dataset.agentAction='study-next'
  }
  const progBtn=btnIcon(buttons,[['path',{d:'M18 20V10M12 20V4M6 20v-6'}]],t('scorecard'),()=>go('scorecard'))
  progBtn.dataset.agentAction='open-progress'
  const toolsBtn=btnIcon(buttons,[['path',{d:'M12 3v12m-5-5 5 5 5-5M4 19h16'}]],'Anki & Backup',()=>go('tools'))
  toolsBtn.dataset.agentAction='open-tools'
  btnIcon(buttons,[['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M9 12l2 2 4-4'}]],t('final')+' · '+(total*2),()=>start('final'))
  if (state.pending.length) button(buttons,t('retry')+' · '+state.pending.length,()=>start('review'))
  const due=calendar(state.schedule,state.pending).due
  if(due.length)button(buttons,t('due')+' · '+due.length,()=>start('scheduled'))

  // Prominent full-width progress bar card
  const barCard=add(mast,'div','','map-progress-card')
  const barTop=add(barCard,'div','','map-progress-top')
  add(barTop,'span',done+' / '+total+' '+t('completed')+' · '+chapters.size+(it?' capitoli':' chapters'))
  add(barTop,'strong',pct+'%','map-progress-pct')
  const track=add(barCard,'div','','sc-bar-track map-bar-track')
  const fill=add(track,'div','','sc-bar-fill')
  fill.style.width=pct+'%'

  // Main layout: stage-grouped 2-column chapter cards on LEFT, sticky Contents on RIGHT
  const book=line('div','','book-right')
  const stagesWrap=add(book,'div','','stages-wrap')
  const toc=add(book,'nav','','contents-right')
  toc.setAttribute('aria-label',t('contents'))
  add(toc,'h2',t('contents'))

  const chapterOrder=[...chapters.keys()]
  const headings=new Map()
  const stages=chapterStages()

  stages.forEach(([tier, entries], sIdx)=>{
    const stage=add(stagesWrap,'div','','stage-group')
    const sHead=add(stage,'div','','stage-head')
    add(sHead,'span',(it?'Fase ':'Stage ')+(sIdx+1),'stage-pill')
    if(entries.length>1){
      add(sHead,'span',entries.length+(it?' percorsi in parallelo':' parallel paths'),'stage-note')
    } else if(sIdx===0){
      add(sHead,'span',it?'Basi':'Foundations','stage-note')
    }
    const grid=add(stage,'div','','chapters-grid'+(entries.length===1?' single':''))

    for(const {chapter,deps} of entries){
      const items=chapters.get(chapter)
      const chDone=items.filter(x=>state.scores[x.slug]).length
      const chPct=items.length?Math.round((chDone/items.length)*100):0
      const chNum=String(chapterOrder.indexOf(chapter)+1).padStart(2,'0')
      const card=add(grid,'section','','chapter-card')
      card.dataset.agentId='chapter-'+chNum

      const cHead=add(card,'div','','chapter-card-head')
      const cTitle=add(cHead,'div','','chapter-card-title')
      add(cTitle,'span',chNum,'chapter-num')
      const heading=add(cTitle,'h2',title(chapter))
      heading.tabIndex=-1
      headings.set(chapter,heading)
      add(cHead,'span',chDone+' / '+items.length,'chapter-count')

      const cTrack=add(card,'div','','sc-bar-track chapter-bar')
      const cFill=add(cTrack,'div','','sc-bar-fill')
      cFill.style.width=chPct+'%'

      if(deps.length){
        const req=add(card,'div','','chapter-prereq')
        add(req,'span',(it?'Dopo: ':'After: ')+deps.map(title).join(', '))
      }

      const list=add(card,'div','','chapter-lessons')
      for(const {slug} of items){
        const result=state.scores[slug]
        const row=button(list,'',()=>go('lesson',slug),'chapter-lesson-row')
        row.dataset.agentId='lesson-'+slug
        add(row,'span',result?'✓':'○','sc-status '+(result?'good':'muted'))
        add(row,'span',lesson(slug).title)
        add(row,'span',result||'→',result?'chapter-lesson-score':'chapter-lesson-arrow')
      }

      const foot=add(card,'div','','chapter-card-foot')
      button(foot,t('scenario'),()=>{
        state.scenario={chapter,flip:Math.random()<0.5}
        go('scenario')
      },'chapter-foot-btn')
      button(foot,t('chapter')+' · '+(items.length*2),()=>start('chapter',chapter),'chapter-foot-btn')
      if(state.tests[chapter])add(foot,'span',state.tests[chapter],'sc-badge sc-badge-good')
    }
  })

  // Populate right-side Contents sidebar in chapter order
  chapterOrder.forEach((chapter, idx)=>{
    const items=chapters.get(chapter)
    const chDone=items.filter(x=>state.scores[x.slug]).length
    const n=String(idx+1).padStart(2,'0')
    const heading=headings.get(chapter)
    const jump=button(toc,'',()=>{
      heading.focus({preventScroll:true})
      heading.scrollIntoView({block:'center',behavior:'smooth'})
    })
    add(jump,'span',n)
    add(jump,'span',title(chapter))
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
    result.textContent=(ok?'Corretto. ':'Risposta prevista · '+card.answer+'. ')+card.rule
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
}
function read() {
  const slug = state.slug
  const info = lesson(slug)
  const pos = data.path.findIndex(item => item.slug === slug)
  const chapterName = data.path[pos].chapter
  const chapterLessons = chapters.get(chapterName)
  const chapterDone = chapterLessons.filter(item => state.scores[item.slug]).length

  const topbar = line('div','','lesson-topbar')
  button(topbar,'← '+level+' · '+title(chapterName),()=>go('map'),'lesson-back')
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
        add(card,'p',blocks[i+1],'example-card-note')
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

  if(data.path[pos-1] || data.path[pos+1]){
    const pager = add(article,'nav','','lesson-pager')
    pager.setAttribute('aria-label',state.lang==='it'?'Navigazione tra lezioni':'Lesson navigation')
    if(data.path[pos-1]){
      const prevBtn=button(pager,'',()=>go('lesson',data.path[pos-1].slug),'lesson-pager-card lesson-pager-prev')
      prevBtn.append(svgIcon('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'lesson-pager-arrow'},[['path',{d:'M19 12H5m6 6-6-6 6-6'}]]))
      const txt=add(prevBtn,'span','','lesson-pager-text')
      add(txt,'small',state.lang==='it'?'Lezione precedente':'Previous lesson')
      add(txt,'strong',lesson(data.path[pos-1].slug).title)
    }
    if(data.path[pos+1]){
      const nextBtn=button(pager,'',()=>go('lesson',data.path[pos+1].slug),'lesson-pager-card lesson-pager-next')
      const txt=add(nextBtn,'span','','lesson-pager-text')
      add(txt,'small',state.lang==='it'?'Lezione successiva':'Next lesson')
      add(txt,'strong',lesson(data.path[pos+1].slug).title)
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
  } else {
    const start = mode==='final'?2:0
    for (const {slug} of mode==='final'?data.path:chapters.get(scope)) {
      for (const index of [start,start+1]) queue.push({slug,index,flip:Math.random()<0.5})
    }
  }
  state.run = {revision:data.quizRevision,mode,scope,queue:shuffle(queue),answers:[],position:0}
  go('quiz')
}
function question(ref) {
  if (ref.id) return lesson(ref.slug).questions.find(q=>q.id===ref.id)
  const [prompt,correct,wrong] = data.exam[ref.slug][ref.index]
  const feedback=data.feedback?.[ref.slug+'-exam-'+ref.index]?.[state.lang]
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
  if (!ref.id) r.position++
  render()
}
function quiz() {
  const r = state.run
  if (r.position===r.queue.length) return report(r)
  const ref = r.queue[r.position]
  const q = question(ref)
  const practice = !!ref.id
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
    line('p',q.explanation)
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
    const pos = data.path.findIndex(x=>x.slug===r.scope)
    const next = data.path[pos+1]
    const chapter = data.path[pos].chapter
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
const systemTheme=matchMedia('(prefers-color-scheme: dark)')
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
const langFlags={ar:'🇸🇦',de:'🇩🇪',en:'🇬🇧',es:'🇪🇸',fr:'🇫🇷',hi:'🇮🇳',it:'🇮🇹',ja:'🇯🇵',ko:'🇰🇷',nl:'🇳🇱',pl:'🇵🇱',pt:'🇵🇹',ru:'🇷🇺',tr:'🇹🇷',zh:'🇨🇳'}
const langEnNames={ar:'Arabic',de:'German',en:'English',es:'Spanish',fr:'French',hi:'Hindi',it:'Italian',ja:'Japanese',ko:'Korean',nl:'Dutch',pl:'Polish',pt:'Portuguese',ru:'Russian',tr:'Turkish',zh:'Chinese'}
function langDisplay(lcode,lname){
  const eng=langEnNames[lcode]
  return eng&&eng.toLowerCase()!==String(lname).toLowerCase()?lname+' · '+eng:lname
}
const nativeLang=$('#lang')
if(nativeLang)nativeLang.remove()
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
    if(lcode===selectedUi)b.setAttribute('aria-current','true')
    add(b,'span',(langFlags[lcode]||'🌐')+' '+display)
    if(!explainReady.has(lcode)){
      const pill=add(b,'span','EN','lang-fallback-pill')
      pill.title='English fallback'
    }
    b.onclick=()=>{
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
      langPicker.open=false
      langSummary.focus()
      render()
    }
    langOptions.append(b)
  }
}
function renderLangPicker(){
  const rawName=allLocales[selectedUi]||selectedUi.toUpperCase()
  const displayName=langDisplay(selectedUi,rawName)
  langSummary.replaceChildren()
  langSummary.textContent=langFlags[selectedUi]||'🌐'
  const label=state.lang==='it'
    ?'Lingua dell’interfaccia e delle spiegazioni'
    :'Interface & explanation language'
  langSummary.setAttribute('aria-label',label+': '+displayName)
  langSummary.title=label+': '+displayName
  listLangOptions()
}
const noticeHost=document.createElement('div')
noticeHost.className='lang-notice'
noticeHost.hidden=true
main.before(noticeHost)
function renderLangNotice(){
  let dismissed=false
  try{dismissed=sessionStorage.getItem('polyglotta.langNoticeDismissed')==='1'}catch{}
  if(!selectedUi||explainReady.has(selectedUi)||dismissed){
    noticeHost.hidden=true
    noticeHost.replaceChildren()
    return
  }
  noticeHost.hidden=false
  noticeHost.replaceChildren()
  const box=add(noticeHost,'div')
  const langName=allLocales[selectedUi]||selectedUi.toUpperCase()
  const msg='Explanations in '+langName+' ('+selectedUi.toUpperCase()+') are not available yet. Showing English.'
  add(box,'span',msg)
  const link=add(box,'a','Help translate on GitHub')
  link.href='https://github.com/vesta-learning/poliglotta/tree/main/locales'
  link.target='_blank';link.rel='noopener noreferrer'
  button(box,'×',()=>{
    try{sessionStorage.setItem('polyglotta.langNoticeDismissed','1')}catch{}
    noticeHost.hidden=true
  }).setAttribute('aria-label','Dismiss notice')
}
langSearch.oninput=listLangOptions
langPicker.ontoggle=()=>{if(langPicker.open){prefs.open=false;langSearch.value='';listLangOptions();langSearch.focus()}}
langPicker.onkeydown=e=>{
  if(e.key==='Escape'){langPicker.open=false;langSummary.focus()}
  if(e.key==='ArrowDown'&&document.activeElement===langSearch){e.preventDefault();langOptions.querySelector('button')?.focus()}
}
const prefs=document.createElement('details')
prefs.className='prefs'
controls.append(prefs)
prefs.ontoggle=()=>{if(prefs.open)langPicker.open=false}
prefs.onkeydown=e=>{
  if(e.key==='Escape'){prefs.open=false;prefs.querySelector('summary')?.focus()}
}
document.addEventListener('click',e=>{
  if(!langPicker.contains(e.target))langPicker.open=false
  if(!prefs.contains(e.target))prefs.open=false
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
  const label=state.lang==='it'?(isNight?'Tema chiaro':'Tema scuro'):(isNight?'Light theme':'Dark theme')
  themeToggle.setAttribute('aria-label',label)
  themeToggle.title=label
}
function persistSettings(){
  try{localStorage.setItem(settingsKey,JSON.stringify(settings))}catch{$('#warning').textContent=t('storage')}
  writeWindowFallback({theme:settings.theme})
}
themeToggle.onclick=()=>{
  const next=effectiveTheme()==='night'?'light':'night'
  settings.theme=next
  applyThemeUI()
  persistSettings()
  appearance()
}
function appearance(){
  prefs.replaceChildren()
  const s=add(prefs,'summary','Aa')
  s.setAttribute('aria-label',t('appearance'))
  s.title=t('appearance')
  const panel=add(prefs,'div')
  const themeLabel=add(panel,'label',t('appearance'))
  const theme=add(themeLabel,'select')
  theme.setAttribute('aria-label',t('appearance'))
  for(const name of ['auto','paper','light','night'])add(theme,'option',t(name+'Theme')).value=name
  theme.value=settings.theme||'auto'
  if(!theme.value)theme.value='auto'
  const size=add(add(panel,'label',t('fontSize')),'select')
  for(const n of [100,112,125,150])add(size,'option',n+'%').value=n
  size.value=settings.size||100
  if(!size.value)size.value='100'
  const focus=button(panel,t('quiet'),()=>{
    settings.focus=!settings.focus
    change(true)
  })
  function change(event){
    if(event){
      settings.theme=theme.value
      settings.size=size.value
      persistSettings()
    }
    focus.setAttribute('aria-pressed',String(!!settings.focus))
    applyThemeUI()
  }
  theme.onchange=size.onchange=()=>change(true)
  focus.setAttribute('aria-pressed',String(!!settings.focus))
  applyThemeUI()
}
function syncThemeFromStorage(){
  settings=readSettings()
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
  const mapBtn=$('#map')
  const onMap=state.page==='map'
  mapBtn.textContent=t('map')
  mapBtn.disabled=onMap
  if(onMap)mapBtn.setAttribute('aria-current','page')
  else mapBtn.removeAttribute('aria-current')
  const crumbLevel=$('#crumb-level')
  if(crumbLevel){
    crumbLevel.textContent=level
    crumbLevel.disabled=onMap
    if(onMap)crumbLevel.setAttribute('aria-current','page')
    else crumbLevel.removeAttribute('aria-current')
    crumbLevel.onclick=()=>{if(state.page!=='map')go('map')}
  }
  main.replaceChildren()
  main.className=['map','scorecard','tools'].includes(state.page)?'':'reading'
  if (state.page==='lesson') read()
  else if (state.page==='quiz') quiz()
  else if(state.page==='scenario'&&data.scenarios[state.scenario?.chapter]) scenario()
  else if(state.page==='scorecard') scorecard()
  else if(state.page==='tools') tools()
  else map()
  while(previous.at(-1)?.page==='quiz'&&!state.run)previous.pop()
  back.hidden=!previous.length
  back.textContent='← '+t('previousPage')
  snapshot.textContent=state.lang==='it'
    ?'↓ Salva backup '+level+' (JSON)'
    :'↓ Save '+level+' backup (JSON)'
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
$('#map').onclick=()=>{
  if(state.page==='map')return
  if (state.run && state.run.position===state.run.queue.length) delete state.run
  go('map')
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
