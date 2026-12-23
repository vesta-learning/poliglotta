import {codePreview} from '../ui/code-preview.mjs'
import {LESSONS} from '../landing/german-preview.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { LOGO_INNER } from '../ui/brand.mjs'

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const A1_CHAPTER_NAMES_EN = [
  'Introductions',
  'Objects',
  'Habits',
  'Conversation',
  'People and things',
  'Home and shopping',
  'A day in your life',
  'Actions',
]

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const formatNumber = (n) => Number(n).toLocaleString('en-US')

function extractEmbeddedData(html, sourcePath) {
  const marker = '<script type="application/json" id="data">'
  const start = html.indexOf(marker)
  if (start === -1) throw new Error(`Missing embedded data block in ${sourcePath}`)
  const end = html.indexOf('</script>', start + marker.length)
  if (end === -1) throw new Error(`Unterminated embedded data block in ${sourcePath}`)
  return JSON.parse(html.slice(start + marker.length, end))
}

function normalizeLevel(level, data, generatedAt) {
  const chapterOrder = []
  for (const row of data.path) {
    if (!chapterOrder.includes(row.chapter)) chapterOrder.push(row.chapter)
  }
  const enChapters = data.chapterNames || A1_CHAPTER_NAMES_EN
  const chapterEnMap = new Map(chapterOrder.map((ch, i) => [ch, enChapters[i] || ch]))

  const lessons = data.path.map(({ slug, chapter }, idx) => {
    const itItem = data.it[slug]
    const enItem = data.en[slug]
    const questions = itItem.questions.map((q, qi) => {
      const qEn = enItem.questions[qi] || {}
      return {
        id: q.id,
        family: q.family || null,
        type: q.type,
        task: q.task || null,
        difficulty: q.difficulty ?? null,
        status: q.status || 'draft',
        prompt: q.prompt,
        options: q.options || null,
        answer: q.type === 'mcq' ? q.answer : null,
        accept: q.accept || null,
        wrong_token: q.wrong_token ?? null,
        explanation_it: q.explanation,
        explanation_en: qEn.explanation || '',
      }
    })
    return {
      slug,
      level,
      chapter_it: chapter,
      chapter_en: chapterEnMap.get(chapter) || chapter,
      order: idx + 1,
      status: itItem.status || 'draft',
      prerequisites: itItem.prerequisites || [],
      title_it: itItem.title,
      title_en: enItem.title,
      body_it: itItem.corpo,
      body_en: enItem.corpo,
      writing: data.writing?.[slug] || null,
      questions,
    }
  })

  const exam = []
  for (const { slug } of data.path) {
    const items = data.exam[slug] || []
    items.forEach(([prompt, answer, alternative], index) => {
      const id = `${slug}-exam-${index}`
      const fb = data.feedback?.[id] || null
      exam.push({
        id,
        slug,
        index,
        scope: index < 2 ? 'chapter' : 'final',
        prompt,
        answer,
        alternative,
        feedback_it: fb?.it || null,
        feedback_en: fb?.en || null,
      })
    })
  }

  const scenarios = Object.entries(data.scenarios || {}).map(([chapterIt, item]) => ({
    id: `${item.slug}-scenario`,
    slug: item.slug,
    chapter_it: chapterIt,
    chapter_en: chapterEnMap.get(chapterIt) || chapterIt,
    prompt: item.prompt,
    answer: item.answer,
    alternative: item.alternative,
    explanation_it: item.it,
    explanation_en: item.en,
  }))

  const applications = Object.values(data.applications || {}).map((item) => ({
    slug: item.slug,
    prompt: item.prompt,
    answer: item.answer,
    alternative: item.alternative,
    explanation_it: item.it,
    explanation_en: item.en,
    revision: item.revision || null,
  }))

  const questionsCount = lessons.reduce((sum, l) => sum + l.questions.length, 0)
  const recordsCount = Object.keys(data.revisions || {}).length

  return {
    schema_version: 1,
    language: 'en',
    level,
    generated_at: generatedAt,
    stats: {
      lessons_count: lessons.length,
      chapters_count: chapterOrder.length,
      questions_count: questionsCount,
      exam_questions_count: exam.length,
      scenarios_count: scenarios.length,
      applications_count: applications.length,
      records_count: recordsCount,
    },
    lessons,
    exam,
    scenarios,
    applications,
  }
}

async function buildSqlite(dbPath, allBundle) {
  const tmpPath = `${dbPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  const db = new DatabaseSync(tmpPath)
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = DELETE;

      CREATE TABLE meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE levels (
        level TEXT PRIMARY KEY,
        lessons_count INTEGER NOT NULL,
        chapters_count INTEGER NOT NULL,
        questions_count INTEGER NOT NULL,
        exam_questions_count INTEGER NOT NULL,
        scenarios_count INTEGER NOT NULL,
        applications_count INTEGER NOT NULL,
        records_count INTEGER NOT NULL
      );

      CREATE TABLE lessons (
        slug TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        chapter_it TEXT NOT NULL,
        chapter_en TEXT NOT NULL,
        sort_order INTEGER NOT NULL,
        status TEXT NOT NULL,
        title_it TEXT NOT NULL,
        title_en TEXT NOT NULL,
        body_it TEXT NOT NULL,
        body_en TEXT NOT NULL,
        prerequisites_json TEXT NOT NULL,
        writing_json TEXT,
        application_json TEXT,
        FOREIGN KEY (level) REFERENCES levels(level)
      );

      CREATE TABLE questions (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        level TEXT NOT NULL,
        family TEXT,
        type TEXT NOT NULL,
        task TEXT,
        difficulty INTEGER,
        status TEXT NOT NULL,
        prompt TEXT NOT NULL,
        options_json TEXT,
        answer_index INTEGER,
        accept_json TEXT,
        wrong_token INTEGER,
        explanation_it TEXT NOT NULL,
        explanation_en TEXT NOT NULL,
        FOREIGN KEY (slug) REFERENCES lessons(slug)
      );

      CREATE TABLE exams (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        level TEXT NOT NULL,
        item_index INTEGER NOT NULL,
        scope TEXT NOT NULL,
        prompt TEXT NOT NULL,
        answer TEXT NOT NULL,
        alternative TEXT NOT NULL,
        feedback_it TEXT,
        feedback_en TEXT,
        FOREIGN KEY (slug) REFERENCES lessons(slug)
      );

      CREATE TABLE scenarios (
        id TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        slug TEXT NOT NULL,
        chapter_it TEXT NOT NULL,
        chapter_en TEXT NOT NULL,
        prompt TEXT NOT NULL,
        answer TEXT NOT NULL,
        alternative TEXT NOT NULL,
        explanation_it TEXT NOT NULL,
        explanation_en TEXT NOT NULL,
        FOREIGN KEY (slug) REFERENCES lessons(slug)
      );

      CREATE TABLE locales (
        lang TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        PRIMARY KEY (lang, key)
      );

      CREATE INDEX idx_lessons_level ON lessons(level, sort_order);
      CREATE INDEX idx_questions_slug ON questions(slug);
      CREATE INDEX idx_questions_level ON questions(level);
      CREATE INDEX idx_exams_slug ON exams(slug);
      CREATE INDEX idx_scenarios_level ON scenarios(level);
    `)

    const insertMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)')
    const insertLevel = db.prepare(
      'INSERT INTO levels (level, lessons_count, chapters_count, questions_count, exam_questions_count, scenarios_count, applications_count, records_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insertLesson = db.prepare(
      'INSERT INTO lessons (slug, level, chapter_it, chapter_en, sort_order, status, title_it, title_en, body_it, body_en, prerequisites_json, writing_json, application_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insertQuestion = db.prepare(
      'INSERT INTO questions (id, slug, level, family, type, task, difficulty, status, prompt, options_json, answer_index, accept_json, wrong_token, explanation_it, explanation_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insertExam = db.prepare(
      'INSERT INTO exams (id, slug, level, item_index, scope, prompt, answer, alternative, feedback_it, feedback_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insertScenario = db.prepare(
      'INSERT INTO scenarios (id, level, slug, chapter_it, chapter_en, prompt, answer, alternative, explanation_it, explanation_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insertLocale = db.prepare('INSERT INTO locales (lang, key, value) VALUES (?, ?, ?)')

    db.exec('BEGIN')
    try {
      const metaEntries = [
        ['schema_version', String(allBundle.schema_version)],
        ['language', allBundle.language],
        ['generated_at', allBundle.generated_at],
        ['levels_count', String(allBundle.stats.levels_count)],
        ['lessons_count', String(allBundle.stats.lessons_count)],
        ['questions_count', String(allBundle.stats.questions_count)],
        ['records_count', String(allBundle.stats.records_count)],
        ['repository', 'https://github.com/vesta-learning/poliglotta'],
      ]
      for (const [k, v] of metaEntries) insertMeta.run(k, v)

      for (const level of LEVELS) {
        const pkg = allBundle.levels[level]
        if (!pkg) continue
        const s = pkg.stats
        insertLevel.run(
          level,
          s.lessons_count,
          s.chapters_count,
          s.questions_count,
          s.exam_questions_count,
          s.scenarios_count,
          s.applications_count,
          s.records_count,
        )

        const appBySlug = new Map(pkg.applications.map((a) => [a.slug, a]))

        for (const lesson of pkg.lessons) {
          const app = appBySlug.get(lesson.slug) || null
          insertLesson.run(
            lesson.slug,
            level,
            lesson.chapter_it,
            lesson.chapter_en,
            lesson.order,
            lesson.status,
            lesson.title_it,
            lesson.title_en,
            lesson.body_it,
            lesson.body_en,
            JSON.stringify(lesson.prerequisites),
            lesson.writing ? JSON.stringify(lesson.writing) : null,
            app ? JSON.stringify(app) : null,
          )
          for (const q of lesson.questions) {
            insertQuestion.run(
              q.id,
              lesson.slug,
              level,
              q.family,
              q.type,
              q.task,
              q.difficulty,
              q.status,
              q.prompt,
              q.options ? JSON.stringify(q.options) : null,
              q.answer,
              q.accept ? JSON.stringify(q.accept) : null,
              q.wrong_token,
              q.explanation_it,
              q.explanation_en,
            )
          }
        }

        for (const ex of pkg.exam) {
          insertExam.run(
            ex.id,
            ex.slug,
            level,
            ex.index,
            ex.scope,
            ex.prompt,
            ex.answer,
            ex.alternative,
            ex.feedback_it,
            ex.feedback_en,
          )
        }

        for (const sc of pkg.scenarios) {
          insertScenario.run(
            sc.id,
            level,
            sc.slug,
            sc.chapter_it,
            sc.chapter_en,
            sc.prompt,
            sc.answer,
            sc.alternative,
            sc.explanation_it,
            sc.explanation_en,
          )
        }
      }

      for (const [lang, entries] of Object.entries(allBundle.locales)) {
        for (const [key, value] of Object.entries(entries)) {
          insertLocale.run(lang, key, String(value))
        }
      }

      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }

    db.exec('VACUUM')
  } finally {
    db.close()
  }
  await rename(tmpPath, dbPath)
}

async function fileEntry(outDir, filename, format, scope, lessonsCount, recordsCount, generatedAt) {
  const fullPath = join(outDir, filename)
  const buf = await readFile(fullPath)
  const info = await stat(fullPath)
  const sha256 = createHash('sha256').update(buf).digest('hex')
  return {
    filename,
    format,
    scope,
    size_bytes: info.size,
    sha256,
    lessons_count: lessonsCount,
    records_count: recordsCount,
    generated_at: generatedAt,
  }
}

function renderDownloadsPage({
  css,
  themeInit,
  manifest,
  allStats,
  course = 'en',
  courseTitle = 'English',
  rootPrefix = '..',
  courseOptions = [
    { value: 'index.html', label: '🇬🇧 English', selected: true },
    { value: 'de/index.html', label: '🇩🇪 Deutsch · German', selected: false },
  ],
  allJsonName = 'poliglotta-all.json',
  allSqliteName = 'poliglotta-all.sqlite',
}) {
  const githubSvg =
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/></svg>'
  const downloadSvg =
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg>'
  const datasetSvg =
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>'

  const allJson = manifest.files.find((f) => f.filename === allJsonName)
  const allSqlite = manifest.files.find((f) => f.filename === allSqliteName)
  const levelFiles = manifest.files.filter((f) => f.scope !== 'all')

  const dateTag = String(manifest.generated_at || new Date().toISOString()).slice(0, 10)
  const datedName = (filename) => filename.replace(/(\.(?:json|sqlite))$/i, `-${dateTag}$1`)

  const featuredFlipCard = (entry, title, desc, badge, schemaTitle, schemaBodyHtml, reverse = false) => {
    const dlName = datedName(entry.filename)
    return `<div class="dl-flip${reverse ? ' dl-flip-reverse' : ''}" data-flip-card>
      <div class="dl-flip-inner">
        <article class="dl-card dl-card-featured dl-flip-face dl-flip-front">
          <div class="dl-card-head">
            <div class="dl-card-head-left">
              <span class="dl-badge">${escapeHtml(badge)}</span>
            </div>
            <div class="dl-card-head-left">
              <button type="button" class="dl-flip-btn" data-flip-toggle aria-expanded="false">Schema ↻</button>
              <span class="dl-size">${escapeHtml(formatBytes(entry.size_bytes))}</span>
            </div>
          </div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(desc)}</p>
          <dl class="dl-meta">
            <div><dt>File</dt><dd><code>${escapeHtml(dlName)}</code></dd></div>
            <div><dt>Coverage</dt><dd>${formatNumber(entry.lessons_count)} lessons · ${formatNumber(entry.records_count)} records</dd></div>
            <div><dt>SHA-256</dt><dd><code>${escapeHtml(entry.sha256.slice(0, 12))}</code></dd></div>
          </dl>
          <a class="dl-btn dl-btn-primary" href="${escapeHtml(entry.filename)}" download="${escapeHtml(dlName)}">${downloadSvg}<span>Download ${escapeHtml(dlName)}</span></a>
        </article>
        <article class="dl-card dl-card-featured dl-flip-face dl-flip-back" inert aria-hidden="true">
          <div class="dl-card-head">
            <div class="dl-card-head-left">
              <span class="dl-badge">${escapeHtml(schemaTitle)}</span>
            </div>
            <div class="dl-card-head-left">
              <button type="button" class="dl-flip-btn" data-flip-toggle aria-expanded="true">← Back</button>
              <span class="dl-size">${escapeHtml(formatBytes(entry.size_bytes))}</span>
            </div>
          </div>
          <div class="dl-schema-body">${schemaBodyHtml}</div>
        </article>
      </div>
    </div>`
  }

  const levelCard = (entry) => {
    if (entry.upcoming) {
      return `<article class="dl-card dl-card-level dl-card-upcoming" data-level="${escapeHtml(entry.scope.toLowerCase())}">
        <div class="dl-card-head">
          <span class="dl-level">${escapeHtml(entry.scope)}</span>
          <span class="dl-size">Coming soon</span>
        </div>
        <div class="dl-level-counts">0 lessons · 0 records</div>
        <div class="dl-hash">Dataset not yet available for ${escapeHtml(courseTitle)}.</div>
        <button type="button" class="dl-btn" disabled>Coming soon</button>
      </article>`
    }
    const dlFile = datedName(entry.filename)
    return `<article class="dl-card dl-card-level" data-level="${escapeHtml(entry.scope.toLowerCase())}">
      <div class="dl-card-head">
        <span class="dl-level">${escapeHtml(entry.scope)}</span>
        <span class="dl-size">${escapeHtml(formatBytes(entry.size_bytes))}</span>
      </div>
      <div class="dl-level-counts">${formatNumber(entry.lessons_count)} lessons · ${formatNumber(entry.records_count)} records</div>
      <div class="dl-hash"><code>${escapeHtml(dlFile)}</code> · sha256 <code>${escapeHtml(entry.sha256.slice(0, 12))}</code></div>
      <a class="dl-btn" href="${escapeHtml(entry.filename)}" download="${escapeHtml(dlFile)}">${downloadSvg}<span>Download ${escapeHtml(entry.scope)} JSON</span></a>
    </article>`
  }

  const jsonSnippet = JSON.stringify({
    schema_version: 1,
    language: course,
    generated_at: manifest.generated_at,
    stats: allStats,
    curriculum: [],
    locales: {},
    levels: { A1: { lessons: [], exam: [], scenarios: [], applications: [] } },
  }, null, 2)
  const sqliteSnippet = `SELECT value AS schema_version
FROM meta
WHERE key = 'schema_version';

SELECT level, COUNT(*) AS lessons
FROM lessons
GROUP BY level
ORDER BY level;`

  const pageCss = `
.dl-hero {
  padding-block: 1rem 1.75rem;
  border-bottom: 1px solid var(--rule);
  margin-bottom: 2rem;
}
.dl-eyebrow {
  font-size: 0.82rem;
  font-weight: 650;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 0.5rem;
}
.dl-hero h1 {
  font: normal clamp(2.1rem, 4.5vw, 3.25rem)/1.08 var(--font-serif);
  letter-spacing: -0.03em;
  margin: 0 0 0.75rem;
}
.dl-hero p {
  margin: 0;
  max-width: 64ch;
  color: var(--muted);
  font-size: 1.05rem;
}
.dl-stats-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: 1.1rem;
}
.dl-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  font-weight: 550;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 999px;
  padding: 0.28rem 0.75rem;
}
.dl-section {
  margin-bottom: 2.5rem;
}
.dl-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}
.dl-section h2 {
  font: normal 1.65rem/1.2 var(--font-serif);
  letter-spacing: -0.02em;
  margin: 0;
}
.dl-section-sub {
  color: var(--muted);
  font-size: 0.92rem;
  margin: 0;
}
.dl-featured-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.1rem;
}
.dl-levels-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}
.dl-card-head-left {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}
.dl-featured-grid {
  align-items: stretch;
}
.dl-flip {
  display: grid;
  height: 100%;
  perspective: 1400px;
  cursor: pointer;
}
.dl-flip-inner {
  display: grid;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform 0.45s cubic-bezier(0.22, 0.8, 0.25, 1);
}
.dl-flip.is-flipped .dl-flip-inner {
  transform: rotateY(180deg);
}
.dl-flip-reverse.is-flipped .dl-flip-inner {
  transform: rotateY(-180deg);
}
.dl-flip-front {min-height:26rem;height:100%}
.dl-flip:not(.is-flipped) .dl-flip-back {height:0;min-height:0;overflow:hidden;padding-block:0;border:0}
.dl-flip.is-flipped .dl-flip-back {min-height:31rem;height:100%}
.dl-course-select {
  width: auto;
  min-height: 2.2rem;
  padding: 0.25rem 0.65rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--card);
  color: var(--ink);
  font: 600 0.86rem/1.2 var(--font-sans);
}
.dl-flip-face {
  grid-area: 1 / 1;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}
.dl-flip-back {
  transform: rotateY(180deg);
  pointer-events: none;
}
.dl-flip-reverse .dl-flip-back {
  transform: rotateY(-180deg);
}
.dl-flip.is-flipped .dl-flip-front {
  pointer-events: none;
}
.dl-flip.is-flipped .dl-flip-back {
  pointer-events: auto;
}
.dl-flip-btn {
  appearance: none;
  font: 600 0.78rem var(--font-sans);
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 999px;
  padding: 0.24rem 0.65rem;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.dl-flip-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--surface-hover);
}
.dl-schema-body {
  display: grid;
  gap: 0.5rem;
  font-size: 0.84rem;
  min-width:0;
  grid-template-columns:minmax(0,1fr);
  overflow-wrap:anywhere;
}
.dl-card-level.is-highlighted {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.dl-level-current {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--accent);
}
.dl-card {
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.75rem;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.dl-card-featured {
  padding: 1.25rem 1.35rem;
  gap: 1.1rem;
  justify-content:space-between;
}
.dl-card-head {
  flex-wrap:wrap;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.dl-badge {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--accent);
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 999px;
  padding: 0.2rem 0.65rem;
}
.dl-level {
  font: italic 1.8rem/1 var(--font-serif);
  color: var(--accent);
}
.dl-size {
  font: 600 0.85rem var(--font-mono);
  color: var(--muted);
}
.dl-card h3 {
  font: 650 1.2rem/1.25 var(--font-sans);
  margin: 0;
}
.dl-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.94rem;
}
.dl-meta {
  margin: 0;
  padding: 0.75rem 0;
  border-block: 1px solid var(--rule);
  display: grid;
  gap: 0.4rem;
  font-size: 0.87rem;
}
.dl-meta > div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.dl-meta dt {
  color: var(--muted);
  font-weight: 550;
}
.dl-meta dd {
  margin: 0;
  color: var(--ink);
  text-align: end;
}
.dl-level-counts {
  font-size: 0.92rem;
  font-weight: 550;
  color: var(--ink);
}
.dl-hash {
  font-size: 0.8rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}
.dl-btn {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 2.65rem;
  padding: 0.55rem 0.95rem;
  border-radius: 0.5rem;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  font: 600 0.9rem var(--font-sans);
  text-decoration: none;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.dl-btn svg {
  width: 1.05rem;
  height: 1.05rem;
  flex-shrink: 0;
}
.dl-btn:hover {
  background: var(--surface-hover);
  border-color: var(--accent);
  color: var(--accent);
}
.dl-btn-primary {
  background: var(--ink);
  color: var(--paper);
  border-color: var(--ink);
}
.dl-btn-primary:hover {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}
:root[data-theme='night'] .dl-btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #141c2a;
}
:root[data-theme='night'] .dl-btn-primary:hover {
  background: #ffb9a2;
  border-color: #ffb9a2;
  color: #141c2a;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']):not([data-theme='paper']) .dl-btn-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #141c2a;
  }
  :root:not([data-theme='light']):not([data-theme='paper']) .dl-btn-primary:hover {
    background: #ffb9a2;
    border-color: #ffb9a2;
    color: #141c2a;
  }
}
.dl-guide-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.1rem;
}
.dl-guide-card {
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 0.75rem;
  padding: 1.35rem;
}
.dl-guide-card h3 {
  font: normal 1.25rem/1.25 var(--font-serif);
  margin: 0 0 0.65rem;
}
.dl-guide-card p {
  margin: 0 0 0.75rem;
  color: var(--muted);
  font-size: 0.93rem;
}
.dl-guide-card ul,
.dl-guide-card ol {
  margin: 0;
  padding-inline-start: 1.25rem;
  display: grid;
  gap: 0.45rem;
  font-size: 0.92rem;
}
.dl-guide-card a {
  color: var(--accent);
  text-underline-offset: 0.2em;
}
code {
  font-family: var(--font-mono);
  font-size: 0.88em;
  background: var(--surface);
  padding: 0.1rem 0.35rem;
  border-radius: 0.28rem;
}
pre {
  margin: 0.75rem 0 0;
  padding: 0.9rem 1rem;
  border-radius: 0.55rem;
  background: var(--surface);
  border: 1px solid var(--rule);
  overflow-x: auto;
  font: 0.82rem/1.5 var(--font-mono);
  color: var(--ink);
}
pre code {
  background: transparent;
  padding: 0;
  font-size: inherit;
}
.dl-table-wrap {
  overflow-x: auto;
  margin-top: 0.5rem;
}
.dl-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
.dl-table th,
.dl-table td {
  text-align: start;
  padding: 0.5rem 0.65rem;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
.dl-table th {
  color: var(--muted);
  font-weight: 600;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.dl-table td:first-child code {
  white-space: nowrap;
}
.dl-card-upcoming {
  opacity: 0.62;
}
.dl-btn:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}
.dl-btn:disabled:hover {
  background: var(--surface);
  border-color: var(--rule);
  color: var(--ink);
}
@media (max-width: 58rem) {
  .dl-featured-grid,
  .dl-guide-grid {
    grid-template-columns: 1fr;
  }
  .dl-levels-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 36rem) {
  .dl-levels-grid {
    grid-template-columns: 1fr;
  }
}
`

  const themeScript = `(function () {
  var btn = document.getElementById('theme-toggle')
  if (!btn) return
  var key = 'polyglotta.reading.v1'
  var system = matchMedia('(prefers-color-scheme: dark)')
  function readSettings() {
    var s = {}
    try { s = JSON.parse(localStorage.getItem(key) || 'null') || {} } catch (e) {}
    if (location.protocol === 'file:' && window.name.indexOf('poliglotta:') === 0) {
      try {
        var w = JSON.parse(window.name.slice(11)) || {}
        if (w.theme) s.theme = w.theme
      } catch (e) {}
    }
    return s
  }
  var settings = readSettings()
  function isNight() {
    var t = settings.theme || 'auto'
    return t === 'night' || (t !== 'light' && t !== 'paper' && system.matches)
  }
  function apply() {
    var night = isNight()
    document.documentElement.dataset.theme = settings.theme === 'paper' ? 'paper' : night ? 'night' : 'light'
    btn.textContent = night ? '☀' : '☾'
    var label = night ? 'Light theme' : 'Dark theme'
    btn.setAttribute('aria-label', label)
    btn.title = label
  }
  apply()
  btn.addEventListener('click', function () {
    settings.theme = isNight() ? 'light' : 'night'
    apply()
    try { localStorage.setItem(key, JSON.stringify(settings)) } catch (e) {}
    if (location.protocol === 'file:') {
      try {
        var prev = window.name.indexOf('poliglotta:') === 0 ? JSON.parse(window.name.slice(11)) || {} : {}
        prev.theme = settings.theme
        window.name = 'poliglotta:' + JSON.stringify(prev)
      } catch (e) {}
    }
  })
  window.addEventListener('storage', function () { settings = readSettings(); apply() })
  window.addEventListener('pageshow', function () { settings = readSettings(); apply() })

  document.querySelectorAll('[data-flip-card]').forEach(function (card) {
    var front = card.querySelector('.dl-flip-front')
    var back = card.querySelector('.dl-flip-back')
    function toggle() {
      var flipped = card.classList.toggle('is-flipped')
      front.inert=flipped
      back.inert=!flipped
      ;(flipped?back:front).querySelector('button').focus({preventScroll:true})
      if (front) front.setAttribute('aria-hidden', String(flipped))
      if (back) back.setAttribute('aria-hidden', String(!flipped))
      card.querySelectorAll('[data-flip-toggle]').forEach(function (b) {
        b.setAttribute('aria-expanded', String(flipped))
      })
    }
    card.addEventListener('click', function (e) {
      if (e.target.closest('a, button, code, pre')) return
      if (window.getSelection && window.getSelection().toString()) return
      toggle()
    })
    card.querySelectorAll('[data-flip-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation()
        toggle()
      })
    })
  })

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy-code]')
    if (!btn) return
    e.stopPropagation()
    var wrap = btn.closest('.code-copy-wrap')
    var codeEl = wrap && wrap.querySelector('pre code')
    if (!codeEl) return
    var text = codeEl.textContent || ''
    var done = function () {
      btn.textContent = 'Copied!'
      btn.classList.add('is-copied')
      setTimeout(function () {
        btn.textContent = 'Copy'
        btn.classList.remove('is-copied')
      }, 1500)
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {})
    }
  })

  try {
    var levelParam = (new URLSearchParams(location.search).get('level') || '').toLowerCase()
    if (levelParam) {
      var target = document.querySelector('.dl-card-level[data-level="' + levelParam + '"]')
      if (target) {
        target.classList.add('is-highlighted')
        var badge = document.createElement('span')
        badge.className = 'dl-level-current'
        badge.textContent = 'Current level'
        var counts = target.querySelector('.dl-level-counts')
        if (counts) target.insertBefore(badge, counts)
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  } catch (e) {}
})()`

  const jsonSchemaHtml = `${codePreview(jsonSnippet, 'json')}`

  const sqliteSchemaHtml = `<div class="dl-table-wrap"><table class="dl-table"><thead><tr><th>Table</th><th>Key columns</th></tr></thead><tbody>
    <tr><td><code>meta</code></td><td><code>key</code>, <code>value</code> (includes <code>schema_version</code>)</td></tr>
    <tr><td><code>levels</code></td><td><code>level</code>, <code>lessons_count</code>, <code>questions_count</code>, <code>records_count</code></td></tr>
    <tr><td><code>lessons</code></td><td><code>slug</code>, <code>level</code>, <code>chapter_it</code>, <code>title_it</code>, <code>title_en</code>, <code>body_it</code>, <code>body_en</code></td></tr>
    <tr><td><code>questions</code></td><td><code>id</code>, <code>slug</code>, <code>level</code>, <code>type</code>, <code>prompt</code>, <code>options_json</code>, <code>accept_json</code></td></tr>
    <tr><td><code>exams</code></td><td><code>id</code>, <code>slug</code>, <code>level</code>, <code>scope</code>, <code>prompt</code>, <code>answer</code>, <code>alternative</code></td></tr>
    <tr><td><code>scenarios</code></td><td><code>id</code>, <code>level</code>, <code>slug</code>, <code>chapter_it</code>, <code>prompt</code>, <code>answer</code></td></tr>
    <tr><td><code>locales</code></td><td><code>lang</code>, <code>key</code>, <code>value</code></td></tr>
  </tbody></table></div><p>Open with <code>sqlite3 ${escapeHtml(datedName(allSqliteName))}</code>, then run</p>${codePreview(sqliteSnippet, 'sql')}`

  const selectOptsHtml = courseOptions
    .map((o) => `<option value="${escapeHtml(o.value)}"${o.selected ? ' selected' : ''}>${escapeHtml(o.label)}</option>`)
    .join('\n        ')

  const activeLevelsCount = levelFiles.filter((f) => !f.upcoming).length

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Poliglotta · ${escapeHtml(courseTitle)} Downloads &amp; Open Dataset</title>
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(rootPrefix)}/favicon.svg">
  <style>${css}\n${pageCss}</style>
  <script>${themeInit}</script>
</head>
<body>
  <header>
    <a class="logo" href="${escapeHtml(rootPrefix)}/index.html">${LOGO_INNER}</a>
    <span class="crumb" aria-hidden="true">/</span>
    <span class="crumb-current" aria-current="page">Downloads</span>
    <div class="header-controls">
      <select class="dl-course-select" aria-label="Select course dataset" onchange="location.href=this.value">
        ${selectOptsHtml}
      </select>
    </div>
  </header>
  <div class="floating-controls">
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Toggle theme">☾</button>
  </div>

  <main>
    <section class="dl-hero">
      <div class="dl-eyebrow">Open Dataset · Schema v1</div>
      <h1>${escapeHtml(courseTitle)} · Downloads</h1>
      <div class="dl-stats-strip">
        <span class="dl-pill">${activeLevelsCount} of 6 CEFR levels</span>
        <span class="dl-pill">${formatNumber(allStats.lessons_count)} lessons</span>
        <span class="dl-pill">${formatNumber(allStats.questions_count)} practice questions</span>
        <span class="dl-pill">${formatNumber(allStats.records_count)} reviewable records</span>
        <span class="dl-pill">${formatNumber(allStats.locales_count)} UI locales</span>
      </div>
    </section>

    <section class="dl-section" aria-labelledby="full-packages-heading">
      <div class="dl-section-head">
        <h2 id="full-packages-heading">Full Corpus</h2>
      </div>
      <div class="dl-featured-grid">
        ${featuredFlipCard(
          allJson,
          'Full Corpus JSON',
          `All available ${courseTitle} levels, lessons, exercises, and UI locales in one versioned JSON file.`,
          'JSON',
          'JSON Schema',
          jsonSchemaHtml,
        )}
        ${featuredFlipCard(
          allSqlite,
          'Full SQLite Dump',
          'Normalized SQLite 3 database with meta.schema_version = 1, ready for sqlite3, DB Browser, Python, or Datasette.',
          'SQLite 3',
          'SQLite Table Schema',
          sqliteSchemaHtml,
          true,
        )}
      </div>
    </section>

    <section class="dl-section" aria-labelledby="per-level-heading">
      <div class="dl-section-head">
        <h2 id="per-level-heading">Levels</h2>
      </div>
      <div class="dl-levels-grid">
        ${levelFiles.map(levelCard).join('\n        ')}
      </div>
    </section>

    <section class="dl-section" aria-labelledby="structure-guide-heading">
      <div class="dl-section-head">
        <h2 id="structure-guide-heading">Repository &amp; Contributing</h2>
      </div>

      <div class="dl-guide-grid">
        <article class="dl-guide-card">
          <h3>Repository Organization</h3>
          <p>Source content is plain text and JSON so every edit can be reviewed cleanly in Git:</p>
          <ul>
            <li><code>content/${escapeHtml(course)}/</code> — lessons, explanations, and exercise pools.</li>
            <li><code>sources/${escapeHtml(course)}/</code> — curriculum cards, practice banks, applications, exams, and scenarios.</li>
            <li><code>locales/</code> — Interface strings for all ${formatNumber(allStats.locales_count)} supported UI languages.</li>
          </ul>
        </article>

        <article class="dl-guide-card">
          <h3>Contributing via Pull Request</h3>
          <p>Found a typo, an unclear explanation, or want to add a translation?</p>
          <ol>
            <li>Fork <a href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">github.com/vesta-learning/poliglotta</a> and create a branch.</li>
            <li>Edit the source files under <code>content/${escapeHtml(course)}/</code>, <code>sources/${escapeHtml(course)}/</code>, or <code>locales/</code>.</li>
            <li>Run <code>npm run studio</code> and the test suite, then open a PR with a clear description.</li>
          </ol>
        </article>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="footer-links">
      <a class="footer-link" href="https://github.com/vesta-learning/poliglotta" target="_blank" rel="noopener noreferrer">${githubSvg}<span>Poliglotta · GitHub</span></a>
      <a class="footer-link" href="https://github.com/vesta-learning/poliglotta/tree/main/content" target="_blank" rel="noopener noreferrer">${datasetSvg}<span>Dataset &amp; source (GitHub)</span></a>
    </div>
  </footer>

  <script>${themeScript}</script>
</body>
</html>
`
}

export async function exportDatasets(root = '.') {
  const baseDir = resolve(root)
  const distDir = join(baseDir, 'dist')
  const outDir = join(distDir, 'downloads')
  await mkdir(outDir, { recursive: true })

  const generatedAt = new Date().toISOString()
  const levels = {}
  let curriculum = []

  for (const level of LEVELS) {
    const htmlPath = join(distDir, 'en', level.toLowerCase(), 'index.html')
    const html = await readFile(htmlPath, 'utf8')
    const data = extractEmbeddedData(html, htmlPath)
    if (!curriculum.length && Array.isArray(data.curriculum)) {
      curriculum = data.curriculum
    }
    levels[level] = normalizeLevel(level, data, generatedAt)
  }

  const localesDir = join(baseDir, 'locales')
  const locales = {}
  for (const file of (await readdir(localesDir)).sort()) {
    if (/^[a-z]{2}\.json$/.test(file)) {
      locales[file.slice(0, 2)] = JSON.parse(await readFile(join(localesDir, file), 'utf8'))
    }
  }

  const totalLessons = LEVELS.reduce((sum, l) => sum + levels[l].stats.lessons_count, 0)
  const totalQuestions = LEVELS.reduce((sum, l) => sum + levels[l].stats.questions_count, 0)
  const totalExam = LEVELS.reduce((sum, l) => sum + levels[l].stats.exam_questions_count, 0)
  const totalScenarios = LEVELS.reduce((sum, l) => sum + levels[l].stats.scenarios_count, 0)
  const totalApplications = LEVELS.reduce((sum, l) => sum + levels[l].stats.applications_count, 0)
  const totalRecords = LEVELS.reduce((sum, l) => sum + levels[l].stats.records_count, 0)

  const allBundle = {
    schema_version: 1,
    language: 'en',
    generated_at: generatedAt,
    stats: {
      levels_count: LEVELS.length,
      lessons_count: totalLessons,
      questions_count: totalQuestions,
      exam_questions_count: totalExam,
      scenarios_count: totalScenarios,
      applications_count: totalApplications,
      records_count: totalRecords,
      locales_count: Object.keys(locales).length,
    },
    curriculum,
    locales,
    levels,
  }

  for (const level of LEVELS) {
    const filename = `poliglotta-en-${level.toLowerCase()}.json`
    await writeFile(join(outDir, filename), JSON.stringify(levels[level], null, 2) + '\n', 'utf8')
  }

  await writeFile(join(outDir, 'poliglotta-all.json'), JSON.stringify(allBundle, null, 2) + '\n', 'utf8')
  await buildSqlite(join(outDir, 'poliglotta-all.sqlite'), allBundle)

  const files = [
    await fileEntry(outDir, 'poliglotta-all.json', 'json', 'all', totalLessons, totalRecords, generatedAt),
    await fileEntry(outDir, 'poliglotta-all.sqlite', 'sqlite', 'all', totalLessons, totalRecords, generatedAt),
  ]
  for (const level of LEVELS) {
    const filename = `poliglotta-en-${level.toLowerCase()}.json`
    const s = levels[level].stats
    files.push(await fileEntry(outDir, filename, 'json', level, s.lessons_count, s.records_count, generatedAt))
  }

  const manifest = {
    schema_version: 1,
    generated_at: generatedAt,
    files,
  }
  await writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')

  const readUi = (file) => readFile(join(baseDir, 'scripts/ui', file), 'utf8')
  const css = [await readUi('tokens.css'), await readUi('shell.css'), await readUi('controls.css'), await readUi('components.css'), await readUi('code-preview.css')].join('\n')
  const themeInit = (await readUi('theme-init.js')).trim()
  const html = renderDownloadsPage({ css, themeInit, manifest, allStats: allBundle.stats })
  await writeFile(join(outDir, 'index.html'), html, 'utf8')

  const germanDir = join(outDir, 'de')
  await mkdir(germanDir, { recursive: true })
  const deLessons = LESSONS.map((l, idx) => ({
    slug: l.id,
    chapter_it: l.titleIt || l.titleEn || l.id,
    chapter_en: l.titleEn || l.titleIt || l.id,
    order: idx + 1,
    status: 'preview',
    title_it: l.titleIt || '',
    title_en: l.titleEn || '',
    body_it: l.explanationIt || '',
    body_en: l.explanationEn || '',
    prerequisites: [],
    writing: null,
    questions: [
      {
        id: `${l.id}-q1`,
        family: l.id,
        type: 'mcq',
        task: 'choice',
        difficulty: 1,
        status: 'preview',
        prompt: l.question || '',
        options: Array.isArray(l.options) ? l.options : [],
        answer: l.answer ?? '',
        accept: null,
        wrong_token: null,
        explanation_it: l.explanationIt || '',
        explanation_en: l.explanationEn || '',
      },
    ],
  }))
  const deA1Payload = {
    schema_version: 1,
    language: 'de',
    level: 'A1',
    generated_at: generatedAt,
    stats: {
      lessons_count: deLessons.length,
      chapters_count: deLessons.length,
      questions_count: deLessons.length,
      exam_questions_count: 0,
      scenarios_count: 0,
      applications_count: 0,
      records_count: deLessons.length * 2,
    },
    lessons: deLessons,
    exam: [],
    scenarios: [],
    applications: [],
  }
  const deA1File = 'poliglotta-de-a1.json'
  await writeFile(join(germanDir, deA1File), JSON.stringify(deA1Payload, null, 2) + '\n', 'utf8')
  const deAllBundle = {
    schema_version: 1,
    language: 'de',
    generated_at: generatedAt,
    stats: {
      levels_count: 1,
      lessons_count: deLessons.length,
      questions_count: deLessons.length,
      exam_questions_count: 0,
      scenarios_count: 0,
      applications_count: 0,
      records_count: deLessons.length * 2,
      locales_count: Object.keys(locales).length,
    },
    curriculum: deLessons.map((l, idx) => ({ level: 'A1', order: idx + 1, slug: l.slug, chapter: l.chapter_it })),
    locales,
    levels: { A1: deA1Payload },
  }
  await writeFile(join(germanDir, 'poliglotta-de-all.json'), JSON.stringify(deAllBundle, null, 2) + '\n', 'utf8')
  await buildSqlite(join(germanDir, 'poliglotta-de-all.sqlite'), deAllBundle)
  const deFiles = [
    await fileEntry(germanDir, 'poliglotta-de-all.json', 'json', 'all', deLessons.length, deLessons.length * 2, generatedAt),
    await fileEntry(germanDir, 'poliglotta-de-all.sqlite', 'sqlite', 'all', deLessons.length, deLessons.length * 2, generatedAt),
    await fileEntry(germanDir, deA1File, 'json', 'A1', deLessons.length, deLessons.length * 2, generatedAt),
    ...LEVELS.slice(1).map((lvl) => ({
      filename: `poliglotta-de-${lvl.toLowerCase()}.json`,
      format: 'json',
      scope: lvl,
      size_bytes: 0,
      sha256: '',
      lessons_count: 0,
      records_count: 0,
      generated_at: generatedAt,
      upcoming: true,
    })),
  ]
  const deManifest = { schema_version: 1, generated_at: generatedAt, files: deFiles }
  const deHtml = renderDownloadsPage({
    css,
    themeInit,
    manifest: deManifest,
    allStats: deAllBundle.stats,
    course: 'de',
    courseTitle: 'German',
    rootPrefix: '../..',
    courseOptions: [
      { value: '../index.html', label: '🇬🇧 English', selected: false },
      { value: 'index.html', label: '🇩🇪 Deutsch · German', selected: true },
    ],
    allJsonName: 'poliglotta-de-all.json',
    allSqliteName: 'poliglotta-de-all.sqlite',
  })
  await writeFile(join(germanDir, 'index.html'), deHtml, 'utf8')
  return manifest
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = await exportDatasets('.')
  console.log(
    `Datasets → dist/downloads/ (${manifest.files.length} packages, ${manifest.files[0].lessons_count} lessons, ${manifest.files[0].records_count} records)`,
  )
}
