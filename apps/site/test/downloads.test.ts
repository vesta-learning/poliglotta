import {readStudioData} from '../../../scripts/dev/read-studio-data.mjs'
import { beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { exportDatasets } from '../../../scripts/dev/export-datasets.mjs'

const LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']
const EXPECTED_FILES = [
  'manifest.json',
  'poliglotta-all.json',
  'poliglotta-all.sqlite',
  'index.html',
  ...LEVELS.map((l) => `poliglotta-en-${l}.json`),
]

beforeAll(async () => {
  if (!existsSync('dist/en/a1/index.html')) {
    execFileSync('python3', ['scripts/curriculum.py', '--preview'])
  } else if (!existsSync('dist/downloads/manifest.json')) {
    await exportDatasets('.')
  }
}, 30_000)

describe('downloadable dataset packages', () => {
  it('writes all expected JSON, SQLite, manifest, and HTML files', () => {
    for (const file of EXPECTED_FILES) {
      const path = `dist/downloads/${file}`
      expect(existsSync(path), path).toBe(true)
      expect(statSync(path).size, path).toBeGreaterThan(0)
    }
  })

  it('produces poliglotta-all.json with 6 levels and 180 total lessons', () => {
    const bundle = JSON.parse(readFileSync('dist/downloads/poliglotta-all.json', 'utf8'))
    expect(bundle.schema_version).toBe(1)
    expect(bundle.language).toBe('en')
    expect(Object.keys(bundle.levels)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])

    const totalLessons = Object.values(bundle.levels).reduce(
      (sum: number, lvl: any) => sum + lvl.lessons.length,
      0,
    )
    expect(totalLessons).toBe(180)
    expect(bundle.stats.lessons_count).toBe(180)
    expect(bundle.stats.records_count).toBe(6976)
    expect(bundle.curriculum).toHaveLength(180)
    expect(Object.keys(bundle.locales).length).toBeGreaterThanOrEqual(2)
  })

  it('produces poliglotta-all.sqlite with normalized tables and 180 lessons', () => {
    const db = new DatabaseSync('dist/downloads/poliglotta-all.sqlite', { readOnly: true })
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all()
        .map((r: any) => r.name)
      expect(tables).toEqual(['exams', 'lessons', 'levels', 'locales', 'meta', 'questions', 'scenarios'])

      const lessonRow = db.prepare('SELECT COUNT(*) AS n FROM lessons').get() as { n: number }
      expect(lessonRow.n).toBe(180)

      const levelRow = db.prepare('SELECT COUNT(*) AS n FROM levels').get() as { n: number }
      expect(levelRow.n).toBe(6)

      const questionRow = db.prepare('SELECT COUNT(*) AS n FROM questions').get() as { n: number }
      expect(questionRow.n).toBe(5602)
    } finally {
      db.close()
    }
  })

  it('records valid manifest metadata and links every package from index.html', () => {
    const manifest = JSON.parse(readFileSync('dist/downloads/manifest.json', 'utf8'))
    expect(manifest.files).toHaveLength(8)
    for (const entry of manifest.files) {
      expect(entry.size_bytes).toBeGreaterThan(0)
      expect(entry.sha256).toMatch(/^[a-f0-9]{64}$/)
      expect(entry.lessons_count).toBeGreaterThan(0)
      expect(entry.records_count).toBeGreaterThan(0)
    }

    const html = readFileSync('dist/downloads/index.html', 'utf8')
    expect(html).not.toContain('innerHTML')
    for (const file of EXPECTED_FILES.filter((f) => f !== 'index.html' && f !== 'manifest.json')) {
      expect(html, file).toContain(`href="${file}"`)
    }
    expect(html).not.toContain('href="manifest.json"')
    expect(html).toContain('data-flip-toggle')
    expect(html).toContain('JSON Schema')
    expect(html).toContain('SQLite Table Schema')
    expect(html).toContain('content/en/')
    expect(html).toContain('sources/en/')
    expect(html).toMatch(/sqlite3 poliglotta-all-\d{4}-\d{2}-\d{2}\.sqlite/)
    expect(html).toContain('https://github.com/vesta-learning/poliglotta')
  })

  it('wires Download & Dataset footer links on home, /en/, and level pages', () => {
    expect(readFileSync('dist/index.html', 'utf8')).toContain('href="resources/index.html"')
    expect(readFileSync('dist/en/index.html', 'utf8')).toContain('href="../resources/index.html"')
    expect(readFileSync('dist/resources/index.html', 'utf8')).toContain('href="../downloads/index.html"')
    expect(readStudioData('dist/en/a1/index.html').courseMeta.downloadsHref).toBe('../../downloads/index.html?level=a1')
  })

  it('remains compatible with the v1 export bundle and SQLite meta contract', () => {
    const v1Fixture = {
      schema_version: 1,
      language: 'en',
      level: 'A1',
      generated_at: '2026-01-01T00:00:00.000Z',
      stats: {
        lessons_count: 1,
        chapters_count: 1,
        questions_count: 1,
        exam_questions_count: 0,
        scenarios_count: 0,
        applications_count: 0,
        records_count: 2,
      },
      lessons: [
        {
          slug: 'be-present',
          level: 'A1',
          chapter_it: 'Basi',
          chapter_en: 'Basics',
          order: 1,
          status: 'draft',
          prerequisites: [],
          title_it: 'Il verbo be',
          title_en: 'The verb be',
          body_it: 'Spiegazione',
          body_en: 'Explanation',
          writing: null,
          questions: [
            {
              id: 'en-a1-be-1',
              family: 'be-present',
              type: 'gap',
              task: null,
              difficulty: 1,
              status: 'draft',
              prompt: 'She ___ happy.',
              options: [],
              answer: 'is',
              accept: ['is'],
              wrong_token: null,
              explanation_it: 'Con she si usa is.',
              explanation_en: 'Use is with she.',
            },
          ],
        },
      ],
      exam: [],
      scenarios: [],
      applications: [],
    }

    const levelBundle = JSON.parse(readFileSync('dist/downloads/poliglotta-en-a1.json', 'utf8'))
    const fixtureKeys = Object.keys(v1Fixture).sort()
    expect(Object.keys(levelBundle).sort()).toEqual([...fixtureKeys, 'attribution', 'license', 'repository'].sort())
    expect(levelBundle.schema_version).toBe(v1Fixture.schema_version)
    expect(levelBundle.language).toBe(v1Fixture.language)
    expect(levelBundle.level).toBe(v1Fixture.level)
    expect(Object.keys(levelBundle.stats).sort()).toEqual(Object.keys(v1Fixture.stats).sort())
    expect(Array.isArray(levelBundle.lessons)).toBe(true)
    expect(levelBundle.lessons.length).toBeGreaterThan(0)
    expect(Object.keys(levelBundle.lessons[0]).sort()).toEqual(Object.keys(v1Fixture.lessons[0]).sort())
    expect(Object.keys(levelBundle.lessons[0].questions[0]).sort()).toEqual(
      Object.keys(v1Fixture.lessons[0].questions[0]).sort(),
    )

    const db = new DatabaseSync('dist/downloads/poliglotta-all.sqlite', { readOnly: true })
    try {
      const schemaMeta = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as
        | { value: string }
        | undefined
      expect(schemaMeta?.value).toBe('1')
    } finally {
      db.close()
    }
  })
})

it('renders each tracker task exactly once in its Kanban column and uses the tracker date', () => {
  const db = new DatabaseSync('docs/tracker.sqlite', { readOnly: true })
  try {
    const html = readFileSync('dist/roadmap/index.html', 'utf8')
    const tasks = db.prepare("SELECT id, status FROM roadmap_tasks WHERE status != 'done'").all()
    const feed = JSON.parse(readFileSync('dist/roadmap/tasks.json','utf8'))
    expect(feed.map((t:{id:string})=>t.id).sort()).toEqual(tasks.map(t=>t.id).sort())
    const date = db.prepare("SELECT value FROM meta WHERE key='updated_at'").get()
    expect(html).toContain(String(date?.value).slice(0, 10))
    const columns = new Map([...html.matchAll(/<section class="rm-col" data-status="([^"]+)">([\s\S]*?)<\/section>/g)]
      .map(match => [match[1], match[2]]))
    expect(html.match(/<article class="rm-card"/g)).toHaveLength(tasks.length)
    for (const task of tasks) {
      expect(columns.get(String(task.status))).toContain('id="' + task.id + '"')
    }
  } finally {
    db.close()
  }
})

it('separates theme toggle and flip-card IIFEs so downloads cards flip cleanly', () => {
  const html = readFileSync('dist/downloads/index.html', 'utf8')
  expect(html).toContain(';\n(function () {\n  document.querySelectorAll(\'[data-flip-card]\')')
})

it('keeps the contributor CLI, editable queue and tracker in sync', () => {
  const source = JSON.parse(readFileSync('docs/kanban.json','utf8'))
  expect(source.every((task:{status:string})=>task.status!=='done')).toBe(true)
  source.push(...JSON.parse(readFileSync('docs/kanban-archive.json','utf8')))
  const scorecard = readFileSync('docs/SCORECARD.md','utf8')
  const count = (status:string) => source.filter((task:{status:string}) => task.status === status).length
  expect(scorecard).toContain(`**${count('done')}** done · **${count('in_progress')}** in progress · **${count('todo')}** planned · **${count('blocked')}** blocked | ${source.length} tracked milestones`)
  const ready = JSON.parse(execFileSync('node',['scripts/dev/kanban.mjs'],{encoding:'utf8'}))
  expect(ready.every((task:{status:string})=>task.status==='todo')).toBe(true)
  const next = execFileSync('node',['scripts/dev/kanban.mjs','next'],{encoding:'utf8'})
  expect(JSON.parse(next)).toEqual(ready.slice(0,1))
  const db = new DatabaseSync('docs/tracker.sqlite',{readOnly:true})
  try {
    expect(db.prepare('SELECT * FROM roadmap_tasks ORDER BY id').all())
      .toEqual(source.sort((a:{id:string},b:{id:string})=>a.id < b.id ? -1 : 1))
  } finally {db.close()}
})

it('ships unique bilingual vocabulary and links pronunciation assets when built', () => {
  const seen = new Set<string>()
  for (const level of LEVELS) {

    const data = readStudioData('dist/en/'+level+'/index.html')
    const items = data.levelModules.vocabulary
    expect(items.length).toBeGreaterThanOrEqual(level==='a1'?80:level==='a2'?50:15)
    for (const item of items) {
      expect(item.id).toMatch(new RegExp('^en-'+level+'-'))
      expect(seen.has(item.id)).toBe(false)
      seen.add(item.id)
      for (const key of ['word','it','en','example']) expect(item[key].trim()).toBeTruthy()
      if (Object.keys(data.clips).length) {
        for (const text of [item.word,item.example]) {
          expect(statSync('dist/en/'+level+'/'+data.clips[text]).size).toBeGreaterThan(44)
        }
      }
    }
  }
})

it('matches tracker lessons per level and reconciles generated revision counts with the manifest', () => {
  const tracker = new DatabaseSync('docs/tracker.sqlite', {readOnly:true})
  const dataset = new DatabaseSync('dist/downloads/poliglotta-all.sqlite', {readOnly:true})
  try {
    const {files} = JSON.parse(readFileSync('dist/downloads/manifest.json','utf8'))
    const levels = tracker.prepare("SELECT level,lessons_count FROM curriculum_levels WHERE language='en' ORDER BY level").all()
    expect(dataset.prepare('SELECT level,COUNT(*) lessons_count FROM lessons GROUP BY level ORDER BY level').all()).toEqual(levels)
    const totals = dataset.prepare('SELECT SUM(lessons_count) lessons_count,SUM(records_count) records_count FROM levels').get()
    for (const file of files) {
      const expected = file.scope === 'all' ? totals : dataset.prepare('SELECT lessons_count,records_count FROM levels WHERE level=?').get(file.scope)
      expect(file).toMatchObject(expected!)
      if (file.format === 'json') {
        const bundle = JSON.parse(readFileSync('dist/downloads/'+file.filename,'utf8'))
        expect(bundle.stats).toMatchObject(expected!)
      }
    }
  } finally { tracker.close(); dataset.close() }
})
