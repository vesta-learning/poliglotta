// Read-only inventory of built English Studio data. Run npm run studio first.
// Counts describe authored slots and generated variants, never linguistic approval.
import { readFileSync } from 'node:fs'
import { extractMarkdownSources } from '../studio/rich-content.js'
import { loadTasks } from './kanban.mjs'
import { readStudioData } from './read-studio-data.mjs'

const taskIds = new Set(loadTasks().map(task => task.id))
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const increment = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1 }
const nonempty = value => Boolean(value?.trim())
const quotes = body => body.split(/\r?\n/).filter(line => line.startsWith('> '))
const references = { it: {}, en: {} }
const urls = { it: {}, en: {} }
const locales = {}
const choices = { practice: {}, exam: {}, bank: {}, selectBlank: {} }
const diagnostics = {}
const breakdown = []

for (const level of levels) {
  const data = readStudioData('dist/en/' + level.toLowerCase() + '/index.html')
  const rows = data.path
  const questions = rows.flatMap(({ slug }) => data.en[slug].questions)
  const exams = rows.flatMap(({ slug }) => data.exam[slug] || [])
  const cards = level === 'A1' ? {} : JSON.parse(readFileSync('sources/en/pilot/' + level + '.json', 'utf8'))
  const pairs = items => Object.values(items || {}).filter(item => item.answer && item.alternative).length
  breakdown.push({
    level, lessons: rows.length, chapters: new Set(rows.map(r => r.chapter)).size,
    practice: questions.length, minPractice: Math.min(...rows.map(r => data.en[r.slug].questions.length)),
    familiesOrIds: new Set(questions.map(q => q.family || q.id)).size,
    pairHints: questions.filter(q => q.type === 'gap' && !q.task && /\([^()]+ \/ [^()]+\)$/.test(q.prompt)).length,
    fourExamRows: rows.filter(r => data.exam[r.slug]?.length === 4).length,
    bank: data.assessmentBank.length, bankSlugs: new Set(data.assessmentBank.map(q => q.slug)).size,
    bankWithoutReviewTask: data.assessmentBank.filter(item => !taskIds.has('review-assessment-' + item.id)).length,
    scenario: pairs(data.scenarios), apply: pairs(data.applications), check: pairs(cards),
    reviewedLessons: rows.filter(r => data.en[r.slug].status === 'reviewed').length,
    reviewedPractice: questions.filter(q => q.status === 'reviewed').length,
  })
  for (const q of questions.filter(q => q.type === 'mcq')) increment(choices.practice, q.options.length)
  for (const tuple of exams) increment(choices.exam, tuple.length - 1)
  for (const q of data.assessmentBank) {
    if (q.type === 'mcq') increment(choices.bank, q.options.length)
    if (q.type === 'multi-gap' && q.mode === 'select') {
      for (const blank of q.blanks) increment(choices.selectBlank, blank.options.length)
    }
  }
  for (const lang of ['it', 'en']) {
    const key = (level === 'A1' ? 'A1' : 'A2-C2') + '-' + lang
    const stats = diagnostics[key] ??= { mcq: 0, wrong: 0, filled: 0, full: 0, identicalFull: 0 }
    for (const { slug } of rows) {
      const lesson = data[lang][slug]
      const refs = extractMarkdownSources(lesson.corpo).filter(ref => ref.url.startsWith('https://'))
      increment(references[lang], refs.length)
      for (const ref of refs) increment(urls[lang], ref.url)
      for (const q of lesson.questions.filter(q => q.type === 'mcq')) {
        const notes = q.options.flatMap((_, i) => i === q.answer ? [] : [q.distractors?.[i]?.trim()])
        stats.mcq++
        stats.wrong += notes.length
        stats.filled += notes.filter(nonempty).length
        if (notes.length && notes.every(nonempty)) {
          stats.full++
          if (notes.length > 1 && new Set(notes).size === 1) stats.identicalFull++
        }
      }
    }
  }
  for (const lang of Object.keys(data.allLocales)) {
    const file = data.explainAssets?.[lang]
    const entries = file ? JSON.parse(readFileSync('dist/assets/' + file, 'utf8')) : data[lang] || {}
    const stats = locales[lang] ??= { bodies: 0, titles: 0, draft: 0, quoteMismatchVsEn: 0, missingQuoteBlocks: 0 }
    for (const { slug } of rows) {
      const entry = entries[slug]
      if (nonempty(entry?.title)) stats.titles++
      if (!nonempty(entry?.corpo)) continue
      stats.bodies++
      if (entry.status === 'draft') stats.draft++
      const expected = quotes(data.en[slug].corpo)
      const actual = quotes(entry.corpo)
      if (JSON.stringify(actual) !== JSON.stringify(expected)) stats.quoteMismatchVsEn++
      if (expected.length && !actual.length) stats.missingQuoteBlocks++
    }
  }
}
const topUrls = Object.fromEntries(Object.entries(urls).map(([lang, counts]) =>
  [lang, Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5)]))
console.log(JSON.stringify({ breakdown, locales, choices, diagnostics, references, topUrls }, null, 2))
