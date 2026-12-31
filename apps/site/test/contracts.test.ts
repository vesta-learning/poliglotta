import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

describe('architectural contracts and invariants', () => {
  it('documents canonical page names, 5 decoupled layers, and role/agent invariants in docs/ARCHITECTURE.md', () => {
    const doc = read('docs/ARCHITECTURE.md')
    for (const heading of [
      '## 1. Canonical Page Names',
      '## 2. The 5 Decoupled Layers',
      '## 3. Hard Invariants',
      '## 4. Role & Agent Scope Contract Matrix',
      '## 5. API Contract Reference',
      '## 6. Status Ledger & Remaining Milestones',
    ]) {
      expect(doc).toContain(heading)
    }
    for (const page of ['Landing', 'Portal', 'Learning Path', 'Review / Admin Console']) {
      expect(doc).toContain(page)
    }
    const agents = read('AGENTS.md')
    expect(agents).toContain('docs/ARCHITECTURE.md')
  })

  it('keeps shared Design System CSS wired across Landing, Portal, Studio, and Downloads builds', () => {
    const components = read('scripts/ui/components.css')
    for (const selector of ['.pg-card', '.pg-pill', '.pg-kbd', '.pg-progress-track', '.pg-toast']) {
      expect(components).toContain(selector)
    }
    const htmlHelper = read('scripts/ui/html.mjs')
    for (const file of [
      'scripts/ui/tokens.css',
      'scripts/ui/shell.css',
      'scripts/ui/controls.css',
      'scripts/ui/components.css',
    ]) {
      expect(htmlHelper).toContain(file)
    }
    expect(htmlHelper).toContain('export const escapeHtml')
    expect(htmlHelper).toContain('export const ICONS')
    expect(htmlHelper).toContain('export function renderFooterHtml')
    for (const builder of [
      'scripts/studio/build.mjs',
      'scripts/landing/render.mjs',
      'scripts/dev/export-datasets.mjs',
    ]) {
      expect(read(builder), builder).toContain('readSharedUiCss')
    }
  })

  it('sorts stage chapters before numbering displayOrder and renders triple stages as 2+1 grid', () => {
    const stages = read('scripts/studio/stages.js')
    expect(stages).toContain('export function chapterStages(')
    expect(stages).toContain('entries.sort(')

    const client = read('scripts/studio/client.js')
    expect(client).toContain("import {chapterStages} from './stages.js'")
    expect(client).toContain('const stages=chapterStages(')
    expect(client).toContain('const displayOrder=stages.flatMap(')
    expect(client).toContain("isTriple&&idx===2?' span-two':''")

    const studioCss = read('scripts/studio/studio.css')
    expect(studioCss).toMatch(/\.chapters-grid\.triple\s*>\s*\.span-two\s*\{[^}]*grid-column:\s*span 2/)
  })

  it('enforces Word-like WYSIWYG editor, quick look-back, mandatory reason, unified submit, and no backup/draft banner', () => {
    const versions = read('scripts/studio/versions.js')
    expect(versions).toContain('function wysiwygToMarkdown(')
    expect(versions).toContain('function attachFieldTracker(')
    expect(versions).toContain('reason.required = true')
    expect(versions).toContain('editor-inline-title')
    expect(versions).toContain("title: 'Titolo'")
    expect(versions).toContain("prompt: 'Traccia'")
    expect(versions).toContain('↺ Riparti da questa versione')
    expect(versions).not.toContain('La bozza si salva nel browser')
    expect(versions).not.toContain('Backup e ripristino')

    const portal = read('scripts/studio/portal.js')
    expect(portal).toContain('+ Nuovo elemento')
    expect(portal).toContain('editor-fields.js')
    expect(portal).toContain('/items/new')

    const portalCss = read('scripts/studio/portal.css')
    expect(portalCss).toContain('@keyframes pg-border-flash')
    expect(portalCss.match(/^\.editor-grid\s*\{/gm) || []).toHaveLength(1)
    expect(portalCss.match(/^\.review-secondary\s*\{/gm) || []).toHaveLength(1)

    const schema = read('packages/schema/src/index.ts')
    expect(schema).toContain("type: z.literal('multi-gap')")
  })

  it('preserves active tab on language switch, gates Utenti to admin and moderator, renders 6 CEFR cards, and uses safe shortcuts', () => {
    const portal = read('scripts/studio/portal.js')
    expect(portal).toContain('function currentTabHash()')
    expect(portal).toContain('const ROLE_SECTIONS=')
    expect(portal).toContain('allTiles.filter(tile=>canAccess(tile.key))')
    expect(portal).toContain("moderator:['users','queue','contributions','tools']")
    expect(portal).toContain("['A1','A2','B1','B2','C1','C2'].map(renderLevel)")
    expect(portal).toContain("correct_verdicts)+Number(item.wrong_verdicts)>0")
    expect(portal).toContain("reliability_score")
    expect(portal).toContain("'/verdicts/confidence?'")
    expect(portal).toContain("'/api/review/verdict?'")
    const staffClient = read('scripts/ui/staff-page-client.js')
    const staffI18n = read('scripts/ui/staff-i18n.js')
    expect(staffClient).toContain('review-level-grid')
    expect(staffClient).toContain('queue-level')
    expect(staffI18n).toContain('Copertura revisione della coda:')
    expect(staffClient).not.toContain('innerHTML')
    const index = JSON.parse(read('dist/downloads/review-index.json'))
    expect(Object.keys(index).length).toBeGreaterThan(0)
    expect(new Set(Object.values(index))).toEqual(new Set(['A1','A2','B1','B2','C1','C2']))
    expect(index['de-pronouns']).toBe('A1')
    expect(read('dist/_headers')).toContain('/downloads/review-index.json\n  Access-Control-Allow-Origin: *')
    expect(portal).toContain("if(k==='g'&&currentConfirm)")
    expect(portal).toContain("else if(k==='x'&&currentWrong)")
    expect(portal).toContain("else if(k==='e'&&currentEdit)")
    expect(portal).toContain("else if(k>='1'&&k<='5'&&currentStatusSelect)")
    expect(portal).not.toContain('pierspadova@proton.me')
  })

  it('redirects local admin logout cleanly instead of halting on a dead-end message', () => {
    const server = read('scripts/studio/admin-server.mjs')
    const logoutBlock = server.slice(server.indexOf("if (post && path === '/logout')"), server.indexOf("if (path === '/verdicts'"))
    expect(logoutBlock).toContain('send(303)')
    expect(logoutBlock).not.toContain('Riavvia il server')
  })

  it('protects brand logo and floating language picker in RTL, localizes missing badges, and uses floating snackbar', () => {
    const shell = read('scripts/ui/shell.css')
    expect(shell).toMatch(/\.logo,\s*header strong\s*\{[^}]*direction:\s*ltr;[^}]*unicode-bidi:\s*isolate;/s)

    const controls = read('scripts/ui/controls.css')
    expect(controls).toMatch(/\.floating-controls \.language-picker input,\s*\.floating-controls \.language-options\s*\{[^}]*left:\s*0;/s)

    const langJs = read('scripts/landing/language.js')
    expect(langJs).toContain("fr:'Traduction manquante'")
    expect(langJs).not.toContain("· A1–C2")

    const client = read('scripts/studio/client.js')
    expect(client).toContain("noticeHost.className='lang-snackbar'")
    expect(client).toContain('document.body.append(noticeHost)')
    expect(client).not.toContain('main.before(noticeHost)')
    expect(client).not.toContain("add(mast,'div',t('level'),'meta')")
    expect(client).toContain("map-action-bar")
    expect(client).toContain("contribute-nav-btn")
    expect(client).toContain("function contribute()")
    expect(client).toContain("anki-flip-card")
  })

  it('unifies German and English on the same studio engine, preserves level on course switch, disables empty levels, and merges Studia/Riprendi', () => {
    const courses = read('scripts/ui/courses.mjs')
    expect(courses).toContain('COURSE_CATALOG')
    for (const code of ['en', 'de', 'it', 'es', 'fr', 'pt', 'ru', 'ja', 'zh']) {
      expect(courses).toContain(`code: '${code}'`)
    }
    expect(courses).toMatch(/code:\s*'en'[^}]*readyLevels:\s*\['a1',\s*'a2',\s*'b1',\s*'b2',\s*'c1',\s*'c2'\]/)
    expect(courses).toMatch(/code:\s*'de'[^}]*readyLevels:\s*\['a1'\]/)
    expect((courses.match(/ready:\s*false/g) || []).length).toBe(7)

    const render = read('scripts/landing/render.mjs')
    expect(render).toContain('renderCourseSwitcherHtml')
    expect(render).toContain('class="level-play"')
    expect(render).toContain('level-card is-disabled')
    expect(render).toContain('<button type="button" class="level-play" disabled')
    expect(render).toContain('?start=1')

    const progress = read('scripts/landing/progress.js')
    expect(progress).toContain("polyglotta.studio.de.")
    expect(progress).toContain("(totals[i]?Math.round(100*count/bar.max):0)+'%'")

    const build = read('scripts/studio/build.mjs')
    expect(build).toContain('buildGermanCourses')
    expect(build).toContain('renderStudioPage')

    const german = read('scripts/landing/german-preview.mjs')
    expect(german).toContain('export function buildGermanCourses(')
    expect(german).not.toContain('renderGermanPreview')

    const controls = read('scripts/ui/controls.css')
    expect(controls).not.toContain('.level-rails')

    const client = read('scripts/studio/client.js')
    expect(client).toContain('course-switcher')
    expect(client).toContain('targetCourse?.readyLevels?.includes(code)')
    expect(client).toContain("stage-play-btn")
    expect(client).toContain("chapter-title-btn")
    expect(client).toContain("params.get('start')==='1'")
    expect(client).toContain("scenario-card")
    expect(client).toContain("map-empty-card")
    expect(client).toContain("Situazione precedente")
    expect(client).toContain("Situazione successiva")
    expect(client).not.toContain('resumeBtn')
    expect(client).not.toContain('const nextLabel=')
    expect(client).not.toContain("prefs.className='prefs'")
    expect(courses).toContain('HSK 3.0 · 1–6')
  })

  it('includes rate limiting, health endpoint, auto cloud sync, global search, session banner, and rich content engine', () => {
    const rateLimit = read('apps/admin/src/rate-limit.ts')
    expect(rateLimit).toContain('checkRateLimit')
    expect(rateLimit).toContain('429')

    const adminIndex = read('apps/admin/src/index.ts')
    expect(adminIndex).toContain("path === '/api/health'")
    expect(adminIndex).toContain('applySecurityHeaders(')
    expect(adminIndex).toContain('checkRequestBodyLimit(')
    expect(adminIndex).toContain('checkRateLimit(')

    const secHeaders = read('apps/admin/src/lib/security-headers.ts')
    expect(secHeaders).toContain('X-Content-Type-Options')
    expect(secHeaders).toContain('Strict-Transport-Security')
    expect(secHeaders).toContain('Content-Security-Policy')

    const account = read('scripts/ui/account.js')
    expect(account).toContain('poliglotta:progress')
    expect(account).toContain('mergeMissingCloudKeys')
    expect(account).toContain('lastSyncAt')

    const rich = read('scripts/studio/rich-content.js')
    expect(rich).not.toContain('innerHTML')
    expect(rich).toContain('renderRichBlocks')
    expect(rich).toContain('createAudioButton')

    const client = read('scripts/studio/client.js')
    expect(client).toContain("import {renderRichBlocks, createAudioButton, setPronunciations} from './rich-content.js'")
    expect(client).toContain('function searchView()')
    expect(client).toContain('session-banner')
    expect(client).toContain("dispatchEvent(new Event('poliglotta:progress'))")

    const portal = read('scripts/studio/portal.js')
    expect(portal).toContain("import {renderRichBlocks} from './rich-content.js'")

    const modules = read('scripts/studio/level-modules.mjs')
    expect(modules).toContain('export function getLevelModules(')
    const hub = read('scripts/studio/level-hub.js')
    expect(hub).toContain('export function renderLevelHub(')
    expect(hub).toContain('export function renderVocabularyView(')
    expect(hub).toContain('export function renderListeningView(')
    expect(client).toContain("from './level-hub.js'")
    expect(client).toContain("from './ui-strings.js'")
    expect(client).toContain("from '../ui/storage.js'")
    expect(client).toContain("from '../ui/locales-meta.js'")
    expect(read('scripts/ui/controls.css')).not.toContain('.prefs-pill')
    expect(read('scripts/dev/downloads.css')).toContain('.dl-card-level[data-level]')
    expect(read('scripts/studio/page.html')).toContain('id="crumb-section"')
    expect(read('scripts/landing/render.mjs')).toContain("scripts/ui/select-menu.js")
    expect(read('scripts/landing/home.css')).not.toMatch(/^select\s*\{/m)
  })

  it('enforces single-source CEFR tokens, unified select CSS, licensing, and course provenance docs', () => {
    const tokens = read('scripts/ui/tokens.css')
    const astro = read('apps/site/src/stili/globale.css')
    const components = read('scripts/ui/components.css')
    for (const lvl of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
      expect(tokens).toContain(`--cefr-${lvl}:`)
      expect(astro).toContain(`--cefr-${lvl}:`)
      expect(components).toContain(`[data-level='${lvl}' i] { --cefr-color: var(--cefr-${lvl}); }`)
    }
    expect(read('scripts/landing/home.css')).not.toMatch(/--cefr-color\s*:\s*#/i)
    expect(read('scripts/studio/portal.css')).not.toMatch(/--cefr-color\s*:\s*#/i)
    expect(read('scripts/landing/home.css')).not.toMatch(/(^|,)\s*select(?::hover)?\s*[,{]/m)
    expect(read('scripts/studio/studio.css')).not.toMatch(/(^|,)\s*select(?::hover)?\s*[,{]/m)

    for (const docPath of [
      'LICENSE',
      'docs/LICENSE.md',
      'docs/LICENSE-CONTENT.md',
      'sources/common/ATTRIBUTIONS.md',
      'sources/en/SOURCES.md',
      'sources/de/SOURCES.md',
    ]) {
      expect(read(docPath).trim().length, docPath).toBeGreaterThan(100)
    }
  })

  it('keeps book icon sized, level cards fully clickable to Hub, 3D flips, and Roadmap/Anki Guide pages wired', () => {
    const htmlHelper = read('scripts/ui/html.mjs')
    expect(htmlHelper).toMatch(/book:\s*'<svg class="icon"/)
    expect(htmlHelper).toContain('roadmap:')

    const render = read('scripts/landing/render.mjs')
    expect(render).toContain("/index.html?view=hub")
    expect(render).toContain('buildSiteFooterLinks(')
    expect(htmlHelper).toContain('project/index.html')
    expect(htmlHelper).toContain('resources/index.html')
    expect(htmlHelper).toContain('rules/index.html')

    const homeCss = read('scripts/landing/home.css')
    expect(homeCss).toContain('.volumes a.level-open::after')
    expect(homeCss).toMatch(/\.volumes \.level-play\s*\{[^}]*z-index:\s*2/s)

    const studioCss = read('scripts/studio/studio.css')
    expect(studioCss).toMatch(/\.anki-flip-inner\s*\{[^}]*transform-style:\s*preserve-3d/s)
    expect(studioCss).toMatch(/\.anki-flip-card\.is-flipped \.anki-flip-inner\s*\{[^}]*rotateY\(180deg\)/s)
    expect(studioCss).toMatch(/\.vocab-flashcard-inner\s*\{[^}]*transform-style:\s*preserve-3d/s)
    expect(studioCss).toMatch(/\.vocab-flashcard\.is-flipped \.vocab-flashcard-inner\s*\{[^}]*rotateY\(180deg\)/s)

    const client = read('scripts/studio/client.js')
    expect(client).toContain("sitePrefix+'project/index.html'")
    expect(client).toContain("sitePrefix+'resources/index.html'")
    expect(client).toContain('../../anki-guide/index.html')
    expect(read('dist/en/a1/index.html')).not.toContain('level-rails')

    const hub = read('scripts/studio/level-hub.js')
    expect(hub).toContain('vocab-flashcard')
    expect(hub).toContain('downloadVocabTsv')
    expect(hub).toContain("(ctx.sitePrefix || '../../') + 'anki-guide/index.html'")
    expect(hub).toContain("(ctx.sitePrefix || '../../') + 'roadmap/index.html'")

    for (const page of ['dist/roadmap/index.html', 'dist/anki-guide/index.html']) {
      const content = read(page)
      expect(content.length, page).toBeGreaterThan(1000)
      expect(content, page).not.toContain('innerHTML')
    }
    expect(read('dist/index.html')).toContain('href="project/index.html"')
    expect(read('dist/en/index.html')).toContain('href="../project/index.html"')
    expect(read('dist/project/index.html')).toContain('href="../roadmap/index.html"')
    expect(read('dist/en/a1/index.html')).toContain('roadmap/index.html')
  })

  it('enforces UI principles doc, 15-locale chrome (incl. Sign in), and clean redesigned search', () => {
    const uiDoc = read('docs/UI_PRINCIPLES.md')
    expect(uiDoc).toContain('Visual Verification Gate')
    expect(read('AGENTS.md')).toContain('docs/UI_PRINCIPLES.md')

    const account = read('scripts/ui/account.js')
    expect(account).toContain('SIGNIN_I18N')
    expect(account).toContain("fr: 'Connexion'")
    expect(account).toContain("de: 'Anmelden'")
    expect(account).toContain("it: 'Accedi'")

    const uiStrings = read('scripts/studio/ui-strings.js')
    for (const key of ['search:', 'grammar:', 'vocabulary:', 'listening:', 'missingBanner:', 'missingAction:']) {
      expect(uiStrings.split(key).length - 1, key).toBe(15)
    }

    const client = read('scripts/studio/client.js')
    expect(client).toContain("const view=params.get('view')||target")
    expect(client).toContain('function appendHighlighted(')
    expect(client).not.toContain('innerHTML')

    const studioCss = read('scripts/studio/studio.css')
    expect(studioCss).toMatch(/\.search-panel\s*\{[^}]*border-top:\s*0/s)
    expect(studioCss).toContain('.hub-card-foot > button:first-child')
  })

  it('keeps mission/license page, spacious footer links, split live-preview editor, unified eval card, and upgraded Users modal', () => {
    const mission = read('dist/mission/index.html')
    expect(mission.length).toBeGreaterThan(1000)
    const licenses = read('dist/licenses/index.html')
    expect(licenses).toContain('CC BY 4.0')
    expect(licenses).toContain('MIT')
    expect(mission).not.toContain('id="license"')
    const missionMain = mission.match(/<main>[\s\S]*?<\/main>/)?.[0] || ''
    expect(missionMain).not.toContain('href="../api/index.html"')
    expect(read('dist/resources/index.html')).toContain('href="../api/index.html"')
    expect(mission).toContain('https://github.com/vesta-learning/poliglotta/blob/main/CONTRIBUTORS.md')
    expect(mission).toContain('https://github.com/vesta-learning/poliglotta/blob/main/CREDITS.md')
    expect(mission).not.toContain('ms-credits')
    expect(mission).toContain('pierspad.com')
    expect(mission).not.toContain('innerHTML')

    const homeHtml = read('dist/index.html')
    const studioHtml = read('dist/en/a1/index.html')
    const jsMatch = studioHtml.match(/src="\/assets\/(studio-client\.[a-f0-9]+\.js)"/)
    const studioJs = jsMatch ? read('dist/assets/' + jsMatch[1]) : studioHtml
    for (const [label, html] of [
      ['dist/index.html', homeHtml],
      ['studio-client.js', studioJs],
    ]) {
      expect(html, label).toContain('project/index.html')
      expect(html, label).toContain('resources/index.html')
      expect(html, label).toContain('rules/index.html')
      expect(html, label).not.toContain('mission/index.html#license')
      expect(html, label).toContain('https://pierspad.com')
      expect(html, label).not.toContain('Poliglotta · GitHub')
    }
    expect(homeHtml).toContain('>GitHub<')
    expect(studioJs).toMatch(/add\(ghLink,\s*"span",\s*"GitHub"\)/)

    const portal = read('scripts/studio/portal.js')
    expect(portal).toContain('review-secondary review-eval-card')
    expect(portal).toContain('editor-split-layout')
    expect(portal).toContain('editor-live-preview')
    expect(portal).toContain('admin-activity-dialog')
    expect(portal).toContain('/verdicts/reset')
    expect(portal).toContain('setEvalLocked(true)')
    expect(portal).toContain('setEvalLocked(false)')
    expect(portal).not.toMatch(/<details[^>]*review-secondary/)

    const portalCss = read('scripts/studio/portal.css')
    expect(portalCss).toContain('.review-deck [hidden]')
    expect(portalCss).toContain('.review-eval-card.is-editing-locked')
    expect(portalCss).not.toMatch(/\.edit-tools\s*\{[^}]*position:\s*sticky/)

    const editorFields = read('scripts/studio/editor-fields.js')
    expect(editorFields).toContain('setDisabled(disabled)')
    expect(editorFields).toContain('Distrattori (opzionale)')
  })

  it('keeps shared static page shell, core Elo/CC engines, contrib API, and Codex onboarding wired', () => {
    for (const gen of [
      'scripts/dev/mission-page.mjs',
      'scripts/dev/anki-guide.mjs',
      'scripts/dev/render-roadmap.mjs',
    ]) {
      expect(read(gen), gen).toContain("from '../ui/page-shell.mjs'")
    }
    expect(read('scripts/dev/export-datasets.mjs')).toContain('THEME_TOGGLE_SCRIPT')
    expect(read('packages/core/src/index.ts')).toContain("./reputation.ts")
    expect(read('packages/core/src/index.ts')).toContain("./cc-verify.ts")
    expect(read('apps/admin/src/index.ts')).toContain("'/api/contrib/guide'")
    expect(read('apps/admin/src/index.ts')).toContain("'/api/me/contrib-token'")
    expect(read('apps/admin/src/index.ts')).toContain("'/api/reputation/ledger'")
    expect(read('scripts/ui/account-page-client.js')).toContain('/api/me/contrib-token')
    expect(read('scripts/ui/account.js')).toContain('leaderboard/index.html')
    expect(read('scripts/dev/leaderboard-page.mjs')).toContain('exportLeaderboardPage')
    expect(read('apps/site/public/llms.txt')).toContain('/api/contrib/guide')
    expect(read('apps/site/public/llms.txt')).toContain('CC-BY-4.0')
  })

  it('keeps landing card stretch, avatar WebP, clean footer, redesigned Manifesto, /api page, MP3-first audio, and clean SPA redirects', () => {
    expect(read('scripts/landing/home.css')).toMatch(/nav\s*\{[^}]*align-items:\s*stretch/s)
    expect(read('scripts/landing/render.mjs')).not.toContain('id="footer-actions"')
    expect(read('scripts/studio/level-hub.js')).not.toContain('extraPlay: gPlay')
    expect(read('scripts/ui/html.mjs')).toContain('pierspad.webp')
    expect(read('dist/pierspad.webp').length).toBeGreaterThan(200)
    expect(read('dist/api/index.html').length).toBeGreaterThan(1000)
    expect(read('dist/_redirects')).toContain('/en/a1/* /en/a1/index.html 200')
    expect(read('dist/_redirects')).toContain('/de/a1/* /de/a1/index.html 200')
    const mission = read('dist/mission/index.html')
    expect(mission).not.toContain('No-profit · Open Source · Gratuito per sempre')
    expect(mission).not.toContain('Comunità + AI collaborativa')
    const licenses = read('dist/licenses/index.html')
    expect(licenses).toContain('creativecommons.org/licenses/by/4.0/')
    expect(licenses).toContain('opensource.org/license/mit')
    expect(mission).toContain('pierspad.webp')
  })
})

it('separates CONTRIBUTORS.md and CREDITS.md, links both from Manifesto, and wires API copy controls', () => {
  const mission = read('dist/mission/index.html')
  expect(mission).toContain('blob/main/CONTRIBUTORS.md')
  expect(mission).toContain('blob/main/CREDITS.md')
  expect(mission).not.toContain('<details class="ms-credits">')
  const credits = read('CREDITS.md')
  expect(credits).toContain('Joseph Marvin Imperial')
  expect(credits).toContain('Hermit Dave')
  const contributors = read('CONTRIBUTORS.md')
  expect(contributors).toContain('CREDITS.md')
  const api = read('dist/api/index.html')
  const apiMain = api.match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0] || ''
  for (const link of ['../index.html','../resources/index.html','../project/index.html']) expect(api).toContain('href="'+link+'"')
  expect(read('dist/resources/index.html')).toContain('href="../downloads/index.html"')
  expect(read('dist/project/index.html')).toContain('href="../roadmap/index.html"')
  expect(apiMain).not.toContain('href="../downloads/index.html"')
  expect(apiMain).not.toContain('href="../roadmap/index.html"')
  expect(apiMain).toContain('https://github.com/vesta-learning/poliglotta/blob/main/apps/site/public/llms.txt')
  expect(apiMain).toContain('data-copy-target="api-cli-example"')
  expect(api).toContain('POLIGLOTTA_TOKEN')
  expect(api).toContain('pg_pat_')
})
