import { expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { caricaCorso } from '@poliglotta/content'

it('keeps A1 assessment prompts distinct from practice in both languages', async () => {
  const exam = JSON.parse(await readFile('sources/en/assessment.json', 'utf8'))
  for (const language of ['it', 'en']) {
    const {catalogo: course} = await caricaCorso('content','en',language)
    const lessons = [...course!.items.values()].filter(item => item.level === 'A1')
    expect(lessons.map(i => i.slug).sort()).toEqual(Object.keys(exam.questions).sort())
    const used = new Set<string>()
    for (const lesson of lessons) {
      expect(lesson.corpo.length).toBeGreaterThan(100)
      const practice = course!.pools.get(lesson.slug)!.questions
      expect(practice.length).toBeGreaterThanOrEqual(10)
      for (const q of practice) {
        expect(q.explanation.length).toBeGreaterThan(10)
        const stem = q.prompt.replace(/ \(.*?\)$/, '')
        expect(used.has(stem), stem).toBe(false)
        used.add(stem)
      }
      const rows = exam.questions[lesson.slug]
      expect(rows).toHaveLength(4)
      for (const [prompt, answer, wrong] of rows) {
        expect(prompt.split('___')).toHaveLength(2)
        expect(answer).not.toEqual(wrong)
        expect(used.has(prompt), prompt).toBe(false)
        used.add(prompt)
      }
    }
  }
})
