/**
 * Reproducible build verification (`ops-local-ci-reproducible-build-check`).
 *
 * Exports deterministic directory tree hashing and comparison utilities:
 *   - `hashDirTree(dir, options)` -> deterministic SHA-256 of sorted POSIX paths + contents
 *   - `compareBuildTrees(dirA, dirB, options)` -> added / removed / changed diff
 *   - `checkVersionPins(rootDir)` -> compares local Node/Python versions against CI workflow pins
 *   - `checkManifestDeterminism(rootDir)` -> checks `dist/downloads/manifest.json` ordering,
 *     SHA-256 integrity against disk, and timestamp consistency
 *
 * CLI usage:
 *   node scripts/dev/check-reproducible-build.mjs [--dir <rootDir>] [--json]
 *   node scripts/dev/check-reproducible-build.mjs --hash <dir> [--json]
 *   node scripts/dev/check-reproducible-build.mjs --compare <dirA> <dirB> [--json]
 */

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

function toPosix(p) {
  return p.split('\\').join('/')
}

function defaultShouldIgnore(relPosix) {
  const base = relPosix.split('/').pop() || ''
  return (
    base === '.DS_Store' ||
    base === 'Thumbs.db' ||
    base.endsWith('.tmp') ||
    base.endsWith('.tmp-journal') ||
    base.endsWith('.bak') ||
    base.endsWith('-journal') ||
    base.endsWith('-wal') ||
    base.endsWith('-shm')
  )
}

function walkFiles(dir, rootDir, ignoreFn, out) {
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const full = join(dir, entry.name)
    const relPosix = toPosix(relative(rootDir, full))
    if (ignoreFn(relPosix)) continue
    if (entry.isDirectory()) {
      walkFiles(full, rootDir, ignoreFn, out)
    } else if (entry.isFile()) {
      out.push({ full, path: relPosix })
    }
  }
}

/**
 * Compute a deterministic SHA-256 hash over a directory tree's sorted POSIX
 * relative file paths and file contents.
 */
export function hashDirTree(dir, options = {}) {
  const absDir = resolve(dir)
  if (!existsSync(absDir)) {
    throw new Error(`Directory does not exist: ${absDir}`)
  }

  const ignoreFn = options.ignore ?? defaultShouldIgnore
  const collected = []
  walkFiles(absDir, absDir, ignoreFn, collected)

  // Locale-independent code-unit sort
  collected.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  const rootHash = createHash('sha256')
  const files = []

  for (const item of collected) {
    const buf = readFileSync(item.full)
    const fileSha = createHash('sha256').update(buf).digest('hex')
    files.push({ path: item.path, sha256: fileSha, sizeBytes: buf.byteLength })
    rootHash.update(`${item.path}\0${fileSha}\n`, 'utf8')
  }

  return {
    rootDir: absDir,
    hash: rootHash.digest('hex'),
    fileCount: files.length,
    files,
  }
}

/**
 * Compare two build output directories deterministically.
 */
export function compareBuildTrees(dirA, dirB, options = {}) {
  const treeA = hashDirTree(dirA, options)
  const treeB = hashDirTree(dirB, options)

  const mapA = new Map(treeA.files.map((f) => [f.path, f.sha256]))
  const mapB = new Map(treeB.files.map((f) => [f.path, f.sha256]))

  const added = []
  const removed = []
  const changed = []
  let unchanged = 0

  for (const [path, shaA] of mapA.entries()) {
    if (!mapB.has(path)) {
      removed.push(path)
    } else if (mapB.get(path) !== shaA) {
      changed.push(path)
    } else {
      unchanged += 1
    }
  }

  for (const path of mapB.keys()) {
    if (!mapA.has(path)) {
      added.push(path)
    }
  }

  added.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  removed.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  changed.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))

  return {
    identical: treeA.hash === treeB.hash && added.length === 0 && removed.length === 0 && changed.length === 0,
    hashA: treeA.hash,
    hashB: treeB.hash,
    added,
    removed,
    changed,
    unchanged,
  }
}

function parseWorkflowPins(workflowText) {
  const nodeMatch = /node-version:\s*['"]?([0-9][0-9.]*)['"]?/.exec(workflowText)
  const pythonMatch = /python-version:\s*['"]?([0-9][0-9.]*)['"]?/.exec(workflowText)
  return {
    node: nodeMatch ? nodeMatch[1] : null,
    python: pythonMatch ? pythonMatch[1] : null,
  }
}

function detectPythonVersion() {
  try {
    const out = execFileSync('python3', ['--version'], { encoding: 'utf8' }).trim()
    const match = /Python\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/.exec(out)
    return match ? match[1] : out
  } catch {
    return null
  }
}

function matchesMajorMinor(actual, pinned) {
  if (!actual || !pinned) return true
  const aParts = actual.split('.')
  const pParts = pinned.split('.')
  for (let i = 0; i < pParts.length; i += 1) {
    if (aParts[i] !== pParts[i]) return false
  }
  return true
}

/**
 * Inspect local Node and Python versions against pinned versions in CI/release workflows.
 */
export function checkVersionPins(rootDir = '.') {
  const absRoot = resolve(rootDir)
  const workflowFiles = ['.github/workflows/ci.yml', '.github/workflows/release.yml']
  const pins = []
  const warnings = []

  const localNode = process.versions.node
  const localPython = detectPythonVersion()

  for (const rel of workflowFiles) {
    const full = join(absRoot, rel)
    if (!existsSync(full)) continue
    const text = readFileSync(full, 'utf8')
    const parsed = parseWorkflowPins(text)
    pins.push({ workflow: rel, ...parsed })

    if (parsed.node && !matchesMajorMinor(localNode, parsed.node)) {
      warnings.push(`${rel} pins Node ${parsed.node}, local runtime is Node ${localNode}`)
    }
    if (parsed.python && !matchesMajorMinor(localPython, parsed.python)) {
      warnings.push(`${rel} pins Python ${parsed.python}, local runtime is Python ${localPython ?? 'missing'}`)
    }
  }

  return {
    local: { node: localNode, python: localPython },
    pins,
    aligned: warnings.length === 0,
    warnings,
  }
}

function isSortedByFilename(entries) {
  for (let i = 1; i < entries.length; i += 1) {
    const prev = String(entries[i - 1]?.filename ?? '')
    const curr = String(entries[i]?.filename ?? '')
    if (prev > curr) return false
  }
  return true
}

/**
 * Verify `dist/downloads/manifest.json` determinism:
 *   - arrays sorted by filename
 *   - every listed file exists and matches its declared SHA-256
 *   - reports whether `generated_at` timestamps introduce wall-clock nondeterminism
 */
export function checkManifestDeterminism(rootDir = '.') {
  const absRoot = resolve(rootDir)
  const downloadsDir = join(absRoot, 'dist', 'downloads')
  const manifestPath = join(downloadsDir, 'manifest.json')
  const errors = []
  const warnings = []

  if (!existsSync(manifestPath)) {
    return {
      ok: false,
      manifestPath: 'dist/downloads/manifest.json',
      entriesChecked: 0,
      sorted: false,
      timestamps: [],
      errors: ['dist/downloads/manifest.json does not exist. Run npm run export:datasets first.'],
      warnings,
    }
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const files = Array.isArray(manifest.files) ? manifest.files : []
  const csvFiles = Array.isArray(manifest.csv_files) ? manifest.csv_files : []
  const sorted = isSortedByFilename(files) && isSortedByFilename(csvFiles)
  if (!sorted) {
    errors.push('manifest.json entries are not sorted deterministically by filename.')
  }

  const timestamps = new Set()
  if (manifest.generated_at) timestamps.add(String(manifest.generated_at))

  let entriesChecked = 0
  for (const entry of [...files, ...csvFiles]) {
    entriesChecked += 1
    if (entry.generated_at) timestamps.add(String(entry.generated_at))
    const filename = entry?.filename
    const declaredSha = entry?.sha256
    if (!filename || typeof declaredSha !== 'string' || !/^[a-f0-9]{64}$/.test(declaredSha)) {
      errors.push(`Invalid manifest entry checksum for "${filename ?? '<unknown>'}".`)
      continue
    }
    const target = join(downloadsDir, filename)
    if (!existsSync(target)) {
      errors.push(`Listed file missing on disk: dist/downloads/${filename}`)
      continue
    }
    const actualSha = createHash('sha256').update(readFileSync(target)).digest('hex')
    if (actualSha !== declaredSha) {
      errors.push(
        `SHA-256 mismatch for dist/downloads/${filename}: manifest=${declaredSha} actual=${actualSha}`,
      )
    }
  }

  if (timestamps.size > 1) {
    warnings.push(
      `manifest.json contains ${timestamps.size} distinct generated_at timestamps (${[...timestamps].join(', ')}).`,
    )
  } else if (timestamps.size === 1) {
    warnings.push(
      `manifest.json embeds wall-clock generated_at timestamp (${[...timestamps][0]}); normalize timestamps for bit-identical cross-run builds.`,
    )
  }

  return {
    ok: errors.length === 0,
    manifestPath: 'dist/downloads/manifest.json',
    entriesChecked,
    sorted,
    timestamps: [...timestamps],
    errors,
    warnings,
  }
}

function parseCliArgs(argv) {
  const opts = { rootDir: '.', json: false, hashDir: null, compare: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') {
      opts.json = true
    } else if (arg === '--dir' && i + 1 < argv.length) {
      opts.rootDir = argv[i + 1]
      i += 1
    } else if (arg === '--hash' && i + 1 < argv.length) {
      opts.hashDir = argv[i + 1]
      i += 1
    } else if (arg === '--compare' && i + 2 < argv.length) {
      opts.compare = [argv[i + 1], argv[i + 2]]
      i += 2
    }
  }
  return opts
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2))

  if (opts.hashDir) {
    const result = hashDirTree(opts.hashDir)
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(`${result.hash}  (${result.fileCount} files in ${result.rootDir})`)
    }
    process.exitCode = 0
  } else if (opts.compare) {
    const diff = compareBuildTrees(opts.compare[0], opts.compare[1])
    if (opts.json) {
      console.log(JSON.stringify(diff, null, 2))
    } else {
      console.log(`Reproducible Build Compare: ${diff.identical ? 'IDENTICAL' : 'DIFFERENT'}`)
      console.log(`  dirA: ${diff.hashA}`)
      console.log(`  dirB: ${diff.hashB}`)
      console.log(
        `  unchanged=${diff.unchanged} added=${diff.added.length} removed=${diff.removed.length} changed=${diff.changed.length}`,
      )
      for (const p of diff.added) console.log(`  + ${p}`)
      for (const p of diff.removed) console.log(`  - ${p}`)
      for (const p of diff.changed) console.log(`  ~ ${p}`)
    }
    process.exitCode = diff.identical ? 0 : 1
  } else {
    const versionPins = checkVersionPins(opts.rootDir)
    const manifest = checkManifestDeterminism(opts.rootDir)
    const report = { ok: manifest.ok, versionPins, manifest }
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      console.log(`Reproducible Build Check: ${report.ok ? 'PASS' : 'FAIL'}`)
      console.log(
        `  Local runtimes: Node ${versionPins.local.node}, Python ${versionPins.local.python ?? 'missing'}`,
      )
      for (const w of versionPins.warnings) console.log(`  [WARN] pin: ${w}`)
      console.log(
        `  Manifest: ${manifest.entriesChecked} entries checked, sorted=${manifest.sorted}, errors=${manifest.errors.length}`,
      )
      for (const w of manifest.warnings) console.log(`  [WARN] manifest: ${w}`)
      for (const e of manifest.errors) console.log(`  [ERROR] manifest: ${e}`)
    }
    process.exitCode = report.ok ? 0 : 1
  }
}
