import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import {
  assess,
  buildLevelAssessmentPool,
  evaluateLevelReadiness,
  filterSupportedItems,
  finalQueue,
  pickLevelAssessment,
  sample,
} from '../../../scripts/studio/assessment.js'
import { backup, chapterQueue, chapterSize, mergeProgress } from '../../../scripts/studio/session.js'
import {
  collectCourseQuestionStats,
  FRAMEWORK_LEVELS,
  loadCourseAssessmentBanks,
  loadEnglishAssessmentBanks,
  validateAssessmentBank,
} from '../../../scripts/studio/assessment-banks.mjs'

type Question = { level: string; id: string; slug: string; options: number[] }
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const bank = Object.fromEntries(
  levels.map((level) => [
    level,
    Array.from({ length: 60 }, (_, i) => ({
      slug: 'topic-' + (i % 20),
      id: level + i,
      options: ['yes', 'no'],
      answer: 0,
    })),
  ]),
)
const reverse = <T>(values: T[]) => values.toReversed()
it('samples all levels without replacement, spreads topics and shuffles choices', () => {
  const questions: Question[] = sample(bank, 30, reverse)
  expect(new Set(questions.map((q) => q.id)).size).toBe(180)
  for (const level of levels) {
    const rows = questions.filter((q) => q.level === level)
    expect(rows.length).toBe(30)
    expect(new Set(rows.map((q) => q.slug)).size).toBe(20)
    expect(rows[0]!.options).toEqual([1, 0])
  }
  expect(() => sample(bank, 61, reverse)).toThrow()
})
it('places at the first gap, respects the pass boundary and distinguishes mastery', () => {
  const questions: Question[] = sample(bank, 30, reverse)
  const answers = questions.map((q) => (q.level === 'B2' ? -1 : 0))
  expect(assess(levels, questions, answers).next).toBe('B2')
  expect(assess(levels, questions, answers).results[3].review).toHaveLength(20)
  expect(assess(levels, questions, answers.fill(0)).next).toBeNull()
  expect(assess(levels, questions, answers.fill(-1, 0, 6)).next).toBeNull()
  expect(assess(levels, questions, answers.fill(-1, 0, 7)).next).toBe('C2')
  expect(() => assess(levels, questions, [])).toThrow()
})
it('keeps dedicated exam items and spreads the additional questions over lessons', () => {
  for (const count of [20, 25, 32, 33, 34, 36]) {
    const path = Array.from({ length: count }, (_, i) => ({ slug: 't' + i, chapter: 'a' }))
    const lessons = Object.fromEntries(
      path.map(({ slug }) => [
        slug,
        { questions: Array.from({ length: 8 }, (_, i) => ({ id: slug + '-' + i, family: i % 4 })) },
      ]),
    )
    const queue = finalQueue(path, lessons, reverse)
    expect(queue).toHaveLength(100)
    expect(new Set(queue.map((q) => JSON.stringify([q.slug, q.index, q.id]))).size).toBe(100)
    expect(queue.filter((q) => q.index !== undefined)).toHaveLength(count * 2)
    for (const result of ['100 / 100', count * 2 + ' / ' + count * 2]) {
      const json = JSON.stringify({
        format: 'polyglotta-en-a1-1',
        tests: { final: result },
        pending: [],
        attempts: {},
        scores: {},
      })
      expect(
        mergeProgress({ attempts: {}, scores: {}, tests: {}, pending: [] }, json, path, lessons).tests.final,
      ).toBe(result)
    }
  }
})
it('mixes ten written corrections and twenty choices without repeating a topic when possible', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ slug: 'lesson-' + i, id: 'q' + i, options: [0, 1] }))
  const written = items.map(({ slug, id }) => ({ slug, id: 'w' + id, accept: ['text'] }))
  const test = sample({ A1: [...items, ...written] }, 30, reverse, 10) as Question[]
  expect(test.filter((q) => q.options.length === 0)).toHaveLength(10)
  expect(new Set(test.map((q) => q.slug)).size).toBe(30)
})

it('requires written evidence and credits only sampled topics in flawless chapters', () => {
  const rows = Array.from({length:30},(_,i)=>({level:'A1',slug:'s'+i,chapter:'c'+(i%3),answer:true,accept:i<10?['x']:null}))
  const answers=rows.map((_,i)=>i>=3)
  expect(assess(['A1'],rows,answers).next).toBe('A1')
  answers[0]=true
  answers[10]=answers[11]=false
  const report=assess(['A1'],rows,answers)
  expect(report.next).toBeNull()
  expect(report.results[0].credited).toHaveLength(10)
  answers[14]=false
  expect(assess(['A1'],rows,answers).next).toBe('A1')
})

it('samples even a single-lesson chapter and restores only the active level from a collection', () => {
  const items = Array.from({length:10},(_,i)=>({slug:'s'+i,chapter:i?'large':'small',id:'q'+i}))
  expect(sample({A1:items},2,reverse).map((q:{chapter:string})=>q.chapter)).toContain('small')
  const state={scores:{},tests:{},attempts:{},pending:[]}
  const courses={a1:{...state,format:'polyglotta-en-a1-1',scores:{s:'8 / 10'}}}
  const file=JSON.stringify({format:'polyglotta-progress-collection-1',courses})
  const path=[{slug:'s',chapter:'first'}]
  const lessons={s:{questions:[]}}
  expect(mergeProgress(state,file,path,lessons).scores.s).toBe('8 / 10')
  expect(()=>mergeProgress(state,file,path,lessons,'a2')).toThrow()
})

it('balances chapter practice and reserves final-only questions', () => {
  const path = ['a','b','c','d'].map(slug => ({slug,chapter:'one'}))
  const exam = Object.fromEntries(path.map(({slug}) => [slug,[0,1,2,3]]))
  const lessons = Object.fromEntries(path.map(({slug}) => [slug,{questions:[1,2,3].map(n=>({id:slug+n,family:slug+n,type:'gap'}))}]))
  const queue: {slug:string,index?:number,id?:string}[] = chapterQueue(path,exam,lessons,{a3:1},reverse)
  expect(queue).toHaveLength(chapterSize(path.length))
  expect(queue).toHaveLength(16)
  for(const {slug} of path){
    const refs = queue.filter(q=>q.slug===slug)
    expect(refs.filter(q=>q.index!==undefined).map(q=>q.index)).toEqual([0,1])
    expect(new Set(refs.filter(q=>q.id).map(q=>q.id)).size).toBe(2)
  }
  expect(queue.some(q=>q.id==='a3')).toBe(false)
  const state={scores:{},tests:{},attempts:{},pending:[]}
  for(const total of [4,8,16]){
    const tests={one:'3 / '+total}
    const file=JSON.stringify({...state,format:'polyglotta-en-a1-1',tests})
    expect(mergeProgress(state,file,path,lessons).tests).toEqual(tests)
  }
})

it('restores grammar without losing a quiz and rejects history for replaced attempts', async () => {
  const {levelRoute,changesView,restoreLevelRoute}=await import('../../../scripts/ui/level-nav.mjs')
  const state={page:'map',slug:'one',run:{id:1,position:0}}
  const map=levelRoute(state)
  expect(changesView(state,'quiz','one')).toBe(true)
  state.page='quiz'
  const test=levelRoute(state)
  state.run.position++
  expect(changesView(state,'quiz','one')).toBe(false)
  restoreLevelRoute(state,map)
  expect(state.page).toBe('map')
  restoreLevelRoute(state,test)
  expect(state.page).toBe('quiz')
  expect(state.run.position).toBe(1)
  state.run.id=2
  restoreLevelRoute(state,test)
  expect(state.page).toBe('map')
  expect(changesView({page:'lesson',slug:'one'},'lesson','two')).toBe(true)
})

it('validates all 180 Poliglotta assessment items and keeps UniversalCEFR gated separately', async () => {
  const rulesLines = readFileSync('sources/en/rules.csv', 'utf8').trim().split(/\r?\n/).slice(1)
  const validSlugsByLevel: Record<string, Set<string>> = {}
  for (const line of rulesLines) {
    const [lvl, slug] = line.split(',')
    ;(validSlugsByLevel[lvl!] ||= new Set()).add(slug!)
  }

  const loaded = await loadEnglishAssessmentBanks('.')
  expect(validateAssessmentBank(loaded.poliglottaBank, { validSlugsByLevel, expectedSource: 'poliglotta' })).toBe(true)
  expect(validateAssessmentBank(loaded.universalBank, { validSlugsByLevel, expectedSource: 'universalcefr' })).toBe(true)

  const items = loaded.poliglotta as Array<{
    level: string
    type: string
    mode?: string
    options?: string[]
    provenance: { source: string }
  }>
  expect(items).toHaveLength(396)
  expect(loaded.universalBank.learner_display_allowed).toBe(false)
  expect(loaded.universalcefr).toHaveLength(0)

  for (const lvl of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
    const subset = items.filter((q) => q.level === lvl)
    expect(subset).toHaveLength(66)
    expect(subset.filter((q) => q.type === 'mcq')).toHaveLength(10)
    expect(subset.filter((q) => q.type === 'mcq' && q.options?.length === 4)).toHaveLength(10)
    expect(subset.filter((q) => q.type === 'multi-gap' && q.mode === 'bank')).toHaveLength(24)
    expect(subset.filter((q) => q.type === 'multi-gap' && q.mode === 'select')).toHaveLength(24)
    expect(subset.filter((q) => q.type === 'gap')).toHaveLength(4)
    expect(subset.filter((q) => q.type === 'error-id')).toHaveLength(4)
    expect(subset.every((q) => q.provenance.source === 'poliglotta')).toBe(true)
  }
})

it('filters unsupported assessment items safely', () => {
  const supported = filterSupportedItems([
    { id: 'ok-mcq', type: 'mcq', prompt: 'She ___ home.', options: ['is', 'are'], answer: 0 },
    { id: 'audio-only', type: 'mcq', requiresAudio: true, prompt: 'Listen', options: ['a', 'b'], answer: 0 },
    { id: 'speaking', type: 'gap', requiresSpeaking: true, prompt: 'Say ___', accept: ['hi'] },
    { id: 'bad-mg', type: 'multi-gap', mode: 'select', prompt: '___ only one', blanks: [{ accept: ['a'], options: ['a', 'b'] }] },
    { id: 'bad-err', type: 'error-id', prompt: 'Short', wrong_token: 9, accept: ['x'] },
  ])
  expect(supported.map((q) => q.id)).toEqual(['ok-mcq'])
})

it('selects disjoint subsets (Set A vs Set B), respects unseen-first and sourceFilter', () => {
  const path = Array.from({ length: 6 }, (_, i) => ({ slug: 's' + i, chapter: 'c' + (i % 3) }))
  const assessmentBank = Array.from({ length: 30 }, (_, i) => ({
    id: `pg-a1-${String(i).padStart(2, '0')}`,
    slug: 's' + (i % 6),
    type: i % 3 === 0 ? 'mcq' : i % 3 === 1 ? 'gap' : 'multi-gap',
    mode: i % 3 === 2 ? 'select' : undefined,
    prompt: i % 3 === 2 ? `Item ${i}: ___ and ___` : `Item ${i}: ___`,
    options: i % 3 === 0 ? ['a', 'b', 'c', 'd'] : undefined,
    answer: i % 3 === 0 ? 0 : undefined,
    accept: i % 3 === 1 ? ['ok'] : undefined,
    blanks:
      i % 3 === 2
        ? [
            { accept: ['x'], options: ['x', 'y'] },
            { accept: ['z'], options: ['z', 'w'] },
          ]
        : undefined,
    provenance: { source: i < 24 ? 'poliglotta' : 'universalcefr', license: 'CC-BY-4.0' },
  }))
  const pool = buildLevelAssessmentPool({ path, exam: {}, en: {}, assessmentBank })

  type PickRef = { bankId?: string }
  const setA = pickLevelAssessment({ pool, path: path as never[], size: 15, form: 'set-a', shuffle: reverse })
  const setB = pickLevelAssessment({ pool, path: path as never[], size: 15, form: 'set-b', shuffle: reverse })
  const idsA = new Set((setA.queue as PickRef[]).map((r) => r.bankId))
  const idsB = new Set((setB.queue as PickRef[]).map((r) => r.bankId))
  expect([...idsA].filter((id) => idsB.has(id))).toHaveLength(0)

  const ucOnly = pickLevelAssessment({ pool, path: path as never[], size: 10, sourceFilter: 'universalcefr', shuffle: reverse })
  expect(ucOnly.queue).toHaveLength(6)
  expect(ucOnly.stats.bySource.universalcefr).toBe(6)

  const attempts: Record<string, number> = Object.fromEntries(pool.slice(0, 20).map((e) => [e.id, 1]))
  const fresh = pickLevelAssessment({ pool, path: path as never[], attempts, size: 10, form: 'fresh', shuffle: reverse })
  expect((fresh.queue as PickRef[]).every((r) => !attempts[r.bankId!])).toBe(true)
})

it('evaluates level readiness thresholds accurately across formats and provenance', () => {
  const path = [
    { slug: 'a', chapter: 'C1' },
    { slug: 'b', chapter: 'C2' },
  ]
  const items = [
    { slug: 'a', type: 'mcq', provenance: { source: 'poliglotta' } },
    { slug: 'a', type: 'mcq', provenance: { source: 'poliglotta' } },
    { slug: 'a', type: 'multi-gap', mode: 'bank', provenance: { source: 'universalcefr' } },
    { slug: 'b', type: 'gap', provenance: { source: 'poliglotta' } },
    { slug: 'b', type: 'error-id', provenance: { source: 'poliglotta' } },
  ]
  const ready = evaluateLevelReadiness(
    items,
    [{ ok: true }, { ok: true }, { ok: true }, { ok: true }, { ok: true }],
    path,
  )
  expect(ready.status).toBe('ready')
  expect(ready.pct).toBe(100)
  expect(ready.bySource).toEqual({ poliglotta: { correct: 4, total: 4 }, universalcefr: { correct: 1, total: 1 } })

  // High MCQ score but weak active production => borderline, not ready
  const weakProd = evaluateLevelReadiness(
    items,
    [{ ok: true }, { ok: true }, { ok: true }, { ok: false }, { ok: true }],
    path,
  )
  expect(weakProd.pct).toBe(80)
  expect(weakProd.status).toBe('borderline')
  expect(weakProd.weakSlugs).toEqual(['b'])

  const low = evaluateLevelReadiness(
    items,
    [{ ok: true }, { ok: false }, { ok: false }, { ok: false }, { ok: false }],
    path,
  )
  expect(low.status).toBe('needs-work')
})

it('round-trips optional readiness history in backup and mergeProgress', () => {
  const path = [{ slug: 's', chapter: 'C1' }]
  const lessons = { s: { questions: [{ id: 'q1' }] } }
  const emptyBackup = JSON.parse(backup({ scores: {}, tests: {}, attempts: {}, pending: [] }))
  expect(emptyBackup).not.toHaveProperty('readiness')

  const entry = {
    mode: 'standard',
    form: 'set-a',
    score: '44 / 50',
    ok: 44,
    total: 50,
    pct: 88,
    status: 'ready',
    at: 1735000000000,
  }
  const exported = backup({ scores: {}, tests: {}, attempts: {}, pending: [], readiness: [entry] })
  const merged = mergeProgress({ scores: {}, tests: {}, attempts: {}, pending: [], readiness: [entry] }, exported, path, lessons)
  expect(merged.readiness).toEqual([entry])
})

it('validates non-CEFR frameworks (JLPT) and handles missing language banks cleanly', async () => {
  const jlptBank = {
    schema_version: 1,
    language: 'ja',
    framework: 'jlpt',
    source: 'poliglotta',
    license: 'CC-BY-4.0',
    items: [
      {
        id: 'pg-ja-n5-mcq-01',
        level: 'N5',
        slug: 'particles-wa-ga',
        difficulty: 1,
        skill: 'grammar',
        type: 'mcq',
        prompt: '私___学生です。',
        options: ['は', 'を', 'に', 'で'],
        answer: 0,
        provenance: { source: 'poliglotta', license: 'CC-BY-4.0' },
        didactic: {
          it: { rule: 'Usa は per il tema.', why: 'Presenta il soggetto tematico.', contrast: '✗ 私を学生です', tip: 'Tema = は.' },
          en: { rule: 'Use は for the topic.', why: 'Marks the sentence topic.', contrast: '✗ 私を学生です', tip: 'Topic = は.' },
        },
      },
    ],
  }
  expect(
    validateAssessmentBank(jlptBank, {
      validLevels: FRAMEWORK_LEVELS.jlpt,
      expectedSource: 'poliglotta',
    }),
  ).toBe(true)

  const missing = await loadCourseAssessmentBanks('xx', '.')
  expect(missing.poliglotta).toEqual([])
  expect(missing.universalcefr).toEqual([])
  expect(missing.meta.poliglottaCount).toBe(0)
})

it('collects accurate multi-course question-type statistics across EN and DE', () => {
  const stats = collectCourseQuestionStats('.')
  expect(stats.languages).toContain('en')
  expect(stats.languages).toContain('de')
  const en = stats.byLanguage.en
  expect(en.assessmentBankCount).toBe(396)
  expect(en.mcq3Plus).toBe(3374)
  expect(en.mgBank).toBe(144)
  expect(en.mgSelect).toBe(144)
  expect(en.total).toBeGreaterThan(6000)
  const deA1 = stats.rows.find((r) => r.language === 'de' && r.level === 'A1')
  expect(deA1).toBeDefined()
  expect(deA1!.total).toBeGreaterThan(0)
  expect(deA1!.gaps).not.toContain('no-multi-gap')
  expect(deA1!.mgBank + deA1!.mgSelect).toBeGreaterThan(0)
})
