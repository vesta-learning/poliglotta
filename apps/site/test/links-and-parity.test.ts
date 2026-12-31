import {readStudioData} from '../../../scripts/dev/read-studio-data.mjs'
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { buildLevelUrl, parseLevelSubpath, slugifySegment } from '../../../scripts/ui/level-nav.mjs'

const DIST_DIR = resolve('dist')
const EN_LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'] as const
const STUDIO_LEVEL_PAGES = [
  ...EN_LEVELS.map((l) => ({ file: `en/${l}/index.html`, course: 'en', level: l })),
  { file: 'de/a1/index.html', course: 'de', level: 'a1' },
] as const

const HTML_PAGES = [
  'index.html',
  'en/index.html',
  'de/index.html',
  ...EN_LEVELS.map((l) => `en/${l}/index.html`),
  'de/a1/index.html',
  'roadmap/index.html',
  'downloads/index.html',
  'anki-guide/index.html',
  'mission/index.html',
  'licenses/index.html',
  'contribute/index.html',
  'api/index.html',
  'account/index.html',
  'dashboard/index.html',
  'staff/index.html',
  'project/index.html',
  'resources/index.html',
  'rules/index.html',
] as const

const DYNAMIC_STUDIO_HASHES = new Set(['studio', 'search', 'progress', 'tools', 'contribute'])
const A1_DEFAULT_CHAPTER_NAMES = [
  'Introductions',
  'Objects',
  'Habits',
  'Conversation',
  'People and things',
  'Home and shopping',
  'A day in your life',
  'Actions',
]

const extractEmbeddedData = readStudioData

function stripNonMarkup(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
}

function parseTsvRows(tsv: string): { headers: string[]; rows: string[][] } {
  const lines = tsv.replace(/\n$/, '').split('\n')
  const headers: string[] = []
  const rows: string[][] = []
  for (const line of lines) {
    if (line.startsWith('#')) {
      headers.push(line)
    } else if (line.length > 0) {
      rows.push(line.split('\t'))
    }
  }
  return { headers, rows }
}

describe('Internal links check (broken-links)', () => {
  it('resolves every relative href and src attribute across built dist/ pages', () => {
    const broken: string[] = []

    for (const page of HTML_PAGES) {
      const fullPath = resolve(DIST_DIR, page)
      expect(existsSync(fullPath), `Missing built page: ${page}`).toBe(true)

      const markup = stripNonMarkup(readFileSync(fullPath, 'utf8'))
      const attrRegex = /\b(href|src)=(["'])([^"']*)\2/gi

      for (const match of markup.matchAll(attrRegex)) {
        const attr = match[1]!.toLowerCase()
        const rawVal = match[3]!.trim()
        if (!rawVal || rawVal === '#') continue
        if (/^(https?:|mailto:|tel:|data:|javascript:|blob:|\/\/)/i.test(rawVal)) continue
        if (rawVal.includes('${') || rawVal.includes('{{')) continue
        if (rawVal.startsWith('#')) continue

        const pathOnly = rawVal.split('#')[0]!.split('?')[0]!
        if (!pathOnly) continue

        let decoded: string
        try {
          decoded = decodeURIComponent(pathOnly)
        } catch {
          broken.push(`${page}: invalid URI encoding in ${attr}="${rawVal}"`)
          continue
        }

        const isRootRel = decoded.startsWith('/')
        const target = isRootRel
          ? resolve(DIST_DIR, `.${decoded}`)
          : resolve(dirname(fullPath), decoded)

        const relTarget = relative(DIST_DIR, target)
        if (relTarget.startsWith('..')) {
          broken.push(`${page}: ${attr}="${rawVal}" escapes dist/ (${relTarget})`)
          continue
        }

        const existsExact = existsSync(target) && statSync(target).isFile()
        const existsIndex =
          existsSync(target) &&
          statSync(target).isDirectory() &&
          existsSync(resolve(target, 'index.html'))

        if (!existsExact && !existsIndex) {
          broken.push(`${page}: ${attr}="${rawVal}" -> missing ${relTarget}`)
        }
      }
    }

    expect(broken, broken.join('\n')).toEqual([])
  })

  it('verifies static same-page #anchor targets exist (including roadmap #contribute and card IDs)', () => {
    const missingAnchors: string[] = []

    for (const page of HTML_PAGES) {
      const fullPath = resolve(DIST_DIR, page)
      const isStudioLevel = STUDIO_LEVEL_PAGES.some((s) => s.file === page)
      const markup = stripNonMarkup(readFileSync(fullPath, 'utf8'))

      const ids = new Set<string>()
      for (const m of markup.matchAll(/\b(?:id|name)=(["'])([^"']+)\1/gi)) {
        ids.add(m[2]!)
      }

      for (const m of markup.matchAll(/\bhref=(["'])#([^"']+)\1/gi)) {
        let fragment: string
        try {
          fragment = decodeURIComponent(m[2]!)
        } catch {
          missingAnchors.push(`${page}: malformed fragment #${m[2]}`)
          continue
        }
        if (!fragment) continue
        if (isStudioLevel && DYNAMIC_STUDIO_HASHES.has(fragment)) continue
        if (!ids.has(fragment)) {
          missingAnchors.push(`${page}: missing anchor target #${fragment}`)
        }
      }
    }

    expect(missingAnchors, missingAnchors.join('\n')).toEqual([])

    const roadmapHtml = stripNonMarkup(readFileSync(resolve(DIST_DIR, 'roadmap/index.html'), 'utf8'))
    const roadmapIds = new Set(
      [...roadmapHtml.matchAll(/\bid=(["'])([^"']+)\1/gi)].map((m) => m[2]!),
    )
    expect(roadmapIds.has('contribute'), 'roadmap/index.html must expose #contribute').toBe(true)

    const tasks = JSON.parse(readFileSync(resolve(DIST_DIR, 'roadmap/tasks.json'), 'utf8')) as Array<{
      id: string
    }>
    expect(tasks.length).toBeGreaterThan(0)
    for (const task of tasks) {
      expect(roadmapIds.has(task.id), `roadmap/index.html missing card id="${task.id}"`).toBe(true)
    }
  })
})

describe('Lesson deep-link verification (links-lesson)', () => {
  it('validates lesson slugs, chapter slugs, and course/level metadata across embedded studio data', () => {
    for (const { file, course, level } of STUDIO_LEVEL_PAGES) {
      const data = extractEmbeddedData(resolve(DIST_DIR, file))
      expect(data.course, `${file} course`).toBe(course)
      expect(String(data.level).toLowerCase(), `${file} level`).toBe(level)
      expect(Array.isArray(data.path) && data.path.length > 0, `${file} path non-empty`).toBe(true)

      const seenSlugs = new Set<string>()
      const chapterOrder: string[] = []
      for (const row of data.path) {
        expect(typeof row.slug).toBe('string')
        expect(row.slug.trim(), `${file} empty slug`).toBeTruthy()
        expect(row.slug, `${file} slug format: ${row.slug}`).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        expect(seenSlugs.has(row.slug), `${file} duplicate slug: ${row.slug}`).toBe(false)
        seenSlugs.add(row.slug)

        expect(typeof row.chapter).toBe('string')
        expect(row.chapter.trim(), `${file} empty chapter for ${row.slug}`).toBeTruthy()
        expect(slugifySegment(row.chapter), `${file} chapter slug for ${row.chapter}`).toMatch(
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        )
        if (!chapterOrder.includes(row.chapter)) chapterOrder.push(row.chapter)

        expect(data.it?.[row.slug], `${file} missing it[${row.slug}]`).toBeTruthy()
        expect(data.en?.[row.slug], `${file} missing en[${row.slug}]`).toBeTruthy()
      }

      const chapterNames: string[] = data.chapterNames || A1_DEFAULT_CHAPTER_NAMES
      const nameByChapter = Object.fromEntries(chapterOrder.map((ch, i) => [ch, chapterNames[i] || ch]))
      const chapterBySlug = Object.fromEntries(data.path.map((r: any) => [r.slug, r.chapter]))
      const chapterSlug = (ch: string) => slugifySegment(nameByChapter[ch] || ch)
      const chapterBySeg = Object.fromEntries(chapterOrder.map((ch) => [chapterSlug(ch), ch]))
      const routeCtx = { chapterBySlug, chapterBySeg, chapterSlug, scenarios: data.scenarios || {} }
      const basePath = `/${course}/${level}`

      for (const { slug } of data.path) {
        const url = buildLevelUrl(basePath, { page: 'lesson', slug }, routeCtx)
        expect(url.startsWith(`${basePath}/grammar/`), `${file} url prefix: ${url}`).toBe(true)
        expect(url.endsWith('/'), `${file} trailing slash: ${url}`).toBe(true)
        expect(url, `${file} double slash: ${url}`).not.toContain('//')
        expect(url, `${file} invalid chars: ${url}`).toMatch(/^\/[a-z0-9/-]+\/$/)

        const subpath = url.slice(basePath.length)
        expect(parseLevelSubpath(subpath, routeCtx), `${file} round-trip ${url}`).toEqual({
          page: 'lesson',
          slug,
        })
      }
    }
  })

  it('ensures dist/_redirects rewrites all /en/:level/* and /de/:level/* routes to index.html', () => {
    const redirectsPath = resolve(DIST_DIR, '_redirects')
    expect(existsSync(redirectsPath), 'dist/_redirects must exist').toBe(true)
    const lines = readFileSync(redirectsPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))

    for (const course of ['en', 'de']) {
      for (const level of EN_LEVELS) {
        const expected = `/${course}/${level}/* /${course}/${level}/index.html 200`
        expect(lines, `missing redirect rule: ${expected}`).toContain(expected)
      }
    }
  })
})

describe('SQLite vs JSON dataset parity (parity)', () => {
  it('matches English JSON corpus and per-level JSON files against poliglotta-all.sqlite', () => {
    const allJson = JSON.parse(readFileSync(resolve(DIST_DIR, 'downloads/poliglotta-all.json'), 'utf8'))
    const db = new DatabaseSync(resolve(DIST_DIR, 'downloads/poliglotta-all.sqlite'), { readOnly: true })

    try {
      const meta = new Map<string, string>(
        (db.prepare('SELECT key, value FROM meta').all() as Array<{ key: string; value: string }>).map(
          (r) => [r.key, r.value],
        ),
      )
      expect(meta.get('schema_version')).toBe(String(allJson.schema_version))
      expect(meta.get('language')).toBe(allJson.language)
      expect(meta.get('generated_at')).toBe(allJson.generated_at)
      expect(meta.get('lessons_count')).toBe(String(allJson.stats.lessons_count))
      expect(meta.get('questions_count')).toBe(String(allJson.stats.questions_count))
      expect(meta.get('records_count')).toBe(String(allJson.stats.records_count))

      const sqlLessons = db.prepare('SELECT * FROM lessons ORDER BY level, sort_order').all() as any[]
      const sqlQuestions = db.prepare('SELECT * FROM questions ORDER BY id').all() as any[]
      const sqlExams = db.prepare('SELECT * FROM exams ORDER BY id').all() as any[]
      const sqlScenarios = db.prepare('SELECT * FROM scenarios ORDER BY id').all() as any[]
      const sqlLocalesCount = (db.prepare('SELECT COUNT(DISTINCT lang) AS n FROM locales').get() as { n: number }).n

      const jsonLessons: any[] = []
      const jsonQuestions: Array<any & { level: string; slug: string }> = []
      const jsonExams: Array<any & { level: string }> = []
      const jsonScenarios: Array<any & { level: string }> = []

      for (const lvl of EN_LEVELS) {
        const upper = lvl.toUpperCase()
        const levelJson = JSON.parse(
          readFileSync(resolve(DIST_DIR, `downloads/poliglotta-en-${lvl}.json`), 'utf8'),
        )
        expect(levelJson).toEqual(allJson.levels[upper])

        for (const lesson of levelJson.lessons) {
          jsonLessons.push(lesson)
          for (const q of lesson.questions) {
            jsonQuestions.push({ ...q, level: upper, slug: lesson.slug })
          }
        }
        for (const ex of levelJson.exam) jsonExams.push({ ...ex, level: upper })
        for (const sc of levelJson.scenarios) jsonScenarios.push({ ...sc, level: upper })
      }

      expect(sqlLessons.length).toBe(jsonLessons.length)
      expect(sqlQuestions.length).toBe(jsonQuestions.length)
      expect(sqlExams.length).toBe(jsonExams.length)
      expect(sqlScenarios.length).toBe(jsonScenarios.length)
      expect(sqlLocalesCount).toBe(Object.keys(allJson.locales).length)

      const sqlLessonBySlug = new Map(sqlLessons.map((l) => [l.slug, l]))
      expect([...sqlLessonBySlug.keys()].sort()).toEqual(jsonLessons.map((l) => l.slug).sort())

      for (const jl of jsonLessons) {
        const sl = sqlLessonBySlug.get(jl.slug)
        expect(sl, `missing SQLite lesson ${jl.slug}`).toBeTruthy()
        expect(sl.level).toBe(jl.level)
        expect(sl.sort_order).toBe(jl.order)
        expect(sl.chapter_it).toBe(jl.chapter_it)
        expect(sl.chapter_en).toBe(jl.chapter_en)
        expect(sl.status).toBe(jl.status)
        expect(sl.title_it).toBe(jl.title_it)
        expect(sl.title_en).toBe(jl.title_en)
        expect(sl.body_it).toBe(jl.body_it)
        expect(sl.body_en).toBe(jl.body_en)
        expect(JSON.parse(sl.prerequisites_json)).toEqual(jl.prerequisites)
      }

      const sqlQuestionById = new Map(sqlQuestions.map((q) => [q.id, q]))
      expect([...sqlQuestionById.keys()].sort()).toEqual(jsonQuestions.map((q) => q.id).sort())

      for (const jq of jsonQuestions) {
        const sq = sqlQuestionById.get(jq.id)
        expect(sq, `missing SQLite question ${jq.id}`).toBeTruthy()
        expect(sq.slug).toBe(jq.slug)
        expect(sq.level).toBe(jq.level)
        expect(sq.type).toBe(jq.type)
        expect(sq.prompt).toBe(jq.prompt)
        expect(sq.options_json ? JSON.parse(sq.options_json) : null).toEqual(jq.options)
        expect(sq.answer_index).toBe(jq.answer)
        expect(sq.accept_json ? JSON.parse(sq.accept_json) : null).toEqual(jq.accept)
        expect(sq.explanation_it).toBe(jq.explanation_it)
        expect(sq.explanation_en).toBe(jq.explanation_en)
      }

      const sqlExamById = new Map(sqlExams.map((e) => [e.id, e]))
      expect([...sqlExamById.keys()].sort()).toEqual(jsonExams.map((e) => e.id).sort())
      for (const je of jsonExams) {
        const se = sqlExamById.get(je.id)
        expect(se.slug).toBe(je.slug)
        expect(se.level).toBe(je.level)
        expect(se.prompt).toBe(je.prompt)
        expect(se.answer).toBe(je.answer)
        expect(se.alternative).toBe(je.alternative)
        expect(se.feedback_it).toBe(je.feedback_it)
        expect(se.feedback_en).toBe(je.feedback_en)
      }

      const sqlScenarioById = new Map(sqlScenarios.map((s) => [s.id, s]))
      expect([...sqlScenarioById.keys()].sort()).toEqual(jsonScenarios.map((s) => s.id).sort())
      for (const js of jsonScenarios) {
        const ss = sqlScenarioById.get(js.id)
        expect(ss.slug).toBe(js.slug)
        expect(ss.level).toBe(js.level)
        expect(ss.prompt).toBe(js.prompt)
        expect(ss.answer).toBe(js.answer)
        expect(ss.alternative).toBe(js.alternative)
        expect(ss.explanation_it).toBe(js.explanation_it)
        expect(ss.explanation_en).toBe(js.explanation_en)
      }
    } finally {
      db.close()
    }
  })

  it('matches German preview JSON corpus and A1 JSON against poliglotta-de-all.sqlite', () => {
    const deAll = JSON.parse(readFileSync(resolve(DIST_DIR, 'downloads/de/poliglotta-de-all.json'), 'utf8'))
    const deA1 = JSON.parse(readFileSync(resolve(DIST_DIR, 'downloads/de/poliglotta-de-a1.json'), 'utf8'))
    expect(deA1).toEqual(deAll.levels.A1)

    const db = new DatabaseSync(resolve(DIST_DIR, 'downloads/de/poliglotta-de-all.sqlite'), {
      readOnly: true,
    })
    try {
      const sqlLessons = db.prepare('SELECT * FROM lessons ORDER BY sort_order').all() as any[]
      const sqlQuestions = db.prepare('SELECT * FROM questions ORDER BY id').all() as any[]

      expect(sqlLessons.length).toBe(deA1.lessons.length)
      expect(sqlQuestions.length).toBe(deA1.stats.questions_count)

      const sqlBySlug = new Map(sqlLessons.map((l) => [l.slug, l]))
      const sqlQById = new Map(sqlQuestions.map((q) => [q.id, q]))

      for (const jl of deA1.lessons) {
        const sl = sqlBySlug.get(jl.slug)
        expect(sl, `missing German SQLite lesson ${jl.slug}`).toBeTruthy()
        expect(sl.level).toBe('A1')
        expect(sl.sort_order).toBe(jl.order)
        expect(sl.title_it).toBe(jl.title_it)
        expect(sl.title_en).toBe(jl.title_en)
        expect(sl.body_it).toBe(jl.body_it)
        expect(sl.body_en).toBe(jl.body_en)

        for (const jq of jl.questions) {
          const sq = sqlQById.get(jq.id)
          expect(sq, `missing German SQLite question ${jq.id}`).toBeTruthy()
          expect(sq.slug).toBe(jl.slug)
          expect(sq.prompt).toBe(jq.prompt)
          expect(JSON.parse(sq.options_json)).toEqual(jq.options)
          expect(sq.answer_index).toBe(jq.answer)
        }
      }
    } finally {
      db.close()
    }
  })
})

describe('Anki TSV round-trip stability (anki-roundtrip)', () => {
  it('executes real downloadVocabTsv() with 4 sanitized columns and stable IDs across example edits', () => {
    const hubSrc = readFileSync(resolve('scripts/studio/level-hub.js'), 'utf8')
    const fnMatch = hubSrc.match(/function downloadVocabTsv\(ctx, items\) \{[\s\S]*?\n\}/)
    expect(fnMatch, 'downloadVocabTsv must exist in scripts/studio/level-hub.js').toBeTruthy()

    const downloadVocabTsv = new Function(`return (${fnMatch![0]})`)() as (ctx: any, items: any[]) => void

    const exportCapture = (items: any[], lang = 'en') => {
      let captured: { name: string; content: string; type: string } | null = null
      downloadVocabTsv(
        {
          courseCode: 'en',
          courseMeta: { en: 'English', native: 'English' },
          level: 'A1',
          state: { lang },
          exportFile: (name: string, content: string, type: string) => {
            captured = { name, content, type }
          },
        },
        items,
      )
      expect(captured).not.toBeNull()
      return captured!
    }

    const baseItems = [
      {
        id: 'en-a1-hello-001',
        word: 'hello\tthere',
        pos: 'intj\n',
        it: 'ciao\r\na tutti',
        en: 'hello\tto everyone',
        example: 'Hello,\n\tmy friend!\r\nNice to meet you.',
      },
      {
        id: 'en-a1-book-002',
        word: 'book',
        pos: 'noun',
        it: 'libro',
        en: 'book',
        example: 'I read a book every day.',
      },
    ]

    const first = exportCapture(baseItems, 'en')
    expect(first.name).toBe('polyglotta-a1-vocab-en.tsv')
    expect(first.type).toBe('text/tab-separated-values')

    const parsed1 = parseTsvRows(first.content)
    expect(parsed1.headers).toEqual(['#separator:tab', '#html:false', '#tags column:4'])
    expect(parsed1.rows).toHaveLength(baseItems.length)
    for (const row of parsed1.rows) {
      expect(row).toHaveLength(4)
      for (const col of row) {
        expect(col).not.toMatch(/[\t\r\n]/)
      }
    }
    expect(parsed1.rows[0]![0]).toBe('en-a1-hello-001')
    expect(parsed1.rows[0]![3]).toBe('Poliglotta::English::A1::Vocabulary')
    expect(parsed1.rows[1]![0]).toBe('en-a1-book-002')

    // Re-export after updating example text: column-1 ID must remain identical
    const updatedItems = baseItems.map((item) =>
      item.id === 'en-a1-book-002'
        ? { ...item, example: 'This is a completely new example\nwith a\ttab inside.' }
        : item,
    )
    const second = exportCapture(updatedItems, 'en')
    const parsed2 = parseTsvRows(second.content)
    expect(parsed2.rows).toHaveLength(baseItems.length)
    expect(parsed2.rows.map((r) => r[0])).toEqual(parsed1.rows.map((r) => r[0]))
    expect(parsed2.rows[1]![2]).toContain('completely new example with a tab inside.')
    expect(parsed2.rows[1]![2]).not.toEqual(parsed1.rows[1]![2])
  })

  it('verifies grammar rule download() TSV produces 4 tab-separated columns with stable IDs', () => {
    const clientSrc = readFileSync(resolve('scripts/studio/client.js'), 'utf8')
    const fnMatch = clientSrc.match(/function download\(only\) \{[\s\S]*?\n\}/)
    expect(fnMatch, 'download() must exist in scripts/studio/client.js').toBeTruthy()

    const runDownload = (lessons: Record<string, { title: string; corpo: string }>, only?: string) => {
      const slugs = Object.keys(lessons)
      let captured: { name: string; content: string; type: string } | null = null
      const fn = new Function(
        'data',
        'lesson',
        'courseCode',
        'code',
        'state',
        'courseMeta',
        'level',
        'exportFile',
        `return (${fnMatch![0]})`,
      )(
        { path: slugs.map((slug) => ({ slug })) },
        (slug: string) => lessons[slug],
        'en',
        'a1',
        { lang: 'en' },
        { en: 'English', native: 'English' },
        'A1',
        (name: string, content: string, type: string) => {
          captured = { name, content, type }
        },
      )
      fn(only)
      expect(captured).not.toBeNull()
      return captured!
    }

    const v1 = runDownload({
      'subject-pronouns': {
        title: 'Subject pronouns',
        corpo: 'Line one\nLine two\twith tab',
      },
      'be-positive': {
        title: 'To be (positive)',
        corpo: 'I am\r\nYou are',
      },
    })
    const parsed1 = parseTsvRows(v1.content)
    expect(parsed1.headers).toEqual(['#separator:tab', '#html:false', '#tags column:4'])
    expect(parsed1.rows).toHaveLength(2)
    for (const row of parsed1.rows) expect(row).toHaveLength(4)
    expect(parsed1.rows[0]![0]).toBe('en-a1-subject-pronouns-en')
    expect(parsed1.rows[1]![0]).toBe('en-a1-be-positive-en')

    // Changing rule body/example preserves the column-1 stable ID
    const v2 = runDownload({
      'subject-pronouns': {
        title: 'Subject pronouns',
        corpo: 'Revised rule body\nwith new example.',
      },
      'be-positive': {
        title: 'To be (positive)',
        corpo: 'I am\r\nYou are',
      },
    })
    const parsed2 = parseTsvRows(v2.content)
    expect(parsed2.rows.map((r) => r[0])).toEqual(parsed1.rows.map((r) => r[0]))
    expect(parsed2.rows[0]![2]).toBe('Revised rule body with new example.')

    // Verify title containing tab/newline does not corrupt TSV row/column count
    const dirty = runDownload({
      'be-positive': {
        title: 'To be\t(positive)\nextra',
        corpo: 'Body text',
      },
    })
    const parsedDirty = parseTsvRows(dirty.content)
    expect(parsedDirty.rows, 'title with newline/tab must stay 1 row').toHaveLength(1)
    expect(parsedDirty.rows[0], 'title with tab must stay 4 columns').toHaveLength(4)
  })
})

it('serves every hub section directly without requiring SPA rewrites', () => {
  const normalizeDepth = (html: string) =>
    html
      .split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/gi)
      .map((chunk, i) =>
        i % 2 === 1
          ? chunk
          : chunk
              .replace(/(href|src)="\.\.\/\.\.\/index\.html"/g, '$1="../index.html"')
              .replace(/(href|src)="\.\.\/\.\.\/\.\.\//g, '$1="../../'),
      )
      .join('')
  const normalizeOg = (html: string) =>
    html
      .replace(/<title>[\s\S]*?<\/title>/, '<title>__TITLE__</title>')
      .replace(/<meta name="description" content="[^"]*">\s*/g, '')
      .replace(/<link rel="canonical" href="[^"]*">\s*/g, '')
      .replace(/<meta (?:property|name)="(?:og|twitter):(?:title|description|url|image)" content="[^"]*">/g, '')
  for (const {file} of STUDIO_LEVEL_PAGES) {
    const entry = resolve(DIST_DIR, file)
    const hub = readFileSync(entry, 'utf8')
    for (const section of ['grammar', 'vocabulary', 'listening', 'assessments']) {
      const path = resolve(dirname(entry), section, 'index.html')
      const sectionHtml = readFileSync(path, 'utf8')
      expect(normalizeOg(normalizeDepth(sectionHtml).replace('src="../../../assets/studio-data.', 'src="../../assets/studio-data.')), path).toBe(normalizeOg(hub))
      expect(readStudioData(path).path).toEqual(readStudioData(entry).path)
    }
  }
})
