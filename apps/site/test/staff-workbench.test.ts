import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buildEditorialExportBundle,
  renderReviewChecklist,
} from '../../../scripts/dev/export-d1-editorial.mjs'

describe('online teacher review workbench and D1 -> Git handoff', () => {
  it('wires full inspector, verdicts, editorial proposals, payload previews, and report deep-links without innerHTML', () => {
    const client = readFileSync('scripts/ui/staff-page-client.js', 'utf8')
    expect(client).not.toMatch(/innerHTML/)
    expect(client).toContain('/api/review/verdict')
    expect(client).toContain('/api/editorial')
    expect(client).toContain('openRecordInReview')
    expect(client).toContain('formatPrettyJson')
    expect(client).toContain('GENERIC_SOURCE_URLS')
    expect(client).toContain('wb-checklist')
    expect(client).toContain('wb-inspector')
    expect(client).toContain('poliglotta-en-')
    expect(client).toContain('review-chapter')
    expect(client).toContain('review-quality')
    expect(client).toContain('generic_source')
    expect(client).toContain('missing_distractor')
    expect(client).toContain('fetchBatchConfidence')
    expect(client).toContain('wb-progress-fill')
    expect(client).toContain('prevItem')
    expect(client).toContain('nextItem')
    expect(client).toContain('distractorHelperTitle')
    expect(client).toContain('addSourceTitle')
    expect(client).toContain('polyglotta.teacherSession.v1')
    expect(client).toContain('poliglotta-teacher-session-')
  })

  it('builds deterministic D1 -> Git export bundle filtering only approved entries', () => {
    const bundle = buildEditorialExportBundle({
      generated_at: '2026-12-31T00:00:00.000Z',
      changes: [
        { id: 'c-1', status: 'approved', record_id: 'articles-basic' },
        { id: 'c-2', status: 'pending', record_id: 'be-positive' },
      ],
      drafts: [
        { id: 'd-1', status: 'approved', locale: 'fr' },
        { id: 'd-2', status: 'rejected', locale: 'es' },
      ],
      submissions: [
        {
          id: 's-1',
          status: 'approved',
          user_id: 'u-1',
          target_locale: 'de',
          kind: 'translation',
          payload_json: JSON.stringify({
            target: 'sources/en/translations/de/items/articles-basic.md',
            field: 'lesson.body',
            before: 'old line\n',
            after: 'new line\n',
          }),
        },
        { id: 's-2', status: 'pending', target_locale: 'es' },
      ],
      verdicts: [{ id: 'v-1', record_id: 'articles-basic', verdict: 'correct' }],
    })

    expect(bundle.requires_human_pr_review).toBe(true)
    expect(bundle.counts).toEqual({
      approved_editorial_changes: 1,
      approved_translation_drafts: 1,
      approved_contributions: 1,
      teacher_verdicts: 1,
      patch_entries: 1,
    })
    const checklist = renderReviewChecklist(bundle)
    expect(checklist).toContain('docs/editorial-decisions.json')
    expect(checklist).toContain('npm run tracker:sync')
    expect(checklist).toContain('Approved editorial changes: **1**')
  })
})
