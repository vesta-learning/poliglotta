import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { COURSE_CATALOG } from '../../../scripts/ui/courses.mjs'

test('every ready course and drafted source register carries license, provenance, and attribution links', () => {
  const attributions = readFileSync('sources/common/ATTRIBUTIONS.md', 'utf8')
  expect(attributions).toContain('CC BY 4.0')
  expect(attributions).toContain('CEFR')

  for (const course of COURSE_CATALOG) {
    if (!course.ready) continue
    const path = `sources/${course.code}/SOURCES.md`
    expect(existsSync(path), `ready course missing ${path}`).toBe(true)
    const content = readFileSync(path, 'utf8')
    expect(content, `${path} missing CC BY 4.0 license`).toContain('CC BY 4.0')
    expect(content, `${path} missing https source URL`).toMatch(/https:\/\/[^\s)]+/)
  }

  for (const code of ['es', 'fr', 'it']) {
    const path = `sources/${code}/SOURCES.md`
    expect(existsSync(path), `missing ${path}`).toBe(true)
    const content = readFileSync(path, 'utf8')
    expect(content).toContain('CC BY 4.0')
    expect(content).toContain('UniversalCEFR')
  }
})
