import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildCycloneDxSbom,
  buildNpmPurl,
  parseSriIntegrity,
  validateLockfileHygiene,
} from '../../../scripts/dev/generate-sbom.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')

describe('CycloneDX SBOM generator & lockfile hygiene', () => {
  it('parses SRI integrity hashes into CycloneDX format', () => {
    const sampleBytes = Buffer.from('poliglotta-sbom-check')
    const sri = `sha512-${sampleBytes.toString('base64')}`
    expect(parseSriIntegrity(sri)).toEqual({
      alg: 'SHA-512',
      content: sampleBytes.toString('hex'),
    })
    expect(parseSriIntegrity('md5-abc')).toBeNull()
    expect(parseSriIntegrity(undefined)).toBeNull()
  })

  it('builds valid npm purls for scoped and unscoped packages', () => {
    expect(buildNpmPurl('zod', '4.0.0')).toBe('pkg:npm/zod@4.0.0')
    expect(buildNpmPurl('@types/node', '26.2.0')).toBe('pkg:npm/%40types/node@26.2.0')
  })

  it('produces a deterministic CycloneDX 1.5 SBOM from the repository lockfile', () => {
    const sbomA = buildCycloneDxSbom({ rootDir: ROOT })
    const sbomB = buildCycloneDxSbom({ rootDir: ROOT })
    expect(sbomA).toEqual(sbomB)
    expect(sbomA.bomFormat).toBe('CycloneDX')
    expect(sbomA.specVersion).toBe('1.5')
    expect(sbomA.version).toBe(1)
    expect(sbomA.metadata.component.name).toBe('poliglotta')
    expect(sbomA.components.length).toBeGreaterThan(50)

    const purls = sbomA.components.map((c) => String(c.purl))
    expect(purls).toEqual([...purls].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
    for (const comp of sbomA.components.slice(0, 25)) {
      expect(comp.purl).toMatch(/^pkg:npm\//)
      expect(comp.hashes?.[0]?.alg).toMatch(/^SHA-(256|384|512)$/)
      expect(comp.hashes?.[0]?.content).toMatch(/^[0-9a-f]+$/)
    }
  })

  it('validates real package-lock.json hygiene with zero issues', () => {
    const lockfile = JSON.parse(readFileSync(resolve(ROOT, 'package-lock.json'), 'utf8'))
    const result = validateLockfileHygiene(lockfile)
    expect(result.ok).toBe(true)
    expect(result.totalExternal).toBeGreaterThan(50)
    expect(result.issues).toEqual([])
  })

  it('rejects insecure resolved URLs and missing integrity hashes', () => {
    const fakeLock = {
      lockfileVersion: 3,
      packages: {
        '': { name: 'demo' },
        'node_modules/insecure-pkg': {
          version: '1.0.0',
          resolved: 'http://registry.npmjs.org/insecure-pkg/-/insecure-pkg-1.0.0.tgz',
          integrity: 'sha512-AQID',
        },
        'node_modules/no-hash-pkg': {
          version: '1.0.0',
          resolved: 'https://registry.npmjs.org/no-hash-pkg/-/no-hash-pkg-1.0.0.tgz',
        },
      },
    }
    const result = validateLockfileHygiene(fakeLock)
    expect(result.ok).toBe(false)
    expect(result.totalExternal).toBe(2)
    expect(result.issues.map((i) => i.key)).toEqual([
      'node_modules/insecure-pkg',
      'node_modules/no-hash-pkg',
    ])
  })

  it('ships scheduled GitHub Actions dependency audit & SBOM workflow', () => {
    const wf = readFileSync(resolve(ROOT, '.github/workflows/dependency-audit.yml'), 'utf8')
    expect(wf).toContain('schedule:')
    expect(wf).toContain('cron:')
    expect(wf).toContain('scripts/dev/generate-sbom.mjs --check')
    expect(wf).toContain('npm audit --audit-level=high --omit=dev')
    expect(wf).toContain('upload-artifact@v4')
  })
})
