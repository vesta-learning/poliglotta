// Offline adapter. Only reads a local assignment and replies; never sends data.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { validateReplies } from './studio/assignments.js'
const [mode, file, dir] = process.argv.slice(2)
if (!['next', 'pack'].includes(mode) || !file || !dir) throw Error('Use next|pack batch.json replies-dir')
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const task = read(file)
if (
  task.format !== 'polyglotta-batch-1' ||
  !Array.isArray(task.cases) ||
  task.cases.length < 1 ||
  task.cases.length > 20 ||
  !Number.isSafeInteger(task.until) ||
  task.until <= Date.now()
)
  throw Error('Invalid or expired batch')
const result = { format: 'polyglotta-opinions-1', id: task.id, items: [] }
for (const [i, entry] of task.cases.entries()) {
  const filename = String(i + 1).padStart(2, '0') + '.json'
  const path = join(dir, filename)
  if (!existsSync(path)) {
    if (mode === 'pack') throw Error('Missing ' + filename)
    console.log(
      JSON.stringify(
        { filename, record: entry.record, reply: { ...entry.proposal, opinion: 'uncertain', reason: '' } },
        null,
        2,
      ),
    )
    process.exit(0)
  }
  const doc = { ...result, items: [read(path)] }
  result.items.push(...validateReplies({ ...task, cases: [entry] }, doc))
}
validateReplies(task, result)
console.log(mode === 'pack' ? JSON.stringify(result, null, 2) : 'Complete')
