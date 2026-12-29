import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { isInsideRepo, verifyDumpIntoTempDb } from '../../../scripts/dev/d1-backup-verify.mjs'

const temps: string[] = []
afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true })
})

test('verifyDumpIntoTempDb validates a clean schema dump and detects missing tables', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-d1-verify-'))
  temps.push(dir)
  const goodDump = join(dir, 'good.sql')
  writeFileSync(goodDump, readFileSync(resolve('apps/admin/schema.sql'), 'utf8'), 'utf8')
  const report = verifyDumpIntoTempDb(goodDump, join(dir, 'good.sqlite'))
  expect(report.ok).toBe(true)
  expect(report.integrity).toEqual(['ok'])
  expect(report.fkErrors).toBe(0)
  expect(report.missingTables).toEqual([])
  expect((report.counts as Record<string, number>).utenti).toBe(0)

  const partialDump = join(dir, 'partial.sql')
  writeFileSync(partialDump, 'CREATE TABLE utenti (id TEXT PRIMARY KEY);\n', 'utf8')
  const bad = verifyDumpIntoTempDb(partialDump, join(dir, 'partial.sqlite'))
  expect(bad.ok).toBe(false)
  expect(bad.missingTables).toContain('user_progress')
})

test('isInsideRepo rejects repository paths and allows external private directories', () => {
  expect(isInsideRepo(resolve('docs/tracker.sqlite'))).toBe(true)
  expect(isInsideRepo(tmpdir())).toBe(false)
})

test('d1-backup-verify supports --sync-local without printing secrets', () => {
  const src = readFileSync(resolve('scripts/dev/d1-backup-verify.mjs'), 'utf8')
  expect(src).toContain('--sync-local')
  expect(src).toContain('buildCloudflareEnv')
  expect(src).toContain('isInsideRepo(targetDb)')
  expect(src).toContain('renameSync(tempDb, targetDb)')
  expect(src).not.toMatch(/console\.log\([^)]*CLOUDFLARE_API_TOKEN/)
})
