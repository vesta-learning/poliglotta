// History & clean hierarchical URL helpers for Studio levels.
// URL scheme is language-neutral so every course (en, de, es, ja, zh...) shares the same paths:
//   /<course>/<level>/
//   /<course>/<level>/grammar/
//   /<course>/<level>/grammar/<chapter-slug>/
//   /<course>/<level>/grammar/<chapter-slug>/<lesson-slug>/
//   /<course>/<level>/grammar/<chapter-slug>/<lesson-slug>/apply/
//   /<course>/<level>/grammar/<chapter-slug>/test/
//   /<course>/<level>/vocabulary/
//   /<course>/<level>/listening/
//   /<course>/<level>/assessments/
//   /<course>/<level>/search/
//   /<course>/<level>/progress/
//   /<course>/<level>/tools/
//   /<course>/<level>/contribute/
//   /<course>/<level>/practice/

export function slugifySegment(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section'
}

export function levelRoute(state) {
  const { page, slug } = state
  return {
    page,
    slug,
    scenario: page === 'scenario' ? state.scenario : undefined,
    runId: page === 'quiz' ? state.run?.id : undefined,
  }
}

export function changesView(state, page, slug) {
  return page !== state.page || (page === 'lesson' && slug !== state.slug) || page === 'scenario'
}

export function restoreLevelRoute(state, entry) {
  const stale = entry.page === 'quiz' && (!state.run || state.run.id !== entry.runId)
  state.page = stale ? 'map' : entry.page
  state.slug = entry.slug
  if (entry.scenario) state.scenario = entry.scenario
}

export function buildLevelUrl(levelBasePath, state, ctx = {}) {
  const base = String(levelBasePath || '').replace(/\/+$/, '')
  const { chapterBySlug = {}, chapterSlug = (c) => slugifySegment(c) } = ctx
  const page = state?.page || 'hub'
  const slug = state?.slug || ''
  if (page === 'hub') return `${base}/`
  if (page === 'map') return `${base}/grammar/`
  if (page === 'vocabulary') return `${base}/vocabulary/`
  if (page === 'assessments') return `${base}/assessments/`
  if (page === 'listening') return `${base}/listening/`
  if (page === 'search') return `${base}/search/`
  if (page === 'scorecard') return `${base}/progress/`
  if (page === 'tools') return `${base}/tools/`
  if (page === 'contribute') return `${base}/contribute/`
  if (page === 'lesson' && slug) {
    const ch = chapterBySlug[slug]
    const chSeg = ch ? chapterSlug(ch) : ''
    return chSeg ? `${base}/grammar/${chSeg}/${slugifySegment(slug)}/` : `${base}/grammar/${slugifySegment(slug)}/`
  }
  if (page === 'scenario' && state?.scenario?.chapter) {
    const chSeg = chapterSlug(state.scenario.chapter)
    if (state.scenario.application) {
      return `${base}/grammar/${chSeg}/${slugifySegment(state.scenario.application)}/apply/`
    }
    return `${base}/grammar/${chSeg}/`
  }
  if (page === 'quiz') {
    if (state?.run?.mode === 'chapter' && state?.run?.scope) {
      return `${base}/grammar/${chapterSlug(state.run.scope)}/test/`
    }
    return `${base}/practice/`
  }
  return `${base}/`
}

// Share a public lesson or level. Local paths, account queries and fragments must stay private.
export function publicStudyUrl(course, level, state, ctx) {
  const page = state.page === 'lesson' ? state : {page:'hub'}
  return 'https://poliglotta.org' + buildLevelUrl('/'+course+'/'+level.toLowerCase(), page, ctx)
}

export function parseLevelSubpath(subpath, ctx = {}) {
  const { chapterBySlug = {}, chapterBySeg = {}, scenarios = {} } = ctx
  const parts = String(subpath || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p).toLowerCase())

  if (!parts.length || parts[0] === 'index.html') return null
  const head = parts[0]
  if (head === 'vocabulary') return { page: 'vocabulary' }
  if (head === 'assessments') return { page: 'assessments' }
  if (head === 'listening') return { page: 'listening' }
  if (head === 'search') return { page: 'search' }
  if (head === 'progress' || head === 'scorecard') return { page: 'scorecard' }
  if (head === 'tools') return { page: 'tools' }
  if (head === 'contribute') return { page: 'contribute' }
  if (head === 'practice') return { page: 'map' }
  if (head === 'hub') return { page: 'hub' }
  if (head === 'grammar') {
    if (parts.length === 1) return { page: 'map' }
    const seg1 = parts[1]
    const seg2 = parts[2]
    const seg3 = parts[3]
    // Direct lesson slug under /grammar/<lesson>/
    if (seg1 && Object.hasOwn(chapterBySlug, seg1)) {
      if (seg2 === 'apply') return { page: 'scenario', chapter: chapterBySlug[seg1], application: seg1 }
      return { page: 'lesson', slug: seg1 }
    }
    // Chapter slug under /grammar/<chapter>/...
    const chapter = chapterBySeg[seg1]
    if (chapter) {
      if (!seg2) {
        return scenarios[chapter] ? { page: 'scenario', chapter } : { page: 'map' }
      }
      if (seg2 === 'test') return { page: 'map', chapter }
      if (Object.hasOwn(chapterBySlug, seg2)) {
        if (seg3 === 'apply') return { page: 'scenario', chapter, application: seg2 }
        return { page: 'lesson', slug: seg2 }
      }
      return { page: 'map' }
    }
    return { page: 'map' }
  }
  return null
}
