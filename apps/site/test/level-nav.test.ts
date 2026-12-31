import { describe, expect, test } from 'vitest'
import { publicStudyUrl, buildLevelUrl, parseLevelSubpath, slugifySegment } from '../../../scripts/ui/level-nav.mjs'

describe('clean language-neutral hierarchical studio URLs', () => {
  test('shares canonical study paths and never includes local state in a public link',()=>{
    expect(publicStudyUrl('en','A1',{page:'lesson',slug:'be-positive'},ctx)).toBe('https://poliglotta.org/en/a1/grammar/introductions/be-positive/')
    expect(publicStudyUrl('de','A1',{page:'scorecard',slug:'private'},ctx)).toBe('https://poliglotta.org/de/a1/')
  })
  const ctx = {
    chapterBySlug: { 'subject-pronouns': 'Presentarsi', 'be-positive': 'Presentarsi' },
    chapterSlug: (ch: string) => (ch === 'Presentarsi' ? 'introductions' : slugifySegment(ch)),
    chapterBySeg: { introductions: 'Presentarsi' },
    scenarios: { Presentarsi: { slug: 'subject-pronouns' } },
  }

  test('slugifySegment normalizes accents and punctuation', () => {
    expect(slugifySegment('Presentarsi · Azioni!')).toBe('presentarsi-azioni')
    expect(slugifySegment('Caffè & Tè')).toBe('caffe-te')
  })

  test('buildLevelUrl produces clean language-neutral paths across views', () => {
    expect(buildLevelUrl('/en/a1', { page: 'hub' }, ctx)).toBe('/en/a1/')
    expect(buildLevelUrl('/en/a1', { page: 'map' }, ctx)).toBe('/en/a1/grammar/')
    expect(buildLevelUrl('/en/a1', { page: 'scenario', scenario: { chapter: 'Presentarsi' } }, ctx)).toBe(
      '/en/a1/grammar/introductions/',
    )
    expect(buildLevelUrl('/en/a1', { page: 'lesson', slug: 'subject-pronouns' }, ctx)).toBe(
      '/en/a1/grammar/introductions/subject-pronouns/',
    )
    expect(
      buildLevelUrl(
        '/en/a1',
        { page: 'scenario', scenario: { chapter: 'Presentarsi', application: 'subject-pronouns' } },
        ctx,
      ),
    ).toBe('/en/a1/grammar/introductions/subject-pronouns/apply/')
    expect(buildLevelUrl('/en/a1', { page: 'vocabulary' }, ctx)).toBe('/en/a1/vocabulary/')
    expect(buildLevelUrl('/en/a1', { page: 'listening' }, ctx)).toBe('/en/a1/listening/')
    expect(buildLevelUrl('/en/a1', { page: 'assessments' }, ctx)).toBe('/en/a1/assessments/')
    expect(buildLevelUrl('/en/a1', { page: 'search' }, ctx)).toBe('/en/a1/search/')
    expect(buildLevelUrl('/en/a1', { page: 'scorecard' }, ctx)).toBe('/en/a1/progress/')
    expect(buildLevelUrl('/en/a1', { page: 'tools' }, ctx)).toBe('/en/a1/tools/')
  })

  test('parseLevelSubpath round-trips deep links back to state', () => {
    expect(parseLevelSubpath('/grammar/', ctx)).toEqual({ page: 'map' })
    expect(parseLevelSubpath('/grammar/introductions/', ctx)).toEqual({
      page: 'scenario',
      chapter: 'Presentarsi',
    })
    expect(parseLevelSubpath('/grammar/introductions/subject-pronouns/', ctx)).toEqual({
      page: 'lesson',
      slug: 'subject-pronouns',
    })
    expect(parseLevelSubpath('/grammar/introductions/subject-pronouns/apply/', ctx)).toEqual({
      page: 'scenario',
      chapter: 'Presentarsi',
      application: 'subject-pronouns',
    })
    expect(parseLevelSubpath('/vocabulary/', ctx)).toEqual({ page: 'vocabulary' })
    expect(parseLevelSubpath('/assessments/', ctx)).toEqual({ page: 'assessments' })
    expect(parseLevelSubpath('/progress/', ctx)).toEqual({ page: 'scorecard' })
    expect(parseLevelSubpath('/tools/', ctx)).toEqual({ page: 'tools' })
    expect(parseLevelSubpath('/', ctx)).toBeNull()
  })
})
