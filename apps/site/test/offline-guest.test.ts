import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { correggi } from '../../../packages/core/src/index.ts'
import { backup, mergeProgress } from '../../../scripts/studio/session.js'

describe('offline guest study resilience', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('grades questions and round-trips progress backups with fetch completely offline', () => {
    const failingFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', failingFetch)

    const graded = correggi(
      {
        id: 'offline-0001',
        type: 'gap',
        difficulty: 1,
        tests: 'be-positive',
        prompt: 'She ___ home.',
        status: 'draft',
        reviewed_by: [],
      },
      {
        type: 'gap',
        accept: ['is'],
        explanation: 'Use is with she.',
      },
      'is',
      [],
    )
    expect(graded.corretto).toBe(true)

    const path = [{ slug: 'be-positive', chapter: 'Intro' }]
    const lessons = { 'be-positive': { questions: [{ id: 'offline-q1' }] } }
    const exported = backup(
      {
        scores: { 'be-positive': '1 / 10' },
        tests: { Intro: '4 / 4' },
        attempts: { 'offline-q1': 1 },
        pending: [],
        testHistory: { Intro: [{ score: '4 / 4', ok: 4, total: 4, at: 1700000000000 }] },
        bookmarks: { 'be-positive': 'b-2' },
      },
      'a1',
      'en',
      { 'en-a1-hello': { known: true, dueAt: 1700086400000, intervalDays: 3 } },
    )
    const restored = mergeProgress(
      { scores: {}, tests: {}, attempts: {}, pending: [] },
      exported,
      path,
      lessons,
      'a1',
      'en',
    )
    expect(restored.scores['be-positive']).toBe('1 / 10')
    expect(restored.tests.Intro).toBe('4 / 4')
    expect(restored.bookmarks).toEqual({ 'be-positive': 'b-2' })
    expect(restored.vocab).toEqual({ 'en-a1-hello': { known: true, dueAt: 1700086400000, intervalDays: 3 } })
    expect(failingFetch).not.toHaveBeenCalled()
  })

  it('builds self-contained dist pages with zero external script or stylesheet dependencies', () => {
    const pages = [
      'dist/index.html',
      'dist/en/index.html',
      'dist/en/a1/index.html',
      'dist/de/a1/index.html',
    ].filter((p) => existsSync(p))

    expect(pages.length).toBeGreaterThanOrEqual(4)
    for (const file of pages) {
      const html = readFileSync(file, 'utf8')
      expect(html, `${file} external script`).not.toMatch(/<script[^>]+src=["']https?:/i)
      expect(html, `${file} external stylesheet`).not.toMatch(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:/i)
      expect(html, `${file} css @import`).not.toMatch(/@import\s+(?:url\()?["']?https?:/i)
    }

    if (existsSync('dist/en/a1/index.html')) {
      const a1 = readFileSync('dist/en/a1/index.html', 'utf8')
      const clipUrls = [...a1.matchAll(/"\.\.\/\.\.\/audio\/[^"]+"/g)]
      if (clipUrls.length > 0) {
        expect(existsSync('dist/audio')).toBe(true)
      }
    }
  })
})
