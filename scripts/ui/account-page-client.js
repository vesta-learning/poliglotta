// Redesigned Private Area (/account/index.html) client.
// Pure DOM APIs only, offline SVG QR code via qrcode-generator,
// 16x16 pixel-art avatar converter, shift-free live Public Profile Preview card + Draft capsule,
// language select pickers, hidden email eye toggle, and calm 4-tab layout.
import qrcode from 'qrcode-generator'
import { LANG_FLAGS, LANG_EN_NAMES } from './locales-meta.js'
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'
import { ACCOUNT_I18N, normalizeLocale } from './account-i18n.js'

const EXCLUDED_CLEAR_KEYS = new Set([STORAGE_KEYS.ui, STORAGE_KEYS.reading, STORAGE_KEYS.apiOrigin])
const SAVED_TOKENS_KEY = 'polyglotta.savedContribTokens.v1'
const PIXEL_ART_RE = /^PX1:[0-9a-f]{6}(?:[0-9a-f]{6}){0,15}:[0-9a-f]{256}$/
const SVG_NS = 'http://www.w3.org/2000/svg'

const LANG_OPTIONS = [
  ['it', '🇮🇹 Italiano'],
  ['en', '🇬🇧 English'],
  ['de', '🇩🇪 Deutsch'],
  ['fr', '🇫🇷 Français'],
  ['es', '🇪🇸 Español'],
  ['pt', '🇵🇹 Português'],
  ['nl', '🇳🇱 Nederlands'],
  ['pl', '🇵🇱 Polski'],
  ['ru', '🇷🇺 Русский'],
  ['tr', '🇹🇷 Türkçe'],
  ['ar', '🇸🇦 العربية'],
  ['hi', '🇮🇳 हिन्दी'],
  ['ja', '🇯🇵 日本語'],
  ['ko', '🇰🇷 한국어'],
  ['zh', '🇨🇳 中文'],
]
const LANG_LABEL_MAP = Object.fromEntries(LANG_OPTIONS)

const ICONS = {
  home: ['M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5.5v-6.5h-5V22H4a1 1 0 0 1-1-1z'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'm9 12 2 2 4-4'],
  shieldOff: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'm9.5 9.5 5 5', 'm14.5 9.5-5 5'],
  login: ['M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4', 'M10 17l5-5-5-5', 'M15 12H3'],
  userPlus: ['M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M20 8v6', 'M23 11h-6'],
  lock: ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z'],
  key: ['M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', 'M10 11v6', 'M14 11v6'],
  globe: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
  github: ['M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22'],
  edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
  check: ['m5 13 4 4L19 7'],
  copy: ['M9 9h10v10H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  eyeOff: ['M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94', 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19', 'M1 1l22 22'],
  at: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94'],
  refresh: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  sparkles: ['M12 3l2.2 5.3L20 10l-5.8 1.7L12 17l-2.2-5.3L4 10l5.8-1.7z'],
  lang: ['M5 8l6 6', 'M4 14l6-6 2-3', 'M2 5h12', 'M7 2h1', 'm22 22-5-10-5 10', 'M14 18h6'],
  badge: ['M12 2l3 7h7l-5.5 4.5L18.5 21 12 17l-6.5 4 2-7.5L2 9h7z'],
  upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
  download: ['M12 3v12', 'm7 10 5 5 5-5', 'M4 19h16'],
}

const root = document.getElementById('account-page-root')
if (root) {
  let lang = normalizeLocale(document.documentElement.lang || 'it')
  let pendingFocusPublic = new URLSearchParams(location.search).get('focus') === 'public'
  const t = (key, vars) => {
    const dict = ACCOUNT_I18N[lang] || ACCOUNT_I18N.en
    let s = dict[key] ?? ACCOUNT_I18N.en[key] ?? key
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

  function makeLabelWithIcon(parent, iconKey, text) {
    const lbl = el(parent, 'label')
    const row = el(lbl, 'span', '', 'ac-label-row')
    row.append(makeIcon(iconKey))
    el(row, 'span', text)
    return lbl
  }

  function makeCardHead(parent, iconKey, titleText) {
    const head = el(parent, 'div', '', 'ac-card-head')
    head.append(makeIcon(iconKey))
    el(head, 'h2', titleText)
    return head
  }

  function setStatus(node, text, kind = '') {
    if (!node) return
    node.textContent = text
    node.className = 'ac-status' + (kind ? ' is-' + kind : '')
  }

  const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/
  const TOTP_RE = /^\d{6}$/

  function makeIconBtn(parent, iconKey, label, className = 'ac-btn') {
    const btn = el(parent, 'button', '', className)
    btn.type = 'submit'
    btn.append(makeIcon(iconKey))
    el(btn, 'span', label)
    return btn
  }

  function makeField(parent, iconKey, labelText) {
    const label = el(parent, 'label')
    const head = el(label, 'span', '', 'ac-field-head')
    head.append(makeIcon(iconKey))
    el(head, 'span', labelText)
    return el(label, 'input')
  }

  function flashYellow(target) {
    if (!target) return
    target.classList.remove('is-flash-yellow')
    void target.offsetWidth
    target.classList.add('is-flash-yellow')
    const clear = () => target.classList.remove('is-flash-yellow')
    target.addEventListener('animationend', clear, { once: true })
    setTimeout(clear, 1900)
  }

  function bindFormValidation(form, submitBtn, isValidFn) {
    let busy = false
    const sync = () => {
      const valid = Boolean(isValidFn())
      submitBtn.disabled = busy
      if (!busy && !valid) submitBtn.setAttribute('aria-disabled', 'true')
      else submitBtn.removeAttribute('aria-disabled')
    }
    submitBtn.addEventListener('click', (e) => {
      if (submitBtn.getAttribute('aria-disabled') === 'true') {
        e.preventDefault()
        e.stopImmediatePropagation()
        const inputs = Array.from(form.querySelectorAll('input:not([type="hidden"])'))
        const missing = inputs.filter((inp) => (inp.required && !inp.value.trim()) || (typeof inp.checkValidity === 'function' && !inp.checkValidity()))
        const targets = missing.length ? missing : inputs
        targets.forEach(flashYellow)
        if (targets[0] && typeof targets[0].focus === 'function') targets[0].focus()
      }
    }, true)
    form.addEventListener('input', sync)
    form.addEventListener('change', sync)
    form.addEventListener('animationstart', (e) => {
      if (e && e.animationName === 'pg-autofill-start') sync()
    })
    sync()
    setTimeout(sync, 250)
    return {
      sync,
      setBusy(next) {
        busy = Boolean(next)
        sync()
      },
    }
  }

  function readSession() {
    return readCloudSession()
  }

  function writeSession(data) {
    try { localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(data)) } catch {}
    window.dispatchEvent(new Event('poliglotta:session'))
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEYS.session)
      localStorage.removeItem(SAVED_TOKENS_KEY)
      sessionStorage.removeItem('polyglotta.cloudRevision')
    } catch {}
    window.dispatchEvent(new Event('poliglotta:session'))
  }

  function readSavedTokens() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SAVED_TOKENS_KEY) || '{}')
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch { return {} }
  }

  function writeSavedToken(id, token) {
    if (!id || !token) return
    try {
      const map = readSavedTokens()
      map[id] = token
      localStorage.setItem(SAVED_TOKENS_KEY, JSON.stringify(map))
    } catch {}
  }

  function deleteSavedToken(id) {
    try {
      const map = readSavedTokens()
      delete map[id]
      localStorage.setItem(SAVED_TOKENS_KEY, JSON.stringify(map))
    } catch {}
  }

  function clearLocalStudyProgress() {
    try {
      const toRemove = []
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith('polyglotta.') && !EXCLUDED_CLEAR_KEYS.has(key)) {
          toRemove.push(key)
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k))
    } catch {}
  }

  function avatarRingClass(level) {
    const rings = ['ring-slate', 'ring-copper', 'ring-bronze', 'ring-silver', 'ring-emerald', 'ring-gold', 'ring-royal']
    return rings[Math.max(0, Math.min(rings.length - 1, (Number(level) || 1) - 1))]
  }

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
      const color = palette[ci] || palette[0]
      const r = document.createElementNS(SVG_NS, 'rect')
      r.setAttribute('x', String(idx % 16))
      r.setAttribute('y', String(Math.floor(idx / 16)))
      r.setAttribute('width', '1')
      r.setAttribute('height', '1')
      r.setAttribute('fill', color)
      svg.append(r)
    }
    return svg
  }

  function fillAvatarNode(node, px, _initialText, ringClass) {
    node.className = ringClass
    node.replaceChildren()
    const svg = renderPixelArtSvg(px)
    node.append(svg || makeIcon('user', 'avatar-silhouette-svg'))
  }

  // Convert any uploaded image into a compact 16x16 pixel-art string (max 16 RGB colors, <= 357 bytes).
  async function imageFileToPixelArt(file) {
    const imgUrl = URL.createObjectURL(file)
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image()
        im.onload = () => resolve(im)
        im.onerror = () => reject(new Error('Image load failed'))
        im.src = imgUrl
      })
      const canvas = document.createElement('canvas')
      canvas.width = 16
      canvas.height = 16
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(0, 0, 16, 16)
      const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height)
      const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2))
      const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2))
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 16, 16)
      const { data } = ctx.getImageData(0, 0, 16, 16)
      // Quantize each channel to 4-bit buckets (16 levels per channel) and pick top 16 colors
      const pixels = []
      const counts = new Map()
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255
        const r = Math.round((data[i] * a + 248 * (1 - a)) / 17) * 17
        const g = Math.round((data[i + 1] * a + 250 * (1 - a)) / 17) * 17
        const b = Math.round((data[i + 2] * a + 252 * (1 - a)) / 17) * 17
        const hex = ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')
        pixels.push([r, g, b, hex])
        counts.set(hex, (counts.get(hex) || 0) + 1)
      }
      const palette = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16)
        .map(([hex]) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), hex])
      let indices = ''
      for (const [r, g, b] of pixels) {
        let bestIdx = 0
        let bestDist = Infinity
        for (let pi = 0; pi < palette.length; pi++) {
          const [pr, pg, pb] = palette[pi]
          const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
          if (d < bestDist) { bestDist = d; bestIdx = pi }
        }
        indices += bestIdx.toString(16)
      }
      return `PX1:${palette.map((p) => p[3]).join('')}:${indices}`
    } finally {
      URL.revokeObjectURL(imgUrl)
    }
  }

  function formatBase32Manual(secret) {
    return String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '').replace(/(.{4})/g, '$1 ').trim()
  }

  function normalizeUrlInput(raw, { defaultGithub = false } = {}) {
    let s = String(raw || '').trim()
    if (!s) return ''
    if (/^https?:\/\//i.test(s)) {
      if (/^http:\/\//i.test(s)) return ''
    } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) {
      return ''
    } else if (defaultGithub && /^@?[a-zA-Z0-9-]{1,39}$/.test(s)) {
      s = 'https://github.com/' + s.replace(/^@+/, '')
    } else if (s.includes('.')) {
      s = 'https://' + s.replace(/^\/+/, '')
    } else {
      return ''
    }
    try {
      const u = new URL(s)
      return u.protocol === 'https:' && u.hostname ? u.href : ''
    } catch { return '' }
  }

  function stripSchemeForDisplay(href) {
    return String(href || '').trim().replace(/^https:\/\//i, '').replace(/\/+$/, '')
  }

  function shortUrlLabel(href) {
    try {
      const u = new URL(href)
      const path = u.pathname.replace(/\/+$/, '')
      return u.hostname + (path && path !== '/' ? path : '')
    } catch { return stripSchemeForDisplay(href) }
  }

  function uniqueIso(list) {
    return [...new Set((Array.isArray(list) ? list : []).map((s) => String(s).trim().toLowerCase()).filter((s) => /^[a-z]{2,3}$/.test(s)))]
  }

  async function api(path, opts = {}) {
    const session = readSession()
    const headers = { ...(opts.headers || {}) }
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
    if (opts.auth !== false && session?.token) {
      headers.Authorization = 'Bearer ' + session.token
    }
    const res = await fetch(getApiOrigin() + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, status: res.status, data }
  }

  function updateHeaderCrumb() {
    const host = document.getElementById('shell-crumbs')
    if (!host) return
    host.replaceChildren()
    el(host, 'span', '/', 'crumb').setAttribute('aria-hidden', 'true')
    const cur = el(host, 'span', t('accountCrumb'), 'crumb-current')
    cur.setAttribute('aria-current', 'page')
  }

  function renderHeaderActions() {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = t('pageTitle')
    updateHeaderCrumb()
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

  function renderOfflineQrSvg(uri) {
    const qr = qrcode(0, 'M')
    qr.addData(uri)
    qr.make()
    const count = qr.getModuleCount()
    const margin = 3
    const size = count + margin * 2
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`)
    svg.setAttribute('width', '184')
    svg.setAttribute('height', '184')
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', t('qrAriaLabel'))
    svg.classList.add('ac-qr-svg')
    const bg = document.createElementNS(SVG_NS, 'rect')
    bg.setAttribute('width', String(size))
    bg.setAttribute('height', String(size))
    bg.setAttribute('fill', '#ffffff')
    svg.append(bg)
    let pathData = ''
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) pathData += `M${c + margin},${r + margin}h1v1h-1z`
      }
    }
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', pathData)
    path.setAttribute('fill', '#111827')
    svg.append(path)
    return svg
  }

  function nextTargetAfterAuth() {
    const next = new URLSearchParams(location.search).get('next')
    if (next === 'staff' || next === 'dashboard') return '../dashboard/index.html'
    return ''
  }

  function renderRecoveryNotice(code, onDone) {
    renderHeaderActions(true)
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card ac-recovery-card')
    makeCardHead(card, 'key', t('saveRecoveryTitle'))
    el(card, 'p', t('saveRecoveryBody'))
    const row = el(card, 'div', '', 'ac-copy-row')
    el(row, 'code', code, 'ac-code-box').dir = 'ltr'
    const copyBtn = el(row, 'button', '', 'ac-btn')
    copyBtn.type = 'button'
    copyBtn.append(makeIcon('copy'))
    const copyLbl = el(copyBtn, 'span', t('copy'))
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(code)
      copyLbl.textContent = t('copied')
      setTimeout(() => { copyLbl.textContent = t('copy') }, 1600)
    }
    const contBtn = el(card, 'button', t('savedContinue'), 'ac-btn is-primary')
    contBtn.type = 'button'
    contBtn.onclick = onDone
  }

  function renderDeletedNotice() {
    renderHeaderActions(false)
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card ac-notice-card')
    makeCardHead(card, 'check', t('accountDeletedTitle'))
    el(card, 'p', t('accountDeletedBody'))
    const home = el(card, 'a', t('homePage'), 'ac-btn is-primary')
    home.href = '../index.html'
  }

  function renderGuestAuth(initialTab = 'login', flashError = '') {
    renderHeaderActions(false)
    root.replaceChildren()
    const shell = el(root, 'div', '', 'ac-auth-shell')
    const hero = el(shell, 'section', '', 'ac-auth-hero')
    el(hero, 'h1', t('authHeroTitle'))
    el(hero, 'p', t('authHeroSub'))

    const card = el(shell, 'section', '', 'ac-card ac-auth-card')
    if (flashError) {
      const errBanner = el(card, 'p', flashError, 'ac-status is-error')
      errBanner.setAttribute('role', 'alert')
    }
    const tabs = el(card, 'div', '', 'ac-tabs')
    let activeTab = initialTab
    const formHost = el(card, 'div')

    const tabDefs = [
      ['login', t('signInTab')],
      ['register', t('signUpTab')],
    ]
    const tabBtns = {}
    for (const [key, label] of tabDefs) {
      const btn = el(tabs, 'button', label, 'ac-tab')
      btn.type = 'button'
      btn.onclick = () => {
        activeTab = key
        renderForm()
      }
      tabBtns[key] = btn
    }

    function renderForm() {
      for (const [k, btn] of Object.entries(tabBtns)) {
        btn.classList.toggle('is-active', k === activeTab)
      }
      formHost.replaceChildren()
      const form = el(formHost, 'form', '', 'ac-form')
      form.method = 'post'
      form.action = '#auth'
      form.autocomplete = 'on'
      const status = el(formHost, 'p', '', 'ac-status')
      status.setAttribute('role', 'status')

      if (activeTab === 'login') {
        const uInput = makeField(form, 'user', t('usernameOrEmail'))
        uInput.id = 'ac-login-username'; uInput.parentElement.htmlFor = uInput.id
        uInput.type = 'text'; uInput.name = 'username'; uInput.required = true; uInput.autocomplete = 'username'; uInput.autocapitalize = 'none'; uInput.spellcheck = false; uInput.placeholder = 'username'

        const pInput = makeField(form, 'lock', t('password'))
        pInput.id = 'ac-login-password'; pInput.parentElement.htmlFor = pInput.id
        pInput.type = 'password'; pInput.name = 'password'; pInput.required = true; pInput.autocomplete = 'current-password'; pInput.placeholder = '••••••••'

        const forgotBtn = el(form, 'button', t('forgotPassword'), 'ac-link-btn')
        forgotBtn.type = 'button'
        forgotBtn.onclick = () => { activeTab = 'recover'; renderForm() }

        const totpInput = makeField(form, 'key', t('totpIfEnabled'))
        const totpWrap = totpInput.parentElement
        totpWrap.hidden = true
        totpInput.id = 'ac-login-totp'; totpWrap.htmlFor = totpInput.id
        totpInput.type = 'text'; totpInput.name = 'totp'; totpInput.inputMode = 'numeric'; totpInput.pattern = '[0-9]{6}'; totpInput.maxLength = 6; totpInput.autocomplete = 'one-time-code'; totpInput.placeholder = '000000'; totpInput.disabled = true

        const submit = makeIconBtn(form, 'login', t('signInBtn'), 'ac-btn is-primary')
        const guard = bindFormValidation(form, submit, () => {
          const code = totpInput.value.trim()
          return uInput.value.trim().length > 0 && pInput.value.length > 0 && (totpInput.disabled || !code || TOTP_RE.test(code))
        })

        form.onsubmit = async (e) => {
          e.preventDefault()
          guard.setBusy(true)
          setStatus(status, t('signingIn'))
          try {
            const out = await api('/api/auth/login', {
              method: 'POST',
              auth: false,
              body: {
                identifier: uInput.value.trim(),
                email: uInput.value.trim(),
                password: pInput.value,
                ...(totpInput.value.trim() ? { totp_code: totpInput.value.trim() } : {}),
              },
            })
            if (!out.ok) {
              if (out.data?.totp_required) { totpWrap.hidden = false; totpInput.disabled = false; totpInput.required = true; totpInput.focus() }
              setStatus(status, out.data?.error || t('invalidCredentials'), 'error')
              return
            }
            writeSession(out.data)
            try { sessionStorage.setItem('polyglotta.loggedInToast', '1') } catch {}
            const nextUrl = nextTargetAfterAuth()
            if (nextUrl) { location.assign(nextUrl); return }
            await loadAccount()
            if (typeof window.poliglottaShowToast === 'function') window.poliglottaShowToast('login')
          } catch {
            setStatus(status, t('apiUnreachable'), 'error')
          } finally { guard.setBusy(false) }
        }
      } else if (activeTab === 'register') {
        const uInput = makeField(form, 'user', t('usernamePattern'))
        uInput.id = 'ac-reg-username'; uInput.parentElement.htmlFor = uInput.id
        uInput.type = 'text'; uInput.name = 'username'; uInput.required = true; uInput.pattern = '[a-zA-Z0-9_-]{3,30}'; uInput.autocomplete = 'username'; uInput.autocapitalize = 'none'; uInput.spellcheck = false; uInput.placeholder = 'username'

        const pInput = makeField(form, 'lock', t('passwordMin8'))
        pInput.id = 'ac-reg-password'; pInput.parentElement.htmlFor = pInput.id
        pInput.type = 'password'; pInput.name = 'password'; pInput.required = true; pInput.minLength = 8; pInput.autocomplete = 'new-password'; pInput.placeholder = '••••••••'

        const p2Input = makeField(form, 'lock', t('confirmPassword'))
        p2Input.id = 'ac-reg-password-confirm'; p2Input.parentElement.htmlFor = p2Input.id
        p2Input.type = 'password'; p2Input.name = 'confirm_password'; p2Input.required = true; p2Input.minLength = 8; p2Input.autocomplete = 'new-password'; p2Input.placeholder = '••••••••'

        const submit = makeIconBtn(form, 'userPlus', t('createAccount'), 'ac-btn is-primary')
        const guard = bindFormValidation(form, submit, () =>
          USERNAME_RE.test(uInput.value.trim().replace(/^@+/, '')) &&
          pInput.value.length >= 8 &&
          p2Input.value === pInput.value,
        )

        form.onsubmit = async (e) => {
          e.preventDefault()
          if (pInput.value !== p2Input.value) {
            setStatus(status, t('passwordsMismatch'), 'error')
            return
          }
          guard.setBusy(true)
          try {
            const out = await api('/api/auth/register', {
              method: 'POST',
              auth: false,
              body: { username: uInput.value.trim().replace(/^@+/, ''), password: pInput.value },
            })
            if (!out.ok) {
              setStatus(status, out.data?.error || t('registrationFailed'), 'error')
              return
            }
            writeSession(out.data)
            if (out.data?.recovery_code) {
              renderRecoveryNotice(out.data.recovery_code, () => {
                const nextUrl = nextTargetAfterAuth()
                if (nextUrl) location.assign(nextUrl)
                else loadAccount()
              })
            } else await loadAccount()
          } catch {
            setStatus(status, t('apiUnreachable'), 'error')
          } finally { guard.setBusy(false) }
        }
      } else {
        el(form, 'h2', t('recoverAccess'), 'ac-recover-head')
        const uInput = el(el(form, 'label', t('username')), 'input')
        uInput.type = 'text'; uInput.required = true; uInput.autocomplete = 'username'

        const cInput = el(el(form, 'label', t('recoveryCodeLabel')), 'input')
        cInput.type = 'text'; cInput.required = true; cInput.placeholder = 'PG-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX'; cInput.dir = 'ltr'

        const pInput = el(el(form, 'label', t('newPasswordMin8')), 'input')
        pInput.type = 'password'; pInput.required = true; pInput.minLength = 8; pInput.autocomplete = 'new-password'

        el(form, 'small', t('recoveryNote'), 'ac-muted')
        const submit = makeIconBtn(form, 'key', t('resetPassword'), 'ac-btn is-primary')
        const guard = bindFormValidation(form, submit, () =>
          uInput.value.trim().length > 0 &&
          cInput.value.trim().length > 0 &&
          pInput.value.length >= 8,
        )

        const backBtn = el(form, 'button', t('backToSignIn'), 'ac-link-btn')
        backBtn.type = 'button'
        backBtn.onclick = () => { activeTab = 'login'; renderForm() }

        form.onsubmit = async (e) => {
          e.preventDefault()
          guard.setBusy(true)
          try {
            const out = await api('/api/auth/recover', {
              method: 'POST',
              auth: false,
              body: { username: uInput.value.trim().replace(/^@+/, ''), recovery_code: cInput.value.trim(), new_password: pInput.value },
            })
            if (!out.ok) {
              setStatus(status, out.data?.error || t('recoveryFailed'), 'error')
              return
            }
            writeSession(out.data)
            renderRecoveryNotice(out.data.recovery_code, () => loadAccount())
          } catch {
            setStatus(status, t('apiUnreachable'), 'error')
          } finally { guard.setBusy(false) }
        }
      }
    }

    renderForm()

    const ztBox = el(card, 'div', '', 'ac-zt-box')
    const ztLink = el(ztBox, 'a', '', 'ac-btn')
    ztLink.href = getApiOrigin() + '/api/auth/admin-elevate?mode=login'
    ztLink.append(makeIcon('shield'))
    el(ztLink, 'span', t('adminSignInZt'))
  }

  function renderDashboard(user, flashMessage = '') {
    renderHeaderActions(true)
    root.replaceChildren()
    const sec = user.security || {}
    const rep = user.reputation || {}
    const roles = Array.isArray(user.ruoli) ? user.ruoli : [user.ruolo || 'student']
    const displayName = user.username ? '@' + user.username : user.email
    const initial = String(user.username || user.email || '?').slice(0, 1).toUpperCase()
    const ringCls = 'avatar-ring is-lg ' + avatarRingClass(rep.level)
    const ztBypass = Boolean(sec.admin_zt_verified)
    const hasPassword = sec.has_password !== false
    const hasRealEmail = user.email && !String(user.email).endsWith('@users.poliglotta.local')

    const saved = {
      public_profile: Boolean(user.public_profile),
      bio: String(user.bio || ''),
      github_url: stripSchemeForDisplay(user.github_url || ''),
      website_url: stripSchemeForDisplay(user.website_url || ''),
      studying: uniqueIso(user.languages?.studying || []),
      known: uniqueIso(user.languages?.known || []),
      avatar_px: typeof user.avatar_px === 'string' && PIXEL_ART_RE.test(user.avatar_px) ? user.avatar_px : null,
    }
    let draft = { ...saved, studying: [...saved.studying], known: [...saved.known] }
    let savedFlash = false
    let emailRevealed = false

    const shell = el(root, 'div', '', 'ac-shell')

    if (flashMessage) {
      const topNote = el(shell, 'p', flashMessage, 'ac-callout')
      topNote.setAttribute('role', 'status')
      topNote.prepend(makeIcon('check'))
    }
    if (!hasPassword) {
      const pwAlert = el(shell, 'p', '', 'ac-callout')
      pwAlert.append(makeIcon('lock'))
      el(pwAlert, 'span', t('setPasswordNotice'))
    }

    // 1. Shift-free Live Public Profile Preview Card
    const preview = el(shell, 'section', '', 'ac-preview-card')
    preview.setAttribute('aria-label', t('previewAriaLabel'))
    const pTopBar = el(preview, 'div', '', 'ac-preview-topbar')
    const pLeft = el(pTopBar, 'div', '', 'ac-preview-left')
    const pHint = el(pLeft, 'span', '', 'ac-preview-hint')
    pHint.append(makeIcon('eye'))
    el(pHint, 'span', t('previewHint'))

    const visPill = el(pLeft, 'span', '', 'ac-pill')
    const visIconHost = el(visPill, 'span')
    const visText = el(visPill, 'span')

    const pTopActions = el(pTopBar, 'div', '', 'ac-preview-top-actions')
    const draftPill = el(pTopActions, 'span', '', 'ac-draft-pill')
    draftPill.hidden = true
    draftPill.append(makeIcon('edit'))
    el(draftPill, 'span', t('draft'))

    const savedPill = el(pTopActions, 'span', '', 'ac-saved-pill')
    savedPill.hidden = true
    savedPill.append(makeIcon('check'))
    el(savedPill, 'span', t('saved'))

    const quickDiscard = el(pTopActions, 'button', '', 'ac-btn')
    quickDiscard.hidden = true
    quickDiscard.type = 'button'
    quickDiscard.append(makeIcon('refresh'))
    el(quickDiscard, 'span', t('discard'))
    const quickSave = el(pTopActions, 'button', '', 'ac-btn is-primary')
    quickSave.hidden = true
    quickSave.type = 'button'
    quickSave.append(makeIcon('check'))
    el(quickSave, 'span', t('save'))

    const pHead = el(preview, 'div', '', 'ac-preview-head')
    const avatarWrap = el(pHead, 'div', '', 'ac-preview-avatar-slot')
    const avatar = el(avatarWrap, 'span', '', ringCls)
    avatar.setAttribute('aria-hidden', 'true')
    const pMeta = el(pHead, 'div', '', 'ac-preview-meta')
    const nameRow = el(pMeta, 'div', '', 'ac-preview-name-row')
    el(nameRow, 'h1', displayName)

    if (hasRealEmail) {
      const emailRow = el(pMeta, 'div', '', 'ac-email-row')
      const emailVal = el(emailRow, 'span', '•••@•••')
      const eyeBtn = el(emailRow, 'button', '', 'ac-eye-btn')
      eyeBtn.type = 'button'
      eyeBtn.setAttribute('aria-label', t('showHideEmail'))
      eyeBtn.append(makeIcon('eye'))
      el(emailRow, 'small', t('privateTag'), 'ac-muted')
      eyeBtn.onclick = () => {
        emailRevealed = !emailRevealed
        emailVal.textContent = emailRevealed ? user.email : '•••@•••'
        eyeBtn.replaceChildren(makeIcon(emailRevealed ? 'eyeOff' : 'eye'))
      }
    }

    const badges = el(pMeta, 'div', '', 'ac-badges')
    for (const r of roles) {
      const rp = el(badges, 'span', '', 'ac-pill')
      rp.append(makeIcon('badge'))
      el(rp, 'span', roleLabel(r))
    }
    el(badges, 'span', `Lv. ${rep.level || 1} · ${rep.xp || 0} XP`, 'ac-pill')
    const totpPill = el(badges, 'span', '', 'ac-pill ' + (sec.totp_enabled ? 'is-good' : 'is-warn'))
    totpPill.append(makeIcon('shield'))
    el(totpPill, 'span', sec.totp_enabled ? '2FA' : t('twoFaOff'))
    if (sec.admin_zt_verified) {
      const ztPill = el(badges, 'span', '', 'ac-pill is-good')
      ztPill.append(makeIcon('check'))
      el(ztPill, 'span', 'Zero Trust')
    }

    const bioOut = el(preview, 'p', '', 'ac-preview-bio')
    const linksOut = el(preview, 'div', '', 'ac-preview-links')

    function isProfileDirty() {
      return (
        draft.public_profile !== saved.public_profile ||
        draft.bio.trim() !== saved.bio.trim() ||
        stripSchemeForDisplay(draft.github_url) !== stripSchemeForDisplay(saved.github_url) ||
        stripSchemeForDisplay(draft.website_url) !== stripSchemeForDisplay(saved.website_url) ||
        draft.studying.join(',') !== saved.studying.join(',') ||
        draft.known.join(',') !== saved.known.join(',') ||
        draft.avatar_px !== saved.avatar_px
      )
    }

    function refreshPreview() {
      const dirty = isProfileDirty()
      preview.classList.toggle('is-draft', dirty)
      draftPill.hidden = !dirty
      savedPill.hidden = dirty || !savedFlash
      quickDiscard.hidden = !dirty
      quickSave.hidden = !dirty
      fillAvatarNode(avatar, draft.avatar_px, initial, ringCls)

      visIconHost.replaceChildren(makeIcon(draft.public_profile ? 'eye' : 'eyeOff'))
      visText.textContent = draft.public_profile ? t('publicLabel') : t('privateLabel')

      const bioTrim = draft.bio.trim()
      bioOut.textContent = bioTrim || t('noBioYet')
      bioOut.classList.toggle('is-empty', !bioTrim)

      linksOut.replaceChildren()
      const gh = normalizeUrlInput(draft.github_url, { defaultGithub: true })
      if (gh) {
        const a = el(linksOut, 'a', '', 'ac-link-chip')
        a.href = gh; a.target = '_blank'; a.rel = 'noopener noreferrer'
        a.append(makeIcon('github'))
        el(a, 'span', shortUrlLabel(gh))
      }
      const web = normalizeUrlInput(draft.website_url)
      if (web) {
        const a = el(linksOut, 'a', '', 'ac-link-chip')
        a.href = web; a.target = '_blank'; a.rel = 'noopener noreferrer'
        a.append(makeIcon('globe'))
        el(a, 'span', shortUrlLabel(web))
      }
      if (draft.studying.length) {
        const g = el(linksOut, 'span', '', 'ac-lang-group')
        el(g, 'span', t('studyingPrefix'), 'ac-lang-group-label')
        for (const code of draft.studying) {
          const dot = el(g, 'span', LANG_FLAGS[code] || code.toUpperCase(), 'ac-flag-dot is-studying')
          const lbl = LANG_EN_NAMES[code] || LANG_LABEL_MAP[code] || code.toUpperCase()
          dot.title = lbl
          dot.setAttribute('aria-label', lbl)
        }
      }
      if (draft.known.length) {
        const g = el(linksOut, 'span', '', 'ac-lang-group')
        el(g, 'span', t('knowsPrefix'), 'ac-lang-group-label')
        for (const code of draft.known) {
          const dot = el(g, 'span', LANG_FLAGS[code] || code.toUpperCase(), 'ac-flag-dot')
          const lbl = LANG_EN_NAMES[code] || LANG_LABEL_MAP[code] || code.toUpperCase()
          dot.title = lbl
          dot.setAttribute('aria-label', lbl)
        }
      }
    }

    // 2. Calm 4-Tab Section Navigation
    const nav = el(shell, 'nav', '', 'ac-section-nav')
    nav.setAttribute('aria-label', t('sectionsNavLabel'))
    const panelHost = el(shell, 'div', '', 'ac-panel')

    const hashTab = String(location.hash || '').replace(/^#+/, '').toLowerCase()
    const validTabs = new Set(['profile', 'security', 'tokens', 'data', 'delete'])
    let activeTab = validTabs.has(hashTab) ? hashTab : (!hasPassword ? 'security' : 'profile')

    const navDefs = [
      ['profile', 'user', t('tabProfile')],
      ['security', 'shield', t('tabSecurity')],
      ['tokens', 'sparkles', t('tabTokens')],
      ['data', 'download', t('tabData')],
      ['delete', 'trash', t('tabDelete')],
    ]
    const navBtns = {}
    let saveProfileRef = null
    let resetFormRef = null

    quickSave.onclick = () => { if (saveProfileRef) saveProfileRef() }
    quickDiscard.onclick = () => {
      draft = { ...saved, studying: [...saved.studying], known: [...saved.known] }
      if (resetFormRef) resetFormRef()
      refreshPreview()
    }

    function buildLangPicker(parent, iconKey, titleText, listKey, onChange) {
      const wrap = el(parent, 'div', '', 'ac-lang-picker')
      const lblRow = el(wrap, 'span', '', 'ac-label-row')
      lblRow.append(makeIcon(iconKey))
      el(lblRow, 'strong', titleText)
      const chipsHost = el(wrap, 'div', '', 'ac-lang-chips')
      const sel = el(wrap, 'select')
      sel.setAttribute('aria-label', titleText)

      function redraw() {
        const selected = draft[listKey]
        chipsHost.replaceChildren()
        for (const code of selected) {
          const chip = el(chipsHost, 'span', '', 'ac-chip-remove')
          el(chip, 'span', LANG_LABEL_MAP[code] || code.toUpperCase())
          const rm = el(chip, 'button', '×')
          rm.type = 'button'
          rm.setAttribute('aria-label', t('removeAria', { code: code.toUpperCase() }))
          rm.onclick = () => {
            draft[listKey] = draft[listKey].filter((c) => c !== code)
            redraw()
            onChange()
          }
        }
        sel.replaceChildren()
        const placeholder = el(sel, 'option', t('addLanguage'))
        placeholder.value = ''
        for (const [code, label] of LANG_OPTIONS) {
          if (!selected.includes(code)) {
            const opt = el(sel, 'option', `${label} (${code.toUpperCase()})`)
            opt.value = code
          }
        }
      }

      sel.onchange = () => {
        const val = sel.value
        if (val && !draft[listKey].includes(val)) {
          draft[listKey] = [...draft[listKey], val]
          redraw()
          onChange()
        }
      }
      redraw()
      return redraw
    }

    function renderProfileTab(host) {
      const card = el(host, 'section', '', 'ac-card')
      const form = el(card, 'form', '', 'ac-form ac-form-2col')

      // Pixel-art 16x16 avatar uploader
      const avBox = el(form, 'div', '', 'ac-avatar-editor ac-span-2')
      const avPreview = el(avBox, 'span', '', ringCls)
      fillAvatarNode(avPreview, draft.avatar_px, initial, ringCls)
      const avActions = el(avBox, 'div', '', 'ac-avatar-editor-actions')
      const fileInput = document.createElement('input')
      fileInput.type = 'file'
      fileInput.accept = 'image/*'
      fileInput.hidden = true
      avActions.append(fileInput)
      const uploadBtn = el(avActions, 'button', '', 'ac-btn')
      uploadBtn.type = 'button'
      uploadBtn.append(makeIcon('upload'))
      el(uploadBtn, 'span', t('uploadPhoto'))
      uploadBtn.onclick = () => fileInput.click()
      const removeAvBtn = el(avActions, 'button', '', 'ac-btn is-danger-outline')
      removeAvBtn.type = 'button'
      removeAvBtn.hidden = !draft.avatar_px
      removeAvBtn.append(makeIcon('trash'))
      el(removeAvBtn, 'span', t('remove'))
      const pubLabel = el(avBox, 'label', '', 'ac-check-styled')
      pubLabel.id = 'ac-public-toggle'
      const pubCheck = el(pubLabel, 'input')
      pubCheck.type = 'checkbox'
      pubCheck.checked = draft.public_profile
      el(pubLabel, 'span', t('showInLeaderboard'))

      const profStatus = el(card, 'p', '', 'ac-status')
      profStatus.setAttribute('role', 'status')

      fileInput.onchange = async () => {
        const file = fileInput.files?.[0]
        if (!file) return
        try {
          const px = await imageFileToPixelArt(file)
          savedFlash = false
          draft.avatar_px = px
          fillAvatarNode(avPreview, px, initial, ringCls)
          removeAvBtn.hidden = false
          quickDiscard.classList.toggle('is-invisible', !isProfileDirty())
          refreshPreview()
        } catch {
          setStatus(profStatus, t('imageReadError'), 'error')
        } finally {
          fileInput.value = ''
        }
      }
      removeAvBtn.onclick = () => {
        savedFlash = false
        draft.avatar_px = null
        fillAvatarNode(avPreview, null, initial, ringCls)
        removeAvBtn.hidden = true
        refreshPreview()
      }

      const bioLbl = makeLabelWithIcon(form, 'edit', t('bioLabel'))
      bioLbl.classList.add('ac-span-2')
      const bioInp = el(bioLbl, 'textarea')
      bioInp.maxLength = 240; bioInp.rows = 2
      bioInp.value = draft.bio
      bioInp.placeholder = t('bioPlaceholder')

      const ghLbl = makeLabelWithIcon(form, 'github', 'GitHub')
      const ghInp = el(ghLbl, 'input')
      ghInp.type = 'text'; ghInp.value = draft.github_url
      ghInp.placeholder = 'github.com/username'

      const webLbl = makeLabelWithIcon(form, 'globe', t('websiteLabel'))
      const webInp = el(webLbl, 'input')
      webInp.type = 'text'; webInp.value = draft.website_url
      webInp.placeholder = 'example.org'

      const onLangChange = () => {
        savedFlash = false
        refreshPreview()
      }
      const redrawStud = buildLangPicker(form, 'lang', t('studyingLabel'), 'studying', onLangChange)
      const redrawKnown = buildLangPicker(form, 'lang', t('knownLabel'), 'known', onLangChange)

      function syncDraft() {
        savedFlash = false
        draft.public_profile = pubCheck.checked
        draft.bio = bioInp.value
        draft.github_url = ghInp.value
        draft.website_url = webInp.value
        refreshPreview()
      }

      resetFormRef = () => {
        pubCheck.checked = draft.public_profile
        bioInp.value = draft.bio
        ghInp.value = draft.github_url
        webInp.value = draft.website_url
        fillAvatarNode(avPreview, draft.avatar_px, initial, ringCls)
        removeAvBtn.hidden = !draft.avatar_px
        redrawStud()
        redrawKnown()
        setStatus(profStatus, '')
      }

      for (const inp of [pubCheck, bioInp, ghInp, webInp]) {
        inp.addEventListener('input', syncDraft)
        inp.addEventListener('change', syncDraft)
      }

      async function doSave() {
        quickSave.disabled = true
        try {
          const ghNorm = draft.github_url.trim() ? normalizeUrlInput(draft.github_url, { defaultGithub: true }) : null
          if (draft.github_url.trim() && !ghNorm) {
            setStatus(profStatus, t('invalidGithub'), 'error')
            return
          }
          const webNorm = draft.website_url.trim() ? normalizeUrlInput(draft.website_url) : null
          if (draft.website_url.trim() && !webNorm) {
            setStatus(profStatus, t('invalidWebsite'), 'error')
            return
          }
          const payload = {
            public_profile: draft.public_profile,
            bio: draft.bio.trim() || null,
            github_url: ghNorm,
            website_url: webNorm,
            avatar_px: draft.avatar_px,
            languages: {
              studying: [...draft.studying],
              known: [...draft.known],
            },
          }
          const out = await api('/api/me/profile', { method: 'PUT', body: payload })
          if (!out.ok) {
            setStatus(profStatus, out.data?.error || t('saveFailed'), 'error')
            return
          }
          saved.public_profile = payload.public_profile
          saved.bio = payload.bio || ''
          saved.github_url = stripSchemeForDisplay(payload.github_url || '')
          saved.website_url = stripSchemeForDisplay(payload.website_url || '')
          saved.avatar_px = payload.avatar_px
          saved.studying = [...payload.languages.studying]
          saved.known = [...payload.languages.known]
          draft = { ...saved, studying: [...saved.studying], known: [...saved.known] }
          ghInp.value = draft.github_url
          webInp.value = draft.website_url
          savedFlash = true
          const curSession = readSession()
          if (curSession) writeSession({ ...curSession, user: { ...curSession.user, ...payload } })
          setStatus(profStatus, t('profileSaved'), 'ok')
          refreshPreview()
        } catch {
          setStatus(profStatus, t('apiUnreachable'), 'error')
        } finally {
          quickSave.disabled = false
        }
      }
      saveProfileRef = doSave
      form.onsubmit = (e) => { e.preventDefault(); doSave() }

      if (pendingFocusPublic) {
        if (new URLSearchParams(location.search).get('focus') === 'public') {
          history.replaceState(null, '', location.pathname + (location.hash || '#profile'))
        }
        setTimeout(() => {
          if (!pubLabel.isConnected) return
          pendingFocusPublic = false
          pubLabel.scrollIntoView({ behavior: 'smooth', block: 'center' })
          flashYellow(pubLabel)
        }, 220)
      }
    }

    function renderSecurityTab(host) {
      let activeSec = null
      const backLabel = lang === 'it' ? '← Indietro' : lang === 'es' ? '← Volver' : lang === 'fr' ? '← Retour' : lang === 'de' ? '← Zurück' : '← Back'

      function draw() {
        host.replaceChildren()
        if (!activeSec) {
          const tileGrid = el(host, 'div', '', 'ac-sec-grid')
          const tiles = [
            ['totp', 'shield', '2FA (TOTP)', sec.totp_enabled ? '2FA ON' : t('twoFaOff'), sec.totp_enabled ? 'is-good' : 'is-warn', 'shield'],
            ['password', 'lock', hasPassword ? t('passwordTitle') : t('setPasswordTitle'), '', '', ''],
            ['username', 'at', t('usernameTitle'), user.username ? '@' + user.username : '', '', 'at'],
            ['recovery', 'key', t('recoveryAndSessions'), '', '', ''],
          ]
          for (const [key, iconKey, titleText, metaText, pillCls, pillIcon] of tiles) {
            const tile = el(tileGrid, 'button', '', 'ac-sec-tile')
            tile.type = 'button'
            tile.append(makeIcon(iconKey))
            el(tile, 'strong', titleText)
            if (metaText) {
              const pill = el(tile, 'span', '', 'ac-pill' + (pillCls ? ' ' + pillCls : ''))
              if (pillIcon) pill.append(makeIcon(pillIcon))
              el(pill, 'span', metaText)
            }
            tile.onclick = () => { activeSec = key; draw() }
          }
          return
        }
        const detail = el(host, 'div', '', 'ac-sec-detail')
        const backBtn = el(detail, 'button', backLabel, 'ac-btn ac-back-btn')
        backBtn.type = 'button'
        backBtn.onclick = () => { activeSec = null; draw() }
        const grid = detail

      // Card A: 2FA (TOTP)
      const totpCard = el(activeSec === 'totp' ? grid : null, 'section', '', 'ac-card')
      makeCardHead(totpCard, 'shield', '2FA (TOTP)')
      const totpStatus = el(totpCard, 'p', '', 'ac-status')
      totpStatus.setAttribute('role', 'status')
      if (!sec.totp_enabled) {
        const setupForm = el(totpCard, 'form', '', 'ac-form')
        let pwInp = null
        if (!ztBypass) {
          pwInp = makeField(setupForm, 'lock', t('currentPassword'))
          pwInp.type = 'password'; pwInp.required = true; pwInp.autocomplete = 'current-password'
        }
        const startBtn = makeIconBtn(setupForm, 'shield', t('enable2fa'), 'ac-btn is-primary')
        const startGuard = bindFormValidation(setupForm, startBtn, () => !pwInp || pwInp.value.length > 0)
        const qrHost = el(totpCard, 'div', '', 'ac-qr-host')
        qrHost.hidden = true

        setupForm.onsubmit = async (e) => {
          e.preventDefault()
          startGuard.setBusy(true)
          setStatus(totpStatus, '')
          try {
            const out = await api('/api/me/totp/setup', { method: 'POST', body: pwInp ? { password: pwInp.value } : {} })
            if (!out.ok) { setStatus(totpStatus, out.data?.error || t('start2faError'), 'error'); return }
            if (pwInp) pwInp.value = ''
            setupForm.hidden = true
            qrHost.hidden = false
            qrHost.replaceChildren()
            const qrWrap = el(qrHost, 'div', '', 'ac-qr-wrap')
            qrWrap.append(renderOfflineQrSvg(out.data.otpauth_uri))
            const secretRow = el(qrHost, 'div', '', 'ac-copy-row')
            el(secretRow, 'code', formatBase32Manual(out.data.secret), 'ac-code-box').dir = 'ltr'
            const copySecret = el(secretRow, 'button', '', 'ac-btn')
            copySecret.type = 'button'
            copySecret.append(makeIcon('copy'))
            const copyText = el(copySecret, 'span', t('copyKey'))
            copySecret.onclick = () => {
              navigator.clipboard?.writeText(out.data.secret)
              copyText.textContent = t('copiedF')
              setTimeout(() => { copyText.textContent = t('copyKey') }, 1600)
            }
            el(qrHost, 'small', t('totpMeta'), 'ac-manual-meta')

            const verifyForm = el(qrHost, 'form', '', 'ac-form')
            const codeInp = makeField(verifyForm, 'key', t('sixDigitCode'))
            codeInp.type = 'text'; codeInp.inputMode = 'numeric'; codeInp.pattern = '[0-9]{6}'; codeInp.maxLength = 6; codeInp.required = true; codeInp.autocomplete = 'one-time-code'; codeInp.placeholder = '000000'
            const verifyBtn = makeIconBtn(verifyForm, 'check', t('verifyEnable'), 'ac-btn is-primary')
            const verifyGuard = bindFormValidation(verifyForm, verifyBtn, () => TOTP_RE.test(codeInp.value.trim()))
            verifyForm.onsubmit = async (ev) => {
              ev.preventDefault()
              verifyGuard.setBusy(true)
              try {
                const vr = await api('/api/me/totp/verify', { method: 'POST', body: { code: codeInp.value.trim() } })
                if (!vr.ok) { setStatus(totpStatus, vr.data?.error || t('invalidCode'), 'error'); return }
                await loadAccount(t('twoFaEnabled'))
              } finally { verifyGuard.setBusy(false) }
            }
          } catch {
            setStatus(totpStatus, t('apiUnreachable'), 'error')
          } finally { startGuard.setBusy(false) }
        }
      } else {
        const disForm = el(totpCard, 'form', '', 'ac-form')
        let pwInp = null
        let codeInp = null
        if (!ztBypass) {
          pwInp = makeField(disForm, 'lock', t('currentPassword'))
          pwInp.type = 'password'; pwInp.required = true; pwInp.autocomplete = 'current-password'
          codeInp = makeField(disForm, 'key', t('totpCodeLabel'))
          codeInp.type = 'text'; codeInp.inputMode = 'numeric'; codeInp.pattern = '[0-9]{6}'; codeInp.maxLength = 6; codeInp.required = true; codeInp.autocomplete = 'one-time-code'
        }
        const disBtn = makeIconBtn(disForm, 'shieldOff', t('disable2fa'), 'ac-btn is-primary')
        const disGuard = bindFormValidation(disForm, disBtn, () =>
          ztBypass || (pwInp.value.length > 0 && TOTP_RE.test(codeInp.value.trim())),
        )
        disForm.onsubmit = async (e) => {
          e.preventDefault()
          disGuard.setBusy(true)
          try {
            const out = await api('/api/me/totp/disable', {
              method: 'POST',
              body: ztBypass ? {} : { password: pwInp.value, totp_code: codeInp.value.trim() },
            })
            if (!out.ok) { setStatus(totpStatus, out.data?.error || t('error'), 'error'); return }
            await loadAccount(t('twoFaDisabled'))
          } finally { disGuard.setBusy(false) }
        }
      }

      // Card B: Password (current + new + confirm)
      const pwCard = el(activeSec === 'password' ? grid : null, 'section', '', 'ac-card')
      makeCardHead(pwCard, 'lock', hasPassword ? t('passwordTitle') : t('setPasswordTitle'))
      const pwForm = el(pwCard, 'form', '', 'ac-form')
      let curPw = null
      let pwTotp = null
      if (!ztBypass) {
        curPw = makeField(pwForm, 'lock', t('currentPassword'))
        curPw.type = 'password'; curPw.required = true; curPw.autocomplete = 'current-password'
      }
      const newPw = makeField(pwForm, 'lock', t('newPasswordLabel'))
      newPw.type = 'password'; newPw.required = true; newPw.minLength = 8; newPw.autocomplete = 'new-password'
      const confPw = makeField(pwForm, 'lock', t('confirmNewPassword'))
      confPw.type = 'password'; confPw.required = true; confPw.minLength = 8; confPw.autocomplete = 'new-password'
      if (!ztBypass && sec.totp_enabled) {
        pwTotp = makeField(pwForm, 'key', t('totpCodeLabel'))
        pwTotp.type = 'text'; pwTotp.inputMode = 'numeric'; pwTotp.pattern = '[0-9]{6}'; pwTotp.maxLength = 6; pwTotp.required = true; pwTotp.autocomplete = 'one-time-code'
      }
      const pwBtn = makeIconBtn(pwForm, 'lock', hasPassword ? t('updatePassword') : t('savePassword'), 'ac-btn is-primary')
      const pwGuard = bindFormValidation(pwForm, pwBtn, () =>
        (!curPw || curPw.value.length > 0) &&
        newPw.value.length >= 8 &&
        confPw.value === newPw.value &&
        (!pwTotp || TOTP_RE.test(pwTotp.value.trim())),
      )
      const pwStatus = el(pwCard, 'p', '', 'ac-status')
      pwForm.onsubmit = async (e) => {
        e.preventDefault()
        if (newPw.value !== confPw.value) {
          setStatus(pwStatus, t('newPasswordsMismatch'), 'error')
          return
        }
        pwGuard.setBusy(true)
        try {
          const out = await api('/api/me/password', {
            method: 'POST',
            body: {
              ...(curPw ? { current_password: curPw.value } : {}),
              new_password: newPw.value,
              ...(pwTotp ? { totp_code: pwTotp.value.trim() } : {}),
            },
          })
          if (out.ok) await loadAccount(t('passwordUpdated'))
          else setStatus(pwStatus, out.data?.error || t('error'), 'error')
        } finally { pwGuard.setBusy(false) }
      }

      // Card C: Username
      const unCard = el(activeSec === 'username' ? grid : null, 'section', '', 'ac-card')
      makeCardHead(unCard, 'at', t('usernameTitle'))
      const unForm = el(unCard, 'form', '', 'ac-form')
      const newUn = makeField(unForm, 'at', t('newUsername'))
      newUn.type = 'text'; newUn.required = true; newUn.pattern = '[a-zA-Z0-9_-]{3,30}'; newUn.autocomplete = 'username'
      newUn.value = user.username || ''
      let unPw = null
      let unTotp = null
      if (!ztBypass) {
        unPw = makeField(unForm, 'lock', t('currentPassword'))
        unPw.type = 'password'; unPw.required = true; unPw.autocomplete = 'current-password'
        if (sec.totp_enabled) {
          unTotp = makeField(unForm, 'key', t('totpCodeLabel'))
          unTotp.type = 'text'; unTotp.inputMode = 'numeric'; unTotp.pattern = '[0-9]{6}'; unTotp.maxLength = 6; unTotp.required = true; unTotp.autocomplete = 'one-time-code'
        }
      }
      const unBtn = makeIconBtn(unForm, 'at', t('saveUsername'), 'ac-btn is-primary')
      const unGuard = bindFormValidation(unForm, unBtn, () => {
        const cleaned = newUn.value.trim().replace(/^@+/, '')
        return USERNAME_RE.test(cleaned) &&
          cleaned !== (user.username || '') &&
          (!unPw || unPw.value.length > 0) &&
          (!unTotp || TOTP_RE.test(unTotp.value.trim()))
      })
      const unStatus = el(unCard, 'p', '', 'ac-status')
      unForm.onsubmit = async (e) => {
        e.preventDefault()
        unGuard.setBusy(true)
        try {
          const out = await api('/api/me/username', {
            method: 'POST',
            body: {
              username: newUn.value.trim().replace(/^@+/, ''),
              ...(unPw ? { password: unPw.value } : {}),
              ...(unTotp ? { totp_code: unTotp.value.trim() } : {}),
            },
          })
          if (out.ok) await loadAccount(t('usernameUpdated', { username: out.data.username }))
          else setStatus(unStatus, out.data?.error || t('error'), 'error')
        } finally { unGuard.setBusy(false) }
      }

      // Card D: Recovery code (24-char PG-...) & sessions
      const recCard = el(activeSec === 'recovery' ? grid : null, 'section', '', 'ac-card')
      makeCardHead(recCard, 'key', t('recoveryAndSessions'))
      const recForm = el(recCard, 'form', '', 'ac-form')
      let recPw = null
      let recTotp = null
      if (!ztBypass) {
        recPw = makeField(recForm, 'lock', t('currentPassword'))
        recPw.type = 'password'; recPw.required = true; recPw.autocomplete = 'current-password'
        if (sec.totp_enabled) {
          recTotp = makeField(recForm, 'key', t('totpCodeLabel'))
          recTotp.type = 'text'; recTotp.inputMode = 'numeric'; recTotp.pattern = '[0-9]{6}'; recTotp.maxLength = 6; recTotp.required = true; recTotp.autocomplete = 'one-time-code'
        }
      }
      const recBtn = makeIconBtn(recForm, 'refresh', t('newRecoveryCode'), 'ac-btn is-primary')
      const recGuard = bindFormValidation(recForm, recBtn, () =>
        (!recPw || recPw.value.length > 0) &&
        (!recTotp || TOTP_RE.test(recTotp.value.trim())),
      )
      const recOut = el(recCard, 'div', '', 'ac-status')
      recForm.onsubmit = async (e) => {
        e.preventDefault()
        recGuard.setBusy(true)
        try {
          const out = await api('/api/me/recovery-code', {
            method: 'POST',
            body: { ...(recPw ? { password: recPw.value } : {}), ...(recTotp ? { totp_code: recTotp.value.trim() } : {}) },
          })
          if (!out.ok) { setStatus(recOut, out.data?.error || t('error'), 'error'); return }
          if (recPw) recPw.value = ''
          if (recTotp) recTotp.value = ''
          recOut.replaceChildren()
          const row = el(recOut, 'div', '', 'ac-copy-row')
          el(row, 'code', out.data.recovery_code, 'ac-code-box').dir = 'ltr'
          const cp = el(row, 'button', '', 'ac-btn')
          cp.type = 'button'
          cp.append(makeIcon('copy'))
          const cpTxt = el(cp, 'span', t('copy'))
          cp.onclick = () => {
            navigator.clipboard?.writeText(out.data.recovery_code)
            cpTxt.textContent = t('copied')
          }
        } finally { recGuard.setBusy(false) }
      }
      const logoutAllBtn = el(recCard, 'button', '', 'ac-btn')
      logoutAllBtn.type = 'button'
      logoutAllBtn.append(makeIcon('logout'))
      el(logoutAllBtn, 'span', t('signOutAll'))
      logoutAllBtn.onclick = async () => {
        logoutAllBtn.disabled = true
        try { await api('/api/auth/logout-all', { method: 'POST' }) } catch {}
        try { localStorage.removeItem(SAVED_TOKENS_KEY) } catch {}
        try { sessionStorage.setItem('polyglotta.loggedOutToast', '1') } catch {}
        clearSession()
        location.assign('../index.html')
      }
      }
      draw()
    }

    function renderTokensTab(host) {
      const tokCard = el(host, 'section', '', 'ac-card')
      makeCardHead(tokCard, 'sparkles', t('tokensTitle'))
      const tokForm = el(tokCard, 'form', '', 'ac-inline-form')
      const tokName = el(tokForm, 'input')
      tokName.type = 'text'; tokName.maxLength = 60; tokName.required = true
      tokName.placeholder = t('deviceNamePlaceholder')
      const tokCreate = makeIconBtn(tokForm, 'sparkles', t('createToken'), 'ac-btn is-primary')
      const tokGuard = bindFormValidation(tokForm, tokCreate, () => tokName.value.trim().length > 0)
      const tokOut = el(tokCard, 'div', '', 'ac-status')
      const tokList = el(tokCard, 'div', '', 'ac-token-list')

      async function refreshTokens() {
        tokList.replaceChildren()
        const localTokens = readSavedTokens()
        try {
          const out = await api('/api/me/contrib-tokens')
          if (!out.ok || !Array.isArray(out.data?.tokens)) return
          const active = out.data.tokens.filter((tk) => !tk.revoked_at)
          if (!active.length) { el(tokList, 'small', t('noActiveTokens'), 'ac-muted'); return }
          for (const tk of active) {
            const row = el(tokList, 'div', '', 'ac-token-row')
            const info = el(row, 'div', '', 'ac-token-info')
            el(info, 'strong', tk.name)
            const savedVal = localTokens[tk.id] || ''
            if (savedVal) {
              const valLine = el(info, 'code', 'pg_pat_••••••••••••', 'ac-token-val')
              let revealed = false
              const eyeBtn = el(row, 'button', '', 'ac-eye-btn')
              eyeBtn.type = 'button'
              eyeBtn.title = t('showHideToken')
              eyeBtn.append(makeIcon('eye'))
              eyeBtn.onclick = () => {
                revealed = !revealed
                valLine.textContent = revealed ? savedVal : 'pg_pat_••••••••••••'
                eyeBtn.replaceChildren(makeIcon(revealed ? 'eyeOff' : 'eye'))
              }
              const cp = el(row, 'button', '', 'ac-btn')
              cp.type = 'button'
              cp.append(makeIcon('copy'))
              const cpLbl = el(cp, 'span', t('copy'))
              cp.onclick = () => {
                navigator.clipboard?.writeText(savedVal)
                cpLbl.textContent = t('copied')
                setTimeout(() => { cpLbl.textContent = t('copy') }, 1500)
              }
            } else {
              el(info, 'small', tk.last_used_at ? new Date(tk.last_used_at).toLocaleString() : t('createdElsewhere'), 'ac-muted')
            }
            const rev = el(row, 'button', '', 'ac-btn is-danger-outline')
            rev.type = 'button'
            rev.append(makeIcon('trash'))
            el(rev, 'span', t('revoke'))
            rev.onclick = async () => {
              rev.disabled = true
              await api('/api/me/contrib-tokens/' + encodeURIComponent(tk.id) + '/revoke', { method: 'POST' })
              deleteSavedToken(tk.id)
              await refreshTokens()
            }
          }
        } catch {}
      }
      refreshTokens()

      tokForm.onsubmit = async (e) => {
        e.preventDefault()
        tokGuard.setBusy(true)
        try {
          const out = await api('/api/me/contrib-token', { method: 'POST', body: { name: tokName.value.trim() || undefined } })
          if (!out.ok || !out.data?.token) { setStatus(tokOut, out.data?.error || t('error'), 'error'); return }
          if (out.data.id) writeSavedToken(out.data.id, out.data.token)
          tokName.value = ''
          setStatus(tokOut, t('tokenCreated'), 'ok')
          await refreshTokens()
        } finally { tokGuard.setBusy(false) }
      }
    }

    function collectLocalStudyProgress() {
      const progress = {}
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i)
          if (!k) continue
          const isStudy =
            k.startsWith('polyglotta.studio.') ||
            k.startsWith('polyglotta.vocab.') ||
            k.startsWith('polyglotta.listening.') ||
            k.startsWith('polyglotta.placement') ||
            k === 'polyglotta.de.done.v1'
          if (!isStudy) continue
          const raw = localStorage.getItem(k)
          if (raw === null) continue
          try {
            progress[k] = JSON.parse(raw)
          } catch {
            progress[k] = raw
          }
        }
      } catch {}
      return progress
    }

    function renderDataTab(host) {
      const dataCard = el(host, 'section', '', 'ac-card')
      makeCardHead(dataCard, 'download', t('dataCardTitle'))

      const localProgress = collectLocalStudyProgress()
      const keys = Object.keys(localProgress)
      const chips = el(dataCard, 'div', '', 'ac-data-chips')
      const buckets = [
        ['Studio', keys.filter((k) => k.startsWith('polyglotta.studio.') || k === 'polyglotta.de.done.v1').length],
        ['Vocab', keys.filter((k) => k.startsWith('polyglotta.vocab.')).length],
        ['Listening', keys.filter((k) => k.startsWith('polyglotta.listening.')).length],
        ['Placement', keys.filter((k) => k.startsWith('polyglotta.placement')).length],
      ]
      for (const [label, count] of buckets) {
        const chip = el(chips, 'div', '', 'ac-data-chip')
        el(chip, 'strong', String(count))
        el(chip, 'span', label)
      }

      const actions = el(dataCard, 'div', '', 'ac-actions')
      const exportBtn = makeIconBtn(actions, 'download', t('dataExportBtn'), 'ac-btn is-primary')
      const dataStatus = el(dataCard, 'p', '', 'ac-status')
      dataStatus.setAttribute('role', 'status')

      exportBtn.onclick = () => {
        const now = new Date()
        const dateStamp = now.toISOString().slice(0, 10)
        const payload = {
          format: 'poliglotta-account-export-1',
          exportedAt: now.toISOString(),
          profile: {
            username: user.username || '',
            role: user.ruolo || 'student',
            public_profile: Boolean(draft.public_profile),
            bio: draft.bio || '',
            github_url: draft.github_url || '',
            website_url: draft.website_url || '',
            studying: [...draft.studying],
            known: [...draft.known],
            avatar_px: draft.avatar_px || '',
          },
          localProgress,
        }
        const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `poliglotta-data-${dateStamp}.json`
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        setStatus(dataStatus, t('dataExportDone'), 'ok')
      }
    }

    function renderDeleteTab(host) {
      const dangerCard = el(host, 'section', '', 'ac-card ac-danger-card')
      makeCardHead(dangerCard, 'trash', t('deleteAccountTitle'))
      el(dangerCard, 'p', t('deleteAccountBody'))
      const delForm = el(dangerCard, 'form', '', 'ac-form')
      const delPw = makeField(delForm, 'lock', t('currentPassword'))
      delPw.type = 'password'; delPw.required = true; delPw.autocomplete = 'current-password'
      let delTotp = null
      if (sec.totp_enabled) {
        delTotp = makeField(delForm, 'key', t('totpCodeLabel'))
        delTotp.type = 'text'; delTotp.inputMode = 'numeric'; delTotp.pattern = '[0-9]{6}'; delTotp.maxLength = 6; delTotp.required = true; delTotp.autocomplete = 'one-time-code'
      }
      const requiredConfirm = user.username ? `${user.username.toUpperCase()}-DELETE` : 'DELETE'
      const delConfirm = makeField(delForm, 'trash', t('typeConfirm', { confirm: requiredConfirm }))
      delConfirm.type = 'text'; delConfirm.required = true; delConfirm.autocomplete = 'off'; delConfirm.placeholder = requiredConfirm
      const delBtn = makeIconBtn(delForm, 'trash', t('deleteForever'), 'ac-btn is-danger')
      const delGuard = bindFormValidation(delForm, delBtn, () =>
        delPw.value.length > 0 &&
        (!delTotp || TOTP_RE.test(delTotp.value.trim())) &&
        delConfirm.value.trim() === requiredConfirm,
      )
      const delStatus = el(dangerCard, 'p', '', 'ac-status')
      delStatus.setAttribute('role', 'status')

      delForm.onsubmit = async (e) => {
        e.preventDefault()
        delGuard.setBusy(true)
        try {
          const out = await api('/api/me/delete', {
            method: 'POST',
            body: {
              password: delPw.value,
              confirm_username: delConfirm.value.trim(),
              ...(delTotp ? { totp_code: delTotp.value.trim() } : {}),
            },
          })
          if (!out.ok) { setStatus(delStatus, out.data?.error || t('deleteFailed'), 'error'); return }
          clearSession()
          clearLocalStudyProgress()
          renderDeletedNotice()
        } catch {
          setStatus(delStatus, t('apiUnreachable'), 'error')
        } finally { delGuard.setBusy(false) }
      }
    }

    function activateTab(key) {
      activeTab = key
      for (const [k, btn] of Object.entries(navBtns)) btn.classList.toggle('is-active', k === key)
      panelHost.replaceChildren()
      if (key === 'profile') renderProfileTab(panelHost)
      else if (key === 'security') renderSecurityTab(panelHost)
      else if (key === 'tokens') renderTokensTab(panelHost)
      else if (key === 'data') renderDataTab(panelHost)
      else if (key === 'delete') renderDeleteTab(panelHost)
    }

    for (const [key, iconKey, label] of navDefs) {
      const btn = el(nav, 'button', '', 'ac-nav-btn' + (key === 'delete' ? ' is-danger' : ''))
      btn.type = 'button'
      btn.append(makeIcon(iconKey))
      el(btn, 'span', label)
      btn.onclick = () => {
        history.replaceState(null, '', '#' + key)
        activateTab(key)
      }
      navBtns[key] = btn
    }

    refreshPreview()
    activateTab(activeTab)
  }

  async function loadAccount(flashMessage = '') {
    const ztMatch = String(location.hash || '').match(/^#zt_code=([a-f0-9]{64})$/)
    if (ztMatch) {
      history.replaceState(null, '', location.pathname + location.search)
      renderHeaderActions(false)
      root.replaceChildren()
      el(root, 'p', t('ztVerifying'), 'ac-muted')
      try {
        const ex = await api('/api/auth/zt-exchange', {
          method: 'POST',
          auth: false,
          body: { code: ztMatch[1] },
        })
        if (!ex.ok || !ex.data?.token) {
          renderGuestAuth('login', ex.data?.error || t('ztExpired'))
          return
        }
        writeSession(ex.data)
        await loadAccount(t('ztVerified'))
      } catch {
        renderGuestAuth('login', t('apiUnreachable'))
      }
      return
    }
    const session = readSession()
    if (!session) {
      renderGuestAuth(new URLSearchParams(location.search).get('tab') || 'login')
      return
    }
    renderHeaderActions(true)
    root.replaceChildren()
    el(root, 'p', t('loading'), 'ac-muted')
    try {
      const out = await api('/api/me')
      if (out.status === 401) {
        clearSession()
        renderGuestAuth('login')
        return
      }
      if (!out.ok || !out.data?.user) {
        renderGuestAuth('login')
        return
      }
      writeSession({ ...session, user: { ...session.user, ...out.data.user } })
      renderDashboard(out.data.user, flashMessage)
    } catch {
      renderDashboard(session.user || { username: 'offline', ruolo: 'student' }, flashMessage)
    }
  }

  window.addEventListener('poliglotta:language', (e) => {
    lang = normalizeLocale(e.detail || document.documentElement.lang || 'it')
    loadAccount()
  })

  loadAccount()
}
