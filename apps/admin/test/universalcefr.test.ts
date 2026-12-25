import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { MAX_CREDIBILITY, MAX_ELO } from '@poliglotta/core'
import { createTestDb, createWorkerCaller } from './helpers.ts'
import {
  UNIVERSALCEFR_REVIEWER,
  buildReferenceVerdictRecord,
  ensureUniversalCefrReviewer,
} from '../src/lib/reference-reviewer.ts'

test('universalcefr rights matrix covers all 25 pinned catalog entries and denies NC/conflicts for CC BY exports', () => {
  const catalog = JSON.parse(readFileSync(resolve('docs/universalcefr-catalog.json'), 'utf8')) as {
    count: number
    datasets: Array<{ id: string; revision: string }>
  }
  const rights = JSON.parse(readFileSync(resolve('docs/universalcefr-rights.json'), 'utf8')) as {
    default_policy: string
    summary: {
      total: number
      research_only_nc: number
      research_only_sa_review: number
      deny_pending_clarification: number
      open_export_cc_by_allowed: number
      learner_display_allowed: number
    }
    datasets: Array<{
      id: string
      revision: string
      license_conflict: boolean
      non_commercial: boolean
      decision: string
      allowed_uses: { internal_analysis: boolean; learner_display: boolean; open_export_cc_by: boolean }
    }>
  }

  expect(rights.default_policy).toBe('deny')
  expect(rights.datasets.length).toBe(catalog.count)
  expect(rights.summary.total).toBe(25)
  expect(rights.summary.research_only_nc).toBe(20)
  expect(rights.summary.research_only_sa_review).toBe(3)
  expect(rights.summary.deny_pending_clarification).toBe(2)
  expect(rights.summary.open_export_cc_by_allowed).toBe(0)
  expect(rights.summary.learner_display_allowed).toBe(0)

  const byId = new Map(rights.datasets.map((d) => [d.id, d]))
  for (const ds of catalog.datasets) {
    const entry = byId.get(ds.id)
    expect(entry, ds.id).toBeDefined()
    expect(entry!.revision).toBe(ds.revision)
    expect(entry!.allowed_uses.open_export_cc_by).toBe(false)
    if (entry!.license_conflict) {
      expect(entry!.decision).toBe('deny_pending_clarification')
      expect(entry!.allowed_uses.internal_analysis).toBe(false)
    }
  }
})

test('universalcefr institutional teacher reviewer is non-loginable, max credibility, and hidden from leaderboard', async () => {
  const { sql, DB } = createTestDb()
  const call = createWorkerCaller(DB)
  const provisioned = await ensureUniversalCefrReviewer(DB, '2026-12-25T00:00:00.000Z')
  // Idempotent on second call
  await ensureUniversalCefrReviewer(DB, '2026-12-25T00:00:00.000Z')

  expect(provisioned.id).toBe(UNIVERSALCEFR_REVIEWER.id)
  expect(provisioned.ruolo).toBe('teacher')
  expect(provisioned.ruoli).toEqual(['teacher'])

  const rep = sql
    .prepare('SELECT credibility, xp, level FROM user_reputation WHERE user_id = ?')
    .get(UNIVERSALCEFR_REVIEWER.id) as { credibility: number; xp: number; level: number }
  expect(rep).toEqual({ credibility: MAX_CREDIBILITY, xp: 0, level: 5 })

  const elo = sql
    .prepare('SELECT rating FROM user_elo WHERE user_id = ?')
    .get(UNIVERSALCEFR_REVIEWER.id) as { rating: number }
  expect(elo.rating).toBe(MAX_ELO)

  // Cannot log in with either username or email
  const loginRes = await call('/api/auth/login', {
    body: { username: 'universalcefr', password: 'locked:no-login' },
  })
  expect(loginRes.status).toBe(401)

  // Always excluded from public leaderboard
  const lb = (await (await call('/api/leaderboard')).json()) as { leaderboard: Array<{ username: string }> }
  expect(lb.leaderboard.some((u) => u.username === 'universalcefr')).toBe(false)

  // Reference verdict carries pinned provenance and rejects learner corpora
  const record = buildReferenceVerdictRecord({
    recordId: 'subject-pronouns-0001',
    datasetId: 'UniversalCEFR/cefr_sp_en',
    revision: 'b78901348bda9f5a823cd3da1f3fcb2dcc6c5725',
    cefrLabel: 'A1',
    rightsDecision: 'research_only_nc',
    corpusRole: 'reference',
    licenseTag: 'cc-by-nc-sa-4.0',
  })
  expect(record.teacher_id).toBe('ref-universalcefr')
  expect(record.note).toContain('difficulty reference only')

  expect(() =>
    buildReferenceVerdictRecord({
      recordId: 'sample-1',
      datasetId: 'UniversalCEFR/cefr_asag_en',
      revision: '5a64cc2fd5e3dce90a794a94ab9a5d9bd18ab684',
      cefrLabel: 'A1',
      rightsDecision: 'research_only_nc',
      corpusRole: 'learner',
      licenseTag: 'cc-by-nc-sa-4.0',
    }),
  ).toThrow(/Learner corpora/)

  sql.close()
})
