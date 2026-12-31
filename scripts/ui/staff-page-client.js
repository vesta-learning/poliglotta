// Unified Role-Gated Dashboard Hub (/dashboard/index.html) client.
// Pure DOM APIs only. Every authenticated user lands here and sees cards for their role.
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'
import { STAFF_I18N, normalizeLocale } from './staff-i18n.js'

const ASSIGNABLE_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor']
const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const PIXEL_ART_RE = /^PX1:[0-9a-f]{6}(?:[0-9a-f]{6}){0,15}:[0-9a-f]{256}$/
const USERS_PAGE_SIZE = 20
const SVG_NS = 'http://www.w3.org/2000/svg'

const ICONS = {
  home: ['M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5.5v-6.5h-5V22H4a1 1 0 0 1-1-1z'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  shieldUser: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'm9 12 2 2 4-4'],
  review: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
  proposals: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M9 15l2 2 4-4'],
  contrib: ['M16 3h5v5', 'M8 3H3v5', 'M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3', 'm15 9 6-6'],
  reports: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  revisions: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  key: ['M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4'],
  guide: ['M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15'],
  shieldAlert: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M12 8v4', 'M12 16h.01'],
  badge: ['M12 2l3 7h7l-5.5 4.5L18.5 21 12 17l-6.5 4 2-7.5L2 9h7z'],
  trophy: ['M6 9H4.5a2.5 2.5 0 0 1 0-5H6', 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18', 'M4 22h16', 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22', 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22', 'M18 2H6v7a6 6 0 0 0 12 0V2Z'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'm21 21-4.35-4.35'],
  save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
  reset: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  trash: ['M3 6h18', 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'],
  check: ['M20 6 9 17l-5-5'],
  minus: ['M5 12h14'],
  lock: ['M5 11h14v10H5z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 20c0-4 3.6-7 8-7s8 3 8 7'],
  chevronLeft: ['m15 18-6-6 6-6'],
  chevronRight: ['m9 18 6-6-6-6'],
  roleStudent: ['M22 10 12 5 2 10l10 5 10-5z', 'M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5'],
  roleContributor: ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a9 9 0 0 1-9 9'],
  roleModerator: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  roleTeacher: ['M9 12l2 2 4-4', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'],
  roleEditor: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
  roleAdmin: ['M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z'],
}

const ROLE_ICONS = {
  student: 'roleStudent',
  contributor: 'roleContributor',
  moderator: 'roleModerator',
  teacher: 'roleTeacher',
  editor: 'roleEditor',
  admin: 'roleAdmin',
}

const PERMISSIONS = [
  { id: 'study', key: 'perm_study', roles: ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] },
  { id: 'vote', key: 'perm_vote', roles: ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] },
  { id: 'pat', key: 'perm_pat', roles: ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'] },
  { id: 'propose', key: 'perm_propose', roles: ['contributor', 'moderator', 'teacher', 'editor', 'admin'] },
  { id: 'review', key: 'perm_review', roles: ['teacher', 'editor', 'admin'] },
  { id: 'drafts', key: 'perm_drafts', roles: ['editor', 'admin'] },
  { id: 'contrib_mod', key: 'perm_contrib_mod', roles: ['moderator', 'teacher', 'editor', 'admin'] },
  { id: 'reports', key: 'perm_reports', roles: ['moderator', 'admin'] },
  { id: 'users', key: 'perm_users', roles: ['moderator', 'admin'] },
  { id: 'approve_proposals', key: 'perm_approve_proposals', roles: ['admin'] },
  { id: 'rollback', key: 'perm_rollback', roles: ['admin'] },
  { id: 'invites', key: 'perm_invites', roles: ['admin'] },
  { id: 'zt', key: 'perm_zt', roles: ['admin'] },
]

function renderPixelArtSvg(px) {
  if (typeof px !== 'string' || !PIXEL_ART_RE.test(px)) return null
  const parts = px.split(':')
  const palHex = parts[1]
  const data = parts[2]
  const palette = []
  for (let i = 0; i < palHex.length; i += 6) palette.push('#' + palHex.slice(i, i + 6))
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('shape-rendering', 'crispEdges')
  svg.setAttribute('class', 'avatar-px-svg')
  svg.setAttribute('aria-hidden', 'true')
  for (let idx = 0; idx < 256; idx++) {
    const ci = parseInt(data[idx], 16)
    const r = document.createElementNS(SVG_NS, 'rect')
    r.setAttribute('x', String(idx % 16))
    r.setAttribute('y', String(Math.floor(idx / 16)))
    r.setAttribute('width', '1')
    r.setAttribute('height', '1')
    r.setAttribute('fill', palette[ci] || palette[0])
    svg.append(r)
  }
  return svg
}

const root = document.getElementById('staff-page-root')
if (root) {
  let lang = normalizeLocale(document.documentElement.lang || 'it')
  const t = (key, vars) => {
    const dict = STAFF_I18N[lang] || STAFF_I18N.en
    let s = dict[key] ?? STAFF_I18N.en[key] ?? key
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
    }
    return s
  }
  const roleLabel = (r) => t('role_' + r) || r

  function el(parent, tag, text = '', className = '') {
    const node = document.createElement(tag)
    if (text !== '') node.textContent = text
    if (className) node.className = className
    if (parent) parent.append(node)
    return node
  }

  function makeIcon(key, className = '') {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    if (className) svg.setAttribute('class', className)
    for (const d of ICONS[key] || []) {
      const p = document.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', d)
      svg.append(p)
    }
    return svg
  }

  function setStatus(node, text, kind = '') {
    if (!node) return
    node.textContent = text
    node.className = 'st-status' + (kind ? ' is-' + kind : '')
  }

  function hasAny(roles, allowed) {
    return roles.some((r) => allowed.includes(r))
  }

  async function api(path, opts = {}) {
    const session = readCloudSession()
    const headers = { ...(opts.headers || {}) }
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
    if (session?.token) headers.Authorization = 'Bearer ' + session.token
    const res = await fetch(getApiOrigin() + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, status: res.status, data }
  }

  function renderHeaderActions() {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = t('pageTitle')
    const host = document.getElementById('dash-header-end')
    if (!host) return
    let home = document.getElementById('dash-home-link')
    if (!home) {
      home = el(null, 'a', '', 'dash-header-btn is-home')
      home.id = 'dash-home-link'
      home.href = '../index.html'
      home.append(makeIcon('home'))
      el(home, 'span', t('homePage'))
      host.prepend(home)
    } else {
      const span = home.querySelector('span')
      if (span) span.textContent = t('homePage')
    }
  }

  function setHeaderCrumbs(sectionLabel = '', onHub = null) {
    const host = document.getElementById('shell-crumbs')
    if (!host) return
    host.replaceChildren()
    el(host, 'span', '/', 'crumb').setAttribute('aria-hidden', 'true')
    if (!sectionLabel) {
      const cur = el(host, 'span', t('dashboard'), 'crumb-current')
      cur.setAttribute('aria-current', 'page')
      return
    }
    const dashBtn = el(host, 'button', t('dashboard'), 'crumb-link')
    dashBtn.type = 'button'
    dashBtn.onclick = () => {
      if (onHub) onHub()
      else location.hash = '#hub'
    }
    el(host, 'span', '/', 'crumb').setAttribute('aria-hidden', 'true')
    const cur = el(host, 'span', sectionLabel, 'crumb-current')
    cur.setAttribute('aria-current', 'page')
  }

  function renderAccessNotice(titleText, bodyText, links = []) {
    setHeaderCrumbs('')
    renderHeaderActions(false)
    root.replaceChildren()
    const card = el(root, 'section', '', 'st-card st-notice-card')
    el(card, 'h1', titleText)
    el(card, 'p', bodyText)
    const actions = el(card, 'div', '', 'st-actions')
    for (const [label, href, primary] of links) {
      const a = el(actions, 'a', label, 'st-btn' + (primary ? ' is-primary' : ''))
      a.href = href
    }
  }

  function appendSecurityCapsules(pillsHost, user) {
    const sec = user.security || {}
    if (sec.admin_access_required) {
      if (sec.admin_elevated) {
        const zt = el(pillsHost, 'span', '', 'dash-role-pill is-zt-ok')
        if (sec.admin_elevated_until) {
          zt.title = t('elevatedUntil', { date: new Date(sec.admin_elevated_until).toLocaleString() })
        }
        zt.append(makeIcon('shieldUser'))
        el(zt, 'span', 'Zero Trust')
      } else {
        const ztBtn = el(pillsHost, 'button', '', 'dash-role-pill is-zt-warn')
        ztBtn.type = 'button'
        ztBtn.append(makeIcon('shieldAlert'))
        el(ztBtn, 'span', t('verifyZeroTrust'))
        ztBtn.onclick = async () => {
          ztBtn.disabled = true
          try {
            const out = await api('/api/auth/zt-start', { method: 'POST' })
            if (out.ok && out.data?.elevate_url) location.assign(out.data.elevate_url)
          } finally {
            ztBtn.disabled = false
          }
        }
      }
    }
    if (!sec.totp_enabled) {
      const totpLink = el(pillsHost, 'a', '', 'dash-role-pill is-zt-warn')
      totpLink.href = '../account/index.html#security'
      totpLink.append(makeIcon('key'))
      el(totpLink, 'span', t('twoFaOff'))
    }
  }

  const GENERIC_SOURCE_URLS = new Set([
    'https://www.coe.int/en/web/common-european-framework-reference-languages',
    'https://www.englishprofile.org/english-grammar-profile',
    'https://dictionary.cambridge.org/grammar/british-grammar/',
  ])
  // Legacy session logs had no owner. Never attribute them to the next reviewer.
  const sessionLogKey = () => 'polyglotta.teacherSession.v1.' + activeUser.id
  const curriculumCache = new Map()
  const verdictCache = new Map()
  let pendingReviewId = ''

  function readSessionLog() {
    if (!activeUser?.id) return []
    try {
      const parsed = JSON.parse(sessionStorage.getItem(sessionLogKey()) || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  function appendSessionLog(entry) {
    if (!activeUser?.id) return []
    const next = readSessionLog()
    next.push({ ...entry, at: new Date().toISOString() })
    try {
      sessionStorage.setItem(sessionLogKey(), JSON.stringify(next.slice(-500)))
    } catch {}
    return next
  }

  function downloadJsonFile(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function sha256Hex16(text) {
    const data = new TextEncoder().encode(String(text ?? ''))
    const digest = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
  }

  function extractHttpsUrls(text) {
    const seen = new Set()
    const matches = String(text ?? '').match(/https:\/\/[^\s)\]>"]+/g) || []
    for (const raw of matches) {
      const cleaned = raw.replace(/[.,;]+$/, '')
      seen.add(cleaned)
    }
    return [...seen]
  }

  function parseJsonSafe(raw) {
    if (typeof raw !== 'string') return raw
    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }

  function formatPrettyJson(raw) {
    if (raw === null || raw === undefined) return ''
    if (typeof raw === 'object') return JSON.stringify(raw, null, 2)
    try {
      return JSON.stringify(JSON.parse(String(raw)), null, 2)
    } catch {
      return String(raw)
    }
  }

  function flattenCourseBundle(bundle, courseCode) {
    const out = []
    const levels = bundle?.level ? { [bundle.level]: bundle } : (bundle?.levels || {})
    for (const [lvl, data] of Object.entries(levels)) {
      for (const l of data?.lessons || []) {
        out.push({
          record_id: l.slug,
          course: courseCode,
          level: String(l.level || lvl).toUpperCase(),
          kind: 'lesson',
          slug: l.slug,
          chapter: l.chapter_en || l.chapter_it || '',
          title_it: l.title_it || '',
          title_en: l.title_en || '',
          body_it: l.body_it || '',
          body_en: l.body_en || '',
          status: l.status || 'draft',
        })
        for (const q of l.questions || []) {
          out.push({
            record_id: q.id,
            course: courseCode,
            level: String(l.level || lvl).toUpperCase(),
            kind: 'question',
            slug: l.slug,
            chapter: l.chapter_en || l.chapter_it || '',
            prompt: q.prompt || '',
            options: Array.isArray(q.options) ? q.options : [],
            answer: q.answer,
            accept: Array.isArray(q.accept) ? q.accept : null,
            explanation_it: q.explanation_it || '',
            explanation_en: q.explanation_en || '',
            distractors: q.distractors || null,
            status: q.status || 'draft',
          })
        }
      }
      for (const ex of data?.exam || []) {
        out.push({
          record_id: ex.id,
          course: courseCode,
          level: String(lvl).toUpperCase(),
          kind: 'exam',
          slug: ex.slug || '',
          prompt: ex.prompt || '',
          answer_text: ex.answer || '',
          alternative: ex.alternative || '',
          explanation_it: ex.feedback_it || '',
          explanation_en: ex.feedback_en || '',
          status: 'draft',
        })
      }
      for (const sc of data?.scenarios || []) {
        out.push({
          record_id: sc.id,
          course: courseCode,
          level: String(lvl).toUpperCase(),
          kind: 'exam',
          slug: sc.slug || '',
          chapter: sc.chapter_en || sc.chapter_it || '',
          prompt: sc.prompt || '',
          answer_text: sc.answer || '',
          alternative: sc.alternative || '',
          explanation_it: sc.explanation_it || '',
          explanation_en: sc.explanation_en || '',
          status: 'draft',
        })
      }
    }
    return out
  }

  async function loadCurriculumRecords(courseCode, levelFilter) {
    const course = courseCode === 'de' ? 'de' : 'en'
    const lvl = levelFilter && CEFR_LEVELS.includes(levelFilter.toUpperCase()) ? levelFilter.toUpperCase() : ''
    const url = course === 'de'
      ? '../downloads/de/poliglotta-de-a1.json'
      : lvl
        ? `../downloads/poliglotta-en-${lvl.toLowerCase()}.json`
        : '../downloads/poliglotta-all.json'
    if (curriculumCache.has(url)) return curriculumCache.get(url)
    const res = await fetch(url)
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const json = await res.json()
    const rows = flattenCourseBundle(json, course)
    curriculumCache.set(url, rows)
    return rows
  }

  function openRecordInReview(recordId) {
    pendingReviewId = String(recordId || '').trim()
    const targetTile = activeTiles.find((tile) => tile.key === 'review' && typeof tile.render === 'function')
    if (!targetTile) return
    location.hash = pendingReviewId ? `#review?id=${encodeURIComponent(pendingReviewId)}` : '#review'
    renderSection(targetTile)
  }

  function buildReviewTab(host) {
    const userRoles = Array.isArray(activeUser?.ruoli) ? activeUser.ruoli : [activeUser?.ruolo || 'student']
    const canVerdict = hasAny(userRoles, ['teacher', 'admin'])
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('reviewTitle'))

    let mode = pendingReviewId ? 'browse' : 'queue'
    let selectedId = pendingReviewId || ''
    let loadedRecords = []
    let filteredRecords = []
    let recordMap = new Map()
    pendingReviewId = ''

    const modeBar = el(card, 'div', '', 'wb-mode-bar')
    const modeGroup = el(modeBar, 'div', '', 'wb-mode-group')
    const queueModeBtn = el(modeGroup, 'button', t('modeQueue'), 'st-btn')
    queueModeBtn.type = 'button'
    const browseModeBtn = el(modeGroup, 'button', t('modeBrowse'), 'st-btn')
    browseModeBtn.type = 'button'

    const sessionBar = el(modeBar, 'div', '', 'wb-session-bar')
    const sessionCountEl = el(sessionBar, 'span', t('sessionReportLabel', { count: readSessionLog().length }))
    const exportSessionBtn = el(sessionBar, 'button', t('exportSessionReport'), 'st-btn')
    exportSessionBtn.type = 'button'
    exportSessionBtn.onclick = () => {
      const entries = readSessionLog()
      const day = new Date().toISOString().slice(0, 10)
      downloadJsonFile(`poliglotta-teacher-session-${day}.json`, {
        schema_version: 1,
        exported_at: new Date().toISOString(),
        reviewer: activeUser?.username || activeUser?.id || 'reviewer',
        actions_count: entries.length,
        actions: entries,
      })
    }
    const bumpSessionCount = () => {
      sessionCountEl.textContent = t('sessionReportLabel', { count: readSessionLog().length })
    }

    const filterRow = el(card, 'div', '', 'st-inline')
    const courseLbl = el(filterRow, 'label', t('course'))
    const courseSel = el(courseLbl, 'select')
    for (const [val, txt] of [['en', 'English'], ['de', 'Deutsch'], ['', t('allLanguages')]]) {
      const opt = el(courseSel, 'option', txt)
      opt.value = val
    }
    const levelLbl = el(filterRow, 'label', t('level'))
    const levelSel = el(levelLbl, 'select')
    levelSel.id = 'queue-level'
    for (const val of ['', ...CEFR_LEVELS]) {
      const opt = el(levelSel, 'option', val || t('allLevels'))
      opt.value = val
    }
    const chapterLbl = el(filterRow, 'label', t('chapterLabel'))
    const chapterSel = el(chapterLbl, 'select')
    chapterSel.id = 'review-chapter'
    const allChOpt = el(chapterSel, 'option', t('allChapters'))
    allChOpt.value = ''
    const qualityLbl = el(filterRow, 'label', t('qualityFilterLabel'))
    const qualitySel = el(qualityLbl, 'select')
    qualitySel.id = 'review-quality'
    for (const [val, key] of [
      ['all', 'qualityAll'],
      ['unreviewed', 'qualityUnreviewed'],
      ['generic_source', 'qualityGenericSource'],
      ['missing_distractor', 'qualityMissingDistractor'],
    ]) {
      const opt = el(qualitySel, 'option', t(key))
      opt.value = val
    }
    const kindLbl = el(filterRow, 'label', '')
    const kindSel = el(kindLbl, 'select')
    for (const [val, txt] of [
      ['', t('kindAll')],
      ['lesson', t('kindLessons')],
      ['question', t('kindQuestions')],
      ['exam', t('kindExams')],
    ]) {
      const opt = el(kindSel, 'option', txt)
      opt.value = val
    }
    const searchInp = el(filterRow, 'input')
    searchInp.type = 'search'
    searchInp.placeholder = t('searchItems')
    const refreshBtn = el(filterRow, 'button', t('refreshQueue'), 'st-btn is-primary')
    refreshBtn.type = 'button'

    const levelGrid = el(card, 'div', '', 'review-level-grid')
    levelGrid.id = 'review-level-grid'
    const metrics = el(card, 'p', '', 'st-status')
    const progressWrap = el(card, 'div', '', 'wb-progress')
    progressWrap.setAttribute('aria-hidden', 'true')
    const progressFill = el(progressWrap, 'div', '', 'wb-progress-fill')
    const status = el(card, 'p', '', 'st-status')

    function syncProgressBar(reviewed, total) {
      const pct = total ? Math.round((reviewed / total) * 100) : 0
      progressFill.style.width = `${pct}%`
      metrics.textContent = t('reviewedInView', { reviewed, total, pct })
    }

    function populateChapterFilter(items) {
      const prev = chapterSel.value
      const chapters = [...new Set(items.map((it) => String(it.chapter || '').trim()).filter(Boolean))].sort()
      chapterSel.replaceChildren()
      const first = el(chapterSel, 'option', t('allChapters'))
      first.value = ''
      for (const ch of chapters) {
        const opt = el(chapterSel, 'option', ch)
        opt.value = ch
      }
      if (prev && chapters.includes(prev)) chapterSel.value = prev
      chapterLbl.hidden = chapters.length === 0
    }

    async function fetchBatchConfidence(ids) {
      const missing = ids.filter((id) => id && !verdictCache.has(id))
      for (let i = 0; i < missing.length; i += 100) {
        const chunk = missing.slice(i, i + 100)
        const qs = chunk.map((id) => `record_id=${encodeURIComponent(id)}`).join('&')
        try {
          const res = await api('/api/review/verdict?' + qs)
          if (!res.ok) continue
          const returned = new Map((res.data?.items || []).map((e) => [e.record_id, e]))
          for (const id of chunk) {
            verdictCache.set(id, returned.get(id) || { record_id: id, verdicts_count: 0, correct_verdicts: 0, wrong_verdicts: 0, good_votes: 0, bad_votes: 0, reliability_score: 0 })
          }
        } catch {}
      }
    }

    const layout = el(card, 'div', '', 'wb-layout')
    const list = el(layout, 'div', '', 'st-list wb-list')
    const inspector = el(layout, 'aside', '', 'wb-inspector')
    inspector.id = 'review-inspector'
    el(inspector, 'p', t('selectItemHint'), 'st-muted')

    function syncModeButtons() {
      queueModeBtn.classList.toggle('is-primary', mode === 'queue')
      queueModeBtn.setAttribute('aria-pressed', String(mode === 'queue'))
      browseModeBtn.classList.toggle('is-primary', mode === 'browse')
      browseModeBtn.setAttribute('aria-pressed', String(mode === 'browse'))
    }

    async function renderInspector(item) {
      inspector.replaceChildren()
      if (!item) {
        el(inspector, 'p', t('selectItemHint'), 'st-muted')
        return
      }
      const id = item.record_id || item.id || ''
      const course = item.course || (String(id).startsWith('de-') ? 'de' : 'en')
      const lvlLower = (item.level || 'a1').toLowerCase()
      const head = el(inspector, 'div', '', 'wb-insp-head')
      const titleBox = el(head, 'div', '', 'wb-insp-title')
      el(titleBox, 'h3', id)
      const badges = el(titleBox, 'div', '', 'wb-badges')
      if (item.level) {
        const lp = el(badges, 'span', item.level, 'st-pill')
        lp.dataset.level = lvlLower
      }
      if (item.kind) el(badges, 'span', item.kind, 'st-pill')
      el(badges, 'span', item.status || 'draft', 'st-pill is-accent')

      const navActs = el(head, 'div', '', 'wb-nav-acts')
      const curIdx = filteredRecords.findIndex((r) => (r.record_id || r.id) === id)
      const prevBtn = el(navActs, 'button', t('prevItem'), 'st-btn')
      prevBtn.type = 'button'
      prevBtn.disabled = curIdx <= 0
      prevBtn.onclick = () => {
        if (curIdx > 0) {
          const prevItem = filteredRecords[curIdx - 1]
          selectedId = prevItem.record_id || prevItem.id
          renderListRows(loadedRecords)
          renderInspector(prevItem)
        }
      }
      const nextBtn = el(navActs, 'button', t('nextItem'), 'st-btn')
      nextBtn.type = 'button'
      nextBtn.disabled = curIdx === -1 || curIdx >= filteredRecords.length - 1
      nextBtn.onclick = () => {
        if (curIdx >= 0 && curIdx < filteredRecords.length - 1) {
          const nextItem = filteredRecords[curIdx + 1]
          selectedId = nextItem.record_id || nextItem.id
          renderListRows(loadedRecords)
          renderInspector(nextItem)
        }
      }
      const studioLink = el(navActs, 'a', t('openInStudio'), 'st-btn')
      studioLink.href = `../${course}/${CEFR_LEVELS.map((l) => l.toLowerCase()).includes(lvlLower) ? lvlLower : 'a1'}/index.html`
      studioLink.target = '_blank'
      studioLink.rel = 'noopener noreferrer'

      // Content preview
      if (item.kind === 'lesson') {
        const boxIt = el(inspector, 'div', '', 'wb-block')
        el(boxIt, 'strong', `${item.title_it || item.slug} (IT)`)
        el(boxIt, 'pre', item.body_it || '—')
        const boxEn = el(inspector, 'div', '', 'wb-block')
        el(boxEn, 'strong', `${item.title_en || item.slug} (EN)`)
        el(boxEn, 'pre', item.body_en || '—')
        const urls = extractHttpsUrls((item.body_it || '') + '\n' + (item.body_en || ''))
        if (urls.length) {
          const srcBox = el(inspector, 'div', '', 'wb-block')
          el(srcBox, 'strong', t('sourcesLabel'))
          const ul = el(srcBox, 'ul', '', 'wb-src-list')
          for (const u of urls) {
            const li = el(ul, 'li')
            const a = el(li, 'a', u)
            a.href = u
            a.target = '_blank'
            a.rel = 'noopener noreferrer'
            if (GENERIC_SOURCE_URLS.has(u)) {
              el(li, 'div', '⚠ ' + t('genericSourceWarn'), 'wb-warn')
            }
          }
        }
      } else {
        const boxQ = el(inspector, 'div', '', 'wb-block')
        el(boxQ, 'strong', t('promptLabel'))
        el(boxQ, 'pre', item.prompt || id)
        if (Array.isArray(item.options) && item.options.length) {
          const ol = el(boxQ, 'ol', '', 'wb-opt-list')
          const distMap = item.distractors && typeof item.distractors === 'object' ? item.distractors : {}
          const distValues = Object.values(distMap).map((v) => String(v || '').trim()).filter(Boolean)
          const allSameDist = distValues.length > 1 && new Set(distValues).size === 1
          item.options.forEach((opt, idx) => {
            const li = el(ol, 'li', '', 'wb-opt' + (idx === item.answer ? ' is-correct' : ''))
            el(li, 'span', `${idx === item.answer ? '✓ ' : ''}${opt}`)
            if (idx !== item.answer) {
              const note = distMap[String(idx)] || distMap[idx]
              if (note && !allSameDist) el(li, 'small', String(note), 'st-muted')
              else el(li, 'small', '⚠ ' + t('distractorMissing'), 'wb-warn')
            }
          })
        } else if (item.answer_text || item.accept) {
          const ansText = item.answer_text || item.accept.join(' / ')
          el(boxQ, 'small', `${t('answerLabel')}: ${ansText}${item.alternative ? ` · alt: ${item.alternative}` : ''}`, 'st-muted')
        }
        if (item.explanation_it) {
          el(boxQ, 'strong', t('explanationIt'))
          el(boxQ, 'pre', item.explanation_it)
        }
        if (item.explanation_en) {
          el(boxQ, 'strong', t('explanationEn'))
          el(boxQ, 'pre', item.explanation_en)
        }
      }

      // Live evidence block
      const evBox = el(inspector, 'div', '', 'wb-block')
      el(evBox, 'strong', t('evidenceTitle'))
      const evText = el(evBox, 'small', t('loading'), 'st-muted')
      async function refreshEvidence() {
        const res = await api(`/api/review/verdict?record_id=${encodeURIComponent(id)}`)
        if (!res.ok) {
          evText.textContent = res.data?.error || t('error')
          return
        }
        const entry = Array.isArray(res.data?.items) ? res.data.items[0] : null
        if (entry) verdictCache.set(id, entry)
        const totalEv = Number(entry?.good_votes || 0) + Number(entry?.bad_votes || 0) + Number(entry?.verdicts_count || 0)
        if (!entry || totalEv === 0) {
          evText.textContent = t('unverifiedZero')
          return
        }
        evText.textContent = `${t('votes')}: +${entry.good_votes || 0}/-${entry.bad_votes || 0} · ${t('tileReview')}: ${entry.verdicts_count || 0} · ${t('confidence')}: ${entry.reliability_score}%`
      }
      refreshEvidence()

      // Authoritative verdict panel
      const vBox = el(inspector, 'div', '', 'wb-block')
      el(vBox, 'strong', t('verdictTitle'))
      if (!canVerdict) {
        el(vBox, 'p', t('editorOnlyNote'), 'st-muted')
      } else {
        const chkGrid = el(vBox, 'div', '', 'wb-checklist')
        const chkState = []
        for (const key of ['chkAccuracy', 'chkClarity', 'chkDistractors', 'chkSources']) {
          const lbl = el(chkGrid, 'label', '', 'wb-check')
          const cb = el(lbl, 'input')
          cb.type = 'checkbox'
          el(lbl, 'span', t(key))
          chkState.push({ key, cb })
        }
        const noteInp = el(vBox, 'textarea', '', 'wb-textarea')
        noteInp.placeholder = t('verdictNote')
        const vStatus = el(vBox, 'p', '', 'st-status')
        const acts = el(vBox, 'div', '', 'st-actions')
        for (const [verdict, label, primary] of [
          ['correct', t('verdictCorrect'), true],
          ['wrong', t('verdictWrong'), false],
          ['edited', t('verdictEdited'), false],
        ]) {
          const vb = el(acts, 'button', label, 'st-btn' + (primary ? ' is-primary' : ''))
          vb.type = 'button'
          vb.onclick = async () => {
            const passed = chkState.filter((x) => x.cb.checked).map((x) => t(x.key))
            const rawNote = noteInp.value.trim()
            const combined = [rawNote, passed.length ? `Checklist: ${passed.join(', ')}` : ''].filter(Boolean).join(' | ').slice(0, 1000)
            const out = await api('/api/review/verdict', {
              method: 'POST',
              body: { record_id: id, verdict, ...(combined ? { note: combined } : {}) },
            })
            if (!out.ok) setStatus(vStatus, out.data?.error || t('error'), 'error')
            else {
              appendSessionLog({ action: 'verdict', record_id: id, verdict, note: combined || null })
              bumpSessionCount()
              setStatus(vStatus, t('verdictSaved'), 'ok')
              await refreshEvidence()
              renderListRows(loadedRecords)
            }
          }
        }
      }

      // Inline edit proposal panel (POST /api/editorial)
      const edBox = el(inspector, 'form', '', 'wb-block')
      el(edBox, 'strong', t('editProposalTitle'))
      const edLocRow = el(edBox, 'div', '', 'st-inline')
      const srcSel = el(edLocRow, 'select')
      for (const [val, label] of [['it', 'IT'], ['en', 'EN']]) {
        const opt = el(srcSel, 'option', label)
        opt.value = val
      }
      const edText = el(edBox, 'textarea', '', 'wb-textarea')
      const syncInitialText = () => {
        if (item.kind === 'lesson') {
          edText.value = srcSel.value === 'en' ? (item.body_en || '') : (item.body_it || '')
        } else {
          edText.value = srcSel.value === 'en' ? (item.explanation_en || item.prompt || '') : (item.explanation_it || item.prompt || '')
        }
      }
      syncInitialText()
      srcSel.onchange = syncInitialText

      // Structured helper: per-distractor feedback (questions) or add specific HTTPS source (lessons)
      const distractorInputs = []
      if (item.kind !== 'lesson' && Array.isArray(item.options) && item.options.length > 1) {
        const dWrap = el(edBox, 'details', '', 'wb-details')
        el(dWrap, 'summary', t('distractorHelperTitle'))
        const dGrid = el(dWrap, 'div', '', 'wb-helper-grid')
        const distMap = item.distractors && typeof item.distractors === 'object' ? item.distractors : {}
        item.options.forEach((opt, idx) => {
          if (idx === item.answer) return
          const lbl = el(dGrid, 'label', `${opt}`)
          const inp = el(lbl, 'input', '', 'wb-input')
          inp.type = 'text'
          inp.placeholder = t('distractorPlaceholder')
          inp.value = String(distMap[String(idx)] || distMap[idx] || '')
          distractorInputs.push({ opt, idx, inp })
        })
      } else if (item.kind === 'lesson') {
        const sWrap = el(edBox, 'details', '', 'wb-details')
        el(sWrap, 'summary', t('addSourceTitle'))
        const sGrid = el(sWrap, 'div', '', 'wb-helper-grid')
        const sRow = el(sGrid, 'div', '', 'wb-source-row')
        const sTitle = el(sRow, 'input', '', 'wb-input')
        sTitle.type = 'text'
        sTitle.placeholder = t('sourceTitlePlaceholder')
        const sUrl = el(sRow, 'input', '', 'wb-input')
        sUrl.type = 'url'
        sUrl.placeholder = t('sourceUrlPlaceholder')
        const sNote = el(sGrid, 'input', '', 'wb-input')
        sNote.type = 'text'
        sNote.placeholder = t('sourceNotePlaceholder')
        const sMsg = el(sGrid, 'small', '', 'wb-warn')
        const sAddBtn = el(sGrid, 'button', t('addSourceBtn'), 'st-btn')
        sAddBtn.type = 'button'
        sAddBtn.onclick = () => {
          const titleVal = sTitle.value.trim()
          const urlVal = sUrl.value.trim()
          const noteVal = sNote.value.trim()
          if (!titleVal || !urlVal.startsWith('https://')) {
            sMsg.textContent = t('invalidSourceUrl')
            return
          }
          sMsg.textContent = ''
          const line = `- [${titleVal}](${urlVal})${noteVal ? ` — ${noteVal}` : ''}`
          const heading = srcSel.value === 'en' ? '## Sources' : '## Fonti'
          const base = edText.value.trimEnd()
          edText.value = /#{2,3}\s+(fonti|sources|references)/i.test(base)
            ? `${base}\n${line}`
            : `${base}\n\n${heading}\n\n${line}`
          sTitle.value = ''
          sUrl.value = ''
          sNote.value = ''
        }
      }

      const reasonInp = el(edBox, 'input', '', 'wb-input')
      reasonInp.type = 'text'
      reasonInp.required = true
      reasonInp.maxLength = 300
      reasonInp.placeholder = t('editReasonPlaceholder')
      const edStatus = el(edBox, 'p', '', 'st-status')
      const edBtn = el(edBox, 'button', t('submitEditProposal'), 'st-btn is-primary')
      edBtn.type = 'submit'
      edBox.onsubmit = async (e) => {
        e.preventDefault()
        let textVal = edText.value.trim()
        const filledDist = distractorInputs.filter((d) => d.inp.value.trim())
        if (filledDist.length) {
          textVal += '\n\nDistractors:\n' + filledDist.map((d) => `- [${d.idx}] ${d.opt}: ${d.inp.value.trim()}`).join('\n')
        }
        const reasonVal = reasonInp.value.trim()
        if (!textVal || !reasonVal) return
        edBtn.disabled = true
        try {
          const safeRecord = String(id).replace(/[^a-z0-9_-]/gi, '_')
          const revision = await sha256Hex16(`${id}|${srcSel.value}|${textVal}`)
          const out = await api('/api/editorial', {
            method: 'POST',
            body: {
              record: safeRecord,
              revision,
              source: srcSel.value,
              values: { [srcSel.value]: textVal },
              reason: reasonVal,
            },
          })
          if (!out.ok) setStatus(edStatus, out.data?.error || t('error'), 'error')
          else {
            appendSessionLog({ action: 'edit_proposal', record_id: id, locale: srcSel.value, reason: reasonVal })
            bumpSessionCount()
            setStatus(edStatus, t('editProposalSent'), 'ok')
            reasonInp.value = ''
          }
        } finally {
          edBtn.disabled = false
        }
      }
    }

    function matchesQualityFilter(item, qFilter) {
      if (!qFilter || qFilter === 'all') return true
      const id = item.record_id || item.id || ''
      if (qFilter === 'unreviewed') {
        const cached = verdictCache.get(id)
        const vCount = cached ? Number(cached.verdicts_count || 0) : Number(item.correct_verdicts || 0) + Number(item.wrong_verdicts || 0)
        return vCount === 0
      }
      if (qFilter === 'generic_source') {
        if (item.kind !== 'lesson') return false
        const urls = extractHttpsUrls((item.body_it || '') + '\n' + (item.body_en || ''))
        return urls.length === 0 || urls.every((u) => GENERIC_SOURCE_URLS.has(u))
      }
      if (qFilter === 'missing_distractor') {
        if (!Array.isArray(item.options) || item.options.length <= 2) return false
        const distMap = item.distractors && typeof item.distractors === 'object' ? item.distractors : {}
        const wrongNotes = item.options
          .map((_, idx) => (idx === item.answer ? null : String(distMap[String(idx)] || distMap[idx] || '').trim()))
          .filter((v) => v !== null)
        if (wrongNotes.some((v) => !v)) return true
        return wrongNotes.length > 1 && new Set(wrongNotes).size === 1
      }
      return true
    }

    function renderListRows(items) {
      list.replaceChildren()
      const q = searchInp.value.trim().toLowerCase()
      const kind = kindSel.value
      const lvl = levelSel.value.toUpperCase()
      const ch = chapterSel.value
      const qualityFilter = qualitySel.value
      filteredRecords = items.filter((it) => {
        if (lvl && String(it.level || '').toUpperCase() !== lvl) return false
        if (ch && String(it.chapter || '') !== ch) return false
        if (kind && it.kind && it.kind !== kind) return false
        if (!matchesQualityFilter(it, qualityFilter)) return false
        if (q) {
          const hay = [it.record_id, it.slug, it.title_it, it.title_en, it.prompt, it.chapter].join(' ').toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      const reviewedInView = filteredRecords.filter((it) => {
        const cached = verdictCache.get(it.record_id || it.id)
        const vCount = cached ? Number(cached.verdicts_count || 0) : Number(it.correct_verdicts || 0) + Number(it.wrong_verdicts || 0)
        return vCount > 0
      }).length
      syncProgressBar(reviewedInView, filteredRecords.length)

      if (!filteredRecords.length) {
        el(list, 'p', mode === 'queue' ? t('noQueuedItems') : t('noRecordsMatch'), 'st-muted')
        return
      }
      for (const item of filteredRecords.slice(0, 80)) {
        const id = item.record_id || item.id || '?'
        const btn = el(list, 'button', '', 'st-row st-row-btn')
        btn.type = 'button'
        btn.setAttribute('aria-pressed', String(id === selectedId))
        const top = el(btn, 'div', '', 'wb-row-top')
        el(top, 'strong', id)
        const cached = verdictCache.get(id)
        const okV = cached ? Number(cached.correct_verdicts || 0) : Number(item.correct_verdicts || 0)
        const badV = cached ? Number(cached.wrong_verdicts || 0) : Number(item.wrong_verdicts || 0)
        const dot = el(top, 'span', okV > 0 ? '✓' : badV > 0 ? '✗' : '○', 'wb-dot ' + (okV > 0 ? 'is-ok' : badV > 0 ? 'is-bad' : 'is-none'))
        dot.setAttribute('aria-hidden', 'true')
        if (item.title_it || item.title_en || item.prompt) {
          el(btn, 'span', (item.title_it || item.title_en || item.prompt).slice(0, 90), 'st-muted')
        }
        const metaParts = [item.level || '—']
        if (item.kind) metaParts.push(item.kind)
        if (item.chapter) metaParts.push(item.chapter)
        if (item.good_votes !== undefined || item.bad_votes !== undefined) {
          metaParts.push(`${t('votes')}: +${item.good_votes || 0}/-${item.bad_votes || 0}`)
        }
        if (item.reliability_score !== undefined) {
          metaParts.push(`${t('confidence')}: ${item.reliability_score}%`)
        }
        el(btn, 'small', metaParts.join(' · '), 'st-muted')
        btn.onclick = () => {
          selectedId = id
          list.querySelectorAll('.st-row-btn').forEach((n) => n.setAttribute('aria-pressed', 'false'))
          btn.setAttribute('aria-pressed', 'true')
          const resolved = recordMap.get(id) || item
          renderInspector(resolved)
        }
      }
    }

    async function load() {
      syncModeButtons()
      setStatus(status, t('loading'))
      levelGrid.replaceChildren()
      list.replaceChildren()
      if (mode === 'queue') {
        const qs = new URLSearchParams()
        if (courseSel.value) qs.set('course', courseSel.value)
        const out = await api('/api/review/queue' + (qs.toString() ? '?' + qs.toString() : ''))
        if (!out.ok) {
          setStatus(status, out.data?.error || t('queueUnavailable'), 'error')
          return
        }
        const items = Array.isArray(out.data?.items) ? out.data.items : Array.isArray(out.data?.queue) ? out.data.queue : []
        loadedRecords = items
        setStatus(status, '')
      } else {
        try {
          loadedRecords = await loadCurriculumRecords(courseSel.value || 'en', levelSel.value)
          recordMap = new Map(loadedRecords.map((r) => [r.record_id, r]))
          setStatus(status, '')
        } catch {
          setStatus(status, t('queueUnavailable'), 'error')
          return
        }
      }
      populateChapterFilter(loadedRecords)

      for (const lvl of CEFR_LEVELS) {
        const sub = loadedRecords.filter((it) => String(it.level || '').toUpperCase() === lvl)
        const box = el(levelGrid, 'button', '', 'review-level-card')
        box.type = 'button'
        box.dataset.level = lvl.toLowerCase()
        box.setAttribute('aria-pressed', String(levelSel.value === lvl))
        el(box, 'strong', lvl)
        el(box, 'small', `${sub.length} ${t('items')}`)
        box.onclick = () => {
          levelSel.value = levelSel.value === lvl ? '' : lvl
          load()
        }
      }

      renderListRows(loadedRecords)
      if (mode === 'browse' && filteredRecords.length) {
        fetchBatchConfidence(filteredRecords.slice(0, 100).map((it) => it.record_id)).then(() => {
          renderListRows(loadedRecords)
        })
      }
      if (selectedId) {
        const found = loadedRecords.find((r) => (r.record_id || r.id) === selectedId) || recordMap.get(selectedId)
        renderInspector(found || { record_id: selectedId, level: levelSel.value || 'A1', kind: 'question', status: 'draft' })
      }
    }

    queueModeBtn.onclick = () => { mode = 'queue'; load() }
    browseModeBtn.onclick = () => { mode = 'browse'; load() }
    refreshBtn.onclick = load
    courseSel.onchange = load
    levelSel.onchange = load
    const applyFiltersAndFetch = () => {
      const targetPool = loadedRecords.filter((it) => {
        const lvl = levelSel.value.toUpperCase()
        const ch = chapterSel.value
        const kind = kindSel.value
        if (lvl && String(it.level || '').toUpperCase() !== lvl) return false
        if (ch && String(it.chapter || '') !== ch) return false
        if (kind && it.kind && it.kind !== kind) return false
        return true
      })
      renderListRows(loadedRecords)
      if (mode === 'browse') {
        const basis = qualitySel.value === 'unreviewed' ? targetPool : filteredRecords
        const chunk = basis.slice(0, 100).map((it) => it.record_id)
        if (chunk.some((id) => id && !verdictCache.has(id))) {
          fetchBatchConfidence(chunk).then(() => renderListRows(loadedRecords))
        }
      }
    }
    chapterSel.onchange = applyFiltersAndFetch
    qualitySel.onchange = applyFiltersAndFetch
    kindSel.onchange = applyFiltersAndFetch
    searchInp.oninput = () => renderListRows(loadedRecords)
    load()
  }

  function buildProposalsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('proposalsTitle'))
    const btn = el(card, 'button', t('refreshList'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/proposals')
      if (!out.ok) { setStatus(status, out.data?.error || t('error'), 'error'); return }
      const rows = Array.isArray(out.data?.proposte) ? out.data.proposte : Array.isArray(out.data?.proposals) ? out.data.proposals : Array.isArray(out.data) ? out.data : []
      if (!rows.length) { el(list, 'p', t('noProposals'), 'st-muted'); return }
      for (const p of rows) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${p.item_slug || p.id} · ${p.tipo || ''} (${p.status || ''})`)
        const meta = [p.user_id ? `author: ${p.user_id}` : '', p.created_at ? String(p.created_at).slice(0, 19) : '', p.held ? 'HELD' : ''].filter(Boolean).join(' · ')
        if (meta) el(row, 'small', meta, p.held ? 'wb-warn' : 'st-muted')
        const det = el(row, 'details', '', 'wb-details')
        el(det, 'summary', t('viewPayload'))
        el(det, 'pre', formatPrettyJson(p.payload))
        const acts = el(row, 'div', '', 'st-actions')
        if (p.status === 'pending') {
          const ap = el(acts, 'button', t('approve'), 'st-btn is-primary')
          ap.type = 'button'
          ap.onclick = async () => { await api(`/api/proposals/${encodeURIComponent(p.id)}/approve`, { method: 'POST' }); load() }
          const rj = el(acts, 'button', t('reject'), 'st-btn')
          rj.type = 'button'
          rj.onclick = async () => { await api(`/api/proposals/${encodeURIComponent(p.id)}/reject`, { method: 'POST' }); load() }
        }
      }
    }
    btn.onclick = load
    load()
  }

  function buildContributionsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('contribTitle'))
    const btn = el(card, 'button', t('refreshSubmissions'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/contrib/submissions')
      if (!out.ok) { setStatus(status, out.data?.error || t('error'), 'error'); return }
      const rows = Array.isArray(out.data?.submissions) ? out.data.submissions : []
      if (!rows.length) { el(list, 'p', t('noSubmissions'), 'st-muted'); return }
      for (const s of rows.slice(0, 50)) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${s.target_id} · ${s.course}/${s.level} → ${s.target_locale} (${s.status})`)
        const metaParts = [`${t('license')}: ${s.license}`, `CC: ${s.cc_status}`, `+${s.votes_up || 0}/-${s.votes_down || 0}`]
        if (s.ai_assisted) metaParts.push(`${t('aiAssisted')}${s.tool_name ? `: ${s.tool_name}` : ''}`)
        el(row, 'small', metaParts.join(' · '), 'st-muted')
        const det = el(row, 'details', '', 'wb-details')
        el(det, 'summary', t('viewPayload'))
        el(det, 'pre', formatPrettyJson({ payload: parseJsonSafe(s.payload_json), provenance: parseJsonSafe(s.provenance_json) }))
        if (s.status === 'pending' || s.status === 'crowd_ready') {
          const noteInp = el(row, 'input', '', 'wb-input')
          noteInp.type = 'text'
          noteInp.placeholder = t('reviewNotePlaceholder')
          const acts = el(row, 'div', '', 'st-actions')
          for (const [dec, label] of [['approved', t('approve')], ['rejected', t('reject')]]) {
            const db = el(acts, 'button', label, 'st-btn' + (dec === 'approved' ? ' is-primary' : ''))
            db.type = 'button'
            db.onclick = async () => {
              const note = noteInp.value.trim()
              const r = await api(`/api/contrib/submissions/${encodeURIComponent(s.id)}/decision`, {
                method: 'POST',
                body: { decision: dec, ...(note ? { note } : {}) },
              })
              if (!r.ok) setStatus(status, r.data?.error || t('decisionFailed'), 'error')
              else load()
            }
          }
        }
      }
    }
    btn.onclick = load
    load()
  }

  function buildReportsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('reportsTitle'))
    const btn = el(card, 'button', t('refreshReports'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/reports')
      if (!out.ok) { setStatus(status, out.data?.error || t('error'), 'error'); return }
      const rows = Array.isArray(out.data?.segnalazioni) ? out.data.segnalazioni : Array.isArray(out.data?.reports) ? out.data.reports : Array.isArray(out.data) ? out.data : []
      if (!rows.length) { el(list, 'p', t('noReports'), 'st-muted'); return }
      for (const r of rows) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${r.domanda_id} (${r.status})`)
        el(row, 'p', r.messaggio)
        const acts = el(row, 'div', '', 'st-actions')
        if (activeTiles.some((tile) => tile.key === 'review')) {
          const jumpBtn = el(acts, 'button', t('openInReview'), 'st-btn is-primary')
          jumpBtn.type = 'button'
          jumpBtn.onclick = () => openRecordInReview(r.domanda_id)
        }
        if (r.status === 'open') {
          const resBtn = el(acts, 'button', t('markResolved'), 'st-btn')
          resBtn.type = 'button'
          resBtn.onclick = async () => { await api(`/api/reports/${encodeURIComponent(r.id)}/resolve`, { method: 'POST' }); load() }
        }
      }
    }
    btn.onclick = load
    load()
  }

  function buildUsersTab(host, isAdmin) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('usersTitle'))
    const bar = el(card, 'form', '', 'st-inline')
    const qInp = el(bar, 'input')
    qInp.type = 'search'
    qInp.placeholder = t('searchPlaceholder')
    const searchBtn = el(bar, 'button', '', 'st-btn is-primary')
    searchBtn.type = 'submit'
    searchBtn.append(makeIcon('search'))
    el(searchBtn, 'span', t('search'))
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    const pager = el(card, 'div', '', 'st-pagination')
    pager.hidden = true

    let currentPage = 1

    async function load() {
      list.replaceChildren()
      pager.replaceChildren()
      pager.hidden = true
      setStatus(status, t('loading'))
      const qs = new URLSearchParams({
        page: String(currentPage),
        limit: String(USERS_PAGE_SIZE),
      })
      if (qInp.value.trim()) qs.set('q', qInp.value.trim())
      const out = await api('/api/admin/users?' + qs.toString())
      if (!out.ok) { setStatus(status, out.data?.error || t('error'), 'error'); return }
      setStatus(status, '')
      const rows = Array.isArray(out.data?.users) ? out.data.users : []
      const total = Number(out.data?.total ?? rows.length)
      const totalPages = Math.max(1, Number(out.data?.total_pages ?? Math.ceil(total / USERS_PAGE_SIZE)))
      currentPage = Math.min(Math.max(1, Number(out.data?.page ?? currentPage)), totalPages)

      if (!rows.length) {
        el(list, 'p', t('noUsersFound'), 'st-muted')
        return
      }

      for (const u of rows) {
        const row = el(list, 'div', '', 'st-row')
        const head = el(row, 'div', '', 'st-user-head')
        const av = el(head, 'span', '', 'avatar-ring')
        const px = renderPixelArtSvg(u.avatar_px)
        if (px) av.append(px)
        else {
          const sil = makeIcon('user', 'avatar-silhouette-svg')
          av.append(sil)
        }
        av.setAttribute('aria-hidden', 'true')

        const meta = el(head, 'div', '', 'st-user-head-meta')
        const titleRow = el(meta, 'div', '', 'st-user-title')
        el(titleRow, 'strong', u.username ? `@${u.username}` : (u.email || u.id))
        if (u.suspended) el(titleRow, 'span', t('suspended'), 'st-pill is-accent')
        const subParts = []
        if (u.email) subParts.push(u.email)
        subParts.push(`Lv.${u.level || 1}`)
        if (u.created_at) subParts.push(String(u.created_at).slice(0, 10))
        el(meta, 'small', subParts.join(' · '), 'st-muted')
        if (u.bio) el(meta, 'p', u.bio, 'st-user-bio')
        const langs = u.languages
        if (langs && ((Array.isArray(langs.studying) && langs.studying.length) || (Array.isArray(langs.known) && langs.known.length))) {
          const langRow = el(meta, 'div', '', 'st-user-langs')
          if (Array.isArray(langs.studying) && langs.studying.length) {
            el(langRow, 'span', t('studying') + langs.studying.map((c) => String(c).toUpperCase()).join(', '), 'st-lang-pill')
          }
          if (Array.isArray(langs.known) && langs.known.length) {
            el(langRow, 'span', t('knows') + langs.known.map((c) => String(c).toUpperCase()).join(', '), 'st-lang-pill')
          }
        }

        const current = new Set(Array.isArray(u.ruoli) ? u.ruoli : [u.ruolo || 'student'])
        const targetIsAdmin = current.has('admin')
        const selectedSet = new Set(current)

        const roleGroup = el(row, 'div', '', 'st-role-group')
        el(roleGroup, 'span', t('rolesLabel'), 'st-group-label')
        const roleWrap = el(roleGroup, 'div', '', 'st-role-select')

        const permGroup = el(row, 'div', '', 'st-role-group')
        el(permGroup, 'span', t('effectivePermissions'), 'st-group-label')
        const permGrid = el(permGroup, 'div', '', 'st-perm-grid')

        function renderPermissions() {
          permGrid.replaceChildren()
          for (const perm of PERMISSIONS) {
            const enabled = perm.roles.some((r) => selectedSet.has(r))
            const chip = el(permGrid, 'span', '', 'st-perm-chip ' + (enabled ? 'is-enabled' : 'is-disabled'))
            chip.append(makeIcon(enabled ? 'check' : 'minus'))
            el(chip, 'span', t(perm.key))
          }
        }

        if (isAdmin) {
          for (const r of ASSIGNABLE_ROLES) {
            const cap = el(roleWrap, 'button', '', 'st-role-capsule')
            cap.type = 'button'
            cap.setAttribute('aria-pressed', String(selectedSet.has(r)))
            cap.append(makeIcon(ROLE_ICONS[r] || 'badge'))
            el(cap, 'span', roleLabel(r))
            cap.onclick = () => {
              if (selectedSet.has(r)) selectedSet.delete(r)
              else selectedSet.add(r)
              cap.setAttribute('aria-pressed', String(selectedSet.has(r)))
              renderPermissions()
            }
          }
          if (targetIsAdmin) {
            const adminCap = el(roleWrap, 'span', '', 'st-role-capsule is-locked is-active')
            adminCap.title = t('adminRoleProtected')
            adminCap.append(makeIcon('lock'))
            el(adminCap, 'span', roleLabel('admin'))
          }
        } else {
          for (const r of current) {
            const cap = el(roleWrap, 'span', '', 'st-role-capsule is-active is-locked')
            cap.append(makeIcon(ROLE_ICONS[r] || 'badge'))
            el(cap, 'span', roleLabel(r))
          }
        }

        renderPermissions()

        if (isAdmin) {
          const acts = el(row, 'div', '', 'st-actions')
          const saveBtn = el(acts, 'button', '', 'st-btn is-primary')
          saveBtn.type = 'button'
          saveBtn.append(makeIcon('save'))
          el(saveBtn, 'span', t('saveRoles'))
          saveBtn.onclick = async () => {
            const selected = [...ASSIGNABLE_ROLES.filter((r) => selectedSet.has(r))]
            if (targetIsAdmin) selected.push('admin')
            if (!selected.length) {
              setStatus(status, t('selectOneRole'), 'error')
              return
            }
            const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}/role`, {
              method: 'POST',
              body: { ruoli: selected },
            })
            if (!r.ok) {
              setStatus(status, r.data?.error || t('roleUpdateFailed'), 'error')
            } else {
              setStatus(status, t('rolesUpdated'), 'ok')
              load()
            }
          }
          const resetBtn = el(acts, 'button', '', 'st-btn')
          resetBtn.type = 'button'
          resetBtn.append(makeIcon('reset'))
          el(resetBtn, 'span', t('resetSync'))
          resetBtn.onclick = async () => {
            const who = u.username ? `@${u.username}` : (u.email || u.id)
            if (!confirm(t('confirmResetSync', { who }))) return
            const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}/progress`, { method: 'DELETE' })
            if (!r.ok) setStatus(status, r.data?.error || t('resetFailed'), 'error')
            else setStatus(status, t('syncCleared', { who }), 'ok')
          }
          if (!targetIsAdmin) {
            const delBtn = el(acts, 'button', '', 'st-btn is-danger')
            delBtn.type = 'button'
            delBtn.append(makeIcon('trash'))
            el(delBtn, 'span', t('delete'))
            delBtn.onclick = async () => {
              const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE' })
              if (!r.ok) setStatus(status, r.data?.error || t('deleteFailed'), 'error')
              else load()
            }
          }
        }
      }

      if (total > USERS_PAGE_SIZE || totalPages > 1) {
        pager.hidden = false
        const prevBtn = el(pager, 'button', '', 'st-btn')
        prevBtn.type = 'button'
        prevBtn.disabled = currentPage <= 1
        prevBtn.append(makeIcon('chevronLeft'))
        el(prevBtn, 'span', t('previous'))
        prevBtn.onclick = () => { if (currentPage > 1) { currentPage--; load() } }

        el(pager, 'span', `${t('page')} ${currentPage} / ${totalPages} · ${total} ${t('usersCount')}`, 'st-pagination-info')

        const nextBtn = el(pager, 'button', '', 'st-btn')
        nextBtn.type = 'button'
        nextBtn.disabled = currentPage >= totalPages
        el(nextBtn, 'span', t('next'))
        nextBtn.append(makeIcon('chevronRight'))
        nextBtn.onclick = () => { if (currentPage < totalPages) { currentPage++; load() } }
      }
    }

    bar.onsubmit = (e) => { e.preventDefault(); currentPage = 1; load() }
    load()
  }

  function buildInvitesAndTokensTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('invitesTitle'))
    const status = el(card, 'p', '', 'st-status')

    const invRow = el(card, 'div', '', 'st-actions')
    const invBtn = el(invRow, 'button', t('generateInvite'), 'st-btn is-primary')
    invBtn.type = 'button'
    const invOut = el(card, 'code', '', 'st-code')
    invOut.hidden = true
    invBtn.onclick = async () => {
      const r = await api('/api/auth/invite', { method: 'POST', body: { ruolo: 'editor' } })
      if (!r.ok) { setStatus(status, r.data?.error || t('error'), 'error'); return }
      invOut.hidden = false
      invOut.textContent = r.data.code
    }

    el(card, 'h3', t('agentTokensHeading'))
    const tokForm = el(card, 'form', '', 'st-inline')
    const tokName = el(tokForm, 'input')
    tokName.type = 'text'
    tokName.required = true
    tokName.placeholder = 'reviewer-01'
    const tokBtn = el(tokForm, 'button', t('createToken'), 'st-btn is-primary')
    tokBtn.type = 'submit'
    const syncTokBtn = () => { tokBtn.disabled = tokName.value.trim().length === 0 }
    tokName.addEventListener('input', syncTokBtn)
    syncTokBtn()
    const tokSecret = el(card, 'code', '', 'st-code')
    tokSecret.hidden = true
    const tokList = el(card, 'div', '', 'st-list')

    async function loadTokens() {
      tokList.replaceChildren()
      const r = await api('/api/admin/agent-tokens')
      if (!r.ok) return
      for (const tk of r.data?.tokens || []) {
        const row = el(tokList, 'div', '', 'st-row')
        el(row, 'strong', `${tk.name}${tk.revoked_at ? ` (${t('revoked')})` : ''}`)
        el(row, 'small', tk.scopes || '', 'st-muted')
        if (!tk.revoked_at) {
          const rev = el(row, 'button', t('revoke'), 'st-btn')
          rev.type = 'button'
          rev.onclick = async () => {
            await api(`/api/admin/agent-tokens/${encodeURIComponent(tk.id)}/revoke`, { method: 'POST' })
            loadTokens()
          }
        }
      }
    }

    tokForm.onsubmit = async (e) => {
      e.preventDefault()
      if (!tokName.value.trim()) return
      tokBtn.disabled = true
      try {
        const r = await api('/api/admin/agent-tokens', { method: 'POST', body: { name: tokName.value.trim() } })
        if (!r.ok) { setStatus(status, r.data?.error || t('error'), 'error'); return }
        tokName.value = ''
        tokSecret.hidden = false
        tokSecret.textContent = r.data.token
        loadTokens()
      } finally { syncTokBtn() }
    }
    loadTokens()
  }

  function buildRevisionsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('revisionsTitle'))
    const btn = el(card, 'button', t('refreshRevisions'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const r = await api('/api/revisions')
      if (!r.ok) { setStatus(status, r.data?.error || t('error'), 'error'); return }
      const rows = Array.isArray(r.data?.revisions) ? r.data.revisions : []
      if (!rows.length) { el(list, 'p', t('noRevisions'), 'st-muted'); return }
      for (const rev of rows.slice(0, 50)) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${rev.item_slug} (${rev.tipo})`)
        el(row, 'small', `${rev.created_at || ''}${rev.reverted_at ? ` · ${t('reverted')}` : ''}`, 'st-muted')
        if (!rev.reverted_at) {
          const rb = el(row, 'button', t('rollback'), 'st-btn')
          rb.type = 'button'
          rb.onclick = async () => {
            const out = await api(`/api/revisions/${encodeURIComponent(rev.id)}/rollback`, {
              method: 'POST',
              body: { reason: 'Admin rollback via /dashboard/' },
            })
            if (!out.ok) setStatus(status, out.data?.error || t('rollbackFailed'), 'error')
            else load()
          }
        }
      }
    }
    btn.onclick = load
    load()
  }

  function buildGuideTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('guideTitle'))
    el(card, 'p', t('guideBody'))
  }

  let activeUser = null
  let activeTiles = []

  function buildTilesForUser(roles) {
    const isAdmin = roles.includes('admin')
    const isStaff = hasAny(roles, ['teacher', 'editor', 'moderator', 'admin'])
    const tiles = []
    if (!isStaff) {
      tiles.push({ key: 'contribute', icon: 'contrib', tone: 'editorial', title: t('tileContribute'), href: '../contribute/index.html' })
      tiles.push({ key: 'leaderboards', icon: 'trophy', tone: 'personal', title: t('tileLeaderboards'), href: '../leaderboard/index.html' })
      return tiles
    }
    if (hasAny(roles, ['teacher', 'editor', 'admin'])) {
      tiles.push({ key: 'review', icon: 'review', tone: 'editorial', title: t('tileReview'), render: buildReviewTab })
    }
    if (isAdmin) {
      tiles.push({ key: 'proposals', icon: 'proposals', tone: 'admin', title: t('tileProposals'), render: buildProposalsTab })
    }
    tiles.push({ key: 'contrib', icon: 'contrib', tone: 'editorial', title: t('tileContrib'), render: buildContributionsTab })
    if (hasAny(roles, ['moderator', 'admin'])) {
      tiles.push({ key: 'reports', icon: 'reports', tone: 'moderation', title: t('tileReports'), render: buildReportsTab })
      tiles.push({ key: 'users', icon: 'users', tone: 'moderation', title: t('tileUsers'), render: (h) => buildUsersTab(h, isAdmin) })
    }
    if (isAdmin) {
      tiles.push({ key: 'revisions', icon: 'revisions', tone: 'admin', title: t('tileRevisions'), render: buildRevisionsTab })
      tiles.push({ key: 'invites', icon: 'key', tone: 'admin', title: t('tileInvites'), render: buildInvitesAndTokensTab })
    }
    tiles.push({ key: 'guide', icon: 'guide', tone: 'editorial', title: t('tileGuide'), render: buildGuideTab })
    return tiles
  }

  function renderHub() {
    if (!activeUser) return
    const roles = Array.isArray(activeUser.ruoli) ? activeUser.ruoli : [activeUser.ruolo || 'student']
    const isAdmin = roles.includes('admin')
    setHeaderCrumbs('')
    renderHeaderActions(true)
    root.replaceChildren()

    const head = el(root, 'div', '', 'dash-hub-head-bar')
    el(head, 'h1', t('dashboard'))
    const pills = el(head, 'div', '', 'dash-hub-pills')
    const rolePill = el(pills, 'span', '', 'dash-role-pill')
    rolePill.append(makeIcon('badge'))
    el(rolePill, 'span', roles.map(roleLabel).join(' · '))
    if (isAdmin) appendSecurityCapsules(pills, activeUser)

    const grid = el(root, 'div', '', 'dash-hub-grid')
    for (const tile of activeTiles) {
      if (tile.href) {
        const card = el(grid, 'a', '', 'dash-hub-card')
        card.href = tile.href
        card.dataset.tone = tile.tone || 'personal'
        card.append(makeIcon(tile.icon, 'dash-hub-icon'))
        el(card, 'h2', tile.title)
      } else {
        const card = el(grid, 'button', '', 'dash-hub-card')
        card.type = 'button'
        card.dataset.tone = tile.tone || 'personal'
        card.append(makeIcon(tile.icon, 'dash-hub-icon'))
        el(card, 'h2', tile.title)
        card.onclick = () => {
          location.hash = '#' + tile.key
          renderSection(tile)
        }
      }
    }
  }

  function renderSection(tile) {
    setHeaderCrumbs(tile.title, () => {
      location.hash = '#hub'
      renderHub()
    })
    renderHeaderActions(true)
    root.replaceChildren()

    const head = el(root, 'div', '', 'st-section-head')
    el(head, 'h1', tile.title)

    const body = el(root, 'div')
    tile.render(body)
  }

  function renderRouteFromHash() {
    const rawHash = String(location.hash || '').replace(/^#+/, '')
    const [keyPart, queryPart] = rawHash.split('?')
    const key = keyPart.toLowerCase()
    if (key === 'review' && queryPart) {
      const id = new URLSearchParams(queryPart).get('id')
      if (id) pendingReviewId = id
    }
    const match = activeTiles.find((tile) => tile.key === key && typeof tile.render === 'function')
    if (match) renderSection(match)
    else renderHub()
  }

  window.addEventListener('hashchange', () => {
    if (activeUser) renderRouteFromHash()
  })

  async function boot() {
    const session = readCloudSession()
    if (!session) {
      renderAccessNotice(
        t('signInTitle'),
        t('signInBody'),
        [
          [t('signInCta'), '../account/index.html?next=dashboard', true],
          [t('adminSignInZt'), getApiOrigin() + '/api/auth/admin-elevate?mode=login', false],
        ],
      )
      return
    }
    renderHeaderActions(true)
    root.replaceChildren()
    el(root, 'p', t('loadingDashboard'), 'st-muted')
    try {
      const out = await api('/api/me')
      if (!out.ok || !out.data?.user) {
        try { localStorage.removeItem(STORAGE_KEYS.session) } catch {}
        renderAccessNotice(
          t('sessionExpired'),
          t('signInAgain'),
          [[t('signInCta'), '../account/index.html?next=dashboard', true]],
        )
        return
      }
      activeUser = out.data.user
      const roles = Array.isArray(activeUser.ruoli) ? activeUser.ruoli : [activeUser.ruolo || 'student']
      activeTiles = buildTilesForUser(roles)
      renderRouteFromHash()
    } catch {
      renderAccessNotice(
        t('apiUnreachable'),
        t('unableVerifySession'),
        [[t('retry'), './index.html', true]],
      )
    }
  }

  window.addEventListener('poliglotta:language', (e) => {
    lang = normalizeLocale(e.detail || document.documentElement.lang || 'it')
    if (activeUser) {
      const roles = Array.isArray(activeUser.ruoli) ? activeUser.ruoli : [activeUser.ruolo || 'student']
      activeTiles = buildTilesForUser(roles)
      renderRouteFromHash()
    } else {
      boot()
    }
  })

  boot()
}
