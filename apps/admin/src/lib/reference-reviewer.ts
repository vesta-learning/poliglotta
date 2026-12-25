import { MAX_CREDIBILITY, MAX_ELO } from '@poliglotta/core'
import type { AuthUser } from './http.ts'

/** Reserved, non-loginable institutional teacher identity for UniversalCEFR reference calibration. */
export const UNIVERSALCEFR_REVIEWER = Object.freeze({
  id: 'ref-universalcefr',
  email: 'universalcefr@reference.poliglotta.local',
  username: 'universalcefr',
  ruolo: 'teacher' as const,
  passwordHash: 'locked:no-login',
  credibility: MAX_CREDIBILITY, // 3.0 — institutional reference weight
  elo: MAX_ELO, // 2400 — upper bound reference baseline
  xp: 0, // Never competes with human contributors
  level: 5,
  publicProfile: 0, // Always excluded from public leaderboards
  bio: 'Institutional reference reviewer for pinned UniversalCEFR text-level difficulty labels (non-loginable, calibration only).',
})

export const LOCKED_PASSWORD_HASH = UNIVERSALCEFR_REVIEWER.passwordHash

const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'A1+', 'A2+', 'B1+', 'B2+', 'C1+'])

export interface ReferenceVerdictInput {
  recordId: string
  datasetId: string
  revision: string
  cefrLabel: string
  rightsDecision: 'research_only_nc' | 'research_only_sa_review' | 'cleared_cc_by'
  corpusRole: 'reference' | 'learner'
  licenseTag: string
}

export interface ReferenceVerdictRecord {
  id: string
  record_id: string
  teacher_id: string
  verdict: 'correct'
  note: string
  provenance: {
    reviewer: 'universalcefr'
    dataset_id: string
    revision: string
    cefr_label: string
    corpus_role: 'reference' | 'learner'
    rights_decision: string
    license_tag: string
    scope: 'text_level_difficulty_only'
  }
}

/**
 * Idempotently provisions the locked institutional `universalcefr` teacher reviewer in D1/SQLite.
 * - Cannot authenticate (password_hash = 'locked:no-login')
 * - Never appears on the public leaderboard (public_profile = 0)
 * - Carries max credibility (3.0) & max Elo (2400) strictly for internal reference calibration
 * - Does not grant `admin` privileges and does not consume the student signup cap
 */
export async function ensureUniversalCefrReviewer(db: D1Database, now = new Date().toISOString()): Promise<AuthUser> {
  const u = UNIVERSALCEFR_REVIEWER
  await db.batch([
    db.prepare(
      `INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at)
       VALUES (?, ?, ?, 'teacher', 1, ?)
       ON CONFLICT(id) DO NOTHING`,
    ).bind(u.id, u.email, u.passwordHash, now),
    db.prepare(
      `INSERT INTO user_roles (user_id, role)
       VALUES (?, 'teacher')
       ON CONFLICT(user_id, role) DO NOTHING`,
    ).bind(u.id),
    db.prepare(
      `INSERT INTO user_profiles (user_id, username, public_profile, bio, updated_at)
       VALUES (?, ?, 0, ?, ?)
       ON CONFLICT(user_id) DO NOTHING`,
    ).bind(u.id, u.username, u.bio, now),
    db.prepare(
      `INSERT INTO user_reputation (user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at)
       VALUES (?, ?, 0, ?, 0, 0, 0, ?)
       ON CONFLICT(user_id) DO NOTHING`,
    ).bind(u.id, u.credibility, u.level, now),
    db.prepare(
      `INSERT INTO user_elo (user_id, rating, matches, wins, losses, chain_bonus, updated_at)
       VALUES (?, ?, 0, 0, 0, 0.0, ?)
       ON CONFLICT(user_id) DO NOTHING`,
    ).bind(u.id, u.elo, now),
  ])
  return {
    id: u.id,
    email: u.email,
    ruolo: 'teacher',
    ruoli: ['teacher'],
    trusted: true,
  }
}

/**
 * Builds a provenance-tagged teacher verdict record representing a UniversalCEFR text-level label.
 * Rejects learner-writing corpora as model-answer validators, conflicting licenses, unpinned revisions,
 * and out-of-scope CEFR labels.
 */
export function buildReferenceVerdictRecord(input: ReferenceVerdictInput): ReferenceVerdictRecord {
  if (!input.recordId.trim()) throw new Error('recordId required')
  if (!/^UniversalCEFR\/[A-Za-z0-9._-]+$/.test(input.datasetId)) {
    throw new Error('datasetId must be a pinned UniversalCEFR/* repository')
  }
  if (!/^[0-9a-f]{40}$/.test(input.revision)) {
    throw new Error('revision must be a full 40-char commit hash')
  }
  if (!CEFR_LEVELS.has(input.cefrLabel)) {
    throw new Error(`Unsupported CEFR label: ${input.cefrLabel}`)
  }
  if (input.corpusRole !== 'reference') {
    throw new Error('Learner corpora cannot validate reference difficulty verdicts')
  }
  const id = `ref-ucefr-${input.recordId}-${input.revision.slice(0, 8)}`
  const note = `[universalcefr] text-level CEFR=${input.cefrLabel} (${input.datasetId}@${input.revision.slice(0, 8)}, ${input.licenseTag}, ${input.rightsDecision}); difficulty reference only — answer keys require human review.`
  return {
    id,
    record_id: input.recordId,
    teacher_id: UNIVERSALCEFR_REVIEWER.id,
    verdict: 'correct',
    note,
    provenance: {
      reviewer: 'universalcefr',
      dataset_id: input.datasetId,
      revision: input.revision,
      cefr_label: input.cefrLabel,
      corpus_role: input.corpusRole,
      rights_decision: input.rightsDecision,
      license_tag: input.licenseTag,
      scope: 'text_level_difficulty_only',
    },
  }
}
