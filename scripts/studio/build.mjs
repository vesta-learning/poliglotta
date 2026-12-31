import {buildClips} from './pronunciation.mjs'
import {execFileSync} from 'node:child_process'
import {slugifySegment} from '../ui/level-nav.mjs'
import {examFeedback} from './exam-feedback.js'
import {spanish} from './review-ui.js'
import {getLevelModules, getCourseVocabularyIndex} from './level-modules.mjs'
import {LOGO_INNER} from '../ui/brand.mjs'
import {getCourseMeta} from '../ui/courses.mjs'
import {buildSiteFooterLinks, escapeHtml, renderFooterHtml} from '../ui/html.mjs'
import {renderStaticPage} from '../ui/page-shell.mjs'
import {emitHashedAsset, readSharedUiCss} from '../ui/assets.mjs'
import { text } from 'node:stream/consumers'
// Local, isolated review build. Never place this output under apps/site.
import {privateDir} from './private.mjs'
import {landing} from '../landing/render.mjs'
import {buildGermanCourses,LESSONS,LEVELS} from '../landing/german-preview.mjs'
import {exportDatasets} from '../dev/export-datasets.mjs'
import {exportAnkiGuide} from '../dev/anki-guide.mjs'
import {exportRoadmap} from '../dev/render-roadmap.mjs'
import {exportContribute} from "../dev/contribute-page.mjs"
import {exportMissionPage} from '../dev/mission-page.mjs'
import {exportApiPage} from '../dev/api-page.mjs'
import {exportAccountPage} from '../dev/account-page.mjs'
import {exportStaffPage} from '../dev/staff-page.mjs'
import {exportGovernancePage} from '../dev/governance-page.mjs'
import {exportTeachersPage} from '../dev/teachers-page.mjs'
import {exportLeaderboardPage} from '../dev/leaderboard-page.mjs'
import {exportLeaguesPage} from '../dev/leagues-page.mjs'
import {exportHubPages} from '../dev/hub-pages.mjs'
import {exportAccessibilityPage} from '../dev/accessibility-page.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, readdir, mkdir, writeFile, rename, rm, lstat, copyFile, link } from 'node:fs/promises'
import { build } from 'esbuild'
import { caricaCorso } from '@poliglotta/content'
import {
  collectCourseQuestionStats,
  loadCourseAssessmentBanks,
  loadEnglishAssessmentBanks,
  validateAssessmentBank,
} from './assessment-banks.mjs'

const curriculum = JSON.parse(await text(process.stdin))
const path = curriculum.filter(r=>r.level==='A1').map(({chapter,slug})=>({chapter,slug}))
const read = file => readFile(file, 'utf8')
const groups = JSON.parse(await read('sources/en/a1-families.json'))
const exam = JSON.parse(await read('sources/en/assessment.json'))
const allLocales = {}
const localeUi = {}
for (const file of (await readdir('locales')).sort()) {
  if (/^[a-z]{2}\.json$/.test(file)) {
    const code = file.slice(0, 2)
    const loc = JSON.parse(await read('locales/' + file))
    allLocales[code] = loc.name
    localeUi[code] = {
      english: loc.english || 'English',
      german: loc.german || 'German',
      downloads: loc.downloads || 'Download & Dataset',
      soon: loc.soon || 'Coming soon',
    }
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
async function loadNotes(name){
  const notes=new Map()
  for(const line of (await read('sources/en/practice/'+name+'-notes.txt')).trim().split(/\r?\n/)){
    const [id,it,en,...extra]=line.split('|')
    if(!Object.hasOwn(contrasts,id)||notes.has(id)||!it?.trim()||!en?.trim()||it===en||extra.length)throw Error('Invalid '+name+' note '+id)
    notes.set(id,{it,en})
  }
  if(notes.size!==pairs.length)throw Error('Missing '+name+' notes')
  return notes
}
const [notes,checks,models]=await Promise.all(['contrast','check','writing'].map(loadNotes))
const fingerprint=body=>createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0,16)
const cues=new Map()
let group
for(const line of (await read('sources/en/practice/c2-cues.txt')).trim().split(/\r?\n/)){
  if(!line.includes('|')){
    if(!pilot[line]||cues.has(line))throw Error('Unknown or duplicate cue group '+line)
    group=[]
    cues.set(line,group)
    continue
  }
  const [hint,it,en,...extra]=line.split('|')
  if(!hint||!it||!en||extra.length)throw Error('Invalid cue '+line)
  group.push({it:'«'+hint+'» · '+it,en:'“'+hint+'” · '+en})
}
const courses={A1:{...data,level:'A1'}}
for(const level of Object.keys(variants)){
  const source=await read('sources/en/practice/'+level+'.txt')
  courses[level]={ui:data.ui,allLocales,curriculum,rules:data.rules,...makeLevel(level,curriculum,pilot,source,contrasts,notes,cues)}
  const course=courses[level]
  course.applications=applicationBank(course.path,await read('sources/en/application/'+level+'.txt'))
  for(const item of Object.values(course.applications))item.revision=fingerprint(item)
}
attachScenarios(courses,await read('sources/en/scenarios.txt'))
attachFeedback(courses,await read('sources/en/feedback.txt'))
const validSlugsByLevel = Object.fromEntries(
  Object.entries(courses).map(([lvl, c]) => [lvl, new Set(c.path.map((r) => r.slug))]),
)
const enAssessmentBanks = await loadEnglishAssessmentBanks('.')
validateAssessmentBank(enAssessmentBanks.poliglottaBank, { validSlugsByLevel, expectedSource: 'poliglotta' })
validateAssessmentBank(enAssessmentBanks.universalBank, { validSlugsByLevel, expectedSource: 'universalcefr' })
for (const [lvl, course] of Object.entries(courses)) {
  const poliglottaLevel = enAssessmentBanks.poliglotta.filter((item) => item.level === lvl)
  const universalLevel = enAssessmentBanks.universalcefr.filter((item) => item.level === lvl)
  course.assessmentBank = [...poliglottaLevel, ...universalLevel]
  course.assessmentMeta = {
    poliglottaCount: poliglottaLevel.length,
    universalcefrCount: universalLevel.length,
    universalcefrStatus: enAssessmentBanks.meta.universalcefrStatus,
    universalcefrLearnerDisplay: enAssessmentBanks.meta.universalcefrLearnerDisplay,
  }
}
validateSeparation(courses,pilot)
for(const course of Object.values(courses)){
  course.examNotes={}
  for(const {slug} of course.path){
    course.exam[slug].forEach(([,answer],i)=>{
      const key=slug+'-exam-'+i
      course.examNotes[key]=examFeedback(slug,i,answer,course.feedback[key],course)
    })
  }
}

const counts={}
for(const [level,data] of Object.entries(courses)){
  // Scheduling metadata alone does not invalidate an active session.
  const versionRows=lang=>level==='A1'?Object.fromEntries(Object.entries(data[lang]).map(([slug,item])=>[
    slug,{...item,questions:item.questions.map(({family,...q})=>q)}
  ])):data[lang]
  data.quizRevision=fingerprint([data.exam,versionRows('en'),versionRows('it'),data.assessmentBank||[]])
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
const german={curriculum:[],records:[]}
for(const lesson of LESSONS){
  const {id:slug,level,titleIt,exampleDe,bodyIt,bodyEn,question,options,answer}=lesson
  german.curriculum.push({slug,level,objective:titleIt,chapter:lesson.category})
  for(const [id,type,body] of [
    [slug,'Lezione',{prompt:titleIt,it:bodyIt+'\n> '+exampleDe+'\n'+lesson.exampleIt,en:lesson.titleEn+'\n'+bodyEn+'\n> '+exampleDe+'\n'+lesson.exampleEn}],
    [slug+'-quiz','Pratica',{prompt:question,answer:options[answer],alternative:options.filter((_,i)=>i!==answer).join(' · '),it:bodyIt,en:bodyEn}]
  ]){
    if(spanish[slug])body.es=spanish[slug].join('\n')+'\n> '+exampleDe
    german.records.push({slug,level,id,type,revision:fingerprint(body),...body})
  }
}
function record(row, id, type, body) {
  if(spanish[id])body.es=spanish[id].join('\n')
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
    const checkNotes=checks.get(slug),writingNotes=models.get(slug)
    record(row,slug+'-check','Pratica',{...card,...checkNotes})
    record(row,slug+'-writing','Produzione',{prompt:card.task,answer:card.model,...writingNotes})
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
  data.exam[slug].forEach(([prompt,answer,...alternatives],i)=>
    record(row,slug+'-exam-'+i,i<2?'Capitolo':'Finale',{prompt,answer,alternative:alternatives.join(' · '),...data.examNotes[slug+'-exam-'+i]}))
}
if (records.length!==new Set(records.map(r=>r.id)).size) throw Error('Duplicate review ID')
if (process.argv.includes('--editorial-inventory')) {
  const de = buildGermanCourses(data.ui,allLocales,data.rules,german.records,fingerprint)
  const banks = await loadCourseAssessmentBanks('de','.')
  de.A1.assessmentBank = banks.poliglotta.filter(item => item.level === 'A1')
  await new Promise(resolve => process.stdout.write(JSON.stringify({ en:courses, de:{ A1:de.A1 }, records }), resolve))
  process.exit(0)
}
await mkdir('dist', {recursive:true})
const {outputFiles} = await build({entryPoints:['scripts/studio/client.js'], bundle:true, write:false, minifyWhitespace:true})
const portal = await build({entryPoints:['scripts/studio/portal.js'],bundle:true,write:false})
const studioCss = [await readSharedUiCss('.'), await read('scripts/studio/studio.css')].join('\n')
const themeInit = (await read('scripts/ui/theme-init.js')).trim()
const accountClient = await read('scripts/ui/account.js')
const portalCss = await read('scripts/studio/portal.css')
const studioClientBundle = outputFiles[0].text + '\n' + accountClient
const cssHash = createHash('sha256').update(studioCss).digest('hex').slice(0, 12)
const jsHash = createHash('sha256').update(studioClientBundle).digest('hex').slice(0, 12)
const studioCssFile = 'studio.' + cssHash + '.css'
const studioJsFile = 'studio-client.' + jsHash + '.js'
const studioDataFiles = new Map()
const vocabularyAssets = new Map()
const accountMinified = (await build({
  entryPoints: ['scripts/ui/account.js'],
  bundle: false,
  minifyWhitespace: true,
  write: false,
})).outputFiles[0].text
const accountHash = createHash('sha256').update(accountMinified).digest('hex').slice(0, 12)
const accountAssetFile = 'account.' + accountHash + '.js'
await mkdir('dist/assets', { recursive: true })
for (const entry of await readdir('dist/assets')) {
  if ((/^studio(?:-client|-data|-vocabulary|-explain-[a-z0-9-]+)?\.[a-f0-9]+\.(?:css|js|json)$/.test(entry) && entry !== studioCssFile && entry !== studioJsFile) || (/^account\.[a-f0-9]+\.js$/.test(entry) && entry !== accountAssetFile)) {
    await rm('dist/assets/' + entry, { force: true })
  }
}
for (const [name, content] of [[studioCssFile, studioCss], [studioJsFile, studioClientBundle], [accountAssetFile, accountMinified]]) {
  const tmp = 'dist/assets/' + name + '.' + process.pid + '.tmp'
  await writeFile(tmp, content)
  await rename(tmp, 'dist/assets/' + name)
}
const pageHtml = (await read('scripts/studio/page.html')).replace('<!--BRAND-->', LOGO_INNER)
const template = pageHtml
  .replace('/*CSS*/', () => studioCss)
  .replace('/*THEME*/', () => themeInit)
const fileAssetBootstrap = `
;(function(){
  if(location.protocol!=='file:')return
  const prefix=['grammar','vocabulary','listening','assessments'].includes(location.pathname.split('/').at(-2))?'../../../':'../../'
  document.getElementById('pg-studio-css').href=prefix+'assets/${studioCssFile}'
  document.addEventListener('DOMContentLoaded',function(){
    const dataEl=document.getElementById('pg-studio-data')
    if(dataEl){
      const src=dataEl.getAttribute('src')||''
      const file=src.split('/').pop()
      if(file){
        const ds=document.createElement('script')
        ds.src=prefix+'assets/'+file
        document.head.appendChild(ds)
      }
    }
    const script=document.createElement('script')
    script.src=prefix+'assets/${studioJsFile}'
    document.head.appendChild(script)
  },{once:true})
})()`
const distTemplate = pageHtml
  .replace('<style>/*CSS*/</style>', () => '<link id="pg-studio-css" rel="stylesheet" href="/assets/' + studioCssFile + '">')
  .replace('/*THEME*/', () => themeInit + fileAssetBootstrap)
  .replace('<script>/*CLIENT*/</script>', () => '<script id="pg-studio-js" src="/assets/' + studioJsFile + '" defer></script>')
const portalTemplate = pageHtml
  .replace('/*CSS*/', () => studioCss + '\n' + portalCss)
  .replace('/*THEME*/', () => themeInit)
const exerciseIndex=[...records.map(r=>({...r,course:'en'})),...german.records.map(r=>({...r,course:'de'}))]
  .filter(r=>r.type==='Pratica'||r.type==='Capitolo'||r.type==='Finale')
  .filter(r=>!r.id.endsWith('-check'))
  .map(({id,slug,level,course})=>({id,slug,level,course}))
import {assembleExplanation} from './explanation.mjs'
function buildExplainAssets(course, level, pathRows) {
  if (course !== 'en') return {}
  const assets = {}
  const lvlLower = String(level).toLowerCase()
  for (const locale of Object.keys(allLocales)) {
    if (locale === 'it' || locale === 'en') continue
    const entries = {}
    for (const { slug } of pathRows) {
      const primary = `content/en/in/${locale}/items/${slug}.md`
      const draft = `sources/en/translations/${locale}/items/${slug}.md`
      const file = existsSync(primary) ? primary : existsSync(draft) ? draft : ''
      if (!file) continue
      const parsed = assembleExplanation(readFileSync(file, 'utf8'), locale, level, courses[level].en[slug].corpo)
      if (parsed) entries[slug] = parsed
    }
    if (!Object.keys(entries).length) continue
    const text = JSON.stringify(entries)
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 12)
    const name = `studio-explain-${lvlLower}-${locale}.${hash}.json`
    studioDataFiles.set(name, text)
    assets[locale] = name
  }
  return assets
}
function renderStudioPage(courseData,level,useExternalAssets=false){
  const courseTitle=courseData.courseMeta?.native||'English'
  const enriched={...courseData,localeUi,levelModules:getLevelModules(courseData.course||'en',level),allVocabulary:getCourseVocabularyIndex(courseData.course||'en')}
  enriched.clips=process.env.POLIGLOTTA_ESPEAK==='1'?buildClips(enriched):{}
  if(useExternalAssets){
    const course=courseData.course||'en'
    if(!vocabularyAssets.has(course)){
      const text=JSON.stringify(enriched.allVocabulary)
      const name='studio-vocabulary.'+createHash('sha256').update(text).digest('hex').slice(0,12)+'.js'
      vocabularyAssets.set(course,name)
      studioDataFiles.set(name,'window.__PG_VOCABULARY__='+text+';')
    }
    enriched.vocabularyAsset=vocabularyAssets.get(course)
    delete enriched.allVocabulary
    const explainAssets=buildExplainAssets(course,level,courseData.path||[])
    if(Object.keys(explainAssets).length)enriched.explainAssets=explainAssets
  }
  const dataText=JSON.stringify(enriched).replaceAll('<','\\u003c')
  const dataHash=createHash('sha256').update(dataText).digest('hex').slice(0,12)
  const dataFile='studio-data.'+dataHash+'.js'
  if(useExternalAssets)studioDataFiles.set(dataFile,'window.__PG_STUDIO_DATA__='+dataText+';')
  const base=useExternalAssets?distTemplate:template
  return base
    .replace('<a class="languages" href="../index.html">English</a>',()=>'<a class="languages" href="../index.html">'+courseTitle+'</a>')
    .replace('<script type="application/json" id="data">/*DATA*/</script>',()=>useExternalAssets?'<script id="pg-studio-data" src="/assets/'+dataFile+'" defer></script>':'<script type="application/json" id="data">'+dataText+'</script>')
    .replace('/*CLIENT*/',()=>studioClientBundle.replaceAll('</script','<\\/script'))
    .replace('Poliglotta · English A1','Poliglotta · '+courseTitle+' '+level)
}

const CEFR_OG_ACCENT = {
  a1: '#facc15',
  a2: '#fb923c',
  b1: '#38bdf8',
  b2: '#60a5fa',
  c1: '#fb7185',
  c2: '#f87171',
}
const OG_ORIGIN = 'https://poliglotta.org'
const ogCards = [
  { path: 'dist/og/home.png', eyebrow: 'POLIGLOTTA · OPEN SOURCE', title: 'Una lingua, una pagina alla volta.', subtitle: 'Grammatica chiara, esempi commentati e pratica gratuita.', accent: '#ffa588' },
  { path: 'dist/og/en.png', eyebrow: 'CORSO · INGLESE', title: 'English · CEFR A1–C2', subtitle: 'Lezioni, lessico, ascolto ed esercizi interattivi.', accent: '#38bdf8' },
  { path: 'dist/og/de.png', eyebrow: 'CORSO · TEDESCO', title: 'Deutsch · A1 Preview', subtitle: 'Lezioni, lessico e prime verifiche in tedesco.', accent: '#facc15' },
]
const sitemapUrls = new Set([
  `${OG_ORIGIN}/`,
  `${OG_ORIGIN}/en/`,
  `${OG_ORIGIN}/de/`,
  `${OG_ORIGIN}/en/placement/`,
  `${OG_ORIGIN}/de/placement/`,
  `${OG_ORIGIN}/project/`,
  `${OG_ORIGIN}/resources/`,
  `${OG_ORIGIN}/rules/`,
  `${OG_ORIGIN}/mission/`,
  `${OG_ORIGIN}/licenses/`,
  `${OG_ORIGIN}/governance/`,
  `${OG_ORIGIN}/teachers/`,
  `${OG_ORIGIN}/downloads/`,
  `${OG_ORIGIN}/downloads/de/`,
  `${OG_ORIGIN}/contribute/`,
  `${OG_ORIGIN}/api/`,
  `${OG_ORIGIN}/anki-guide/`,
  `${OG_ORIGIN}/accessibility/`,
  `${OG_ORIGIN}/roadmap/`,
  `${OG_ORIGIN}/leaderboard/`,
  `${OG_ORIGIN}/leagues/`,
])
function applyOgMeta(html, { title, description, url, image }) {
  const esc = escapeHtml
  sitemapUrls.add(url)
  return html
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace(/<meta property="og:title" content="[^"]*">/, () => `<meta name="description" content="${esc(description)}">\n<link rel="canonical" href="${esc(url)}">\n<meta property="og:title" content="${esc(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, () => `<meta property="og:description" content="${esc(description)}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/, () => `<meta name="twitter:title" content="${esc(title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, () => `<meta name="twitter:description" content="${esc(description)}">`)
    .replace(
      /<meta property="og:site_name" content="[^"]*">/,
      () => `<meta property="og:site_name" content="Poliglotta">\n<meta property="og:url" content="${esc(url)}">\n<meta property="og:image" content="${esc(image)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:image" content="${esc(image)}">`,
    )
}
function rewriteRelativeDepth(html, extraLevels) {
  const prefix = '../'.repeat(extraLevels)
  return html
    .split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/gi)
    .map((chunk, i) => i % 2 === 1 ? chunk : chunk
      .replace(/(href|src)="\.\.\/\.\.\//g, `$1="${prefix}../../`)
      .replace(/(href|src)="\.\.\/index\.html"/g, `$1="${prefix}../index.html"`))
    .join('')
}

// Serve direct section URLs even on static hosts that fall back to the landing
// page for unknown paths. Reuse identical bytes locally and in content-addressed uploads.
async function writeLevelEntries(dir,html,courseData=null,level=''){
  for(const [name,content] of studioDataFiles){
    const tmp='dist/assets/'+name+'.'+process.pid+'.tmp'
    await writeFile(tmp,content)
    await rename(tmp,'dist/assets/'+name)
    studioDataFiles.delete(name)
  }
  const course = courseData?.course || (dir.includes('/de/') ? 'de' : 'en')
  const lvlLower = String(level || dir.split('/').pop() || 'a1').toLowerCase()
  const lvlUpper = lvlLower.toUpperCase()
  const courseTitle = courseData?.courseMeta?.native || (course === 'de' ? 'Deutsch' : 'English')
  const accent = CEFR_OG_ACCENT[lvlLower] || '#ffa588'
  const hubOgFile = `${course}-${lvlLower}.png`
  const hubTitle = `Poliglotta · ${courseTitle} ${lvlUpper}`
  const hubDesc = `Corso gratuito di ${courseTitle} livello ${lvlUpper}: grammatica, lessico, ascolto ed esercizi interattivi.`
  ogCards.push({
    path: `dist/og/${hubOgFile}`,
    eyebrow: `${courseTitle} · ${lvlUpper}`,
    title: `${courseTitle} ${lvlUpper}`,
    subtitle: 'Grammatica, lessico, ascolto e valutazioni',
    accent,
  })
  await mkdir(dir,{recursive:true})
  const index=dir+'/index.html'
  await writeFile(index, applyOgMeta(html, {
    title: hubTitle,
    description: hubDesc,
    url: `${OG_ORIGIN}/${course}/${lvlLower}/`,
    image: `${OG_ORIGIN}/og/${hubOgFile}`,
  }))
  const sectionLabels = {
    grammar: ['Grammatica', 'Spiegazioni chiare ed esempi commentati'],
    vocabulary: ['Lessico', 'Parole chiave ad alta frequenza'],
    listening: ['Ascolto', 'Risorse di comprensione orale'],
    assessments: ['Valutazioni', 'Verifica le tue competenze'],
  }
  const baseDeeperHtml = rewriteRelativeDepth(html, 1)
    .replaceAll('src="../../assets/studio-data.', 'src="../../../assets/studio-data.')
  for(const section of ['grammar','vocabulary','listening','assessments']){
    const folder=dir+'/'+section
    await mkdir(folder,{recursive:true})
    const target=folder+'/index.html'
    await rm(target,{force:true})
    const [secLabel, secDesc] = sectionLabels[section]
    const secOgFile = `${course}-${lvlLower}-${section}.png`
    ogCards.push({
      path: `dist/og/${secOgFile}`,
      eyebrow: `${courseTitle} · ${lvlUpper}`,
      title: `${secLabel} · ${courseTitle} ${lvlUpper}`,
      subtitle: secDesc,
      accent,
    })
    await writeFile(target, applyOgMeta(baseDeeperHtml, {
      title: `Poliglotta · ${courseTitle} ${lvlUpper} · ${secLabel}`,
      description: `${secDesc} (${courseTitle} ${lvlUpper}).`,
      url: `${OG_ORIGIN}/${course}/${lvlLower}/${section}/`,
      image: `${OG_ORIGIN}/og/${secOgFile}`,
    }))
  }
  // Generate static OG meta shells + PNG preview cards for every individual lesson.
  if (Array.isArray(courseData?.path) && courseData.path.length) {
    const chapterList = [...new Set(courseData.path.map((r) => r.chapter))]
    const chapterNames = courseData.chapterNames || ['Introductions','Objects','Habits','Conversation','People and things','Home and shopping','A day in your life','Actions']
    const chapterSlugMap = Object.fromEntries(
      chapterList.map((ch, i) => [ch, slugifySegment(chapterNames[i] || ch)])
    )
    const lessonBaseHtml = rewriteRelativeDepth(html, 3)
    for (const row of courseData.path) {
      const chSeg = chapterSlugMap[row.chapter]
      const slugSeg = slugifySegment(row.slug)
      const infoIt = courseData.it?.[row.slug] || courseData.en?.[row.slug] || {}
      const lessonTitle = infoIt.title || row.slug
      const lessonOgFile = `${course}-${lvlLower}-${slugSeg}.png`
      ogCards.push({
        path: `dist/og/${lessonOgFile}`,
        eyebrow: `${courseTitle} · ${lvlUpper} · ${row.chapter}`,
        title: lessonTitle,
        subtitle: `Lezione di ${courseTitle} ${lvlUpper}`,
        accent,
      })
      const lessonDir = `${dir}/grammar/${chSeg}/${slugSeg}`
      await mkdir(lessonDir, { recursive: true })
      await writeFile(`${lessonDir}/index.html`, applyOgMeta(lessonBaseHtml, {
        title: `${lessonTitle} · ${courseTitle} ${lvlUpper} · Poliglotta`,
        description: `${row.chapter} — ${lessonTitle} (${courseTitle} ${lvlUpper}) su Poliglotta.`,
        url: `${OG_ORIGIN}/${course}/${lvlLower}/grammar/${chSeg}/${slugSeg}/`,
        image: `${OG_ORIGIN}/og/${lessonOgFile}`,
      }))
    }
  }
}
for(const [level,data] of Object.entries(courses)){
  if(level!=='A1')data.writing=Object.fromEntries(data.path.map(({slug})=>{
    const {task,model,prompt,answer,alternative}=pilot[slug]
    const checkNotes=checks.get(slug),writingNotes=models.get(slug)
    return [slug,{task,model,prompt,answer,alternative,checkNotes,writingNotes}]
  }))
  data.course='en'
  data.courseMeta=getCourseMeta('en',level)
  data.revisions=Object.fromEntries(records.filter(r=>r.level===level).map(r=>[r.id,r.revision]))
  await mkdir(privateDir+'/en/'+level.toLowerCase(),{recursive:true,mode:0o700})
  await writeFile(privateDir+'/en/'+level.toLowerCase()+'/index.html',renderStudioPage(data,level,false),{mode:0o600})
  await writeLevelEntries('dist/en/'+level.toLowerCase(),renderStudioPage(data,level,true),data,level)
}
function portalPage(payload,header,iconHref='favicon.svg'){
  const footer=renderFooterHtml({links:buildSiteFooterLinks('https://poliglotta.org'),rootPrefix:'https://poliglotta.org'})
  return portalTemplate
    .replace('Poliglotta · English A1','Poliglotta · Studio e revisione')
    .replace('href="../../favicon.svg"','href="'+iconHref+'"')
    .replace(/<header>[\s\S]*?<\/header>/,()=>'<header class="portal-header"><strong class="logo">'+LOGO_INNER+'</strong>'+header+'</header>')
    .replace('<script type="application/json" id="data">',()=>footer+'\n<script type="application/json" id="data">')
    .replace('/*DATA*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
    .replace('/*CLIENT*/',()=>portal.outputFiles[0].text.replaceAll('</script','<\\/script'))
}
// Share one chapter without the full bank, local verdicts or learner state.
const packets=[]
await mkdir(privateDir+'/review',{recursive:true,mode:0o700})
// Preserve local copies generated before the public/private split outside the student tree.
try{await lstat('dist/review');await rename('dist/review',privateDir+'/legacy-'+Date.now())}catch(error){if(error.code!=='ENOENT')throw error}
// Remove legacy flat preview files replaced by ISO 639-1 routes (/en/, /en/a1/..c2/).
for (const old of ['dist/inglese', 'dist/english-a1.html', 'dist/english-a2.html', 'dist/english-b1.html', 'dist/english-b2.html', 'dist/english-c1.html', 'dist/english-c2.html']) {
  await rm(old, { recursive: true, force: true })
}
await mkdir('dist/en',{recursive:true})
await writeFile('dist/index.html',await landing('.',false,counts,'en',accountAssetFile))
await writeFile('dist/en/index.html',await landing('.',true,counts,'en',accountAssetFile))
await mkdir('dist/de',{recursive:true})
const deCounts=Object.fromEntries(LEVELS.map(l=>[l.code,{...l,lessons:l.code==='A1'?LESSONS.length:0}]))
await writeFile('dist/de/index.html',await landing('.',true,deCounts,'de',accountAssetFile))
const germanCourses=buildGermanCourses(data.ui,allLocales,data.rules,german.records,fingerprint)
const deAssessmentBanks=await loadCourseAssessmentBanks('de','.')
for(const {code} of LEVELS){
  const dir='dist/de/'+code.toLowerCase()
  const deMeta=getCourseMeta('de',code)
  if((deMeta.readyLevels||['a1']).includes(code.toLowerCase())){
    const dePg=deAssessmentBanks.poliglotta.filter(item=>item.level===code)
    const deUc=deAssessmentBanks.universalcefr.filter(item=>item.level===code)
    germanCourses[code].assessmentBank=[...dePg,...deUc]
    germanCourses[code].assessmentMeta={
      poliglottaCount:dePg.length,
      universalcefrCount:deUc.length,
      universalcefrStatus:deAssessmentBanks.meta.universalcefrStatus,
      universalcefrLearnerDisplay:deAssessmentBanks.meta.universalcefrLearnerDisplay,
    }
    await writeLevelEntries(dir,renderStudioPage(germanCourses[code],code,true),germanCourses[code],code)
  }else{
    await mkdir(dir,{recursive:true})
    for(const section of ['grammar','vocabulary','listening','assessments']){
      await rm(dir+'/'+section,{recursive:true,force:true})
    }
    const stubHtml=await renderStaticPage({
      baseDir:'.',
      lang:'it',
      title:'Poliglotta · Deutsch '+code,
      description:`Livello Deutsch ${code} pianificato su Poliglotta. Inizia subito da Deutsch A1 oppure contribuisci al curriculum aperto.`,
      canonicalPath:`/de/${code.toLowerCase()}/`,
      crumb:'Deutsch '+code,
      rootPrefix:'../..',
      bodyHtml:`<section class="pg-card" style="max-width:42rem;margin:3rem auto;text-align:center;display:grid;gap:1rem;padding:2.2rem 1.8rem">
        <p class="pg-pill" style="justify-self:center" data-level="${escapeHtml(code.toLowerCase())}">CEFR ${escapeHtml(code)} · In preparazione</p>
        <h1 style="margin:0">Deutsch · ${escapeHtml(code)}</h1>
        <p style="margin:0;color:var(--muted)">Questo livello del corso di tedesco è pianificato e non contiene ancora lezioni verificate. Puoi iniziare subito da Deutsch A1 oppure contribuire al curriculum aperto.</p>
        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.7rem;margin-top:0.4rem">
          <a class="pg-btn pg-btn-primary" href="../a1/index.html">Apri Deutsch A1</a>
          <a class="pg-btn" href="../index.html">Indice tedesco</a>
          <a class="pg-btn" href="../../contribute/index.html">Contribuisci</a>
        </div>
      </section>`,
    })
    await writeFile(dir+'/index.html',stubHtml)
  }
}
const faviconSvg = await read('apps/site/public/favicon.svg')
// The assessment loads on its own route, keeping course home pages small.
const placementClient=(await build({entryPoints:['scripts/landing/placement.js'],bundle:true,minify:true,write:false})).outputFiles[0].text
const placementAssetFile=await emitHashedAsset('.','placement-client',placementClient,'js')
async function placement(course,name,bank,size,written=0,rules=[]){
  const dir='dist/'+course+'/placement'
  await mkdir(dir,{recursive:true})
  const titles={}
  for(const rows of Object.values(bank)){
    for(const q of rows){
      titles[q.slug]??={it:q.it,en:q.en}
      delete q.it
      delete q.en
    }
  }
  const payload={course,bank,size,written,rules,titles,revision:fingerprint([bank,size,written,rules])}
  const placementOgFile = `${course}-placement.png`
  ogCards.push({
    path: `dist/og/${placementOgFile}`,
    eyebrow: `PLACEMENT TEST · ${name}`,
    title: `Scopri il tuo livello di ${name}`,
    subtitle: 'Valutazione rapida e gratuita',
    accent: '#ffa588',
  })
  const page=applyOgMeta(
    template.replace('<body>','<body class="placement">')
      .replace('Poliglotta · English A1','Poliglotta · '+name)
      .replace(/<nav class="course-path">[\s\S]*?<\/header>/,()=>'<span aria-hidden="true">/</span><a href="../index.html">'+name+'</a></header>')
      .replace('/*DATA*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
      .replace('<script>/*CLIENT*/</script>',()=>`<script src="../../assets/${placementAssetFile}" defer></script>`),
    {
      title: `Placement test · ${name} · Poliglotta`,
      description: `Test di livello gratuito di ${name} su Poliglotta.`,
      url: `${OG_ORIGIN}/${course}/placement/`,
      image: `${OG_ORIGIN}/og/${placementOgFile}`,
    },
  )
  await writeFile(dir+'/index.html',page)
}
const bank={}
for(const [level,course] of Object.entries(courses)){
  const richItems=(course.assessmentBank||[]).map((item)=>({
    ...item,
    chapter:course.path.find((r)=>r.slug===item.slug)?.chapter||'',
    answer:item.type==='mcq'?item.answer:true,
    it:course.it[item.slug].title,
    en:course.en[item.slug].title,
  }))
  // Keep placement lean (~400 KB): use the 30 rich multi-format items per level directly,
  // topping up from legacy items only if a level ever has fewer than 30 rich items.
  const needed = Math.max(0, 30 - richItems.length)
  const legacyItems = needed > 0
    ? course.path.flatMap(({slug,chapter})=>course.en[slug].questions
        .filter(q=>q.type==='mcq'||q.type==='error-id')
        .map(({id,type,prompt,options,answer,wrong_token,accept})=>({
          id,slug,chapter,type,prompt,options,answer:accept?true:answer,wrong_token,accept,
          provenance:{source:'poliglotta',license:'CC-BY-4.0',bank:'curriculum-practice-v1'},
          it:course.it[slug].title,en:course.en[slug].title,
        }))).slice(0, needed)
    : []
  bank[level]=[...richItems,...legacyItems]
}
await placement('en','English',bank,30,10,data.rules)
await placement('de','Deutsch',{A1:LESSONS.map(q=>({id:q.id,slug:q.id,type:'mcq',prompt:q.question,options:q.options,answer:q.answer,provenance:{source:'poliglotta',license:'CC-BY-4.0',bank:'de-starter-v1'},it:q.titleIt,en:q.titleEn}))},LESSONS.length)
await writeFile('dist/favicon.svg', faviconSvg)
await writeFile(privateDir+'/favicon.svg', faviconSvg, {mode:0o600})
await copyFile('scripts/ui/pierspad.webp', 'dist/pierspad.webp')
await copyFile('scripts/ui/pierspad.webp', privateDir+'/pierspad.webp')
await writeFile('dist/llms.txt',await read('apps/site/public/llms.txt'))
await mkdir('dist/.well-known', { recursive: true })
await writeFile(
  'dist/.well-known/security.txt',
  [
    'Contact: https://github.com/vesta-learning/poliglotta/security/advisories/new',
    'Expires: 2028-12-31T23:59:59.000Z',
    'Preferred-Languages: en, it',
    'Canonical: https://poliglotta.org/.well-known/security.txt',
    'Policy: https://github.com/vesta-learning/poliglotta/blob/main/SECURITY.md',
    '',
  ].join('\n'),
)
// Cloudflare Pages SPA rewrites for clean hierarchical studio URLs (/<course>/<level>/grammar/...)
const spaRedirects = ['en', 'de']
  .flatMap((c) => ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'].map((l) => `/${c}/${l}/* /${c}/${l}/index.html 200`))
  .join('\n') + '\n'
await writeFile('dist/_redirects', spaRedirects)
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
const questionStats = collectCourseQuestionStats('.')
const home=portalPage({german,curriculum,pilot,records,counts,packets,questionStats},
  '<div class="portal-header-end">'+
    '<form class="portal-logout" action="/logout" method="post"><button type="submit" class="portal-logout-btn" title="Esci dalla sessione"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>Esci</span></button></form>'+
  '</div>')
await writeFile(privateDir+'/index.html',home,{mode:0o600})
await exportDatasets('.')
// Public IDs only: the hosted staff queue can group voted cards by their published CEFR level.
const reviewIndex=Object.fromEntries([...records,...german.records].map(({id,level})=>[id,level]))
const reviewIndexTmp='dist/downloads/review-index.json.'+process.pid+'.tmp'
await writeFile(reviewIndexTmp,JSON.stringify(reviewIndex))
await rename(reviewIndexTmp,'dist/downloads/review-index.json')
const exerciseIndexTmp='dist/downloads/exercise-index.json.'+process.pid+'.tmp'
await writeFile(exerciseIndexTmp,JSON.stringify(exerciseIndex))
await rename(exerciseIndexTmp,'dist/downloads/exercise-index.json')
await writeFile(
  'dist/_headers',
  '/*\n' +
    '  X-Content-Type-Options: nosniff\n' +
    '  X-Frame-Options: DENY\n' +
    '  Referrer-Policy: strict-origin-when-cross-origin\n' +
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()\n' +
    '  Content-Security-Policy: default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: https:; font-src \'self\' data:; connect-src \'self\' https:; frame-ancestors \'none\'; base-uri \'self\'; object-src \'none\'\n' +
    '/downloads/review-index.json\n  Access-Control-Allow-Origin: *\n' +
    '/downloads/exercise-index.json\n  Access-Control-Allow-Origin: *\n' +
    '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n',
)
await exportAnkiGuide('.')
await exportRoadmap('.')
await exportContribute('.')
await exportMissionPage('.')
await exportApiPage('.')
await exportAccountPage('.')
await exportStaffPage('.')
await exportGovernancePage('.')
await exportTeachersPage('.')
await exportLeaderboardPage('.')
await exportLeaguesPage('.')
await exportHubPages('.')
await exportAccessibilityPage('.')
await writeFile(
  'dist/robots.txt',
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /dashboard/',
    'Disallow: /staff/',
    'Disallow: /account/',
    `Sitemap: ${OG_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n'),
)
const sitemapXml =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  [...sitemapUrls]
    .sort()
    .map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`)
    .join('\n') +
  '\n</urlset>\n'
await writeFile('dist/sitemap.xml', sitemapXml)
const notFoundHtml = await renderStaticPage({
  baseDir: '.',
  lang: 'it',
  title: 'Poliglotta · 404',
  description: 'Pagina non trovata su Poliglotta. Torna alla home, a English A1 o al placement test.',
  noindex: true,
  crumb: '404',
  rootPrefix: '',
  bodyHtml: `<section class="pg-card" style="max-width:42rem;margin:3.5rem auto;text-align:center;display:grid;gap:1rem;padding:2.4rem 1.8rem">
    <p class="pg-pill" style="justify-self:center">404</p>
    <h1 style="margin:0">Pagina non trovata · Page not found</h1>
    <p style="margin:0;color:var(--muted)">L’indirizzo richiesto non esiste o è stato spostato. Puoi ripartire dalla home, da English A1 o dal placement test.</p>
    <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.7rem;margin-top:0.5rem">
      <a class="pg-btn pg-btn-primary" href="/index.html">Home</a>
      <a class="pg-btn" href="/en/a1/index.html?view=hub">English A1</a>
      <a class="pg-btn" href="/en/placement/index.html">Placement test</a>
    </div>
  </section>`,
})
await writeFile('dist/404.html', notFoundHtml)
execFileSync('python3', ['scripts/dev/generate-og.py'], { input: JSON.stringify(ogCards) })
console.log('OG previews → dist/og/', ogCards.length, 'PNG cards')
console.log('Studio → dist/index.html',records.length,'records in',packets.length,'chapter packets')
