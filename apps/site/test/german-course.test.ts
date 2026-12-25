import { describe, expect, it } from 'vitest'
import { LESSONS, LEVELS, buildGermanCourses } from '../../../scripts/landing/german-preview.mjs'
import { getCourseVocabularyIndex, getLevelModules } from '../../../scripts/studio/level-modules.mjs'

const stubFingerprint = (value: unknown) => String(JSON.stringify(value).length)

describe('German A1 course syllabus & studio contract', () => {
  it('defines 10 unique A1 lessons with valid prerequisite chains and planned count', () => {
    const a1Level = LEVELS.find((lvl) => lvl.code === 'A1')
    expect(a1Level?.ready).toBe(true)
    expect(a1Level?.planned).toBe(10)

    expect(LESSONS).toHaveLength(10)
    const ids = LESSONS.map((l) => l.id)
    expect(new Set(ids).size).toBe(10)
    expect(LESSONS.map((l) => l.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])

    const seen = new Set<string>()
    for (const lesson of LESSONS) {
      expect(lesson.level).toBe('A1')
      for (const req of lesson.prereq) {
        expect(seen.has(req), `${lesson.id} prereq ${req} must be defined earlier`).toBe(true)
      }
      seen.add(lesson.id)

      for (const field of [
        'id',
        'order',
        'level',
        'prereq',
        'category',
        'titleEn',
        'titleIt',
        'bodyEn',
        'bodyIt',
        'richIt',
        'richEn',
        'exampleDe',
        'exampleEn',
        'exampleIt',
        'question',
        'options',
        'answer',
      ] as const) {
        expect(lesson[field], `${lesson.id}.${field}`).toBeDefined()
      }
      expect(lesson.options.length).toBeGreaterThanOrEqual(2)
      expect(lesson.answer).toBeGreaterThanOrEqual(0)
      expect(lesson.answer).toBeLessThan(lesson.options.length)
    }

    for (const expectedId of [
      'de-pronouns',
      'de-sein',
      'de-articles',
      'de-v2',
      'de-negation',
      'de-haben',
      'de-regular-verbs',
      'de-accusative',
      'de-numbers',
      'de-time',
    ]) {
      expect(ids).toContain(expectedId)
    }
  })

  it('uses bilingual rich tables and standalone callouts without leading blockquote markers', () => {
    for (const lesson of LESSONS) {
      for (const [lang, text] of [
        ['richIt', lesson.richIt],
        ['richEn', lesson.richEn],
      ] as const) {
        expect(text, `${lesson.id}.${lang} table`).toMatch(/\|---\|/)
        expect(text, `${lesson.id}.${lang} standalone callout`).toMatch(
          /(?:^|\n)\[!(TIP|NOTE|WARNING|COMPARE)\]/,
        )
        expect(text, `${lesson.id}.${lang} no > [!`).not.toMatch(/(?:^|\n)>\s*\[!/)
      }
    }
  })

  it('provides expanded practice banks for de-articles, de-v2, and all new A1 lessons', () => {
    const courses = buildGermanCourses({}, [], [], [], stubFingerprint) as Record<string, any>
    const a1 = courses.A1

    for (const slug of ['de-articles', 'de-v2']) {
      expect(a1.it[slug].questions.length, `${slug} it practice count`).toBeGreaterThanOrEqual(4)
      expect(a1.en[slug].questions.length, `${slug} en practice count`).toBeGreaterThanOrEqual(4)
    }

    for (const slug of ['de-haben', 'de-regular-verbs', 'de-accusative', 'de-numbers', 'de-time']) {
      expect(a1.it[slug].questions.length, `${slug} it practice count`).toBeGreaterThanOrEqual(3)
      expect(a1.en[slug].questions.length, `${slug} en practice count`).toBeGreaterThanOrEqual(3)
    }

    for (const lesson of LESSONS) {
      const itQs = a1.it[lesson.id].questions
      const enQs = a1.en[lesson.id].questions
      expect(itQs.length).toBe(enQs.length)

      const qIds = itQs.map((q: { id: string }) => q.id)
      expect(new Set(qIds).size).toBe(qIds.length)
      expect(qIds[0]).toBe(`${lesson.id}-quiz`)

      for (const q of [...itQs, ...enQs]) {
        expect(q.type).toBe('mcq')
        expect(q.family).toBe(lesson.id)
        expect(q.explanation.trim().length).toBeGreaterThan(10)
        expect(q.prompt.split('___')).toHaveLength(2)
      }
    }
  })

  it('keeps exam[id] assessment prompts independent from practice prompts for every lesson', () => {
    const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    const courses = buildGermanCourses({}, [], [], [], stubFingerprint) as Record<string, any>
    const a1 = courses.A1

    for (const lesson of LESSONS) {
      const examRows: [string, string, string][] = a1.exam[lesson.id]
      expect(examRows, `${lesson.id} exam rows`).toHaveLength(2)

      const practicePrompts = new Set(
        a1.en[lesson.id].questions.map((q: { prompt: string }) => normalize(q.prompt)),
      )
      const practiceSentences = new Set(
        a1.en[lesson.id].questions.map((q: { prompt: string; options: string[]; answer: number }) =>
          normalize(q.prompt.replace('___', q.options[q.answer])),
        ),
      )
      practiceSentences.add(normalize(lesson.exampleDe))

      for (const [prompt, answer, alternative] of examRows) {
        expect(prompt.split('___'), `${lesson.id} exam blank: ${prompt}`).toHaveLength(2)
        expect(answer.trim().length).toBeGreaterThan(0)
        expect(alternative.trim().length).toBeGreaterThan(0)
        expect(answer.trim()).not.toBe(alternative.trim())
        expect(practicePrompts.has(normalize(prompt)), `${lesson.id} exam overlaps practice prompt: ${prompt}`).toBe(
          false,
        )
        const completed = normalize(prompt.replace('___', answer))
        expect(
          practiceSentences.has(completed),
          `${lesson.id} exam overlaps practice/example sentence: ${completed}`,
        ).toBe(false)
      }
    }
  })

  it('produces a valid Studio course structure via buildGermanCourses()', () => {
    const courses = buildGermanCourses(
      { level: 'A1' },
      ['it', 'en'],
      [],
      [{ level: 'A1', id: 'de-pronouns', revision: 'rev-1' }],
      stubFingerprint,
    ) as Record<string, any>

    expect(Object.keys(courses)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    const a1 = courses.A1
    expect(a1.course).toBe('de')
    expect(a1.level).toBe('A1')
    expect(a1.path).toHaveLength(10)
    expect(a1.curriculum).toHaveLength(10)
    expect(a1.chapterNames).toContain('Cases')
    expect(a1.chapterNames).toContain('Numbers & Time')
    expect(a1.path.find((p: { slug: string }) => p.slug === 'de-accusative')?.chapter).toBe('Casi')
    expect(a1.path.find((p: { slug: string }) => p.slug === 'de-time')?.chapter).toBe('Numeri e ora')
    expect(a1.revisions['de-pronouns']).toBe('rev-1')
    expect(a1.quizRevision.length).toBeGreaterThan(0)

    expect(courses.A2.path).toHaveLength(0)
    expect(courses.A2.curriculum).toHaveLength(0)
    expect(Object.keys(courses.A2.exam)).toHaveLength(0)
  })

  it('ships 56 unique German A1 and 20 A2 vocabulary words and 3 verified free A1 listening links', () => {
    const a1Mod = getLevelModules('de', 'A1')
    const a2Mod = getLevelModules('de', 'A2')
    expect(a1Mod.vocabulary).toHaveLength(56)
    expect(a2Mod.vocabulary).toHaveLength(20)
    expect(getCourseVocabularyIndex('de')).toHaveLength(76)
    const ids = new Set<string>()
    for (const entry of [...a1Mod.vocabulary, ...a2Mod.vocabulary]) {
      expect(entry.id).toMatch(/^de-(a1|a2)-/)
      expect(ids.has(entry.id), `duplicate de vocab id: ${entry.id}`).toBe(false)
      ids.add(entry.id)
      for (const field of ['word', 'pos', 'it', 'en', 'example'] as const) {
        expect(entry[field].trim().length, `${entry.id}.${field}`).toBeGreaterThan(0)
      }
    }

    expect(a1Mod.listening).toHaveLength(6)
    expect(a2Mod.listening).toHaveLength(3)
    const allowedDeHosts = new Set([
      'learngerman.dw.com',
      'slowgerman.com',
      'www.goethe.de',
      'www.easygerman.org',
      'www.youtube.com',
    ])
    for (const item of [...a1Mod.listening, ...a2Mod.listening]) {
      expect(item.id).toMatch(/^de-listen-a[12]-/)
      expect(item.url).toMatch(/^https:\/\//)
      expect(allowedDeHosts.has(new URL(item.url).hostname)).toBe(true)
      expect(item.license).toBe('Link esterno gratuito (nessun contenuto copiato)')
    }
    expect(a1Mod.attribution.listeningEn).toMatch(/free external links/i)
    expect(getLevelModules('de', 'A2').listening).toHaveLength(3)
    expect(getLevelModules('de', 'B1').listening).toHaveLength(0)
  })
})
