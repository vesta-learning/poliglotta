import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PROGRESS_CATALOG_V1 } from '../../../packages/core/src/progress-catalog-v1.ts'
import { loadTasks } from '../../../scripts/dev/kanban.mjs'
import {
  BACKUP_SCHEMA_VERSION,
  backup,
  mergeProgress,
  migrateCurriculumState,
  migrateProgressBackup,
  previewProgressImport,
} from '../../../scripts/studio/session.js'

const path = [
  { slug: 'be-positive', chapter: 'Introduzione' },
  { slug: 'be-negative', chapter: 'Introduzione' },
]

const lessons = {
  'be-positive': { questions: [{ id: 'be-positive-0001' }, { id: 'be-positive-0002' }] },
  'be-negative': { questions: [{ id: 'be-negative-0001' }] },
}

const emptyState = () => ({
  scores: {} as Record<string, string>,
  tests: {} as Record<string, string>,
  attempts: {} as Record<string, number>,
  pending: [] as string[],
})

describe('backup durability, schema migration, and extraQuestionIds', () => {
  it('round-trips Readiness bank IDs via extraQuestionIds (both string[] and { id }[]) and still rejects unknown IDs', () => {
    const state = {
      scores: { 'be-positive': '8 / 10' },
      tests: {},
      attempts: {
        'be-positive-0001': 2,
        'pg-a1-mcq-01': 1,
        'pg-a1-err-01': 3,
      },
      pending: [],
      first: {
        'pg-a1-mcq-01': { at: 1700000000000, ok: true },
      },
    }
    const json = backup(state, 'a1', 'en')
    const parsed = JSON.parse(json)
    expect(parsed.format).toBe('polyglotta-en-a1-1')
    expect(parsed.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)

    // Without extraQuestionIds, bank IDs are rejected to protect integrity.
    expect(() => previewProgressImport(emptyState(), json, path, lessons, 'a1', 'en')).toThrow(/Invalid progress/)
    expect(() => mergeProgress(emptyState(), json, path, lessons, 'a1', 'en')).toThrow(/Invalid progress/)

    // With string[] extraQuestionIds
    const previewStr = previewProgressImport(
      emptyState(),
      json,
      path,
      lessons,
      'a1',
      'en',
      ['pg-a1-mcq-01', 'pg-a1-err-01'],
    )
    expect(previewStr).toEqual({
      format: 'polyglotta-en-a1-1',
      newScores: 1,
      keptScores: 0,
      newTests: 0,
      keptTests: 0,
      newAttempts: 3,
      newPending: 0,
      newVocab: 0,
      newListening: 0,
      keptVocab: 0,
      hasChanges: true,
    })

    // With { id }[] bank objects (matching data.assessmentBank)
    const bank = [{ id: 'pg-a1-mcq-01' }, { id: 'pg-a1-err-01' }]
    const merged = mergeProgress(emptyState(), json, path, lessons, 'a1', 'en', bank)
    expect(merged.attempts['pg-a1-mcq-01']).toBe(1)
    expect(merged.attempts['pg-a1-err-01']).toBe(3)
    expect(merged.first?.['pg-a1-mcq-01']).toEqual({ at: 1700000000000, ok: true })

    // Still rejects arbitrary IDs not in lessons or extraQuestionIds
    const tampered = JSON.stringify({
      ...parsed,
      attempts: { ...parsed.attempts, 'unknown-evil-id': 1 },
    })
    expect(() => mergeProgress(emptyState(), tampered, path, lessons, 'a1', 'en', bank)).toThrow(/Invalid progress/)
  })

  it('migrates legacy v1 backups without schemaVersion and unwraps collection exports', () => {
    const legacy = {
      format: 'polyglotta-en-a1-1',
      scores: { 'be-positive': '9 / 10' },
      tests: {},
      attempts: {},
      pending: [],
    }
    const migrated = migrateProgressBackup(legacy, 'a1', 'en')
    expect(migrated.format).toBe('polyglotta-en-a1-1')
    expect(migrated.schemaVersion).toBe(BACKUP_SCHEMA_VERSION)
    expect(migrated.scores).toEqual({ 'be-positive': '9 / 10' })

    const colEnPrimary = {
      format: 'polyglotta-progress-collection-1',
      courses: { a1: legacy },
    }
    expect(migrateProgressBackup(colEnPrimary, 'a1', 'en').scores).toEqual({ 'be-positive': '9 / 10' })

    const colEnAlt = {
      format: 'polyglotta-progress-collection-1',
      courses: { 'en-a1': legacy },
    }
    expect(migrateProgressBackup(colEnAlt, 'a1', 'en').scores).toEqual({ 'be-positive': '9 / 10' })

    const deEntry = { ...legacy, format: 'polyglotta-de-a1-1' }
    const colDe = {
      format: 'polyglotta-progress-collection-1',
      courses: { 'de-a1': deEntry },
    }
    expect(migrateProgressBackup(colDe, 'a1', 'de').format).toBe('polyglotta-de-a1-1')

    // Reject cross-course, cross-level, and unsupported future schema versions
    expect(() => migrateProgressBackup(deEntry, 'a1', 'en')).toThrow(/Invalid progress/)
    expect(() => migrateProgressBackup(legacy, 'a2', 'en')).toThrow(/Invalid progress/)
    expect(() => migrateProgressBackup({ ...legacy, schemaVersion: 99 }, 'a1', 'en')).toThrow(/Invalid progress/)
    expect(() =>
      migrateProgressBackup({ ...colEnPrimary, schemaVersion: 99 }, 'a1', 'en'),
    ).toThrow(/Invalid progress/)
    expect(() => migrateProgressBackup(null, 'a1', 'en')).toThrow(/Invalid progress/)
  })
})

describe('append-only progress catalog integrity', () => {
  it('contains all 396 pg-* English assessment IDs and zero duplicate non-null slots', () => {
    const bank = JSON.parse(readFileSync('sources/en/assessments/poliglotta-en.json', 'utf8')) as {
      items: Array<{ id: string }>
    }
    expect(bank.items.length).toBe(396)
    const questionSet = new Set(PROGRESS_CATALOG_V1.questions.filter((x): x is string => x !== null))
    for (const item of bank.items) {
      expect(questionSet.has(item.id), `Missing catalog slot for ${item.id}`).toBe(true)
    }

    for (const bucket of ['lessons', 'questions', 'vocab', 'chapters'] as const) {
      const seen = new Set<string>()
      for (const entry of PROGRESS_CATALOG_V1[bucket]) {
        if (entry === null) continue
        expect(seen.has(entry), `Duplicate entry ${entry} in ${bucket}`).toBe(false)
        seen.add(entry)
      }
    }
  })
})

describe('documentation freshness guardrails', () => {
  it('keeps archive notices in historical docs and removes obsolete claims from DEVELOPMENT.md', () => {
    const projectMd = readFileSync('docs/PROJECT.md', 'utf8')
    const devMd = readFileSync('docs/DEVELOPMENT.md', 'utf8')

    expect(projectMd).toContain('Archivio storico')
    expect(projectMd).toContain('ARCHITECTURE.md')

    expect(devMd).not.toContain('41 test suites')
    expect(devMd).not.toContain('five preview lessons')
  })

  it('migrates old curriculum localStorage state cleanly (e.g. German A1 5 -> 10 lessons)', () => {
    const oldSaved = {
      lang: 'it',
      page: 'lesson',
      slug: 'de-pronouns',
      version: JSON.stringify([{ slug: 'de-pronouns', chapter: 'Basi' }]),
      scores: { 'de-pronouns': '10 / 10' },
      tests: { Basi: '2 / 2' },
      attempts: { 'de-q-1': 2 },
      pending: ['de-pronouns', 'removed-slug'],
      run: { mode: 'practice', queue: [{ slug: 'de-pronouns' }] },
      bookmarks: { 'de-pronouns': 'b-1' },
    }
    const nextPath = [
      { slug: 'de-pronouns', chapter: 'Basi' },
      { slug: 'de-haben', chapter: 'Verbi' },
    ]
    const res = migrateCurriculumState(oldSaved, nextPath)
    expect(res).not.toBeNull()
    expect(res?.migrated).toBe(true)
    expect(res?.state.scores).toEqual({ 'de-pronouns': '10 / 10' })
    expect(res?.state.tests).toEqual({ Basi: '2 / 2' })
    expect(res?.state.attempts).toEqual({ 'de-q-1': 2 })
    expect(res?.state.pending).toEqual(['de-pronouns'])
    expect(res?.state.version).toBe(JSON.stringify(nextPath))
    expect(res?.state).not.toHaveProperty('run')
    expect(res?.state.page).toBe('lesson')

    // Rejects corrupt non-progress objects so blocked stays true on real corruption
    expect(migrateCurriculumState({ foo: 'bar' }, nextPath)).toBeNull()
    expect(migrateCurriculumState(null, nextPath)).toBeNull()
  })

  it('registers all institutional roadmap tasks in docs/kanban.json and builds /governance/', () => {
    const ids = new Set(loadTasks().map((t: { id: string }) => t.id))
    for (const id of [
      'mcq-upgrade-4-5-options-a1',
      'mcq-upgrade-4-5-options-a2-c2',
      'sources-schema-and-ui-all-modules',
      'wiki-community-proposals-all-modules',
      'teacher-manual-verification-workflow',
      'en-a1-golden-standard-human-review',
      'psychometric-pilot-item-calibration',
      'universalcefr-academic-outreach-pack',
      'de-a1-assessment-bank-4opt',
      'dataset-semver-and-zenodo-doi',
    ]) {
      expect(ids.has(id), `Missing Kanban task ${id}`).toBe(true)
    }

    expect(existsSync('dist/governance/index.html')).toBe(true)
    const gov = readFileSync('dist/governance/index.html', 'utf8')
    expect(gov).toContain('Standard Editoriale')
    expect(gov).toContain('4–5 opzioni')
    expect(gov).toContain('>Bozza<')

    const accountHtml = readFileSync('dist/account/index.html', 'utf8')
    expect(accountHtml).toContain('ac-auth-shell')

    const apiHtml = readFileSync('dist/api/index.html', 'utf8')
    expect(apiHtml).toContain('http-badge http-get')
    expect(apiHtml).toContain('http-badge http-post')
    expect(apiHtml).toContain('https://github.com/vesta-learning/poliglotta/blob/main/apps/site/public/llms.txt')
    expect(apiHtml).not.toContain('Collega Codex, Claude o qualsiasi agente al tuo account Poliglotta per tradurre')
  })

  it('enforces UI polish, Admin navigation/report actions, DE OG metadata, and logout cleanup', () => {
    const client = readFileSync('scripts/studio/client.js', 'utf8')
    expect(client).toContain('lesson-cta-head')
    expect(client).toContain('Esporta per Anki (TSV)')
    expect(client).toContain('lesson-anki-btn')
    expect(client).toContain('const lessonCode =')
    expect(client).toContain("crumbLevel.className=onHub?'crumb-current':'crumb-link'")

    const portal = readFileSync('scripts/studio/portal.js', 'utf8')
    expect(portal).toContain("window.addEventListener('popstate'")
    expect(portal).toContain('function setBreadcrumbs(')
    expect(portal).toContain('portal-subtab-icon')
    expect(portal).toContain("'/verdicts/'+encodeURIComponent(r.id),{method:'DELETE'}")
    expect(portal).not.toContain('Scegli una sezione per revisionare contenuti o amministrare gli utenti.')
    expect(portal).not.toContain('Copertura dei pareri sulla versione corrente. Nessun comando pubblica il materiale.')

    const sim = readFileSync('scripts/studio/simulation.js', 'utf8')
    expect(sim).toContain("fetch('/reports/' + encodeURIComponent(row.id), { method: 'DELETE' })")
    expect(sim).toContain('portal-btn-danger-ghost')
    expect(sim).not.toContain('Verifica il problema e risolvi: il corso resta invariato.')

    const contribs = readFileSync('scripts/studio/contributions.js', 'utf8')
    expect(contribs).not.toContain('Importa i contributi esportati dagli studenti e valuta le modifiche.')
    const queue = readFileSync('scripts/studio/contrib-queue.js', 'utf8')
    expect(queue).not.toContain('Rivedi proposte inviate da studenti e strumenti API, controlla la provenienza CC BY 4.0')

    const accountJs = readFileSync('scripts/ui/account.js', 'utf8')
    expect(accountJs).toContain('/^polyglotta\\.(studio|vocab|listening|placement|last)\\./')
    expect(accountJs).toContain("'polyglotta.de.done.v1'")

    const dePortal = readFileSync('dist/de/index.html', 'utf8')
    expect(dePortal).toContain('Poliglotta · Deutsch')
    expect(dePortal).not.toContain('Poliglotta · English')

    const staffClient = readFileSync('scripts/ui/staff-page-client.js', 'utf8')
    const staffI18n = readFileSync('scripts/ui/staff-i18n.js', 'utf8')
    expect(staffClient).toContain("out.data?.proposte")
    expect(staffClient).toContain("out.data?.segnalazioni")
    expect(staffClient).toContain("'approved', t('approve')")
    expect(staffClient).toContain("'rejected', t('reject')")
    expect(staffI18n).toContain("approve: 'Approva'")
    expect(staffI18n).toContain("reject: 'Rifiuta'")

    const ids = new Set(loadTasks().map((t: { id: string }) => t.id))
    for (const id of [
      'perf-lazy-exercise-index',
      'fix-storage-ts-category-paths',
      'admin-zt-fail-closed-and-toctou',
      'admin-d1-numbered-migrations',
      'ci-verify-parity-gate',
      'de-skip-unready-level-bundles',
    ]) {
      expect(ids.has(id), `Missing Kanban task ${id}`).toBe(true)
    }
  })

  it('externalizes exerciseIndex, deduplicates assessment rules & storage cleanup, simplifies CTA, and aligns CI', async () => {
    const { isRenderableAssessmentItem: fromRules } = await import('../../../scripts/studio/assessment-rules.mjs')
    const { isRenderableAssessmentItem: fromBanks } = await import('../../../scripts/studio/assessment-banks.mjs')
    expect(fromBanks).toBe(fromRules)

    const { clearLocalStudyProgressStorage, isStudyProgressKey } = await import('../../../scripts/ui/storage.js')
    const store = new Map<string, string>([
      ['polyglotta.studio.en.A1', '{}'],
      ['polyglotta.vocab.en.A1', '{}'],
      ['polyglotta.de.done.v1', '[]'],
      ['polyglotta.votes.v1', '{}'],
      ['polyglotta.ui', 'it'],
      ['polyglotta.reading.v1', '{}'],
      ['polyglotta.apiOrigin', 'https://staff.poliglotta.org'],
      ['polyglotta.session.v1', '{"token":"t"}'],
    ])
    const fakeStorage = {
      get length() { return store.size },
      key(i: number) { return [...store.keys()][i] ?? null },
      removeItem(k: string) { store.delete(k) },
    }
    expect(isStudyProgressKey('polyglotta.studio.en.A1')).toBe(true)
    expect(isStudyProgressKey('polyglotta.ui')).toBe(false)
    clearLocalStudyProgressStorage(fakeStorage)
    expect(store.has('polyglotta.studio.en.A1')).toBe(false)
    expect(store.has('polyglotta.vocab.en.A1')).toBe(false)
    expect(store.has('polyglotta.de.done.v1')).toBe(false)
    expect(store.has('polyglotta.votes.v1')).toBe(false)
    expect(store.has('polyglotta.ui')).toBe(true)
    expect(store.has('polyglotta.reading.v1')).toBe(true)
    expect(store.has('polyglotta.apiOrigin')).toBe(true)
    expect(store.has('polyglotta.session.v1')).toBe(true)

    const ctaSvg = readFileSync('docs/cta-site.svg', 'utf8')
    expect(ctaSvg).toContain('poliglotta.org')
    expect(ctaSvg).not.toContain('M42 42h20')
    expect(readFileSync('README.md', 'utf8')).toContain('width="265"')

    expect(existsSync('dist/downloads/exercise-index.json')).toBe(true)
    const exIdx = JSON.parse(readFileSync('dist/downloads/exercise-index.json', 'utf8'))
    expect(Array.isArray(exIdx) && exIdx.length > 500).toBe(true)
    expect(readFileSync('dist/de/a1/index.html', 'utf8')).not.toContain('"exerciseIndex":')
    expect(readFileSync('dist/en/a1/index.html', 'utf8')).not.toContain('"exerciseIndex":')

    const headers = readFileSync('dist/_headers', 'utf8')
    expect(headers).toContain('/downloads/review-index.json')
    expect(headers).toContain('/downloads/exercise-index.json')

    const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
    expect(ci).toContain('scripts/dev/review-english.mjs')
    expect(ci).toContain('npm run assessment:check')
    expect(ci).toContain('npm run catalog:check')
    expect(ci).not.toContain('links-and-parity.test.ts')
  })
})
