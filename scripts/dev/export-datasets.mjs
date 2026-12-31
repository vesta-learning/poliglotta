import {codePreview} from '../ui/code-preview.mjs'
import {LESSONS} from '../landing/german-preview.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { LOGO_INNER } from '../ui/brand.mjs'
import { buildSiteFooterLinks, escapeHtml, ICONS, renderFooterHtml } from '../ui/html.mjs'
import { emitMinifiedCssAsset, minifyCssInline, readSharedUiCss } from '../ui/assets.mjs'
import { DOWNLOAD_LANGUAGE_SCRIPT } from './downloads-language.mjs'
import { THEME_TOGGLE_SCRIPT } from '../ui/page-shell.mjs'

import {gzipSync} from 'node:zlib'

async function compressedFiles(dir, entries) {
  const files = []
  for (const entry of entries.filter(file => !file.upcoming)) {
    const filename = entry.filename + '.gz'
    await writeTextAtomic(join(dir, filename), gzipSync(await readFile(join(dir, entry.filename)), {level: 9}))
    files.push(await fileEntry(dir, filename, entry.format + '.gz', entry.scope,
      entry.lessons_count, entry.records_count, entry.generated_at))
  }
  return files
}

async function writeTextAtomic(path, content) {
  const temp = `${path}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`
  await writeFile(temp, content, 'utf8')
  await rename(temp, path)
}

async function writeJsonAtomic(path, payload) {
  await writeTextAtomic(path, JSON.stringify(payload))
}

/**
 * Escapes a single value according to RFC 4180 CSV rules.
 * Quotes fields containing commas, double quotes, CR, or LF and doubles internal quotes.
 */
export function escapeCsvField(value) {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Serializes headers and row arrays into an RFC 4180 CSV document with CRLF line endings.
 */
export function toCsv(headers, rows) {
  const lines = [headers.map(escapeCsvField).join(',')]
  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(','))
  }
  return `${lines.join('\r\n')}\r\n`
}

const credits = {
  license: 'CC-BY-4.0',
  attribution: 'Poliglotta',
  repository: 'https://github.com/vesta-learning/poliglotta',
}
function datasetCsv(headers, rows) {
  return toCsv([...headers, 'license', 'attribution'], rows.map(row => [...row, credits.license, credits.attribution]))
}

function buildCsvExports(allBundle) {
  const lessonHeaders = [
    'level',
    'order',
    'slug',
    'chapter_it',
    'chapter_en',
    'status',
    'title_it',
    'title_en',
    'body_it',
    'body_en',
  ]
  const questionHeaders = [
    'id',
    'level',
    'slug',
    'type',
    'family',
    'task',
    'difficulty',
    'status',
    'prompt',
    'options_json',
    'answer',
    'accept_json',
    'explanation_it',
    'explanation_en',
  ]
  const lessonRows = []
  const questionRows = []
  for (const level of LEVELS) {
    const pkg = allBundle.levels[level]
    if (!pkg) continue
    for (const lesson of pkg.lessons) {
      lessonRows.push([
        level,
        lesson.order,
        lesson.slug,
        lesson.chapter_it,
        lesson.chapter_en,
        lesson.status,
        lesson.title_it,
        lesson.title_en,
        lesson.body_it,
        lesson.body_en,
      ])
      for (const q of lesson.questions) {
        questionRows.push([
          q.id,
          level,
          lesson.slug,
          q.type,
          q.family ?? '',
          q.task ?? '',
          q.difficulty ?? '',
          q.status,
          q.prompt,
          q.options ? JSON.stringify(q.options) : '',
          q.answer ?? '',
          q.accept ? JSON.stringify(q.accept) : '',
          q.explanation_it,
          q.explanation_en,
        ])
      }
    }
  }
  return {
    lessonsCsv: datasetCsv(lessonHeaders, lessonRows),
    questionsCsv: datasetCsv(questionHeaders, questionRows),
    lessonsCount: lessonRows.length,
    questionsCount: questionRows.length,
  }
}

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

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const formatNumber = (n) => Number(n).toLocaleString('en-US')

import {readStudioData} from './read-studio-data.mjs'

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
    items.forEach(([prompt, answer, ...alternatives], index) => {
      const id = `${slug}-exam-${index}`
      const fb = data.feedback?.[id] || null
      exam.push({
        id,
        slug,
        index,
        scope: index < 2 ? 'chapter' : 'final',
        prompt,
        answer,
        alternative: alternatives[0] || null,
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
    ...credits,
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
        ...Object.entries(credits),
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
  sharedCssFile = '',
  pageCss = '',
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
  const githubSvg = ICONS.github
  const downloadSvg = ICONS.download
  const datasetSvg = ICONS.dataset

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
    ...credits,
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

  const themeScript = `${THEME_TOGGLE_SCRIPT};
(function () {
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
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }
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
    var status = wrap.querySelector('[data-copy-status]')
    if (!status) {
      status = document.createElement('span')
      status.setAttribute('data-copy-status', '')
      status.setAttribute('role', 'status')
      status.setAttribute('aria-live', 'polite')
      status.className = 'code-copy-status'
      wrap.appendChild(status)
    }
    var done = function () {
      var label = btn.dataset.copiedLabel || 'Copied!'
      btn.setAttribute('aria-label', label)
      btn.classList.add('is-copied')
      btn.classList.remove('is-copy-error')
      status.textContent = label
      setTimeout(function () {
        btn.setAttribute('aria-label', btn.dataset.copyLabel || 'Copy')
        btn.classList.remove('is-copied')
        status.textContent = ''
      }, 1500)
    }
    var fail = function () {
      var msg = btn.dataset.copyErrorLabel || 'Copy failed. Select the code and press Ctrl+C / Cmd+C.'
      btn.setAttribute('aria-label', msg)
      btn.classList.remove('is-copied')
      btn.classList.add('is-copy-error')
      status.textContent = msg
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fail)
    } else {
      fail()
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


  const canonicalPath = course === 'en' ? '/downloads/' : `/downloads/${course}/`
  const canonicalUrl = `https://poliglotta.org${canonicalPath}`
  const pageDesc = `Open ${courseTitle} dataset downloads (JSON, CSV, SQLite 3, gzip) from Poliglotta under CC BY 4.0.`

  return `<!doctype html>
<html lang="en" data-theme="night">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Poliglotta · ${escapeHtml(courseTitle)} Downloads &amp; Open Dataset</title>
  <meta name="description" content="${escapeHtml(pageDesc)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:title" content="Poliglotta · ${escapeHtml(courseTitle)} Downloads &amp; Open Dataset">
  <meta property="og:description" content="${escapeHtml(pageDesc)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(rootPrefix)}/favicon.svg">
  ${sharedCssFile ? `<link rel="stylesheet" href="${escapeHtml(rootPrefix)}/assets/${escapeHtml(sharedCssFile)}">` : ''}
  <style>${css}${pageCss ? `\n${pageCss}` : ''}</style>
  <script>${themeInit}</script>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>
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
  <div class="floating-controls"></div>

  <main id="main" tabindex="-1" data-mission data-course="${escapeHtml(course)}">
    <section class="dl-hero">
      <div class="dl-hero-heading">
        <h1>${escapeHtml(courseTitle)} · Downloads</h1>
        <div class="dl-eyebrow">Open Dataset · Schema v1</div>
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

  ${renderFooterHtml({
    links: buildSiteFooterLinks(rootPrefix, { downloadsHref: "index.html" }),
    rootPrefix,
  })}

  <script>${themeScript};${DOWNLOAD_LANGUAGE_SCRIPT}</script>
</body>
</html>
`
}

export async function exportDatasets(root = '.') {
  const baseDir = resolve(root)
  const distDir = join(baseDir, 'dist')
  const outDir = join(distDir, 'downloads')
  await mkdir(outDir, { recursive: true })

  const epoch = process.env.SOURCE_DATE_EPOCH
  const generatedAt = new Date(epoch === undefined ? Date.now() : Number(epoch) * 1000).toISOString()
  const levels = {}
  let curriculum = []

  for (const level of LEVELS) {
    const htmlPath = join(distDir, 'en', level.toLowerCase(), 'index.html')
    const data = readStudioData(htmlPath)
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
    ...credits,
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
    await writeJsonAtomic(join(outDir, filename), levels[level])
  }

  await writeJsonAtomic(join(outDir, 'poliglotta-all.json'), allBundle)
  await buildSqlite(join(outDir, 'poliglotta-all.sqlite'), allBundle)

  const enCsv = buildCsvExports(allBundle)
  await writeTextAtomic(join(outDir, 'poliglotta-en-lessons.csv'), enCsv.lessonsCsv)
  await writeTextAtomic(join(outDir, 'poliglotta-en-questions.csv'), enCsv.questionsCsv)

  const files = [
    await fileEntry(outDir, 'poliglotta-all.json', 'json', 'all', totalLessons, totalRecords, generatedAt),
    await fileEntry(outDir, 'poliglotta-all.sqlite', 'sqlite', 'all', totalLessons, totalRecords, generatedAt),
  ]
  for (const level of LEVELS) {
    const filename = `poliglotta-en-${level.toLowerCase()}.json`
    const s = levels[level].stats
    files.push(await fileEntry(outDir, filename, 'json', level, s.lessons_count, s.records_count, generatedAt))
  }

  const csvFiles = [
    await fileEntry(outDir, 'poliglotta-en-lessons.csv', 'csv', 'lessons', enCsv.lessonsCount, enCsv.lessonsCount, generatedAt),
    await fileEntry(outDir, 'poliglotta-en-questions.csv', 'csv', 'questions', enCsv.lessonsCount, enCsv.questionsCount, generatedAt),
  ]

  const manifest = {
    ...credits,
    schema_version: 1,
    generated_at: generatedAt,
    files,
    csv_files: csvFiles,
    compressed_files: await compressedFiles(outDir, [...files, ...csvFiles]),
  }
  await writeJsonAtomic(join(outDir, 'manifest.json'), manifest)

  const readUi = (file) => readFile(join(baseDir, 'scripts/ui', file), 'utf8')
  const sharedCss = await readSharedUiCss(baseDir)
  const sharedCssFile = await emitMinifiedCssAsset(baseDir, 'shared-ui', sharedCss)
  const css = await minifyCssInline(await readUi('code-preview.css'))
  const pageCss = await minifyCssInline(await readFile(join(baseDir, 'scripts/dev/downloads.css'), 'utf8'))
  const themeInit = [await readUi('theme-init.js'), await readUi('select-menu.js')].join(';\n')
  const html = renderDownloadsPage({ css, sharedCssFile, pageCss, themeInit, manifest, allStats: allBundle.stats })
  await writeTextAtomic(join(outDir, 'index.html'), html)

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
    ...credits,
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
  await writeJsonAtomic(join(germanDir, deA1File), deA1Payload)
  const deAllBundle = {
    ...credits,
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
  await writeJsonAtomic(join(germanDir, 'poliglotta-de-all.json'), deAllBundle)
  await buildSqlite(join(germanDir, 'poliglotta-de-all.sqlite'), deAllBundle)

  const deCsv = buildCsvExports(deAllBundle)
  await writeTextAtomic(join(germanDir, 'poliglotta-de-lessons.csv'), deCsv.lessonsCsv)
  await writeTextAtomic(join(germanDir, 'poliglotta-de-questions.csv'), deCsv.questionsCsv)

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
  const deCsvFiles = [
    await fileEntry(germanDir, 'poliglotta-de-lessons.csv', 'csv', 'lessons', deCsv.lessonsCount, deCsv.lessonsCount, generatedAt),
    await fileEntry(germanDir, 'poliglotta-de-questions.csv', 'csv', 'questions', deCsv.lessonsCount, deCsv.questionsCount, generatedAt),
  ]
  const deManifest = { ...credits, schema_version: 1, generated_at: generatedAt, files: deFiles,
    csv_files: deCsvFiles, compressed_files: await compressedFiles(germanDir, [...deFiles, ...deCsvFiles]) }
  await writeJsonAtomic(join(germanDir, 'manifest.json'), deManifest)
  const deHtml = renderDownloadsPage({
    css,
    sharedCssFile,
    pageCss,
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
  await writeTextAtomic(join(germanDir, 'index.html'), deHtml)
  return manifest
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manifest = await exportDatasets('.')
  console.log(
    `Datasets → dist/downloads/ (${manifest.files.length} packages, ${manifest.files[0].lessons_count} lessons, ${manifest.files[0].records_count} records)`,
  )
}
