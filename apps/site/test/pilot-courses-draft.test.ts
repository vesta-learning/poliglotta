import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { COURSE_CATALOG } from '../../../scripts/ui/courses.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../../..')

const PILOT_COURSES = [
  { code: 'it', id: 'it-essere', framework: 'CEFR A1–C2' },
  { code: 'es', id: 'es-ser', framework: 'CEFR A1–C2' },
  { code: 'ja', id: 'ja-wa-desu', framework: 'JLPT N5–N1' },
  { code: 'zh', id: 'zh-shi', framework: 'HSK 3.0 · 1–6' },
]

describe('pilot A1 draft lessons (it, es, ja, zh)', () => {
  it('keeps all four pilot courses unpublished in courses.mjs', () => {
    for (const pilot of PILOT_COURSES) {
      const meta = COURSE_CATALOG.find((c: { code: string }) => c.code === pilot.code)
      expect(meta, `course ${pilot.code} missing in courses.mjs`).toBeDefined()
      expect(meta?.ready, `${pilot.code} must remain ready: false until reviewed`).toBe(false)
      expect(meta?.framework).toBe(pilot.framework)
    }
  })

  for (const pilot of PILOT_COURSES) {
    it(`validates sources/${pilot.code}/SOURCES.md and a1-pilot-lesson.json`, () => {
      const sourcesPath = path.join(ROOT, 'sources', pilot.code, 'SOURCES.md')
      expect(fs.existsSync(sourcesPath)).toBe(true)
      const sourcesText = fs.readFileSync(sourcesPath, 'utf8')
      expect(sourcesText).toContain('CC BY 4.0')
      expect(sourcesText).toContain('a1-pilot-lesson.json')
      expect(sourcesText).toContain(pilot.id)
      expect(sourcesText).toMatch(/ready:\s*false/i)

      const lessonPath = path.join(ROOT, 'sources', pilot.code, 'a1-pilot-lesson.json')
      expect(fs.existsSync(lessonPath)).toBe(true)
      const lesson = JSON.parse(fs.readFileSync(lessonPath, 'utf8'))

      expect(lesson.course).toBe(pilot.code)
      expect(lesson.id).toBe(pilot.id)
      expect(lesson.framework).toBe(pilot.framework)
      expect(lesson.ready).toBe(false)
      expect(lesson.status).toBe('draft')
      expect(lesson.license).toBe('CC-BY-4.0')
      expect(lesson.provenance?.humanReviewed).toBe(false)

      expect(lesson.explanation?.it?.trim().length).toBeGreaterThan(20)
      expect(lesson.explanation?.en?.trim().length).toBeGreaterThan(20)
      expect(Array.isArray(lesson.examples)).toBe(true)
      expect(lesson.examples.length).toBeGreaterThanOrEqual(4)
      for (const ex of lesson.examples) {
        expect(ex.text?.trim().length).toBeGreaterThan(0)
        expect(ex.gloss?.it?.trim().length).toBeGreaterThan(0)
        expect(ex.gloss?.en?.trim().length).toBeGreaterThan(0)
      }

      expect(Array.isArray(lesson.items)).toBe(true)
      expect(lesson.items.length).toBeGreaterThanOrEqual(6)
      const seenIds = new Set<string>()
      for (const item of lesson.items) {
        expect(seenIds.has(item.id)).toBe(false)
        seenIds.add(item.id)
        expect(item.prompt?.it?.trim().length).toBeGreaterThan(0)
        expect(item.prompt?.en?.trim().length).toBeGreaterThan(0)
        expect(Array.isArray(item.options)).toBe(true)
        expect(item.options.length).toBe(4)
        expect(new Set(item.options).size).toBe(4)
        expect(item.options).toContain(item.answer)
        for (const loc of ['it', 'en'] as const) {
          const fb = item.feedback?.[loc]
          expect(fb?.rule?.trim().length).toBeGreaterThan(0)
          expect(fb?.why?.trim().length).toBeGreaterThan(0)
          expect(fb?.contrast?.trim().length).toBeGreaterThan(0)
          expect(fb?.tip?.trim().length).toBeGreaterThan(0)
        }
      }
    })
  }
})
