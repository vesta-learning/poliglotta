import { readFileSync } from 'node:fs'

const schema = readFileSync(new URL('../../apps/admin/schema.sql', import.meta.url), 'utf8')

// CREATE TABLE IF NOT EXISTS leaves the original two-role CHECK in old previews.
export function initializeLocalSchema(db) {
  const table = db.prepare("SELECT sql FROM sqlite_master WHERE name='utenti' AND type='table'").get()
  if (!table || !/ruolo\s+IN\s*\(\s*'admin'\s*,\s*'editor'\s*\)/i.test(table.sql)) {
    db.exec(schema)
    return
  }
  const check = schema.match(/CHECK \(ruolo IN \([^)]+\)\)/)?.[0]
  if (!check) throw Error('Missing user role constraint')
  const create = table.sql.replace(/^CREATE TABLE utenti /i, 'CREATE TABLE utenti_upgrade ')
    .replace(/CHECK\s*\(ruolo\s+IN\s*\([^)]+\)\)/i, check)
  if (!create.includes(check)) throw Error('Unknown legacy role constraint')
  const objects = db.prepare("SELECT sql FROM sqlite_master WHERE tbl_name='utenti' AND type IN ('trigger','index') AND sql IS NOT NULL").all()
  const enabled = db.prepare('PRAGMA foreign_keys').get().foreign_keys
  db.exec('PRAGMA foreign_keys=OFF')
  try {
    db.exec('BEGIN IMMEDIATE')
    db.exec(create)
    db.exec('INSERT INTO utenti_upgrade SELECT * FROM utenti; DROP TABLE utenti; ALTER TABLE utenti_upgrade RENAME TO utenti')
    for (const object of objects) db.exec(object.sql)
    db.exec(schema)
    if (db.prepare('PRAGMA foreign_key_check').get()) throw Error('Broken local account references')
    db.exec('COMMIT')
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  } finally {
    if (enabled) db.exec('PRAGMA foreign_keys=ON')
  }
}
