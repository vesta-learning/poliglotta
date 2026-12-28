import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  reconcileDatasets,
  reconcileUniversalCefrSnapshot,
} from '../../../scripts/dev/reconcile-datasets.mjs'
import {
  generateChecksums,
  verifyChecksums,
} from '../../../scripts/dev/generate-checksums.mjs'

const REPO_ROOT = resolve(__dirname, '../../..')

describe('reconcileDatasets (live repo)', () => {
  it('reconciles authored content, assessment banks, and dist/downloads without mismatches', async () => {
    const report = await reconcileDatasets(REPO_ROOT)

    expect(report.schema_version).toBe(1)
    expect(report.status).toBe('ok')
    expect(report.mismatches).toEqual([])

    expect(report.authored.english.ids_log_count).toBeGreaterThanOrEqual(38)
    expect(report.authored.english.ids_log_invalid_lines).toBe(0)
    expect(report.authored.german.preview_lessons_count).toBeGreaterThan(0)
    expect(report.authored.assessments.total_files).toBeGreaterThanOrEqual(4)

    expect(report.downloads.manifest_present).toBe(true)
    expect(report.downloads.english.all_json_present).toBe(true)
    expect(report.downloads.english.all_sqlite_present).toBe(true)
    expect(report.downloads.german.a1_json_present).toBe(true)

    expect(report.checks.manifest_mismatches).toEqual([])
    expect(report.checks.english_level_file_mismatches).toEqual([])
    expect(report.checks.german_missing_in_downloads).toEqual([])
    expect(report.checks.german_extra_in_downloads).toEqual([])
  })

  it('detects missing manifest files and SHA-256 mismatches in a fixture repo', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pg-reconcile-'))
    try {
      await mkdir(join(dir, 'dist/downloads/de'), { recursive: true })
      await mkdir(join(dir, 'docs'), { recursive: true })
      await writeFile(join(dir, 'dist/downloads/poliglotta-all.json'), JSON.stringify({ stats: { lessons_count: 1 }, levels: {} }))
      await writeFile(
        join(dir, 'dist/downloads/manifest.json'),
        JSON.stringify({
          schema_version: 1,
          files: [
            { filename: 'poliglotta-all.json', sha256: '0'.repeat(64), size_bytes: 999 },
            { filename: 'missing.json', sha256: '1'.repeat(64), size_bytes: 1 },
          ],
        }),
      )
      await writeFile(join(dir, 'docs/universalcefr-catalog.json'), JSON.stringify({ count: 0, datasets: [] }))
      await writeFile(join(dir, 'docs/universalcefr-coverage.json'), JSON.stringify({}))

      const report = await reconcileDatasets(dir)
      expect(report.status).toBe('mismatch')
      expect(report.checks.manifest_mismatches.length).toBeGreaterThanOrEqual(2)
      const codes = report.mismatches.map((m) => m.code)
      expect(codes).toContain('manifest_sha256_mismatch')
      expect(codes).toContain('manifest_missing_file')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('reconcileUniversalCefrSnapshot', () => {
  it('reports exact catalog, coverage, and local assessment bank deltas without fabricating counts', async () => {
    const snap = await reconcileUniversalCefrSnapshot(REPO_ROOT)

    expect(snap.status).toBe('ok')
    expect(snap.mismatches).toEqual([])
    expect(snap.catalog.declared_count).toBe(snap.catalog.actual_count)
    expect(snap.catalog.actual_count).toBe(25)
    expect(snap.coverage.repos_count).toBe(24)
    expect(snap.coverage.total_rows).toBe(65037)
    expect(snap.catalog_vs_coverage.in_catalog_not_coverage).toEqual(['UniversalCEFR/ComplexityMT'])
    expect(snap.catalog_vs_coverage.in_coverage_not_catalog).toEqual([])

    expect(snap.local_assessment_banks.universalcefr_banks.length).toBeGreaterThanOrEqual(2)
    const ucTotal = snap.local_assessment_banks.local_universalcefr_items_total
    expect(snap.local_assessment_banks.delta_rows_minus_local_items).toBe(65037 - ucTotal)
  })

  it('flags a declared catalog count mismatch', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pg-uc-'))
    try {
      await mkdir(join(dir, 'docs'), { recursive: true })
      await mkdir(join(dir, 'sources/en/assessments'), { recursive: true })
      await writeFile(
        join(dir, 'docs/universalcefr-catalog.json'),
        JSON.stringify({ count: 5, datasets: [{ id: 'UniversalCEFR/demo_en' }] }),
      )
      await writeFile(
        join(dir, 'docs/universalcefr-coverage.json'),
        JSON.stringify({ 'UniversalCEFR/demo_en': [{ language: 'en', level: 'A1', count: 12 }] }),
      )
      await writeFile(
        join(dir, 'sources/en/assessments/universalcefr-en.json'),
        JSON.stringify({ source: 'universalcefr', language: 'en', items: [{ id: 'u1' }, { id: 'u2' }] }),
      )

      const snap = await reconcileUniversalCefrSnapshot(dir)
      expect(snap.status).toBe('mismatch')
      expect(snap.mismatches.map((m) => m.code)).toContain('catalog_count_mismatch')
      expect(snap.coverage.total_rows).toBe(12)
      expect(snap.local_assessment_banks.local_universalcefr_items_total).toBe(2)
      expect(snap.local_assessment_banks.delta_rows_minus_local_items).toBe(10)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('generateChecksums & verifyChecksums', () => {
  it('writes deterministic sorted POSIX SHA-256SUMS, ignores temp files, and verifies integrity', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pg-sums-'))
    try {
      await mkdir(join(dir, 'de'), { recursive: true })
      await writeFile(join(dir, 'z-file.json'), '{"z":1}')
      await writeFile(join(dir, 'a-file.json'), '{"a":1}')
      await writeFile(join(dir, 'de/nested.json'), '{"de":true}')
      await writeFile(join(dir, 'ignore.tmp'), 'temp')
      await writeFile(join(dir, 'ignore.tmp-journal'), 'journal')

      const first = await generateChecksums(dir)
      const second = await generateChecksums(dir)

      expect(first.content).toBe(second.content)
      expect(first.count).toBe(3)
      expect(first.entries.map((e) => e.path)).toEqual([
        'a-file.json',
        'de/nested.json',
        'z-file.json',
      ])

      const expectedHash = createHash('sha256').update('{"a":1}').digest('hex')
      const onDisk = await readFile(join(dir, 'SHA-256SUMS'), 'utf8')
      expect(onDisk).toBe(first.content)
      expect(onDisk).toContain(`${expectedHash}  a-file.json`)
      expect(onDisk).not.toContain('ignore.tmp')
      expect(onDisk).not.toContain('SHA-256SUMS')

      const okCheck = await verifyChecksums(dir)
      expect(okCheck.ok).toBe(true)
      expect(okCheck.checked).toBe(3)
      expect(okCheck.failures).toEqual([])

      // Tamper with one file and verify failure is detected
      await writeFile(join(dir, 'a-file.json'), '{"a":2}')
      const failCheck = await verifyChecksums(dir)
      expect(failCheck.ok).toBe(false)
      expect(failCheck.failures).toHaveLength(1)
      expect(failCheck.failures[0].path).toBe('a-file.json')
      expect(failCheck.failures[0].reason).toBe('sha256_mismatch')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
