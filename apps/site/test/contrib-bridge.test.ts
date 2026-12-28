import { afterEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { formatUnifiedDiff, validateTargetPath } from '../../../scripts/dev/export-contrib-patch.mjs'
import { computeSourceHash, isSuggestionStale } from '../../../scripts/ui/suggestion.mjs'

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true })
})

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'poliglotta-contrib-bridge-'))
  folders.push(dir)
  return dir
}

describe('export-contrib-patch', () => {
  it('emits a deterministic unified diff regardless of input order', () => {
    const entryA = {
      id: 'c-2',
      target: 'content/en/lessons/a1/greetings.md',
      field: 'title',
      before: 'Ciao\n',
      after: 'Hello\n',
      author: 'alice',
      locale: 'en',
    }
    const entryB = {
      id: 'c-1',
      target: 'content/de/lessons/a1/intro.md',
      field: 'body',
      before: 'Hallo\nWelt\n',
      after: 'Hallo\nFreund\n',
      author: 'bob',
      locale: 'de',
    }

    const patch1 = formatUnifiedDiff([entryA, entryB])
    const patch2 = formatUnifiedDiff([entryB, entryA])

    expect(patch1).toBe(patch2)
    expect(patch1).toContain('# poliglotta-contrib-patch v1')
    expect(patch1.indexOf('content/de/lessons/a1/intro.md')).toBeLessThan(
      patch1.indexOf('content/en/lessons/a1/greetings.md'),
    )
    expect(patch1).toContain('diff --git a/content/de/lessons/a1/intro.md b/content/de/lessons/a1/intro.md')
    expect(patch1).toContain('--- a/content/de/lessons/a1/intro.md')
    expect(patch1).toContain('+++ b/content/de/lessons/a1/intro.md')
    expect(patch1).toContain('@@ -1,2 +1,2 @@ body')
    expect(patch1).toContain('-Hallo\n-Welt\n+Hallo\n+Freund')
  })

  it('supports wrapper objects, empty before/after, and escapes header metadata safely', () => {
    const patch = formatUnifiedDiff({
      contributions: [
        {
          id: 'c-1\nfake-header',
          target: 'content/en/ui.json',
          field: 'label\r\ninjected',
          before: '',
          after: 'New value',
          author: 'user\u0000name',
          locale: 'fr',
        },
      ],
    })

    expect(patch).toContain('# entry: c-1\\x0afake-header | locale: fr | field: label\\x0d\\x0ainjected | author: user\\x00name')
    expect(patch).toContain('@@ -0,0 +1,1 @@ label\\x0d\\x0ainjected')
    expect(patch).toContain('+New value\n\\ No newline at end of file')
    expect(patch).not.toContain('\nfake-header')
    expect(patch).not.toContain('\r\ninjected')
  })

  it('rejects explicitly unapproved entries', () => {
    expect(() =>
      formatUnifiedDiff([
        {
          id: 'c-pending',
          target: 'content/en/ui.json',
          field: 'label',
          before: 'Old',
          after: 'New',
          author: 'alice',
          locale: 'en',
          status: 'pending',
        },
      ]),
    ).toThrow(/not approved/i)
  })

  it('rejects path traversal and unsafe target paths', () => {
    const badTargets = [
      '',
      '../secret.txt',
      'content/../../etc/passwd',
      '/etc/passwd',
      'C:\\Windows\\system32\\cmd.exe',
      'content\\en\\file.md',
      'content/./file.md',
      'content//file.md',
      'content/en/file.md\u0000.txt',
      'content/en/file\n.md',
    ]
    for (const target of badTargets) {
      expect(() => validateTargetPath(target)).toThrow()
      expect(() =>
        formatUnifiedDiff([{ id: 'x', target, field: 'f', before: 'a', after: 'b', author: 'u', locale: 'en' }]),
      ).toThrow()
    }
    expect(validateTargetPath('content/en/a1/lesson.md')).toBe('content/en/a1/lesson.md')
  })

  it('writes output atomically via CLI --in and --out with no leftover temp files', () => {
    const dir = tempDir()
    const inFile = join(dir, 'approved.json')
    const outFile = join(dir, 'changes.patch')
    writeFileSync(
      inFile,
      JSON.stringify([
        {
          id: 'c-10',
          target: 'content/en/sample.txt',
          field: 'text',
          before: 'old\n',
          after: 'new\n',
          author: 'tester',
          locale: 'en',
        },
      ]),
      'utf8',
    )

    const scriptPath = resolve('scripts/dev/export-contrib-patch.mjs')
    execFileSync(process.execPath, [scriptPath, '--in', inFile, '--out', outFile])

    const patch = readFileSync(outFile, 'utf8')
    expect(patch).toContain('diff --git a/content/en/sample.txt b/content/en/sample.txt')
    expect(patch).toContain('-old\n+new\n')
    expect(readdirSync(dir).sort()).toEqual(['approved.json', 'changes.patch'])
  })
})

describe('ui-suggestion-stale-source', () => {
  it('computes a deterministic 32-bit FNV-1a hex hash', () => {
    expect(computeSourceHash('')).toBe('811c9dc5')
    expect(computeSourceHash('Hello')).toMatch(/^[0-9a-f]{8}$/)
    expect(computeSourceHash('Hello')).toBe(computeSourceHash('Hello'))
    expect(computeSourceHash('Hello')).not.toBe(computeSourceHash('Hello!'))
  })

  it('detects fresh vs stale suggestions across hash, source, and removed keys', () => {
    const original = 'Save changes'
    const hash = computeSourceHash(original)

    expect(isSuggestionStale({ sourceHash: hash }, original)).toBe(false)
    expect(isSuggestionStale({ source_hash: hash.toUpperCase() }, original)).toBe(false)
    expect(isSuggestionStale({ source: original }, original)).toBe(false)
    expect(isSuggestionStale({ fields: { source: original } }, original)).toBe(false)

    // Source changed after proposal was submitted
    expect(isSuggestionStale({ sourceHash: hash }, 'Save all changes')).toBe(true)
    expect(isSuggestionStale({ fields: { source: original } }, 'Save all changes')).toBe(true)

    // Key removed
    expect(isSuggestionStale({ sourceHash: hash }, undefined)).toBe(true)
    expect(isSuggestionStale({ source: original }, null)).toBe(true)

    // Missing source metadata cannot be trusted as fresh
    expect(isSuggestionStale({}, original)).toBe(true)
    expect(isSuggestionStale(null, original)).toBe(true)

    // Repeated strings remain independent against their own current text
    expect(isSuggestionStale({ source: 'Close' }, 'Close')).toBe(false)
    expect(isSuggestionStale({ source: 'Close' }, 'Dismiss')).toBe(true)
  })
})
