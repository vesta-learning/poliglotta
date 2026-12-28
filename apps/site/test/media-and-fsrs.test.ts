import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  auditMediaCatalogue,
  formatHumanSummary,
  validateMediaUrl,
} from '../../../scripts/dev/check-media-catalogue.mjs'
import {
  DEFAULT_WEIGHTS,
  RATINGS,
  benchmarkScheduler,
  buildDailyReviewQueue,
  computeRetrievability,
  createNewCard,
  scheduleCard,
} from '../../../scripts/studio/fsrs-tune.js'

const ROOT = resolve(import.meta.dirname, '../../..')
const DAY_MS = 24 * 60 * 60 * 1000

const tempDirs: string[] = []
function makeTempRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'poliglotta-media-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('media-link-health offline catalogue validator', () => {
  it('validates the live repository sources/*/level-modules.json with zero errors', () => {
    const report = auditMediaCatalogue({ rootDir: ROOT })
    expect(report.checkedFiles).toBeGreaterThanOrEqual(2)
    expect(report.totalResources).toBeGreaterThan(20)
    expect(report.errorCount).toBe(0)
    expect(report.ok).toBe(true)
    const byCourse = report.byCourse as Record<string, { total: number }>
    expect(byCourse.en.total).toBeGreaterThan(0)
    expect(byCourse.de.total).toBeGreaterThan(0)

    const summary = formatHumanSummary(report)
    expect(summary).toContain('Media Catalogue Audit (PASS)')
    expect(summary).toContain(`Total listening resources: ${report.totalResources}`)
  })

  it('rejects unsafe schemes, HTTP URLs, malformed URLs, and missing URLs', () => {
    expect(validateMediaUrl('https://learngerman.dw.com/en/nicos-weg/c-36519789').ok).toBe(true)
    expect(validateMediaUrl('http://insecure.example.org/audio').issue?.code).toBe('insecure-scheme')
    expect(validateMediaUrl('javascript:alert(1)').issue?.code).toBe('unsafe-scheme')
    expect(validateMediaUrl('data:text/html,hi').issue?.code).toBe('unsafe-scheme')
    expect(validateMediaUrl('ftp://files.example.org/a.mp3').issue?.code).toBe('unsafe-scheme')
    expect(validateMediaUrl('not-a-valid-url').issue?.code).toBe('invalid-url')
    expect(validateMediaUrl('   ').issue?.code).toBe('missing-url')
  })

  it('detects missing title, missing attribution, missing license, bad CEFR level, and per-level duplicate URLs', () => {
    const repo = makeTempRepo()
    const courseDir = join(repo, 'sources', 'xx')
    mkdirSync(courseDir, { recursive: true })
    writeFileSync(
      join(courseDir, 'level-modules.json'),
      JSON.stringify({
        schema_version: 1,
        listening: {
          A1: [
            {
              id: 'ok-1',
              title: 'Sample Audio',
              provider: 'Sample Broadcaster',
              url: 'https://audio.example.org/lesson-1',
              license: 'Free external link',
            },
            {
              id: 'dup-1',
              title: 'Duplicate Audio',
              provider: 'Sample Broadcaster',
              url: 'https://audio.example.org/lesson-1/',
              license: 'Free external link',
            },
            {
              id: 'bad-fields',
              title: ' ',
              url: 'javascript:void(0)',
            },
          ],
          A2: [
            {
              id: 'same-url-different-level',
              title: 'Cross-level link allowed',
              source: 'Sample Broadcaster',
              url: 'https://audio.example.org/lesson-1',
              license: 'Free external link',
            },
          ],
          Z9: [],
        },
      })
    )

    const report = auditMediaCatalogue({ rootDir: repo })
    expect(report.ok).toBe(false)
    const codes = report.issues.map((i) => i.code)
    expect(codes).toContain('duplicate-url-in-level')
    expect(codes).toContain('missing-title')
    expect(codes).toContain('missing-attribution')
    expect(codes).toContain('missing-license')
    expect(codes).toContain('unsafe-scheme')
    expect(codes).toContain('invalid-cefr-level')
    expect(report.issues.filter((i) => i.code === 'duplicate-url-in-level')).toHaveLength(1)
  })
})

describe('study-spaced-repetition-fsrs-tuning', () => {
  it('exposes valid default weights and schedules new cards purely without mutating input', () => {
    expect(DEFAULT_WEIGHTS.requestRetention).toBeGreaterThan(0.5)
    expect(DEFAULT_WEIGHTS.requestRetention).toBeLessThan(1)

    const t0 = Date.UTC(2026, 0, 1)
    const fresh = createNewCard('card-1', t0)
    const snapshot = { ...fresh }

    const again = scheduleCard(fresh, RATINGS.AGAIN, t0)
    const hard = scheduleCard(fresh, 'hard', t0)
    const good = scheduleCard(fresh, RATINGS.GOOD, t0)
    const easy = scheduleCard(fresh, RATINGS.EASY, t0)

    expect(fresh).toEqual(snapshot)
    expect(again.lapses).toBe(1)
    expect(again.intervalDays).toBe(0)
    expect(again.state).toBe('learning')
    expect(again.dueAt).toBeGreaterThan(t0)
    expect(hard.intervalDays).toBeLessThanOrEqual(good.intervalDays)
    expect(good.intervalDays).toBeLessThan(easy.intervalDays)
    expect(easy.difficulty).toBeLessThan(again.difficulty)
  })

  it('increases stability on Good/Easy reviews, handles lapses, clamps difficulty, and throws on invalid ratings', () => {
    const t0 = Date.UTC(2026, 0, 1)
    let card: any = createNewCard('vocab-de-1', t0)
    card = scheduleCard(card, RATINGS.GOOD, t0)
    const firstInterval = card.intervalDays
    const firstStability = card.stability

    const t1 = t0 + firstInterval * DAY_MS
    card = scheduleCard(card, RATINGS.EASY, t1)
    expect(card.stability).toBeGreaterThan(firstStability)
    expect(card.intervalDays).toBeGreaterThan(firstInterval)
    expect(card.reps).toBe(2)

    const t2 = t1 + card.intervalDays * DAY_MS
    const lapsed = scheduleCard(card, RATINGS.AGAIN, t2)
    expect(lapsed.lapses).toBe(1)
    expect(lapsed.state).toBe('relearning')
    expect(lapsed.intervalDays).toBe(0)
    expect(lapsed.stability).toBeLessThan(card.stability)
    expect(lapsed.difficulty).toBeGreaterThanOrEqual(1)
    expect(lapsed.difficulty).toBeLessThanOrEqual(10)

    expect(computeRetrievability(0, 10)).toBeCloseTo(1, 5)
    expect(computeRetrievability(10, 10)).toBeLessThan(1)
    expect(() => scheduleCard(card, 99 as 1, t2)).toThrow(RangeError)
  })

  it('orders daily review queue by overdue urgency and enforces new, review, and total caps', () => {
    const now = Date.UTC(2026, 0, 20)
    const cards = [
      { id: 'future-1', reps: 2, intervalDays: 5, lastReviewAt: now - 2 * DAY_MS, dueAt: now + 3 * DAY_MS, state: 'review' },
      { id: 'due-mild', reps: 2, intervalDays: 10, lastReviewAt: now - 11 * DAY_MS, dueAt: now - 1 * DAY_MS, state: 'review' },
      { id: 'due-urgent', reps: 2, intervalDays: 2, lastReviewAt: now - 6 * DAY_MS, dueAt: now - 4 * DAY_MS, state: 'review' },
      { id: 'due-mid', reps: 2, intervalDays: 4, lastReviewAt: now - 6 * DAY_MS, dueAt: now - 2 * DAY_MS, state: 'review' },
      createNewCard('new-b', now),
      createNewCard('new-a', now),
      createNewCard('new-c', now),
    ]

    const result = buildDailyReviewQueue(cards, now, { maxReview: 2, maxNew: 2, maxTotal: 3 })
    expect(result.dueCount).toBe(3)
    expect(result.newCount).toBe(3)
    expect(result.queue.map((c) => c.id)).toEqual(['due-urgent', 'due-mid', 'new-a'])
    expect(result.selectedReviewCount).toBe(2)
    expect(result.selectedNewCount).toBe(1)
    expect(result.deferredReviewCount).toBe(1)
    expect(result.deferredNewCount).toBe(2)
    expect(result.totalAvailable).toBe(6)
  })

  it('computes clean benchmark metrics for empty and populated review histories', () => {
    const empty = benchmarkScheduler([])
    expect(empty.totalReviews).toBe(0)
    expect(empty.retentionRate).toBe(0)
    expect(empty.meanIntervalDays).toBe(0)
    expect(empty.avgDailyLoad).toBe(0)

    const t0 = Date.UTC(2026, 0, 1)
    const history = [
      { cardId: 'a', rating: RATINGS.GOOD, reviewedAt: t0 },
      { cardId: 'b', rating: RATINGS.EASY, reviewedAt: t0 },
      { cardId: 'a', rating: RATINGS.GOOD, reviewedAt: t0 + 3 * DAY_MS },
      { cardId: 'b', rating: RATINGS.AGAIN, reviewedAt: t0 + 5 * DAY_MS },
      { cardId: 'b', rating: RATINGS.GOOD, reviewedAt: t0 + 5 * DAY_MS + 600_000 },
      { cardId: 'a', rating: RATINGS.EASY, reviewedAt: t0 + 10 * DAY_MS },
    ]

    const metrics = benchmarkScheduler(history)
    expect(metrics.totalReviews).toBe(6)
    expect(metrics.retentionRate).toBeCloseTo(5 / 6, 3)
    expect(metrics.lapseRate).toBeCloseTo(1 / 6, 3)
    expect(metrics.predictedRetention).toBeGreaterThanOrEqual(0)
    expect(metrics.predictedRetention).toBeLessThanOrEqual(1)
    expect(metrics.brierScore).toBeGreaterThanOrEqual(0)
    expect(metrics.brierScore).toBeLessThanOrEqual(1)
    expect(metrics.meanIntervalDays).toBeGreaterThan(0)
    expect(metrics.maxIntervalDays).toBeGreaterThanOrEqual(metrics.meanIntervalDays)
    expect(metrics.peakDailyLoad).toBe(2)
    expect(metrics.avgDailyLoad).toBeCloseTo(6 / 4, 3)
    expect(metrics.byRating).toEqual({ 1: 1, 2: 0, 3: 3, 4: 2 })
  })
})
