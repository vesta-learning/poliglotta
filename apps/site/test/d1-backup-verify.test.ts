import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { archiveVerifiedDump, isInsideRepo, verifyDumpIntoTempDb } from '../../../scripts/dev/d1-backup-verify.mjs'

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

test('restore rejects reused databases and checks security tables', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-d1-verify-'))
  temps.push(dir)
  const dump = join(dir, 'snapshot.sql')
  const db = join(dir, 'db.sqlite')
  writeFileSync(dump, 'CREATE TABLE utenti (id TEXT PRIMARY KEY);')
  expect(verifyDumpIntoTempDb(dump, db).missingTables).toContain('user_totp')
  expect(() => verifyDumpIntoTempDb(dump, db)).toThrow('empty destination')
})

test.each(['daily', 'pre-migrate'])('archive %s must read back the exact verified object', kind => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-r2-'))
  temps.push(dir)
  const dump = join(dir, 'snapshot.sql')
  const env = {
    CLOUDFLARE_ACCOUNT_ID: 'fixture', CLOUDFLARE_API_TOKEN: 'fixture',
    D1_BACKUP_R2_BUCKET: 'test-bucket', D1_BACKUP_R2_JURISDICTION: 'eu',
  }
  writeFileSync(dump, 'private fixture')
  let key = ''
  let bytes = 'changed'
  const transfer = (_cmd: string, args: string[]) => {
    expect(args.slice(-2)).toEqual(['--jurisdiction', 'eu'])
    expect(args[4]).toMatch(new RegExp('^test-bucket/' + kind + '/'))
    if (args[3] === 'put') key = args[4]
    else {
      expect(args[3]).toBe('get')
      expect(args[4]).toBe(key)
      writeFileSync(args[6], bytes)
    }
  }
  expect(() => archiveVerifiedDump(dump, kind, {}, transfer)).toThrow('credentials')
  expect(() => archiveVerifiedDump(dump, kind, env, transfer)).toThrow('mismatch')
  bytes = 'private fixture'
  archiveVerifiedDump(dump, kind, env, transfer)
  expect(readdirSync(dir)).toEqual(['snapshot.sql'])
})
