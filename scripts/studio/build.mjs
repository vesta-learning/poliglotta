import { text } from 'node:stream/consumers'
// Local, isolated review build. Never place this output under apps/site.
import {privateDir} from './private.mjs'
import {landing} from '../landing/render.mjs'
import {renderGermanPreview} from '../landing/german-preview.mjs'
import {exportDatasets} from '../dev/export-datasets.mjs'
import { readFile, readdir, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { build } from 'esbuild'
import { caricaCorso } from '@poliglotta/content'

const curriculum = JSON.parse(await text(process.stdin))
const path = curriculum.filter(r=>r.level==='A1').map(({chapter,slug})=>({chapter,slug}))
const read = file => readFile(file, 'utf8')
const groups = JSON.parse(await read('sources/en/a1-families.json'))
const exam = JSON.parse(await read('sources/en/assessment.json'))
const allLocales = {}
for (const file of (await readdir('locales')).sort()) {
  if (/^[a-z]{2}\.json$/.test(file)) {
    const loc = JSON.parse(await read('locales/' + file))
    allLocales[file.slice(0, 2)] = loc.name
  }
}
const data = { ui:{}, allLocales, curriculum, path, exam: exam.questions }
for (const lang of ['it','en']) {
  data.ui[lang] = JSON.parse(await read('scripts/studio/'+lang+'.json'))
  const {catalogo, segnalazioni} = await caricaCorso('content', 'en', lang)
  if (!catalogo || segnalazioni.some(s => s.gravita === 'errore')) throw Error('Run npm run validate')
  data[lang] = Object.fromEntries(path.map(({slug}) => {
    const item = catalogo.items.get(slug)
    const questions = catalogo.pools.get(slug)?.questions
    if (!item?.corpo || !questions?.length || !data.exam[slug]) throw Error(slug)
    return [slug, { ...item, questions:a1Families(questions,groups[slug]) }]
  }))
  data.rules = catalogo.lingua.normalization
}
const {outputFiles} = await build({entryPoints:['scripts/studio/client.js'], bundle:true, write:false})
import { a1Families, makeLevel, variants } from './practice.mjs'
import { attachFeedback, applicationBank, validatePilot, validateSeparation, attachScenarios } from './validate.mjs'
import { createHash } from 'node:crypto'
const pilot = {}
for (const level of ['A2','B1','B2','C1','C2']) {
  const cards = JSON.parse(await read('sources/en/pilot/'+level+'.json'))
  const targets = curriculum.filter(r=>r.level===level).map(r=>r.slug)
  if (Object.keys(cards).some(key=>!targets.includes(key))) throw Error('Unexpected objective in '+level)
  Object.assign(pilot,cards)
}
validatePilot(curriculum,pilot)
const pairs=(await read('sources/en/practice/contrasts.txt')).trim().split(/\r?\n/).map(line=>line.split('|'))
const contrasts=Object.fromEntries(pairs)
if(pairs.length!==Object.keys(pilot).length || Object.keys(pilot).some(id=>!contrasts[id])) throw Error('Check lesson contrasts')
const fingerprint=body=>createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0,16)
const courses={A1:{...data,level:'A1'}}
for(const level of Object.keys(variants)){
  const source=await read('sources/en/practice/'+level+'.txt')
  courses[level]={ui:data.ui,allLocales,curriculum,rules:data.rules,...makeLevel(level,curriculum,pilot,source,contrasts)}
  const course=courses[level]
  course.applications=applicationBank(course.path,await read('sources/en/application/'+level+'.txt'))
  for(const item of Object.values(course.applications))item.revision=fingerprint(item)
}
attachScenarios(courses,await read('sources/en/scenarios.txt'))
attachFeedback(courses,await read('sources/en/feedback.txt'))
validateSeparation(courses,pilot)
await mkdir('dist', {recursive:true})
const counts={}
for(const [level,data] of Object.entries(courses)){
  // Scheduling metadata alone does not invalidate an active session.
  const versionRows=lang=>level==='A1'?Object.fromEntries(Object.entries(data[lang]).map(([slug,item])=>[
    slug,{...item,questions:item.questions.map(({family,...q})=>q)}
  ])):data[lang]
  data.quizRevision=fingerprint([data.exam,versionRows('en'),versionRows('it')])
  const enChapters = data.chapterNames || ['Introductions','Objects','Habits','Conversation','People and things','Home and shopping','A day in your life','Actions']
  const titleIt = data.path[0].chapter+' · '+data.path.at(-1).chapter
  const titleEn = enChapters[0]+' · '+enChapters.at(-1)
  counts[level]={
    practice:Object.values(data.it).reduce((sum,item)=>sum+item.questions.length,0),
    lessons:data.path.length,title:titleIt,titleIt,titleEn,
    chapters:new Set(data.path.map(r=>r.chapter)).size
  }

}
// Review notes refer to a particular text. A new revision needs a fresh verdict.
const records=[]
function record(row, id, type, body) {
  const revision=fingerprint(body)
  records.push({slug:row.slug,level:row.level,id,type,revision,...body})
}
for (const row of curriculum) {
  const {slug} = row
  const data=courses[row.level]
  const it = data.it[slug], en = data.en[slug]
  record(row,slug,'Lezione',{prompt:it.title,it:it.corpo,en:en.title+'\n'+en.corpo})
  if (row.level!=='A1') {
    const card = pilot[slug]
    const {prompt,answer,alternative,it:explainIt,en:explainEn}=data.applications[slug]
    record(row,slug+'-apply','Applicazione',{prompt,answer,alternative,it:explainIt,en:explainEn})
    record(row,slug+'-check','Pratica',{...card,it:card.rule})
    record(row,slug+'-writing','Produzione',{prompt:card.task,answer:card.model,it:card.rule})
  }
  for (const q of it.questions) {
    const other=en.questions.find(x=>x.id===q.id)
    const solution=q.type==='mcq'?q.options[q.answer]:q.accept.join(' / ')
    record(row,q.id,'Pratica',{prompt:q.prompt,answer:solution,
      target:q.type==='error-id'?q.prompt.split(/\s+/)[q.wrong_token]:'',
      alternative:q.options?.filter((_,i)=>i!==q.answer).join(' · '),
      it:q.explanation,en:other.explanation})
  }
  const scenario=data.scenarios[row.chapter]
  if(scenario.slug===slug){
    const {prompt,answer,alternative,it,en}=scenario
    record(row,slug+'-scenario','Situazione',{prompt,answer,alternative,it,en})
  }
  data.exam[slug].forEach(([prompt,answer,alternative],i)=>
    record(row,slug+'-exam-'+i,i<2?'Capitolo':'Finale',{prompt,answer,alternative,...data.feedback?.[slug+'-exam-'+i]}))
}
if (records.length!==new Set(records.map(r=>r.id)).size) throw Error('Duplicate review ID')
const portal = await build({entryPoints:['scripts/studio/portal.js'],bundle:true,write:false})
const studioCss = [
  await read('scripts/ui/tokens.css'),
  await read('scripts/ui/shell.css'),
  await read('scripts/ui/controls.css'),
  await read('scripts/studio/studio.css'),
].join('\n')
const themeInit = (await read('scripts/ui/theme-init.js')).trim()
const accountClient = await read('scripts/ui/account.js')
const portalCss = await read('scripts/studio/portal.css')
const pageHtml = await read('scripts/studio/page.html')
const template = pageHtml
  .replace('/*CSS*/', () => studioCss)
  .replace('/*THEME*/', () => themeInit)
const portalTemplate = pageHtml
  .replace('/*CSS*/', () => studioCss + '\n' + portalCss)
  .replace('/*THEME*/', () => themeInit)
for(const [level,data] of Object.entries(courses)){
  if(level!=='A1')data.writing=Object.fromEntries(data.path.map(({slug})=>{
    const {task,model,prompt,answer,alternative,rule}=pilot[slug]
    return [slug,{task,model,prompt,answer,alternative,rule}]
  }))
  data.revisions=Object.fromEntries(records.filter(r=>r.level===level).map(r=>[r.id,r.revision]))
  const html = template
    .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/*CLIENT*/', () => (outputFiles[0].text + '\n' + accountClient).replaceAll('</script', '<\\/script'))
    .replace('Poliglotta · English A1','Poliglotta · English '+level)
  await mkdir(privateDir+'/en/'+level.toLowerCase(),{recursive:true,mode:0o700})
  await writeFile(privateDir+'/en/'+level.toLowerCase()+'/index.html',html,{mode:0o600})
  await mkdir('dist/en/'+level.toLowerCase(),{recursive:true})
  await writeFile('dist/en/'+level.toLowerCase()+'/index.html',html)
}
function portalPage(payload,header,iconHref='favicon.svg'){
  return portalTemplate
    .replace('Poliglotta · English A1','Poliglotta · Studio e revisione')
    .replace('href="../../favicon.svg"','href="'+iconHref+'"')
    .replace(/<header>[\s\S]*?<\/header>/,()=>'<header class="portal-header"><strong class="logo">Poliglotta</strong>'+header+'</header>')
    .replace('/*DATA*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
    .replace('/*CLIENT*/',()=>portal.outputFiles[0].text.replaceAll('</script','<\\/script'))
}
// Share one chapter without the full bank, local verdicts or learner state.
const packets=[]
await mkdir(privateDir+'/review',{recursive:true,mode:0o700})
// Preserve local copies generated before the public/private split outside the student tree.
try{await rename('dist/review',privateDir+'/legacy-'+Date.now())}catch(error){if(error.code!=='ENOENT')throw error}
// Remove legacy flat preview files replaced by ISO 639-1 routes (/en/, /en/a1/..c2/).
for (const old of ['dist/inglese', 'dist/english-a1.html', 'dist/english-a2.html', 'dist/english-b1.html', 'dist/english-b2.html', 'dist/english-c1.html', 'dist/english-c2.html']) {
  await rm(old, { recursive: true, force: true })
}
await mkdir('dist/en',{recursive:true})
await writeFile('dist/index.html',await landing('.',false,counts))
await writeFile('dist/en/index.html',await landing('.',true,counts))
await mkdir('dist/de',{recursive:true})
await writeFile('dist/de/index.html',await renderGermanPreview('.'))
const faviconSvg = await read('apps/site/public/favicon.svg')
await writeFile('dist/favicon.svg', faviconSvg)
await writeFile(privateDir+'/favicon.svg', faviconSvg, {mode:0o600})
await writeFile('dist/llms.txt',await read('apps/site/public/llms.txt'))
for(const [level,rows] of Map.groupBy(curriculum,row=>row.level)){
  for(const [chapter,section] of Map.groupBy(rows,row=>row.chapter)){
    const slugs=new Set(section.map(row=>row.slug))
    const subset=records.filter(r=>slugs.has(r.slug))
    const id=level.toLowerCase()+'-'+section[0].slug
    if(!/^[a-z0-9-]+$/.test(id))throw Error('Invalid chapter ID')
    const packet={level,chapter,id,revision:fingerprint(subset),size:subset.length}
    packets.push(packet)
    const page=portalPage({curriculum:section,records:subset,packet},
      '<nav class="portal-nav" aria-label="Revisione"><button type="button" id="review">Revisione</button><button type="button" id="help">Istruzioni</button></nav><div class="portal-header-end"><span class="portal-packet-badge">Lotto privato</span></div>','../favicon.svg')
    await writeFile(privateDir+'/review/'+id+'.html',page)
  }
}
const home=portalPage({curriculum,pilot,records,counts,packets},
  '<nav class="portal-nav" aria-label="Console admin">'+
    '<button type="button" id="tab-review">Revisione</button>'+
    '<button type="button" id="tab-courses">Corsi</button>'+
    '<button type="button" id="tab-queue">Coda &amp; Report</button>'+
    '<button type="button" id="tab-tools">Strumenti</button>'+
  '</nav>'+
  '<div class="portal-header-end">'+
    '<form class="portal-logout" action="/logout" method="post"><button type="submit">Esci</button></form>'+
  '</div>')
await writeFile(privateDir+'/index.html',home,{mode:0o600})
await exportDatasets('.')
console.log('Studio → dist/index.html',records.length,'records in',packets.length,'chapter packets')
