import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {deepStrictEqual} from 'node:assert'

const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n')
const migrations=readdirSync('apps/admin/migrations').filter(x=>x.endsWith('.sql')).sort()
const db=new DatabaseSync(':memory:')
const replay=new DatabaseSync(':memory:')
const objects=sql=>sql.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all()
const schema=read('apps/admin/schema.sql')
db.exec(schema)
db.exec(schema)
for(const name of migrations)replay.exec(read('apps/admin/migrations/'+name))
deepStrictEqual(objects(db),objects(replay),'D1 schema and numbered migrations diverged')
for(const conn of [db,replay])deepStrictEqual(conn.prepare('PRAGMA foreign_key_check').all(),[])
const columns=conn=>objects(conn).filter(o=>['table','view'].includes(o.type)).map(({name,type})=>{
  const names=conn.prepare('SELECT * FROM pragma_table_info(?) ORDER BY cid').all(name)
    .map(c=>c.name+(c.type?' '+c.type:'')+(c.pk?' PK'+c.pk:'')+(c.notnull?' !':'')).join(', ')
  return '| `'+name+'` | '+type+' | '+names+' |'
}).join('\n')
const tracker=new DatabaseSync('docs/tracker.sqlite',{readOnly:true})
const downloads=new DatabaseSync('dist/downloads/poliglotta-all.sqlite',{readOnly:true})
const de=new DatabaseSync('dist/downloads/de/poliglotta-de-all.sqlite',{readOnly:true})
deepStrictEqual(objects(downloads),objects(de),'English and German public export schemas diverged')
const table=conn=>'\n\n| Oggetto | Tipo | Colonne |\n|---|---|---|\n'+columns(conn)
const admin=readdirSync('apps/admin/src',{recursive:true}).filter(x=>x.endsWith('.ts')).map(x=>'apps/admin/src/'+x)
const fingerprints=files=>{
  const hash=createHash('sha256')
  for(const file of files.sort())hash.update(file+'\0'+read(file)+'\0')
  return hash.digest('hex')
}
const marker='<!-- contracts:generated -->'
function update(file,body){
  const before=read(file)
  const prose=before.split(marker)[0].trimEnd()
  if(prose.length<500)throw Error('Missing contract narrative in '+file)
  const next=prose+'\n\n'+marker+'\n\n'+body.trim()+'\n'
  if(process.argv.includes('--write'))writeFileSync(file,next)
  else if(before!==next)throw Error('Review '+file+' and run npm run contracts:sync')
}
const dbHash=fingerprints([...admin,'apps/admin/schema.sql',...migrations.map(n=>'apps/admin/migrations/'+n),
  'scripts/dev/export-datasets.mjs','scripts/dev/sync-db.mjs','scripts/dev/d1-backup-verify.mjs',
  '.github/workflows/release.yml','.github/workflows/d1-backup.yml','scripts/dev/export-d1-editorial.mjs',
  'scripts/studio/local-schema.mjs','scripts/studio/admin-server.mjs','scripts/ui/account.js','scripts/ui/storage.js',
  'packages/core/src/progress-bitmap.ts','scripts/dev/editorial-index.mjs','scripts/dev/tracker.mjs'])
const xpHash=fingerprints(['packages/core/src/reputation.ts','scripts/dev/study-catalog.mjs','apps/admin/src/index.ts',
  'apps/admin/src/lib/http.ts','apps/admin/src/lib/reputation-engine.ts','scripts/dev/leagues-page.mjs',...admin.filter(x=>/routes\/(users|agent|translations|contributions|reputation)\.ts$/.test(x))])
update('docs/DATABASE.md','## Inventario generato\n\n`PKn` indica la posizione nella chiave primaria, `!` il vincolo NOT NULL esplicito. Vincoli CHECK, riferimenti, indici e trigger sono nello [schema](../apps/admin/schema.sql).\n\nImpronta delle sorgenti controllate `'+dbHash+'`.\n\nMigrazioni confrontate con lo schema da zero — '+migrations.join(', ')+'.\n\n### D1'+table(db)+'\n\n### Tracker pubblico'+table(tracker)+'\n\n### Download per corso'+table(downloads))
update('docs/XP.md','## Controllo automatico\n\nImpronta dei file di calcolo e delle rotte sorvegliate `'+xpHash+'`. Il catalogo degli ID è controllato contro Studio da `npm run tracker:check`.')
for(const conn of [db,replay,tracker,downloads,de])conn.close()
console.log('D1 migrations, SQLite schemas and documentation checked.')
