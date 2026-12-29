// Dedicated public Leaderboard page (/leaderboard/index.html) client.
// Pure DOM APIs only (never injects HTML strings).
import { getApiOrigin } from './storage.js'
import { el, svgEl } from './dom.js'
import { LANG_FLAGS, LANG_EN_NAMES } from './locales-meta.js'
import { LEADERBOARD_I18N, normalizeLocale } from './leaderboard-i18n.js'

const PIXEL_ART_RE = /^PX1:([0-9a-f]{6}){1,16}:[0-9a-f]{256}$/i

function renderPixelArtSvg(px) {
  if (typeof px !== 'string' || !PIXEL_ART_RE.test(px)) return null
  const parts = px.split(':')
  const palHex = parts[1]
  const idxStr = parts[2]
  const palette = []
  for (let i = 0; i < palHex.length; i += 6) palette.push('#' + palHex.slice(i, i + 6))
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('class', 'avatar-px-svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('shape-rendering', 'crispEdges')
  for (let i = 0; i < 256; i++) {
    const color = palette[parseInt(idxStr[i], 16)]
    if (!color) continue
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    rect.setAttribute('x', String(i % 16))
    rect.setAttribute('y', String(Math.floor(i / 16)))
    rect.setAttribute('width', '1')
    rect.setAttribute('height', '1')
    rect.setAttribute('fill', color)
    svg.append(rect)
  }
  return svg
}

function makeSilhouette() {
  return svgEl(
    [
      ['circle', { cx: 12, cy: 8, r: 4 }],
      'M4 20c0-3.6 3.6-6 8-6s8 2.4 8 6',
    ],
    'avatar-silhouette-svg',
    { strokeWidth: '1.9' },
  )
}

function makeCrown() {
  return svgEl(['M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z'], 'lb-crown-svg', {
    fill: 'currentColor',
    stroke: 'none',
  })
}

function fillAvatar(node, px, ringClass) {
  node.className = 'avatar-ring ' + ringClass
  node.replaceChildren()
  const svg = renderPixelArtSvg(px)
  node.append(svg || makeSilhouette())
}

const root = document.getElementById('leaderboard-root')
if (root) {
  let lang = normalizeLocale(document.documentElement.lang || 'it')
  const t = (key, vars) => {
    const dict = LEADERBOARD_I18N[lang] || LEADERBOARD_I18N.en
    let s = dict[key] ?? LEADERBOARD_I18N.en[key] ?? key
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
    }
    return s
  }
  let course = ''
  let state = { kind: 'loading', rows: [] }

  const hero = el(root, 'section', '', 'lb-hero')
  const titleEl = el(hero, 'h1', '')
  const subtitleEl = el(hero, 'p', '')

  const filters = el(hero, 'div', '', 'lb-filters')
  filters.setAttribute('role', 'group')
  const scopes = [
    ['', null],
    ['en', '🇬🇧 English'],
    ['de', '🇩🇪 Deutsch'],
  ]
  const buttons = new Map()

  const status = el(root, 'p', '', 'lb-status')
  status.setAttribute('role', 'status')
  const podiumHost = el(root, 'section', '', 'lb-podium')
  const listHost = el(root, 'section', '', 'lb-list')

  function applyStaticText() {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = t('pageTitle')
    const crumb = document.querySelector('header .crumb-current')
    if (crumb) crumb.textContent = t('crumb')
    titleEl.textContent = t('title')
    subtitleEl.textContent = t('subtitle')
    filters.setAttribute('aria-label', t('filterLabel'))
    const allBtn = buttons.get('')
    if (allBtn) allBtn.textContent = t('allLanguages')
  }

  function renderFlagDots(parent, member) {
    const langs = member.languages?.studying || []
    if (!langs.length) return
    const row = el(parent, 'div', '', 'lb-flags')
    for (const code of langs.slice(0, 5)) {
      const dot = el(row, 'span', LANG_FLAGS[code] || code.toUpperCase(), 'lb-flag-dot')
      dot.title = LANG_EN_NAMES[code] || code.toUpperCase()
      dot.setAttribute('aria-label', dot.title)
    }
  }

  function renderPodiumSlot(member, rank) {
    const card = el(podiumHost, 'article', '', `lb-podium-card is-rank-${rank}`)
    if (rank === 1) card.append(makeCrown())
    const rankPill = el(card, 'span', `#${rank}`, 'lb-rank-pill')
    rankPill.setAttribute('aria-label', t('rankLabel', { n: rank }))
    const av = el(card, 'span', '', 'avatar-ring is-lg')
    const ring = rank === 1 ? 'ring-gold' : rank === 2 ? 'ring-silver' : 'ring-bronze'
    fillAvatar(av, member.avatar_px, ring)
    el(card, 'strong', member.username || t('learnerFallback'), 'lb-name')
    const xp = member.reputation?.xp ?? 0
    const contrib = member.contributions ?? 0
    el(card, 'span', course ? `${contrib} ${t('contributions')}` : `${xp} XP · ${contrib} ${t('contribShort')}`, 'lb-metric')
    renderFlagDots(card, member)
  }

  function renderState() {
    applyStaticText()
    for (const [k, btn] of buttons) {
      const active = k === course
      btn.classList.toggle('is-active', active)
      btn.setAttribute('aria-pressed', String(active))
    }
    podiumHost.replaceChildren()
    listHost.replaceChildren()
    if (state.kind === 'loading') {
      status.textContent = t('loading')
      return
    }
    if (state.kind === 'error') {
      status.textContent = t('unavailable')
      return
    }
    const rows = state.rows
    if (!rows.length) {
      status.textContent = ''
      const empty = el(listHost, 'div', '', 'lb-empty pg-card')
      el(empty, 'p', t('empty'))
      const cta = el(empty, 'a', '', 'pg-btn pg-btn-primary')
      cta.href = '../account/index.html?focus=public#profile'
      cta.style.display = 'inline-flex'
      cta.style.alignItems = 'center'
      cta.style.gap = '0.45rem'
      const eyeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      eyeIcon.setAttribute('viewBox', '0 0 24 24')
      eyeIcon.setAttribute('fill', 'none')
      eyeIcon.setAttribute('stroke', 'currentColor')
      eyeIcon.setAttribute('stroke-width', '1.9')
      eyeIcon.setAttribute('stroke-linecap', 'round')
      eyeIcon.setAttribute('stroke-linejoin', 'round')
      eyeIcon.setAttribute('aria-hidden', 'true')
      eyeIcon.style.width = '1.05rem'
      eyeIcon.style.height = '1.05rem'
      eyeIcon.style.flexShrink = '0'
      const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p1.setAttribute('d', 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z')
      const c1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
      c1.setAttribute('cx', '12')
      c1.setAttribute('cy', '12')
      c1.setAttribute('r', '3')
      eyeIcon.append(p1, c1)
      cta.append(eyeIcon)
      el(cta, 'span', t('enablePublicCta'))
      return
    }
    status.textContent = ''
    // Podium visual order: 2nd (left), 1st (center elevated), 3rd (right)
    const order = []
    if (rows[1]) order.push([rows[1], 2])
    if (rows[0]) order.push([rows[0], 1])
    if (rows[2]) order.push([rows[2], 3])
    for (const [m, rank] of order) renderPodiumSlot(m, rank)

    if (rows.length > 3) {
      for (let i = 3; i < rows.length; i++) {
        const m = rows[i]
        const row = el(listHost, 'div', '', 'lb-row')
        el(row, 'span', `#${i + 1}`, 'lb-row-rank')
        const av = el(row, 'span', '', 'avatar-ring')
        fillAvatar(av, m.avatar_px, 'ring-slate')
        const meta = el(row, 'div', '', 'lb-row-meta')
        el(meta, 'strong', m.username || t('learnerFallback'))
        renderFlagDots(meta, m)
        const xp = m.reputation?.xp ?? 0
        const contrib = m.contributions ?? 0
        el(row, 'span', course ? `${contrib} ${t('contributions')}` : `${xp} XP · ${contrib} ${t('contribShort')}`, 'lb-row-score')
      }
    }
  }

  async function load(nextCourse) {
    course = nextCourse
    state = { kind: 'loading', rows: [] }
    renderState()
    try {
      const res = await fetch(getApiOrigin() + '/api/leaderboard?course=' + encodeURIComponent(course))
      const data = await res.json().catch(() => ({}))
      if (course !== nextCourse) return
      const rows = Array.isArray(data?.leaderboard) ? data.leaderboard : []
      state = { kind: 'ok', rows }
      renderState()
    } catch {
      if (course !== nextCourse) return
      state = { kind: 'error', rows: [] }
      renderState()
    }
  }

  for (const [val, label] of scopes) {
    const btn = el(filters, 'button', label ?? t('allLanguages'), 'lb-filter-btn')
    btn.type = 'button'
    btn.onclick = () => load(val)
    buttons.set(val, btn)
  }

  window.addEventListener('poliglotta:language', (e) => {
    lang = normalizeLocale(e.detail || document.documentElement.lang || 'it')
    renderState()
  })

  load('')
}
