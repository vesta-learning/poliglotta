#!/usr/bin/env node
/**
 * Generate a deterministic CycloneDX 1.5 SBOM from package-lock.json and
 * validate basic lockfile hygiene (HTTPS registry URLs, integrity hashes,
 * lockfileVersion >= 3).
 *
 * Zero external dependencies — uses only Node built-ins.
 */

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ALLOWED_REGISTRY_PREFIX = 'https://registry.npmjs.org/'

/**
 * Decode an SRI integrity string (e.g. "sha512-...") into a CycloneDX hash entry.
 * Returns null if missing or using an unrecognized algorithm.
 * @param {string | undefined} integrity
 * @returns {{ alg: string, content: string } | null}
 */
export function parseSriIntegrity(integrity) {
  if (typeof integrity !== 'string' || !integrity.includes('-')) return null
  const firstToken = integrity.trim().split(/\s+/)[0]
  const dash = firstToken.indexOf('-')
  if (dash <= 0) return null
  const algoRaw = firstToken.slice(0, dash).toLowerCase()
  const b64 = firstToken.slice(dash + 1)
  const algMap = {
    sha512: 'SHA-512',
    sha384: 'SHA-384',
    sha256: 'SHA-256',
    sha1: 'SHA-1',
  }
  const alg = algMap[algoRaw]
  if (!alg || !b64) return null
  const hex = Buffer.from(b64, 'base64').toString('hex')
  if (!hex) return null
  return { alg, content: hex }
}

/**
 * Extract the npm package name from a lockfile "packages" key like
 * "node_modules/@scope/pkg" or "node_modules/a/node_modules/b".
 * @param {string} key
 * @returns {string}
 */
export function packageNameFromLockKey(key) {
  const marker = 'node_modules/'
  const idx = key.lastIndexOf(marker)
  if (idx < 0) return key
  return key.slice(idx + marker.length)
}

/**
 * Build a Package URL (purl) for an npm package.
 * @param {string} name
 * @param {string} version
 * @returns {string}
 */
export function buildNpmPurl(name, version) {
  if (name.startsWith('@')) {
    const slash = name.indexOf('/')
    if (slash > 1) {
      const scope = encodeURIComponent(name.slice(0, slash))
      const pkg = encodeURIComponent(name.slice(slash + 1))
      return `pkg:npm/${scope}/${pkg}@${encodeURIComponent(version)}`
    }
  }
  return `pkg:npm/${encodeURIComponent(name)}@${encodeURIComponent(version)}`
}

/**
 * Validate lockfile hygiene for external dependencies.
 * @param {Record<string, any>} lockfile
 * @returns {{ ok: boolean, totalExternal: number, issues: Array<{ key: string, reason: string }> }}
 */
export function validateLockfileHygiene(lockfile) {
  /** @type {Array<{ key: string, reason: string }>} */
  const issues = []
  if (!lockfile || typeof lockfile !== 'object') {
    return { ok: false, totalExternal: 0, issues: [{ key: '', reason: 'Invalid lockfile object' }] }
  }
  if (typeof lockfile.lockfileVersion !== 'number' || lockfile.lockfileVersion < 3) {
    issues.push({
      key: '',
      reason: `Expected lockfileVersion >= 3, found ${String(lockfile.lockfileVersion)}`,
    })
  }
  const packages = lockfile.packages && typeof lockfile.packages === 'object' ? lockfile.packages : {}
  let totalExternal = 0

  for (const key of Object.keys(packages).sort()) {
    if (!key || !key.includes('node_modules/')) continue
    const entry = packages[key]
    if (!entry || entry.link === true) continue
    totalExternal += 1

    if (typeof entry.version !== 'string' || !entry.version.trim()) {
      issues.push({ key, reason: 'Missing version' })
    }
    if (typeof entry.resolved !== 'string' || !entry.resolved.trim()) {
      issues.push({ key, reason: 'Missing resolved URL' })
    } else if (!entry.resolved.startsWith(ALLOWED_REGISTRY_PREFIX)) {
      issues.push({ key, reason: `Disallowed resolved URL: ${entry.resolved}` })
    }
    if (!parseSriIntegrity(entry.integrity)) {
      issues.push({ key, reason: 'Missing or invalid SRI integrity hash' })
    }
  }

  return { ok: issues.length === 0, totalExternal, issues }
}

/**
 * Build a deterministic CycloneDX 1.5 JSON SBOM object from a repository directory.
 * @param {{ rootDir?: string, timestamp?: string }} [opts]
 */
export function buildCycloneDxSbom(opts = {}) {
  const rootDir = opts.rootDir ? resolve(opts.rootDir) : process.cwd()
  const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'))
  const lockfile = JSON.parse(readFileSync(resolve(rootDir, 'package-lock.json'), 'utf8'))
  const packages = lockfile.packages && typeof lockfile.packages === 'object' ? lockfile.packages : {}

  /** @type {Map<string, Record<string, any>>} */
  const byPurl = new Map()

  for (const key of Object.keys(packages).sort()) {
    if (!key || !key.includes('node_modules/')) continue
    const entry = packages[key]
    if (!entry || entry.link === true || !entry.version) continue

    const name = packageNameFromLockKey(key)
    const version = String(entry.version)
    const purl = buildNpmPurl(name, version)
    if (byPurl.has(purl)) continue

    /** @type {Record<string, any>} */
    const component = {
      type: 'library',
      'bom-ref': purl,
      name,
      version,
      scope: entry.optional ? 'optional' : 'required',
      purl,
    }

    if (typeof entry.license === 'string' && entry.license.trim()) {
      component.licenses = [{ expression: entry.license.trim() }]
    }

    const hash = parseSriIntegrity(entry.integrity)
    if (hash) {
      component.hashes = [hash]
    }

    byPurl.set(purl, component)
  }

  const components = [...byPurl.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, comp]) => comp)

  const digest = createHash('sha256')
    .update(components.map((c) => `${c.purl}:${c.hashes?.[0]?.content || ''}`).join('\n'))
    .digest('hex')

  // Deterministic RFC 4122-shaped URN derived from component set digest.
  const serial = `urn:uuid:${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`

  const rootVersion = typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.0.0'
  const rootName = typeof pkg.name === 'string' && pkg.name.trim() ? pkg.name.trim() : 'poliglotta'

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: serial,
    version: 1,
    metadata: {
      ...(opts.timestamp ? { timestamp: opts.timestamp } : {}),
      tools: [
        {
          vendor: 'Poliglotta',
          name: 'scripts/dev/generate-sbom.mjs',
          version: '1.0.0',
        },
      ],
      component: {
        type: 'application',
        'bom-ref': `pkg:npm/${encodeURIComponent(rootName)}@${encodeURIComponent(rootVersion)}`,
        name: rootName,
        version: rootVersion,
        licenses: [{ expression: 'MIT' }],
      },
    },
    components,
  }
}

function writeAtomic(filePath, content) {
  const abs = resolve(filePath)
  mkdirSync(dirname(abs), { recursive: true })
  const tmp = `${abs}.${process.pid}.tmp`
  writeFileSync(tmp, content, 'utf8')
  renameSync(tmp, abs)
}

function parseCliArgs(argv) {
  let out = 'dist/sbom.cdx.json'
  let check = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--check') {
      check = true
    } else if (arg === '--out' && argv[i + 1]) {
      out = argv[i + 1]
      i += 1
    } else if (arg.startsWith('--out=')) {
      out = arg.slice('--out='.length)
    }
  }
  return { out, check }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const { out, check } = parseCliArgs(process.argv.slice(2))
  const rootDir = process.cwd()
  const lockfile = JSON.parse(readFileSync(resolve(rootDir, 'package-lock.json'), 'utf8'))

  if (check) {
    const hygiene = validateLockfileHygiene(lockfile)
    console.log(`Lockfile hygiene: ${hygiene.totalExternal} external packages checked, ${hygiene.issues.length} issue(s)`)
    if (!hygiene.ok) {
      for (const issue of hygiene.issues.slice(0, 20)) {
        console.error(`  - ${issue.key || '<root>'}: ${issue.reason}`)
      }
      process.exit(1)
    }
  }

  const sbom = buildCycloneDxSbom({ rootDir })
  const serialized = JSON.stringify(sbom, null, 2) + '\n'
  writeAtomic(out, serialized)
  const sha256 = createHash('sha256').update(serialized).digest('hex')
  console.log(`CycloneDX ${sbom.specVersion} SBOM written to ${out} (${sbom.components.length} components, sha256=${sha256})`)
}
