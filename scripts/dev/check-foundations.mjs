import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readStudioData} from './read-studio-data.mjs'
import {indexUnits,reconcile} from './editorial-index.mjs'

const read=file=>readFileSync(file,'utf8')
const db=new DatabaseSync('docs/tracker.sqlite',{readOnly:true})
const locales=db.prepare('SELECT locale FROM translation_coverage ORDER BY locale').all().map(row=>row.locale)
for(const level of ['a1','a2','b1','b2','c1','c2']){
  const data=readStudioData('dist/en/'+level+'/index.html')
  for(const locale of locales){
    const asset=data.explainAssets?.[locale]
    const entries=asset ? JSON.parse(read('dist/assets/'+asset)) : data[locale]
    for(const {slug} of data.path){
      const lesson=entries?.[slug]
      const id='en-'+level+'-lesson-'+slug
      const record=db.prepare('SELECT target_hash FROM editorial_variants WHERE unit=? AND locale=?').get(id,locale)
      assert.ok(lesson?.corpo && lesson.title, id+' missing in '+locale)
      const actual=createHash('sha256').update(JSON.stringify([lesson.title,lesson.corpo])).digest('hex')
      assert.equal(record?.target_hash,actual,id+' differs from tracker in '+locale)
      const examples=body=>body.match(/^> .+$/gm)||[]
      assert.deepEqual(examples(lesson.corpo),examples(data.en[slug].corpo),id+' examples in '+locale)
    }
  }
}
db.close()

const id='en-a1-lesson-test'
const unit={id,course:'en',level:'A1',slug:'test',item:'test',kind:'lesson',options:0,
  source:'a'.repeat(64),targets:{fr:'d'.repeat(64)},refs:[],examples:[],diagnostics:[]}
const history=[]
const decisions=[]
function sync(bootstrap=false){
  reconcile([unit],history,bootstrap)
  const sql=new DatabaseSync(':memory:')
  try {
    sql.exec(`CREATE TABLE translation_coverage(locale TEXT);
      CREATE TABLE roadmap_tasks(id TEXT,status TEXT);
      CREATE TABLE item_tasks(id TEXT PRIMARY KEY,area,language,level,slug,item,locale,file);
      INSERT INTO item_tasks VALUES('translate-en-a1-test-fr','translation','en','A1','test','test','fr','file');`)
    for(const locale of locales)sql.prepare('INSERT INTO translation_coverage VALUES (?)').run(locale)
    indexUnits(sql,[unit],history,decisions,locales)
    return sql.prepare('SELECT id FROM item_tasks ORDER BY id').all().map(r=>r.id)
  } finally {sql.close()}
}
assert.deepEqual(sync(true),['translate-en-a1-test-fr'])
unit.source='b'.repeat(64)
const expected=locales.filter(l=>l!=='it').map(l=>'propagate-'+id+'-r1-'+l)
assert.deepEqual(sync(),expected)
assert.deepEqual(sync(),expected)
assert.equal(history.length,2)
decisions.push({id,rev:1,source:unit.source,locale:'fr',target:unit.targets.fr,
  evidence:'https://github.com/vesta-learning/poliglotta/pull/1#pullrequestreview-1'})
assert.deepEqual(sync(),expected.filter(s=>!s.endsWith('-fr')))
unit.targets.fr='e'.repeat(64)
assert.deepEqual(sync(),expected)
unit.source='c'.repeat(64)
assert.deepEqual(sync(),expected.map(s=>s.replace('-r1-','-r2-')))
assert.throws(()=>reconcile([],history),/Missing stable unit/)
assert.throws(()=>reconcile([unit],history.concat([history.at(-1)])),/Invalid history/)

for(const sub of ['','de/']){
  const dir='dist/downloads/'+sub
  const manifest=JSON.parse(read(dir+'manifest.json'))
  const originals=[...manifest.files,...manifest.csv_files].filter(x=>!x.upcoming)
  assert.deepEqual(manifest.compressed_files.map(x=>x.filename),originals.map(x=>x.filename+'.gz'))
  for(const file of [...originals,...manifest.compressed_files]){
    const bytes=readFileSync(dir+file.filename)
    assert.equal(bytes.length,file.size_bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256)
    if(file.filename.endsWith('.gz'))assert.ok(gunzipSync(bytes).equals(readFileSync(dir+file.filename.slice(0,-3))))
  }
}
console.log('Studio examples, revision propagation, approval invalidation and gzip exports verified.')
