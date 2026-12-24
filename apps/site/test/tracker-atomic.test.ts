import { afterEach, expect, it } from 'vitest'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { replaceGeneratedFiles } from '../../../scripts/dev/atomic-files.mjs'

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true })
})
function directory() {
  const folder = mkdtempSync(join(tmpdir(), 'poliglotta-tracker-'))
  folders.push(folder)
  return folder
}
function database(file: string, value: string) {
  const db = new DatabaseSync(file)
  try {
    db.exec('CREATE TABLE snapshot (value TEXT)')
    db.prepare('INSERT INTO snapshot VALUES (?)').run(value)
  } finally { db.close() }
}

it('keeps the previous complete SQLite snapshot readable during replacement', () => {
  const folder = directory()
  const file = join(folder, 'tracker.sqlite')
  const scorecard = join(folder, 'scorecard.md')
  database(file, 'previous')
  writeFileSync(scorecard, 'previous')
  const reader = new DatabaseSync(file, { readOnly: true })
  try {
    reader.exec('BEGIN')
    expect(reader.prepare('SELECT value FROM snapshot').get()?.value).toBe('previous')
    replaceGeneratedFiles([file, scorecard], ([nextDb, nextScorecard]: string[]) => {
      database(nextDb, 'next')
      writeFileSync(nextScorecard, 'next')
      expect(reader.prepare('SELECT value FROM snapshot').get()?.value).toBe('previous')
    })
    expect(reader.prepare('SELECT value FROM snapshot').get()?.value).toBe('previous')
    const next = new DatabaseSync(file, { readOnly: true })
    try { expect(next.prepare('SELECT value FROM snapshot').get()?.value).toBe('next') }
    finally { next.close() }
    expect(readFileSync(scorecard, 'utf8')).toBe('next')
  } finally { reader.close() }
  expect(readdirSync(folder).sort()).toEqual(['scorecard.md', 'tracker.sqlite'])
})

it('preserves both existing outputs and removes temporary files when generation fails', () => {
  const folder = directory()
  const targets = [join(folder, 'tracker.sqlite'), join(folder, 'scorecard.md')]
  for (const file of targets) writeFileSync(file, 'previous')
  expect(() => replaceGeneratedFiles(targets, ([nextDb]: string[]) => {
    writeFileSync(nextDb, 'incomplete')
    writeFileSync(nextDb + '-journal', 'incomplete journal')
    throw new Error('generation failed')
  })).toThrow('generation failed')
  for (const file of targets) expect(readFileSync(file, 'utf8')).toBe('previous')
  expect(readdirSync(folder).sort()).toEqual(['scorecard.md', 'tracker.sqlite'])
})
