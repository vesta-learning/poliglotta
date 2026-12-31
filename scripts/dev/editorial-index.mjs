import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, readFileSync} from 'node:fs'
import {inventory,catalog} from './study-catalog.mjs'
import {getLevelModules} from '../studio/level-modules.mjs'
import {assembleExplanation} from '../studio/explanation.mjs'
import {extractMarkdownSources} from '../studio/rich-content.js'

export const ledgerFile='docs/editorial-revisions.jsonl'
const read=file=>readFileSync(file,'utf8')
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const quotes=body=>body.match(/^> .+$/gm)||[]
const digest=value=>value==null||value===''?null:hash(value)
const translationFile=(course,slug,locale)=>{
  const primary='content/'+course+'/in/'+locale+'/items/'+slug+'.md'
  return existsSync(primary)?primary:'sources/'+course+'/translations/'+locale+'/items/'+slug+'.md'
}

export function collectUnits(data, locales) {
  const units=[]
  const records = new Map(data.records.map(r=>[r.id,r]))
  for(const course of ['en','de']) for(const [level,d] of Object.entries(data[course])){
    const prefix=course+'-'+level.toLowerCase()+'-'
    function add(kind,item,slug,shared,it,en,options=0){
      const id=prefix+kind+'-'+item
      if(!/^[a-z0-9-]+$/.test(id))throw Error('Invalid unit '+id)
      const unit={id,course,level,kind,item,slug,options,source:hash([shared,it]),
        targets:{it:digest(it),en:digest(en)},refs:[],diagnostics:[],examples:[]}
      units.push(unit)
      return unit
    }
    const chapters=[...new Set(d.path.map(r=>r.chapter))]
    const names=d.chapterNames||['Introductions','Objects','Habits','Conversation','People and things','Home and shopping','A day in your life','Actions']
    chapters.forEach((title,i)=>add('chapter',String(i+1),d.path.find(r=>r.chapter===title).slug,null,title,names[i]))
    for(const {slug} of d.path){
      const a=d.it[slug], b=d.en[slug]
      const text=x=>[x.title,x.corpo]
      const lesson=add('lesson',slug,slug,quotes(b.corpo),text(a),text(b))
      const translations={it:a,en:b}
      for(const locale of locales){
        if(locale==='it'||locale==='en'||course!=='en')continue
        const file=translationFile(course,slug,locale)
        if(existsSync(file)) translations[locale]=assembleExplanation(read(file),locale,level,b.corpo)
      }
      for(const [locale,entry] of Object.entries(translations)){
        if(!entry)continue
        lesson.targets[locale]=hash(text(entry))
        lesson.examples.push([locale,Number(Boolean(entry.title)),quotes(entry.corpo).length,
          Number(hash(quotes(entry.corpo))===hash(quotes(b.corpo))),entry.status||'unknown'])
        for(const ref of extractMarkdownSources(entry.corpo)){
          if(ref.url?.startsWith('https://')) lesson.refs.push([locale,ref.url])
        }
      }
      for(const q of a.questions){
        const other=b.questions.find(o=>o.id===q.id)
        const notes=x=>x ? [x.explanation,x.distractors] : null
        const {explanation,distractors,reviewed_by,status,...shared}=q
        const u=add('practice',q.id,slug,shared,notes(q),notes(other),q.options?.length)
        if(q.type==='mcq') for(const [locale,x] of [['it',q],['en',other]]){
          const wrong=q.options.flatMap((_,i)=>i===q.answer?[]:[x?.distractors?.[i]?.trim()])
          const filled=wrong.filter(Boolean)
          u.diagnostics.push([locale,wrong.length,filled.length,new Set(filled).size])
        }
      }
      for(const [i,row] of (d.exam[slug]||[]).entries()){
        const id=slug+'-exam-'+i
        const notes=d.examNotes?.[id]
        add('exam',id,slug,row,notes?.it,notes?.en,row.length-1)
      }
      if(course==='en') for(const kind of ['apply','check','writing','scenario']){
        const r=records.get(slug+'-'+kind)
        if(r)add(kind,r.id,slug,[r.prompt,r.answer,r.alternative],r.it,r.en,r.alternative?2:0)
      }
    }
    for(const q of d.assessmentBank){
      const {didactic,...shared}=q
      add('bank',q.id,q.slug,shared,didactic?.it,didactic?.en,q.options?.length)
    }
    const modules=getLevelModules(course,level)
    for(const kind of ['vocabulary','listening']) for(const {it,en,...shared} of modules[kind]){
      const u=add(kind,shared.id,shared.id,shared,it,en)
      if(kind==='vocabulary') u.word=[shared.word,shared.pos,encodeURIComponent(shared.word.replaceAll(' ','_'))]
    }
  }
  return units
}

// r0 records the pre-existing inventory without certifying a translation.
export function reconcile(units, history, bootstrap=false) {
  const latest=new Map()
  for(const [id,rev,source] of history){
    const previous=latest.get(id)
    if(!/^[a-f0-9]{64}$/.test(source)||!Number.isInteger(rev)||
      (previous ? previous.rev+1!==rev||previous.source===source : ![0,1].includes(rev)))throw Error('Invalid history '+id)
    latest.set(id,{rev,source})
  }
  const seen=new Set()
  for(const unit of units){
    if(seen.has(unit.id))throw Error('Duplicate unit '+unit.id)
    seen.add(unit.id)
    const previous=latest.get(unit.id)
    unit.rev=previous?.rev ?? (bootstrap?0:1)
    if(previous?.source!==unit.source){
      if(previous)unit.rev++
      history.push([unit.id,unit.rev,unit.source])
    }
  }
  for(const id of latest.keys())if(!seen.has(id))throw Error('Missing stable unit, review migration: '+id)
  return history.map(row=>JSON.stringify(row)+'\n').join('')
}

export function indexUnits(db,units,history,decisions,locales){
  db.exec(`
    CREATE TABLE editorial_units(id TEXT PRIMARY KEY,course TEXT,level TEXT,kind TEXT,item TEXT,slug TEXT,options INTEGER,rev INTEGER,source_hash TEXT);
    CREATE TABLE editorial_history(unit TEXT,rev INTEGER,source_hash TEXT,PRIMARY KEY(unit,rev)) WITHOUT ROWID;
    CREATE TABLE editorial_variants(unit TEXT,locale TEXT,target_hash TEXT,PRIMARY KEY(unit,locale)) WITHOUT ROWID;
    CREATE TABLE editorial_approvals(unit TEXT,rev INTEGER,locale TEXT,target_hash TEXT,evidence TEXT,PRIMARY KEY(unit,rev,locale,target_hash)) WITHOUT ROWID;
    CREATE TABLE lesson_examples(unit TEXT,locale TEXT,has_title INTEGER,examples INTEGER,parity INTEGER,source_status TEXT,PRIMARY KEY(unit,locale)) WITHOUT ROWID;
    CREATE TABLE lesson_sources(unit TEXT,locale TEXT,url TEXT,PRIMARY KEY(unit,locale,url)) WITHOUT ROWID;
    CREATE TABLE diagnostics(unit TEXT,locale TEXT,wrong INTEGER,filled INTEGER,distinct_notes INTEGER,PRIMARY KEY(unit,locale)) WITHOUT ROWID;
    CREATE TABLE vocabulary(unit TEXT PRIMARY KEY,lemma TEXT,pos TEXT,encoded TEXT);
    CREATE VIEW dictionary_candidates AS SELECT unit,lemma,pos,l.locale,
      'https://'||l.locale||'.wiktionary.org/wiki/'||encoded AS candidate_url FROM vocabulary CROSS JOIN translation_coverage l;
    CREATE VIEW editorial_matrix AS SELECT u.*,l.locale,v.target_hash,a.evidence,
      CASE WHEN a.evidence IS NOT NULL THEN 'approved' WHEN l.locale='it' THEN 'source'
        WHEN v.target_hash IS NULL THEN 'missing' WHEN u.rev>0 THEN 'pending' ELSE 'unreviewed' END AS state
      FROM editorial_units u CROSS JOIN translation_coverage l LEFT JOIN editorial_variants v ON v.unit=u.id AND v.locale=l.locale
      LEFT JOIN editorial_approvals a ON a.unit=u.id AND a.rev=u.rev AND a.locale=l.locale AND a.target_hash=v.target_hash;
    CREATE VIEW assessment_review_gaps AS SELECT * FROM editorial_units u WHERE kind='bank'
      AND NOT EXISTS(SELECT 1 FROM roadmap_tasks WHERE id='review-assessment-'||u.item);
  `)
  const insert=(table,n)=>db.prepare('INSERT INTO '+table+' VALUES ('+Array(n).fill('?').join(',')+')')
  const h=insert('editorial_history',3),unit=insert('editorial_units',9),variant=insert('editorial_variants',3)
  const word=insert('vocabulary',4),examples=insert('lesson_examples',6),diag=insert('diagnostics',5)
  const ref=db.prepare('INSERT OR IGNORE INTO lesson_sources VALUES(?,?,?)')
  for(const row of history)h.run(...row)
  for(const u of units){
    unit.run(u.id,u.course,u.level,u.kind,u.item,u.slug,u.options,u.rev,u.source)
    for(const [locale,target] of Object.entries(u.targets))if(target)variant.run(u.id,locale,target)
    for(const row of u.refs)ref.run(u.id,...row)
    for(const row of u.examples)examples.run(u.id,...row)
    for(const row of u.diagnostics)diag.run(u.id,...row)
    if(u.word)word.run(u.id,...u.word)
  }
  const approval=insert('editorial_approvals',5)
  const exists=db.prepare('SELECT 1 FROM editorial_history WHERE unit=? AND rev=? AND source_hash=?')
  for(const {id,rev,source,locale,target,evidence} of decisions){
    if(!exists.get(id,rev,source)||!locales.includes(locale)||!(/^[a-f0-9]{64}$/.test(target))||
      !/^https:\/\/github\.com\/vesta-learning\/poliglotta\/pull\/[1-9]\d*#pullrequestreview-\d+$/.test(evidence))
      throw Error('Invalid review evidence '+id)
    approval.run(id,rev,locale,target,evidence)
  }
  const remove=db.prepare('DELETE FROM item_tasks WHERE id=?')
  const task=insert('item_tasks',8)
  for(const u of db.prepare("SELECT * FROM editorial_matrix WHERE rev>0 AND locale!='it' ORDER BY id,locale").all()){
    const id='propagate-'+u.id+'-r'+u.rev+'-'+u.locale
    if(u.kind==='lesson')remove.run(['translate',u.course,u.level.toLowerCase(),u.slug,u.locale].join('-'))
    if(u.state==='approved')continue
    if(db.prepare("SELECT 1 FROM roadmap_tasks WHERE id=? AND status='done'").get(id))throw Error('Approval missing or outdated '+id)
    const file=u.kind==='lesson' && u.course==='en' && u.locale!=='en' ? translationFile(u.course,u.slug,u.locale) : 'docs/FLUSSO_EDITORIALE.md'
    task.run(id,'translation',u.course,u.level,u.slug,u.item,u.locale,file)
  }
  const insertGap=db.prepare('INSERT OR IGNORE INTO item_tasks VALUES (?,?,?,?,?,?,?,?)')
  for(const g of db.prepare('SELECT course,level,slug,item FROM assessment_review_gaps ORDER BY course,level,item').all()){
    const id='review-assessment-'+g.item
    const file='sources/'+g.course+'/assessments/poliglotta-'+g.course+'.json'
    insertGap.run(id,'assessment',g.course,g.level,g.slug,g.item,'',file)
  }
}

export function indexEditorial(db,locales) {
  const data=inventory()
  if(catalog(data)!==read('packages/core/src/study-catalog.ts'))throw Error('Run node scripts/dev/study-catalog.mjs --write')
  const units=collectUnits(data,locales)
  const previous=process.env.EDITORIAL_BASE
  if(previous && !/^0+$/.test(previous)){
    if(!/^[a-f0-9]{40}$/.test(previous))throw Error('Invalid editorial base commit')
    const git=args=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024})
    if(git(['ls-tree',previous,'--',ledgerFile]) && !read(ledgerFile).startsWith(git(['show',previous+':'+ledgerFile])))
      throw Error('Editorial revision history must be append-only')
  }
  const history=read(ledgerFile).trim().split('\n').map(line=>JSON.parse(line))
  const output=reconcile(units,history)
  indexUnits(db,units,history,JSON.parse(read('docs/editorial-decisions.json')),locales)
  return output
}
