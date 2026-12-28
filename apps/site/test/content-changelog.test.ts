import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  collectContentSnapshot,
  diffContentSnapshots,
  renderChangelogMarkdown,
} from '../../../scripts/dev/content-changelog.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../../..')

describe('content-changelog generator', () => {
  it('collects a deterministic snapshot from the live repository without local paths', () => {
    const snap = collectContentSnapshot(ROOT)
    expect(snap.schemaVersion).toBe(1)
    expect(snap.lessonsCount).toBeGreaterThan(0)
    expect(snap.idsLogCount).toBeGreaterThan(0)
    expect(snap.assessmentStats.total).toBeGreaterThan(0)
    expect(snap.assessmentStats.mcq4Plus).toBeGreaterThan(0)
    expect(snap.lessonIds).toEqual([...snap.lessonIds].sort())
    const serialized = JSON.stringify(snap)
    expect(serialized).not.toMatch(/\/home\/|\/Users\//)
  })

  it('detects added lessons, verified deltas, 4-option MCQ upgrades, and retired IDs', () => {
    const prev = {
      schemaVersion: 1,
      lessonsByCourseLevel: { 'en:A1': 34 },
      lessonIds: ['en:A1:be-positive', 'en:A1:be-negative'],
      lessonsCount: 2,
      idsLogIds: [1, 2, 3],
      idsLogCount: 3,
      verifiedCounts: {
        a1TaxonomyReviewed: 4,
        a1TaxonomyTotal: 38,
        a1QuestionsReviewed: 14,
        a1QuestionsTotal: 902,
        translationsComplete: 100,
        translationsStale: 2,
        translationsReviewed: 0,
      },
      questionStats: { total: 100, mcq3Plus: 10, mcq2: 40 },
      assessmentStats: {
        total: 10,
        mcq4Plus: 4,
        mcq2Opt: 2,
        byCourseLevel: {
          'en:A1': { total: 10, mcq4Plus: 4, mcq2Opt: 2 },
        },
      },
    }

    const next = {
      schemaVersion: 1,
      lessonsByCourseLevel: { 'en:A1': 35 },
      lessonIds: ['en:A1:be-positive', 'en:A1:be-negative', 'en:A1:be-questions'],
      lessonsCount: 3,
      idsLogIds: [1, 2, 4], // 3 retired -> should flag appendOnlyViolation!
      idsLogCount: 3,
      verifiedCounts: {
        a1TaxonomyReviewed: 6,
        a1TaxonomyTotal: 38,
        a1QuestionsReviewed: 20,
        a1QuestionsTotal: 902,
        translationsComplete: 106,
        translationsStale: 0,
        translationsReviewed: 1,
      },
      questionStats: { total: 105, mcq3Plus: 15, mcq2: 35 },
      assessmentStats: {
        total: 14,
        mcq4Plus: 8,
        mcq2Opt: 0,
        byCourseLevel: {
          'en:A1': { total: 14, mcq4Plus: 8, mcq2Opt: 0 },
        },
      },
    }

    const diff = diffContentSnapshots(prev, next)
    expect(diff.addedLessons).toEqual(['en:A1:be-questions'])
    expect(diff.removedLessons).toEqual([])
    expect(diff.addedIds).toEqual([4])
    expect(diff.retiredIds).toEqual([3])
    expect(diff.appendOnlyViolation).toBe(true)
    expect(diff.verifiedDelta.a1TaxonomyReviewed).toBe(2)
    expect(diff.verifiedDelta.a1QuestionsReviewed).toBe(6)
    expect(diff.verifiedDelta.translationsStale).toBe(-2)
    expect(diff.mcq4PlusDelta).toBe(4)
    expect(diff.mcq2OptDelta).toBe(-2)
    expect((diff.assessmentDeltaByCourse as Record<string, { total: number; mcq4Plus: number; mcq2Opt: number }>)['en:A1']).toEqual({ total: 4, mcq4Plus: 4, mcq2Opt: -2 })

    const md = renderChangelogMarkdown(diff, { from: 'v1.0.0', to: 'v1.1.0' })
    expect(md).toContain('# Curriculum & Dataset Changelog (v1.0.0 → v1.1.0)')
    expect(md).toContain('## Summary')
    expect(md).toContain('## Verification Coverage Delta')
    expect(md).toContain('## 4–5 Option MCQ Upgrade Progress')
    expect(md).toContain('## Added & Updated Lessons')
    expect(md).toContain('en:A1:be-questions')
    expect(md).toContain('Retired ID: `3`')
    expect(md).not.toMatch(/\/home\/|\/Users\//)
  })

  it('reports OK append-only integrity when zero IDs or lessons are removed', () => {
    const snap = collectContentSnapshot(ROOT)
    const diff = diffContentSnapshots(snap, snap)
    expect(diff.appendOnlyViolation).toBe(false)
    expect(diff.addedLessons).toEqual([])
    expect(diff.removedLessons).toEqual([])
    const md = renderChangelogMarkdown(diff, { from: 'current', to: 'current' })
    expect(md).toContain('OK: 0 removed lessons and 0 retired')
  })
})
