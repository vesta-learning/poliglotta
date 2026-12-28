import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_OUTPUT_NAME = 'SHA-256SUMS'

function toPosixPath(p) {
  return p.split('\\').join('/')
}

function shouldSkipFile(relPosix, outputRelPosix) {
  if (relPosix === outputRelPosix) return true
  const base = relPosix.split('/').pop() || ''
  if (base === '.DS_Store' || base === 'Thumbs.db') return true
  if (base.endsWith('.tmp') || base.endsWith('.tmp-journal') || base.endsWith('.bak')) return true
  return false
}

async function collectFiles(dir) {
  const out = []
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...(await collectFiles(full)))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out
}

async function writeTextAtomic(filePath, content) {
  const dir = dirname(filePath)
  await mkdir(dir, { recursive: true })
  const temp = join(dir, `.checksums.${process.pid}.${randomBytes(6).toString('hex')}.tmp`)
  try {
    await writeFile(temp, content, 'utf8')
    await rename(temp, filePath)
  } catch (err) {
    try {
      await unlink(temp)
    } catch {
      // ignore cleanup error
    }
    throw err
  }
}

/**
 * Generate a reproducible, sha256sum-compatible manifest for all non-temporary
 * files under targetDir (sorted POSIX relative paths, atomic temp+rename write).
 */
export async function generateChecksums(targetDir = 'dist/downloads', options = {}) {
  const absDir = resolve(targetDir)
  if (!existsSync(absDir)) {
    throw new Error(`Target directory does not exist: ${absDir}`)
  }

  const outputPath = options.outputPath
    ? resolve(options.outputPath)
    : join(absDir, options.outputName || DEFAULT_OUTPUT_NAME)
  const outputRelPosix = toPosixPath(relative(absDir, outputPath))

  const allFiles = await collectFiles(absDir)
  const entries = []

  for (const fullPath of allFiles) {
    const relPosix = toPosixPath(relative(absDir, fullPath))
    if (shouldSkipFile(relPosix, outputRelPosix)) continue
    entries.push({ fullPath, path: relPosix })
  }

  // Locale-independent code-unit sort for deterministic output across platforms
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  const results = []
  const lines = []
  for (const item of entries) {
    const buf = await readFile(item.fullPath)
    const info = await stat(item.fullPath)
    const sha256 = createHash('sha256').update(buf).digest('hex')
    results.push({ path: item.path, sha256, size_bytes: info.size })
    lines.push(`${sha256}  ${item.path}`)
  }

  const content = lines.length > 0 ? `${lines.join('\n')}\n` : ''
  await writeTextAtomic(outputPath, content)

  return {
    outputPath,
    count: results.length,
    entries: results,
    content,
  }
}

/**
 * Verify every entry in an existing SHA-256SUMS manifest against files in targetDir.
 */
export async function verifyChecksums(targetDir = 'dist/downloads', options = {}) {
  const absDir = resolve(targetDir)
  const manifestPath = options.outputPath
    ? resolve(options.outputPath)
    : join(absDir, options.outputName || DEFAULT_OUTPUT_NAME)

  if (!existsSync(manifestPath)) {
    return { ok: false, checked: 0, failures: [{ path: manifestPath, reason: 'missing_manifest' }] }
  }

  const raw = await readFile(manifestPath, 'utf8')
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0)
  const failures = []
  let checked = 0

  for (const line of lines) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line)
    if (!match) {
      failures.push({ path: line, reason: 'invalid_line_format' })
      continue
    }
    const [, expectedSha, relPath] = match
    const fullPath = join(absDir, ...relPath.split('/'))
    if (!existsSync(fullPath)) {
      failures.push({ path: relPath, reason: 'missing_file' })
      continue
    }
    const buf = await readFile(fullPath)
    const actualSha = createHash('sha256').update(buf).digest('hex')
    checked += 1
    if (actualSha !== expectedSha) {
      failures.push({ path: relPath, reason: 'sha256_mismatch', expected: expectedSha, actual: actualSha })
    }
  }

  return { ok: failures.length === 0, checked, failures }
}

function parseCliArgs(argv) {
  const opts = { dir: 'dist/downloads', out: null, check: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dir' && argv[i + 1]) opts.dir = argv[++i]
    else if (arg === '--out' && argv[i + 1]) opts.out = argv[++i]
    else if (arg === '--check') opts.check = true
  }
  return opts
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseCliArgs(process.argv.slice(2))
  if (opts.check) {
    const res = await verifyChecksums(opts.dir, opts.out ? { outputPath: opts.out } : {})
    console.log(
      res.ok
        ? `Checksums OK (${res.checked} files verified)`
        : `Checksums FAILED (${res.failures.length} issue(s))`,
    )
    for (const f of res.failures) {
      console.error(`  - ${f.path}: ${f.reason}`)
    }
    process.exitCode = res.ok ? 0 : 1
  } else {
    const res = await generateChecksums(opts.dir, opts.out ? { outputPath: opts.out } : {})
    console.log(`Generated ${res.outputPath} (${res.count} files)`)
  }
}
