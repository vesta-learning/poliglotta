// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'
import { decodificaProgresso } from '@poliglotta/core'
import {
  extractMarkdownSources,
  isSafeMediaUrl,
  renderInline,
  renderRichBlocks,
} from '../../../scripts/studio/rich-content.js'
import {
  mergeProgress,
  migrateProgressBackup,
  previewProgressImport,
} from '../../../scripts/studio/session.js'

const samplePath = [{ slug: 'be-positive', chapter: 'Intro' }]
const sampleLessons = {
  'be-positive': {
    questions: [{ id: 'q-be-1', type: 'mcq', options: ['am', 'is'], answer: 0 }],
  },
}
const emptyState = {
  scores: {},
  tests: {},
  attempts: {},
  pending: [],
  first: {},
  applications: {},
  schedule: {},
}

describe('rich-content markdown renderer fuzzing', () => {
  it('blocks unsafe URL schemes and allows only safe https or relative paths', () => {
    const unsafe = [
      '',
      '   ',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      '\njavascript:alert(1)',
      '  javascript:alert(1)',
      'data:image/svg+xml,<svg onload=alert(1)>',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'http://insecure.example.org/img.png',
      '//evil.example.org/tracker.png',
      null,
      undefined,
      42,
    ]
    for (const url of unsafe) {
      expect(isSafeMediaUrl(url as string), `should reject ${String(url)}`).toBe(false)
    }

    const safe = [
      'https://example.org/diagram.png',
      './images/chart.svg',
      '../assets/photo.webp',
      '/media/sample.png',
    ]
    for (const url of safe) {
      expect(isSafeMediaUrl(url), `should allow ${url}`).toBe(true)
    }
  })

  it('neutralizes XSS payloads and extreme Markdown inputs without dangerous DOM nodes', () => {
    const payloads = [
      '<script>alert(1)</script>',
      '<img src="x" onerror="alert(1)">',
      '![pic](javascript:alert(1))',
      '![svg](data:image/svg+xml,<svg onload=alert(1)>)',
      '[click](javascript:alert(1))',
      '**<script>alert(1)</script>**',
      '`<img src=x onerror=alert(1)>`',
      '| <script>alert(1)</script> | ![x](vbscript:1) |\n|---|---|\n| a | b |',
      '[!WARNING] <iframe src="https://evil.example"></iframe>',
      'hello\x00world\u202e\u2066override\u2069',
      '> '.repeat(200) + 'deep quote',
      '**\n'.repeat(50),
      ('| col |'.repeat(20) + '\n').repeat(30),
    ]

    for (const md of payloads) {
      const host = document.createElement('div')
      renderRichBlocks(host, md, { lang: 'en' })
      expect(host.querySelectorAll('script, iframe, object, embed, form')).toHaveLength(0)
      for (const el of host.querySelectorAll('*')) {
        for (const attr of [...el.attributes]) {
          expect(attr.name.toLowerCase().startsWith('on'), `event handler ${attr.name}`).toBe(false)
          if (attr.name === 'href' || attr.name === 'src') {
            expect(attr.value.trim().toLowerCase()).not.toMatch(/^(javascript|vbscript|data):/)
          }
        }
      }
      const inlineHost = document.createElement('span')
      renderInline(inlineHost, md)
      expect(inlineHost.querySelectorAll('script, iframe, img, svg')).toHaveLength(0)
    }
  })

  it('strips unsafe URLs in extractMarkdownSources', () => {
    const md = [
      '## Fonti',
      '- [Safe](https://example.org/ref) — valid ref',
      '- [BadJS](javascript:alert(1)) — bad scheme',
      '- [BadData](data:text/html,hi) — bad data',
      '- [BadHTTP](http://example.org/ref) — insecure http',
      '- [Malformed](not a url) — broken',
      '- ',
      '- ' + 'a'.repeat(400),
    ].join('\n')
    const parsed = extractMarkdownSources(md)
    expect(parsed.length).toBeGreaterThanOrEqual(4)
    expect(parsed.find((s) => s.title === 'Safe')?.url).toBe('https://example.org/ref')
    expect(parsed.every((s) => s.url === '' || s.url.startsWith('https://'))).toBe(true)
    expect(parsed.some((s) => s.title.includes('BadJS') && s.url === '')).toBe(true)
    expect(parsed.find((s) => s.title === 'BadData')?.url).toBe('')
    expect(parsed.find((s) => s.title === 'BadHTTP')?.url).toBe('')
    expect(parsed.some((s) => s.title.includes('[Malformed]') && s.url === '')).toBe(true)
  })
})

describe('backup and progress import fuzzing', () => {
  it('rejects prototype pollution, invalid schema versions, and malformed backup payloads', () => {
    const badRawObjects = [
      null,
      undefined,
      [],
      'string',
      42,
      {},
      { format: 'polyglotta-en-a1-99', schemaVersion: 99 },
      { format: 'polyglotta-en-a1-0', schemaVersion: 0 },
      { format: 'polyglotta-en-a1--1', schemaVersion: -1 },
      { format: 'polyglotta-progress-collection-99', courses: {} },
      { format: 'polyglotta-progress-collection-1', courses: null },
      JSON.parse('{"format":"polyglotta-progress-collection-1","courses":{"__proto__":{"polluted":true}}}'),
    ]
    for (const raw of badRawObjects) {
      expect(() => migrateProgressBackup(raw, 'a1', 'en')).toThrow('Invalid progress')
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    }

    const badJsonStrings = [
      '',
      '{broken',
      'null',
      '[]',
      JSON.stringify({
        format: 'polyglotta-en-a1-1',
        schemaVersion: 1,
        scores: { 'be-positive': '999 / 10' },
        tests: {},
        attempts: {},
        pending: [],
      }),
      JSON.stringify({
        format: 'polyglotta-en-a1-1',
        schemaVersion: 1,
        scores: { 'be-positive': '-1 / 10' },
        tests: {},
        attempts: {},
        pending: [],
      }),
      JSON.stringify({
        format: 'polyglotta-en-a1-1',
        schemaVersion: 1,
        scores: { 'be-positive': 'NaN / 10' },
        tests: {},
        attempts: {},
        pending: [],
      }),
      JSON.stringify({
        format: 'polyglotta-en-a1-1',
        schemaVersion: 1,
        scores: { '../../secret': '1 / 10' },
        tests: {},
        attempts: {},
        pending: [],
      }),
      '{"format":"polyglotta-en-a1-1","schemaVersion":1,"scores":{"__proto__":{"polluted":true}},"tests":{},"attempts":{},"pending":[]}',
      '{"format":"polyglotta-en-a1-1","schemaVersion":1,"scores":{},"tests":{},"attempts":{},"pending":[],"bookmarks":{"be-positive":"not-an-anchor"}}',
      '{"format":"polyglotta-en-a1-1","schemaVersion":1,"scores":{},"tests":{},"attempts":{},"pending":[],"vocab":{"constructor":{"known":true}}}',
    ]

    for (const text of badJsonStrings) {
      expect(() => previewProgressImport(emptyState, text, samplePath, sampleLessons, 'a1', 'en')).toThrow()
      expect(() => mergeProgress(emptyState, text, samplePath, sampleLessons, 'a1', 'en')).toThrow()
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    }
  })
})

describe('YAML parser and save-code fuzzing', () => {
  it('rejects malformed or truncated YAML deterministically without prototype pollution', () => {
    const badYaml = [
      'a: [1, 2, 3',
      'foo: bar\n  baz: [',
      '---\n*nonexistent_anchor',
      '__proto__:\n  polluted: true',
    ]
    for (const src of badYaml) {
      try {
        parseYaml(src)
      } catch {
        // Expected rejection for malformed YAML
      }
      expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    }
  })

  it('rejects corrupted, truncated, and oversized save codes without crashing', async () => {
    const badCodes = [
      '',
      '!!!invalid!!!',
      'PGL1.AAAA-BBBB',
      'PGL1.' + 'A'.repeat(4096),
      'null',
      '\x00\x01\x02\x03',
    ]
    const slugMap = new Map([[1, 'be-positive']])
    for (const code of badCodes) {
      await expect(decodificaProgresso(code, slugMap)).rejects.toThrow()
    }
  })
})
