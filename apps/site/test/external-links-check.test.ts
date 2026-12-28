import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { parse as parseYaml } from 'yaml'
import {
  auditLinkHygiene,
  checkLinksLive,
  checkSingleUrl,
  collectExternalLinks,
  formatMarkdownReport,
} from '../../../scripts/dev/check-external-links.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')

describe('external link-rot monitor', () => {
  it('collects deduplicated URLs across level-modules and attribution docs, excluding RFC 2606 hosts', () => {
    const entries = collectExternalLinks(ROOT)
    expect(entries.length).toBeGreaterThan(10)

    const urls = entries.map((e) => e.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.some((u) => u.includes('example.org') || u.includes('example.com'))).toBe(false)
    expect(entries.some((e) => e.sources.some((s) => s.file === 'sources/de/level-modules.json'))).toBe(true)
    expect(entries.some((e) => e.sources.some((s) => s.file === 'sources/common/ATTRIBUTIONS.md'))).toBe(true)
  })

  it('flags insecure HTTP, tracking query parameters, and malformed URLs while passing clean HTTPS', () => {
    const issues = auditLinkHygiene([
      { url: 'https://poliglotta.org/roadmap/', sources: [] },
      { url: 'http://insecure.invalid/audio', sources: [] },
      { url: 'https://podcast.invalid/ep1?utm_source=x&fbclid=123', sources: [] },
      { url: 'not-a-url', sources: [] },
    ])

    expect(issues.map((i) => i.type).sort()).toEqual(['insecure-http', 'malformed', 'tracking-param'])
  })

  it('handles HEAD 200, 405 HEAD->GET fallback, 404 broken, 429 warn, and network errors', async () => {
    const okFetch = vi.fn().mockResolvedValue({ status: 200, url: 'https://ok.invalid/' })
    expect(await checkSingleUrl('https://ok.invalid/', { fetchImpl: okFetch })).toMatchObject({
      outcome: 'ok',
      method: 'HEAD',
      status: 200,
    })

    const fallbackFetch = vi
      .fn()
      .mockResolvedValueOnce({ status: 405, url: 'https://fb.invalid/' })
      .mockResolvedValueOnce({ status: 200, url: 'https://fb.invalid/', body: { cancel: vi.fn().mockResolvedValue(undefined) } })
    expect(await checkSingleUrl('https://fb.invalid/', { fetchImpl: fallbackFetch })).toMatchObject({
      outcome: 'ok',
      method: 'GET',
      status: 200,
    })

    const missingFetch = vi.fn().mockResolvedValue({ status: 404, url: 'https://missing.invalid/' })
    expect(await checkSingleUrl('https://missing.invalid/', { fetchImpl: missingFetch })).toMatchObject({
      outcome: 'broken',
      status: 404,
    })

    const rateLimitFetch = vi.fn().mockResolvedValue({ status: 429, url: 'https://rl.invalid/' })
    expect(await checkSingleUrl('https://rl.invalid/', { fetchImpl: rateLimitFetch })).toMatchObject({
      outcome: 'warn',
      status: 429,
    })

    const errFetch = vi.fn().mockRejectedValue(new Error('DNS failure'))
    expect(await checkSingleUrl('https://down.invalid/', { fetchImpl: errFetch })).toMatchObject({
      outcome: 'broken',
      detail: 'DNS failure',
    })
  })

  it('runs bounded-concurrency live checks and renders a Markdown summary', async () => {
    const mockFetch = vi.fn(async (url: string) => ({
      status: url.includes('bad') ? 404 : 200,
      url,
    }))
    const entries = [
      { url: 'https://good.invalid/', sources: [] },
      { url: 'https://bad.invalid/', sources: [] },
    ]
    const liveSummary = await checkLinksLive(entries, { fetchImpl: mockFetch as unknown as typeof fetch, concurrency: 2 })
    expect(liveSummary).toMatchObject({ total: 2, ok: 1, warn: 0, broken: 1 })

    const md = formatMarkdownReport({ entries, hygieneIssues: [], liveSummary, mode: 'live' })
    expect(md).toContain('## External Link Monitor Report')
    expect(md).toContain('1 ok · 0 warn · 1 broken')
    expect(md).toContain('https://bad.invalid/')
  })

  it('ships a valid weekly non-blocking GitHub Actions workflow', () => {
    const raw = readFileSync(resolve(ROOT, '.github/workflows/link-monitor.yml'), 'utf8')
    const wf = parseYaml(raw)
    expect(wf.on.schedule[0].cron).toBe('0 6 * * 1')
    expect(wf.on.workflow_dispatch).toBeDefined()
    expect(wf.permissions.contents).toBe('read')
    const step = wf.jobs['check-links'].steps.find((s: any) => String(s.run || '').includes('check-external-links.mjs'))
    expect(step).toBeDefined()
    expect(step['continue-on-error']).toBe(true)
  })
})
