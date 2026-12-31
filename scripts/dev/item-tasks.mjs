import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractMarkdownSources } from '../studio/rich-content.js'

// Rebuild current gaps from canonical curriculum data. Human decisions stay in
// kanban.json and kanban-archive.json, never overwritten by a scan.
export function indexItemTasks(db,root,binary,lessons) {
  db.exec(`
    CREATE TABLE item_tasks (
      id TEXT PRIMARY KEY, area TEXT NOT NULL, language TEXT NOT NULL,
      level TEXT NOT NULL, slug TEXT NOT NULL, item TEXT NOT NULL,
      locale TEXT NOT NULL, file TEXT NOT NULL
    ) WITHOUT ROWID;
    CREATE INDEX item_tasks_queue ON item_tasks(area,language,level,locale,slug);
    INSERT INTO item_tasks
      SELECT 'translate-'||language||'-'||lower(level)||'-'||slug||'-'||locale,
        'translation',language,level,slug,slug,locale,
        'sources/'||language||'/translations/'||locale||'/items/'||slug||'.md'
      FROM content_translations WHERE status IN ('missing','stale');
  `)
  const insert=db.prepare('INSERT INTO item_tasks VALUES (?,?,?,?,?,?,?,?)')
  for(const [language,level,slug,id,file] of binary){
    insert.run('mcq-'+language+'-'+level.toLowerCase()+'-'+id,'mcq',language,level,slug,id,'',file)
  }
  const scenarios=new Set(readFileSync(join(root,'sources/en/scenarios.txt'),'utf8').trim().split(/\r?\n/).map(line=>line.split('|')[0]))
  const pilots=new Map()
  const hasReview=db.prepare("SELECT 1 FROM roadmap_tasks WHERE id=? AND status!='done'")
  for(const row of lessons){
    if(row.language!=='en')continue
    const {level,slug}=row
    const addPair=(suffix,file)=>insert.run('mcq-en-'+level.toLowerCase()+'-'+slug+'-'+suffix,'mcq','en',level,slug,slug+'-'+suffix,'',file)
    if(scenarios.has(slug))addPair('scenario','sources/en/scenarios.txt')
    if(level!=='A1'){
      addPair('apply','sources/en/application/'+level+'.txt')
      addPair('check','sources/en/pilot/'+level+'.json')
    }
    const missing=[]
    for(const locale of ['it','en']){
      const file=row['file_'+locale]
      let body
      if(level==='A1')body=readFileSync(join(root,file),'utf8')
      else {
        if(!pilots.has(file))pilots.set(file,JSON.parse(readFileSync(join(root,file),'utf8')))
        body=pilots.get(file)[slug]?.[locale]
      }
      if(body && !extractMarkdownSources(body).some(ref=>ref.url?.startsWith('https://')))missing.push(locale)
    }
    if(!missing.length)continue
    const files=[...new Set(missing.map(locale=>row['file_'+locale]))]
    const review='review-source-en-'+level.toLowerCase()+'-'+slug
    const open=hasReview.get(review)
    insert.run(open?review:'cite-en-'+level.toLowerCase()+'-'+slug,'source','en',level,slug,slug,missing.join(','),files.join(' · '))
  }
  db.exec(`
    CREATE VIEW item_kanban AS
      SELECT i.*,coalesce(r.status,'todo') AS status,coalesce(r.priority,'medium') AS priority,
      CASE WHEN i.id LIKE 'propagate-%' THEN 'Review '||i.item||' in '||i.locale||' ('||i.id||')' ELSE CASE i.area WHEN 'mcq' THEN 'Expand two-option question '||i.item
        WHEN 'source' THEN 'Cite lesson '||i.slug||' ('||i.locale||')'
        WHEN 'assessment' THEN 'Review assessment item '||i.item
        ELSE 'Translate '||i.slug||' into '||i.locale END END AS title,
      CASE WHEN i.id LIKE 'propagate-%' THEN 'Check source revision and target hash in editorial_matrix. See docs/FLUSSO_EDITORIALE.md.' ELSE CASE i.area WHEN 'mcq' THEN 'Add plausible distractors or use a written response. Check grading, feedback and stable IDs.'
        WHEN 'source' THEN 'Check the explanation and cite relevant references under ## Sources or ## Fonti.'
        WHEN 'assessment' THEN 'Verify answer key, 4+ plausible distractors, per-choice diagnostics and CC BY 4.0 provenance.'
        ELSE 'Preserve English examples and source_hash. Check direction and request language review.' END END AS notes
      FROM item_tasks i LEFT JOIN roadmap_tasks r ON r.id=i.id;
    CREATE VIEW kanban AS SELECT * FROM roadmap_tasks UNION ALL
      SELECT id,area,title,status,priority,notes||' '||file FROM item_kanban
      WHERE id NOT IN (SELECT id FROM roadmap_tasks);
  `)
}
