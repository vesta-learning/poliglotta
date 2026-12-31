import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {expect, it} from 'vitest'
import {readStudioData} from '../../../scripts/dev/read-studio-data.mjs'

it('indexes each live binary exercise, each missing translation and each source gap once',()=>{
  const db=new DatabaseSync('docs/tracker.sqlite',{readOnly:true})
  try{
    for(const kind of ['translation','mcq','source']){
      const rows=JSON.parse(readFileSync('dist/roadmap/'+kind+'.json','utf8'))
      const ids=rows.map((r:{id:string})=>r.id).sort()
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).toEqual(db.prepare('SELECT id FROM item_kanban WHERE area=? ORDER BY id').all(kind).map(r=>r.id))
    }
    const cardIds=db.prepare("SELECT item FROM item_kanban WHERE area='mcq' ORDER BY item").all().map(row=>row.item)
    const actual:string[]=[]
    for(const course of ['en/a1','en/a2','en/b1','en/b2','en/c1','en/c2','de/a1']){
      const data=readStudioData('dist/'+course+'/index.html')
      expect(data.allVocabulary).toBeUndefined()
      expect(readFileSync('dist/assets/'+data.vocabularyAsset,'utf8')).toContain('window.__PG_VOCABULARY__=')
      for(const {slug} of data.path){
        for(const q of data.en[slug].questions)if(q.type==='mcq'&&q.options.length===2)actual.push(q.id)
        for(const [i,pair] of (data.exam[slug]||[]).entries())if(pair.length===3)actual.push(slug+'-exam-'+i)
        if(data.applications?.[slug]?.alternative)actual.push(slug+'-apply')
        if(data.writing?.[slug]?.alternative)actual.push(slug+'-check')
      }
      for(const scenario of Object.values(data.scenarios||{}) as {slug:string,alternative:string}[])if(scenario.alternative)actual.push(scenario.slug+'-scenario')
      for(const q of data.assessmentBank||[])if(q.type==='mcq'&&q.options.length===2)actual.push(q.id)
    }
    expect(cardIds).toEqual(actual.sort())
    expect(db.prepare('SELECT id FROM kanban GROUP BY id HAVING COUNT(*)>1').all()).toEqual([])
    expect(db.prepare(`SELECT t.slug,t.locale FROM content_translations t
      WHERE t.status!='complete' AND NOT EXISTS (
        SELECT 1 FROM item_tasks i WHERE i.area='translation' AND i.language=t.language
        AND i.item=t.slug AND i.locale=t.locale) AND NOT EXISTS (
        SELECT 1 FROM editorial_matrix m WHERE m.kind='lesson' AND m.slug=t.slug AND m.locale=t.locale AND m.state='approved')`).all()).toEqual([])
    expect(db.prepare(`SELECT count(*) AS n FROM item_tasks WHERE id LIKE 'propagate-%'`).get()).toEqual(
      db.prepare("SELECT count(*) AS n FROM editorial_matrix WHERE rev>0 AND locale!='it' AND state!='approved'").get())
  }finally{db.close()}
})

it('uses root-relative studio-data asset paths so deep routes survive reload and Back navigation',()=>{
  const html=readFileSync('dist/en/a1/index.html','utf8')
  expect(html).toMatch(/id="pg-studio-data" src="\/assets\/studio-data\.[a-f0-9]+\.js"/)
  expect(html).not.toContain('../../assets/studio-data.')
})

it('preserves the English examples without copying English instructions or stale hashes',()=>{
  const db=new DatabaseSync('docs/tracker.sqlite',{readOnly:true})
  try{
    for(const slug of ['can','existence','continuous','countability','definite-article','demonstratives']){
      const src=readFileSync('content/en/in/en/taxonomy/foundations/'+slug+'.md','utf8')
      for(const locale of ['ar','hi','ja','ko','nl','pl','pt','ru','tr','zh']){
        const draft=readFileSync('sources/en/translations/'+locale+'/items/'+slug+'.md','utf8')
        const record=db.prepare("SELECT source_hash FROM content_translations WHERE language='en' AND level='A1' AND slug=? AND locale=? AND status='complete'").get(slug,locale)
        expect(record).toBeTruthy()
        expect(draft).toContain('source_hash: '+record?.source_hash)
        expect(draft.match(/^> .+$/gm)).toEqual(src.match(/^> .+$/gm))
        for(const line of src.split('\n').filter(l=>/^(\[!|### |\| \*\*|- [A-Z])/.test(l)&&l.length>25)){
          expect(draft,locale+' '+slug).not.toContain(line)
        }
      }
    }
  }finally{db.close()}
})
