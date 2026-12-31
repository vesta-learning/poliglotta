import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'

export function loadTasks() {
  const rows = JSON.parse(readFileSync(new URL('../../docs/kanban.json', import.meta.url), 'utf8'))
  const archive = JSON.parse(readFileSync(new URL('../../docs/kanban-archive.json', import.meta.url), 'utf8'))
  if (archive.some(t=>t.status!=='done') || rows.some(t=>t.status==='done')) throw Error('Move verified done tasks to docs/kanban-archive.json')
  rows.push(...archive)
  if (!Array.isArray(rows)) throw Error('Expected a task array in docs/kanban.json')
  const ids = new Set()
  for (const row of rows) {
    if (!row || Object.keys(row).length !== 6 || !['id','area','title','notes'].every(k => typeof row[k] === 'string' && row[k].trim()) ||
        !/^[a-z0-9-]+$/.test(row.id) || ['next','contribute','theme-toggle','rm-search'].includes(row.id) || ids.has(row.id) ||
        !['high','medium','low'].includes(row.priority) ||
        !['todo','in_progress','blocked','done'].includes(row.status)) throw Error('Invalid or duplicate task '+row.id)
    ids.add(row.id)
  }
  return rows
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id] = process.argv.slice(2)
  const db = new DatabaseSync(new URL('../../docs/tracker.sqlite',import.meta.url),{readOnly:true})
  const rank = ['high','medium','low']
  const manual = loadTasks()
  try {
    if (id && id !== 'next') {
      const row = db.prepare('SELECT * FROM item_kanban WHERE id=?').get(id) || manual.find(t=>t.id===id)
      if(!row)throw Error('Unknown task '+id)
      console.log(JSON.stringify([row],null,2))
    } else {
      const tasks = manual.filter(t=>t.status==='todo' && !t.id.startsWith('propagate-'))
        .sort((a,b) => rank.indexOf(a.priority)-rank.indexOf(b.priority) || a.id.localeCompare(b.id))
      const queue = db.prepare("SELECT * FROM item_kanban WHERE id LIKE 'propagate-%' AND status='todo' ORDER BY id LIMIT ?")
        .all(id==='next'?1:-1)
      const rows = [...queue,...tasks]
      console.log(JSON.stringify(id==='next'?rows.slice(0,1):rows,null,2))
    }
  } finally {db.close()}
}
