import { afterEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { checkExportGate } from '../../../scripts/dev/check-export-gate.mjs'
import {
  checkManifestDeterminism,
  checkVersionPins,
  compareBuildTrees,
  hashDirTree,
} from '../../../scripts/dev/check-reproducible-build.mjs'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function writeSqliteFixture(
  filePath: string,
  metaRows: Array<[string, string]>,
  lessonText = 'Present simple positive sentences.',
) {
  rmSync(filePath, { force: true })
  const db = new DatabaseSync(filePath)
  try {
    db.exec('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);')
    db.exec('CREATE TABLE lessons (id TEXT PRIMARY KEY, body TEXT);')
    const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)')
    for (const [k, v] of metaRows) insertMeta.run(k, v)
    db.prepare('INSERT INTO lessons (id, body) VALUES (?, ?)').run('l1', lessonText)
  } finally {
    db.close()
  }
}

function seedCompliantDownloads(rootDir: string) {
  const dl = join(rootDir, 'dist', 'downloads')
  mkdirSync(dl, { recursive: true })
  writeFileSync(
    join(dl, 'manifest.json'),
    JSON.stringify({
      schema_version: 1,
      license: 'CC BY 4.0',
      attribution: 'Poliglotta (https://github.com/vesta-learning/poliglotta)',
      files: [
        { filename: 'poliglotta-all.json', format: 'json', scope: 'all' },
        { filename: 'poliglotta-all.sqlite', format: 'sqlite', scope: 'all' },
      ],
      csv_files: [{ filename: 'poliglotta-en-lessons.csv', format: 'csv', scope: 'lessons' }],
    }),
  )
  writeFileSync(
    join(dl, 'poliglotta-all.json'),
    JSON.stringify({
      schema_version: 1,
      license: 'CC BY 4.0',
      attribution: 'Poliglotta contributors',
      levels: {},
    }),
  )
  writeFileSync(
    join(dl, 'poliglotta-en-lessons.csv'),
    'level,slug,license,attribution\nA1,subject-pronouns,CC BY 4.0,Poliglotta\n',
  )
  writeSqliteFixture(join(dl, 'poliglotta-all.sqlite'), [
    ['schema_version', '1'],
    ['license', 'CC BY 4.0'],
    ['repository', 'https://github.com/vesta-learning/poliglotta'],
  ])
  writeFileSync(
    join(dl, 'index.html'),
    '<!doctype html><html><body>Poliglotta — CC BY 4.0</body></html>',
  )
  return dl
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('checkExportGate (cefr-export-gate)', () => {
  it('runs live against repo dist/downloads/ with zero universalcefr exclusions', () => {
    const report = checkExportGate('.')
    expect(report.checked.manifest).toBe(true)
    expect(report.checked.json).toBeGreaterThan(0)
    expect(report.checked.csv).toBeGreaterThan(0)
    expect(report.checked.sqlite).toBeGreaterThan(0)
    expect(report.exclusions).toEqual([])
    expect(report.errors).toEqual([])
    expect(report.ok).toBe(report.findings.every((f: any) => f.severity !== 'error'))
  })

  it('passes on a fully compliant fixture with CC BY 4.0 credits and no exclusions', () => {
    const root = makeTempDir('pg-gate-ok-')
    seedCompliantDownloads(root)
    const report = checkExportGate(root)
    expect(report.ok).toBe(true)
    expect(report.exclusions).toEqual([])
    expect(report.missingCredits).toEqual([])
    expect(report.findings).toEqual([])
  })

  it('detects universalcefr exclusion hits across JSON, CSV, and SQLite fixtures', () => {
    const root = makeTempDir('pg-gate-excl-')
    const dl = seedCompliantDownloads(root)

    writeFileSync(
      join(dl, 'poliglotta-all.json'),
      JSON.stringify({
        schema_version: 1,
        license: 'CC BY 4.0',
        attribution: 'Poliglotta',
        source: 'universalcefr',
      }),
    )
    writeFileSync(
      join(dl, 'poliglotta-en-lessons.csv'),
      'level,slug,license,attribution\nA1,bad-row,CC BY 4.0,Poliglotta universalcefr\n',
    )
    writeSqliteFixture(
      join(dl, 'poliglotta-all.sqlite'),
      [
        ['license', 'CC BY 4.0'],
        ['repository', 'https://github.com/vesta-learning/poliglotta'],
      ],
      'Imported from universalcefr corpus.',
    )

    const report = checkExportGate(root)
    expect(report.ok).toBe(false)
    expect(report.exclusions.length).toBeGreaterThanOrEqual(3)
    const files = report.exclusions.map((e: any) => e.file)
    expect(files.some((f: string) => f.endsWith('poliglotta-all.json'))).toBe(true)
    expect(files.some((f: string) => f.endsWith('poliglotta-en-lessons.csv'))).toBe(true)
    expect(files.some((f: string) => f.includes('poliglotta-all.sqlite#lessons'))).toBe(true)
  })

  it('reports missing CC BY 4.0 license/attribution across manifest, JSON, CSV, and SQLite', () => {
    const root = makeTempDir('pg-gate-credits-')
    const dl = join(root, 'dist', 'downloads')
    mkdirSync(dl, { recursive: true })
    writeFileSync(
      join(dl, 'manifest.json'),
      JSON.stringify({
        schema_version: 1,
        files: [{ filename: 'poliglotta-all.json' }],
        csv_files: [{ filename: 'poliglotta-en-lessons.csv' }],
      }),
    )
    writeFileSync(join(dl, 'poliglotta-all.json'), JSON.stringify({ schema_version: 1 }))
    writeFileSync(join(dl, 'poliglotta-en-lessons.csv'), 'level,slug\nA1,subject-pronouns\n')
    writeSqliteFixture(join(dl, 'poliglotta-all.sqlite'), [['schema_version', '1']])

    const report = checkExportGate(root)
    expect(report.ok).toBe(false)
    expect(report.missingCredits.length).toBe(4)
    expect(report.findings.every((f: any) => f.code === 'MISSING_CREDITS')).toBe(true)
  })
})

describe('reproducible build utilities (ops-local-ci-reproducible-build-check)', () => {
  it('computes identical SHA-256 hashes regardless of file creation order and ignores temp files', () => {
    const dirA = makeTempDir('pg-repro-a-')
    const dirB = makeTempDir('pg-repro-b-')

    mkdirSync(join(dirA, 'sub'), { recursive: true })
    writeFileSync(join(dirA, 'a.txt'), 'alpha')
    writeFileSync(join(dirA, 'sub', 'b.txt'), 'beta')
    writeFileSync(join(dirA, 'stray.tmp'), 'ignore-me')

    mkdirSync(join(dirB, 'sub'), { recursive: true })
    writeFileSync(join(dirB, 'sub', 'b.txt'), 'beta')
    writeFileSync(join(dirB, 'a.txt'), 'alpha')
    writeFileSync(join(dirB, 'stray.tmp-journal'), 'ignore-me-too')

    const hashA = hashDirTree(dirA)
    const hashB = hashDirTree(dirB)
    expect(hashA.hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hashA.hash).toBe(hashB.hash)
    expect(hashA.fileCount).toBe(2)

    const diff = compareBuildTrees(dirA, dirB)
    expect(diff.identical).toBe(true)
    expect(diff.added).toEqual([])
    expect(diff.removed).toEqual([])
    expect(diff.changed).toEqual([])
    expect(diff.unchanged).toBe(2)
  })

  it('reports added, removed, and changed files accurately in compareBuildTrees', () => {
    const dirA = makeTempDir('pg-repro-diff-a-')
    const dirB = makeTempDir('pg-repro-diff-b-')

    writeFileSync(join(dirA, 'same.txt'), 'same')
    writeFileSync(join(dirA, 'changed.txt'), 'v1')
    writeFileSync(join(dirA, 'removed.txt'), 'old')

    writeFileSync(join(dirB, 'same.txt'), 'same')
    writeFileSync(join(dirB, 'changed.txt'), 'v2')
    writeFileSync(join(dirB, 'added.txt'), 'new')

    const diff = compareBuildTrees(dirA, dirB)
    expect(diff.identical).toBe(false)
    expect(diff.unchanged).toBe(1)
    expect(diff.added).toEqual(['added.txt'])
    expect(diff.removed).toEqual(['removed.txt'])
    expect(diff.changed).toEqual(['changed.txt'])
  })

  it('reads CI workflow Node/Python pins and checks live manifest checksum integrity', () => {
    const pins = checkVersionPins('.')
    expect(pins.local.node).toMatch(/^\d+\.\d+/)
    expect(pins.pins.length).toBeGreaterThanOrEqual(1)

    const manifest = checkManifestDeterminism('.')
    expect(manifest.entriesChecked).toBeGreaterThan(0)
    expect(manifest.sorted).toBe(true)
    expect(manifest.ok).toBe(true)
  })
})
