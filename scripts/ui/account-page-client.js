// Redesigned Private Area (/account/index.html) client.
// Pure DOM APIs only, offline SVG QR code via qrcode-generator,
// 16x16 pixel-art avatar converter, shift-free live Public Profile Preview card + Draft capsule,
// language select pickers, hidden email eye toggle, and calm 4-tab layout.
import qrcode from 'qrcode-generator'
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'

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
}

const root = document.getElementById('account-page-root')
if (root) {
  let lang = (document.documentElement.lang || 'it').toLowerCase().startsWith('it') ? 'it' : 'en'
  const t = (it, en) => (lang === 'it' ? it : en)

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

  function readSession() {
    return readCloudSession()
  }

  function writeSession(data) {
    try { localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(data)) } catch {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEYS.session)
      localStorage.removeItem(SAVED_TOKENS_KEY)
      sessionStorage.removeItem('polyglotta.cloudRevision')
    } catch {}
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

  function fillAvatarNode(node, px, initialText, ringClass) {
    node.className = ringClass
    node.replaceChildren()
    const svg = renderPixelArtSvg(px)
    if (svg) node.append(svg)
    else node.textContent = initialText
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
    const dash = el(host, 'a', 'Dashboard', 'crumb-link')
    dash.href = '../staff/index.html'
    el(host, 'span', '/', 'crumb').setAttribute('aria-hidden', 'true')
    const cur = el(host, 'span', t('Area privata', 'Private account'), 'crumb-current')
    cur.setAttribute('aria-current', 'page')
  }

  function renderHeaderActions(signedIn) {
    updateHeaderCrumb()
    const host = document.getElementById('dash-header-end')
    if (!host) return
    host.replaceChildren()
    const home = el(host, 'a', '', 'dash-header-btn is-home')
    home.href = '../index.html'
    home.append(makeIcon('home'))
    el(home, 'span', 'Home page')
    if (signedIn) {
      const logout = el(host, 'button', '', 'dash-header-btn is-logout')
      logout.type = 'button'
      logout.append(makeIcon('logout'))
      el(logout, 'span', t('Esci', 'Sign out'))
      logout.onclick = async () => {
        logout.disabled = true
        try { await api('/api/auth/logout', { method: 'POST' }) } catch {}
        clearSession()
        renderGuestAuth('login')
      }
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
    svg.setAttribute('aria-label', t('Codice QR per app TOTP', 'QR code for TOTP app'))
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
    if (next === 'staff' || next === 'dashboard') return '../staff/index.html'
    return ''
  }

  function renderRecoveryNotice(code, onDone) {
    renderHeaderActions(true)
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card ac-recovery-card')
    makeCardHead(card, 'key', t('Salva il codice di recupero', 'Save your recovery code'))
    el(
      card,
      'p',
      t(
        'Chiave monouso PG-… (24 caratteri) mostrata una sola volta: serve a ripristinare password e 2FA senza email.',
        'One-time 24-character PG-… key shown once: used to reset your password and 2FA without email.',
      ),
    )
    const row = el(card, 'div', '', 'ac-copy-row')
    el(row, 'code', code, 'ac-code-box').dir = 'ltr'
    const copyBtn = el(row, 'button', '', 'ac-btn')
    copyBtn.type = 'button'
    copyBtn.append(makeIcon('copy'))
    const copyLbl = el(copyBtn, 'span', t('Copia', 'Copy'))
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(code)
      copyLbl.textContent = t('Copiato', 'Copied')
      setTimeout(() => { copyLbl.textContent = t('Copia', 'Copy') }, 1600)
    }
    const contBtn = el(card, 'button', t('Ho salvato il codice, continua', 'I saved it, continue'), 'ac-btn is-primary')
    contBtn.type = 'button'
    contBtn.onclick = onDone
  }

  function renderDeletedNotice() {
    renderHeaderActions(false)
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card ac-notice-card')
    makeCardHead(card, 'check', t('Account eliminato', 'Account deleted'))
    el(card, 'p', t('Account, sessioni e progressi locali rimossi. Puoi continuare come ospite.', 'Account, sessions, and local progress removed. You can continue as a guest.'))
    const home = el(card, 'a', 'Home page', 'ac-btn is-primary')
    home.href = '../index.html'
  }

  function renderGuestAuth(initialTab = 'login', flashError = '') {
    renderHeaderActions(false)
    root.replaceChildren()
    const shell = el(root, 'div', '', 'ac-auth-shell')
    const hero = el(shell, 'section', '', 'ac-auth-hero')
    el(hero, 'h1', t('Area privata', 'Private account'))
    el(hero, 'p', t('Account senza email per sincronizzazione, 2FA e token AI.', 'Email-free account for sync, 2FA, and AI tokens.'))

    const card = el(shell, 'section', '', 'ac-card ac-auth-card')
    if (flashError) {
      const errBanner = el(card, 'p', flashError, 'ac-status is-error')
      errBanner.setAttribute('role', 'alert')
    }
    const tabs = el(card, 'div', '', 'ac-tabs')
    let activeTab = initialTab
    const formHost = el(card, 'div')

    const tabDefs = [
      ['login', t('Accedi', 'Sign in')],
      ['register', t('Registrati', 'Sign up')],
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
      const status = el(formHost, 'p', '', 'ac-status')
      status.setAttribute('role', 'status')

      if (activeTab === 'login') {
        const uLabel = el(form, 'label', t('Username (o email)', 'Username (or email)'))
        const uInput = el(uLabel, 'input')
        uInput.type = 'text'; uInput.required = true; uInput.autocomplete = 'username'; uInput.placeholder = 'giulia_en'

        const pLabel = el(form, 'label', t('Password', 'Password'))
        const pInput = el(pLabel, 'input')
        pInput.type = 'password'; pInput.required = true; pInput.autocomplete = 'current-password'

        const forgotBtn = el(form, 'button', t('Password dimenticata?', 'Forgot your password?'), 'ac-link-btn')
        forgotBtn.type = 'button'
        forgotBtn.onclick = () => { activeTab = 'recover'; renderForm() }

        const totpWrap = el(form, 'label', t('Codice 2FA (6 cifre)', '2FA code (6 digits)'))
        totpWrap.hidden = true
        const totpInput = el(totpWrap, 'input')
        totpInput.type = 'text'; totpInput.inputMode = 'numeric'; totpInput.pattern = '[0-9]{6}'; totpInput.maxLength = 6; totpInput.autocomplete = 'one-time-code'; totpInput.placeholder = '000000'

        const submit = el(form, 'button', t('Entra', 'Sign in'), 'ac-btn is-primary')
        submit.type = 'submit'

        form.onsubmit = async (e) => {
          e.preventDefault()
          submit.disabled = true
          setStatus(status, t('Accesso in corso…', 'Signing in…'))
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
              if (out.data?.totp_required) { totpWrap.hidden = false; totpInput.required = true; totpInput.focus() }
              setStatus(status, out.data?.error || t('Credenziali non valide.', 'Invalid credentials.'), 'error')
              return
            }
            writeSession(out.data)
            const nextUrl = nextTargetAfterAuth()
            if (nextUrl) { location.assign(nextUrl); return }
            await loadAccount()
          } catch {
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally { submit.disabled = false }
        }
      } else if (activeTab === 'register') {
        const uLabel = el(form, 'label', t('Username (a-z, 0-9, _, -)', 'Username (a-z, 0-9, _, -)'))
        const uInput = el(uLabel, 'input')
        uInput.type = 'text'; uInput.required = true; uInput.pattern = '[a-zA-Z0-9_-]{3,30}'; uInput.autocomplete = 'username'; uInput.placeholder = 'giulia_en'

        const pLabel = el(form, 'label', t('Password (min. 8 caratteri)', 'Password (min. 8 chars)'))
        const pInput = el(pLabel, 'input')
        pInput.type = 'password'; pInput.required = true; pInput.minLength = 8; pInput.autocomplete = 'new-password'

        const p2Label = el(form, 'label', t('Conferma password', 'Confirm password'))
        const p2Input = el(p2Label, 'input')
        p2Input.type = 'password'; p2Input.required = true; p2Input.minLength = 8; p2Input.autocomplete = 'new-password'

        const submit = el(form, 'button', t('Crea account', 'Create account'), 'ac-btn is-primary')
        submit.type = 'submit'

        form.onsubmit = async (e) => {
          e.preventDefault()
          if (pInput.value !== p2Input.value) {
            setStatus(status, t('Le password non coincidono.', 'Passwords do not match.'), 'error')
            return
          }
          submit.disabled = true
          try {
            const out = await api('/api/auth/register', {
              method: 'POST',
              auth: false,
              body: { username: uInput.value.trim().replace(/^@+/, ''), password: pInput.value },
            })
            if (!out.ok) {
              setStatus(status, out.data?.error || t('Registrazione non riuscita.', 'Registration failed.'), 'error')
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
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally { submit.disabled = false }
        }
      } else {
        el(form, 'h2', t('Recupera accesso', 'Recover access'), 'ac-recover-head')
        const uInput = el(el(form, 'label', t('Username', 'Username')), 'input')
        uInput.type = 'text'; uInput.required = true; uInput.autocomplete = 'username'

        const cInput = el(el(form, 'label', t('Codice di recupero (PG-…)', 'Recovery code (PG-…)')), 'input')
        cInput.type = 'text'; cInput.required = true; cInput.placeholder = 'PG-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX'; cInput.dir = 'ltr'

        const pInput = el(el(form, 'label', t('Nuova password (min. 8 caratteri)', 'New password (min. 8 chars)')), 'input')
        pInput.type = 'password'; pInput.required = true; pInput.minLength = 8; pInput.autocomplete = 'new-password'

        el(form, 'small', t('Il recupero genera un nuovo codice e azzera l’eventuale 2FA precedente.', 'Recovery generates a new code and clears any previous 2FA.'), 'ac-muted')
        const submit = el(form, 'button', t('Reimposta password', 'Reset password'), 'ac-btn is-primary')
        submit.type = 'submit'

        const backBtn = el(form, 'button', t('← Torna all’accesso', '← Back to sign in'), 'ac-link-btn')
        backBtn.type = 'button'
        backBtn.onclick = () => { activeTab = 'login'; renderForm() }

        form.onsubmit = async (e) => {
          e.preventDefault()
          submit.disabled = true
          try {
            const out = await api('/api/auth/recover', {
              method: 'POST',
              auth: false,
              body: { username: uInput.value.trim().replace(/^@+/, ''), recovery_code: cInput.value.trim(), new_password: pInput.value },
            })
            if (!out.ok) {
              setStatus(status, out.data?.error || t('Recupero non riuscito.', 'Recovery failed.'), 'error')
              return
            }
            writeSession(out.data)
            renderRecoveryNotice(out.data.recovery_code, () => loadAccount())
          } catch {
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally { submit.disabled = false }
        }
      }
    }

    renderForm()

    const ztBox = el(card, 'div', '', 'ac-zt-box')
    const ztLink = el(ztBox, 'a', '', 'ac-btn')
    ztLink.href = getApiOrigin() + '/api/auth/admin-elevate?mode=login'
    ztLink.append(makeIcon('shield'))
    el(ztLink, 'span', t('Accesso Admin (Cloudflare Zero Trust) →', 'Admin Sign in (Cloudflare Zero Trust) →'))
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
      el(pwAlert, 'span', t('Imposta una password personale nella scheda Sicurezza.', 'Set a personal password in the Security tab.'))
    }

    // 1. Shift-free Live Public Profile Preview Card
    const preview = el(shell, 'section', '', 'ac-preview-card')
    preview.setAttribute('aria-label', t('Anteprima profilo pubblico', 'Public profile preview'))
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
      eyeBtn.setAttribute('aria-label', t('Mostra o nascondi email', 'Show or hide email'))
      eyeBtn.append(makeIcon('eye'))
      el(emailRow, 'small', t('(privata)', '(private)'), 'ac-muted')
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
      el(rp, 'span', r)
    }
    el(badges, 'span', `Lv. ${rep.level || 1} · ${rep.xp || 0} XP`, 'ac-pill')
    const totpPill = el(badges, 'span', '', 'ac-pill ' + (sec.totp_enabled ? 'is-good' : 'is-warn'))
    totpPill.append(makeIcon('shield'))
    el(totpPill, 'span', sec.totp_enabled ? '2FA' : '2FA off')
    if (sec.admin_zt_verified) {
      const ztPill = el(badges, 'span', '', 'ac-pill is-good')
      ztPill.append(makeIcon('check'))
      el(ztPill, 'span', 'Zero Trust')
    }

    const pState = el(pHead, 'div', '', 'ac-preview-state')
    const visPill = el(pState, 'span', '', 'ac-pill')
    const visIconHost = el(visPill, 'span')
    const visText = el(visPill, 'span')

    const draftPill = el(pState, 'span', '', 'ac-draft-pill')
    draftPill.hidden = true
    draftPill.append(makeIcon('edit'))
    el(draftPill, 'span', 'Draft')

    const savedPill = el(pState, 'span', '', 'ac-saved-pill')
    savedPill.hidden = true
    savedPill.append(makeIcon('check'))
    el(savedPill, 'span', t('Salvato', 'Saved'))

    const bioOut = el(preview, 'p', '', 'ac-preview-bio')
    const linksOut = el(preview, 'div', '', 'ac-preview-links')
    const pFoot = el(preview, 'div', '', 'ac-preview-foot')
    const pHint = el(pFoot, 'span', '', 'ac-preview-hint')
    pHint.append(makeIcon('eye'))
    el(pHint, 'span', t('Anteprima vista pubblica', 'Public profile preview'))
    const pActions = el(pFoot, 'div', '', 'ac-actions')
    const quickDiscard = el(pActions, 'button', '', 'ac-btn is-invisible')
    quickDiscard.type = 'button'
    quickDiscard.append(makeIcon('refresh'))
    el(quickDiscard, 'span', t('Ripristina', 'Discard'))
    const quickSave = el(pActions, 'button', '', 'ac-btn is-primary is-invisible')
    quickSave.type = 'button'
    quickSave.append(makeIcon('check'))
    el(quickSave, 'span', t('Salva', 'Save'))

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
      quickDiscard.classList.toggle('is-invisible', !dirty)
      quickSave.classList.toggle('is-invisible', !dirty)
      fillAvatarNode(avatar, draft.avatar_px, initial, ringCls)

      visIconHost.replaceChildren(makeIcon(draft.public_profile ? 'eye' : 'eyeOff'))
      visText.textContent = draft.public_profile ? t('Pubblico', 'Public') : t('Privato', 'Private')

      const bioTrim = draft.bio.trim()
      bioOut.textContent = bioTrim || t('Nessuna bio ancora.', 'No bio yet.')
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
      for (const code of draft.studying) {
        el(linksOut, 'span', `${t('Studia', 'Studying')}: ${code.toUpperCase()}`, 'ac-lang-chip is-studying')
      }
      for (const code of draft.known) {
        el(linksOut, 'span', `${t('Sa', 'Knows')}: ${code.toUpperCase()}`, 'ac-lang-chip')
      }
    }

    // 2. Calm 4-Tab Section Navigation
    const nav = el(shell, 'nav', '', 'ac-section-nav')
    nav.setAttribute('aria-label', t('Sezioni area privata', 'Private account sections'))
    const panelHost = el(shell, 'div', '', 'ac-panel')

    const hashTab = String(location.hash || '').replace(/^#+/, '').toLowerCase()
    const validTabs = new Set(['profile', 'security', 'tokens', 'delete'])
    let activeTab = validTabs.has(hashTab) ? hashTab : (!hasPassword ? 'security' : 'profile')

    const navDefs = [
      ['profile', 'user', t('Profilo', 'Profile')],
      ['security', 'shield', t('Sicurezza', 'Security')],
      ['tokens', 'sparkles', t('Token AI', 'AI Tokens')],
      ['delete', 'trash', t('Elimina account', 'Delete account')],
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
          rm.setAttribute('aria-label', t('Rimuovi ', 'Remove ') + code.toUpperCase())
          rm.onclick = () => {
            draft[listKey] = draft[listKey].filter((c) => c !== code)
            redraw()
            onChange()
          }
        }
        sel.replaceChildren()
        const placeholder = el(sel, 'option', t('+ Aggiungi lingua…', '+ Add language…'))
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
      el(uploadBtn, 'span', t('Carica foto (pixel art 16×16)', 'Upload photo (16×16 pixel art)'))
      uploadBtn.onclick = () => fileInput.click()
      const removeAvBtn = el(avActions, 'button', '', 'ac-btn is-danger-outline')
      removeAvBtn.type = 'button'
      removeAvBtn.hidden = !draft.avatar_px
      removeAvBtn.append(makeIcon('trash'))
      el(removeAvBtn, 'span', t('Rimuovi', 'Remove'))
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
          resetBtn.disabled = !isProfileDirty()
          refreshPreview()
        } catch {
          setStatus(profStatus, t('Immagine non leggibile.', 'Unable to read image.'), 'error')
        } finally {
          fileInput.value = ''
        }
      }
      removeAvBtn.onclick = () => {
        savedFlash = false
        draft.avatar_px = null
        fillAvatarNode(avPreview, null, initial, ringCls)
        removeAvBtn.hidden = true
        resetBtn.disabled = !isProfileDirty()
        refreshPreview()
      }

      const pubLabel = el(form, 'label', '', 'ac-check ac-span-2')
      const pubCheck = el(pubLabel, 'input')
      pubCheck.type = 'checkbox'
      pubCheck.checked = draft.public_profile
      el(pubLabel, 'span', t('Visibile in classifica pubblica', 'Show in public leaderboard'))

      const bioLbl = makeLabelWithIcon(form, 'edit', t('Bio', 'Bio'))
      bioLbl.classList.add('ac-span-2')
      const bioInp = el(bioLbl, 'textarea')
      bioInp.maxLength = 240; bioInp.rows = 2
      bioInp.value = draft.bio
      bioInp.placeholder = t('Una riga su di te…', 'One line about you…')

      const ghLbl = makeLabelWithIcon(form, 'github', 'GitHub')
      const ghInp = el(ghLbl, 'input')
      ghInp.type = 'text'; ghInp.value = draft.github_url
      ghInp.placeholder = 'github.com/username'

      const webLbl = makeLabelWithIcon(form, 'globe', t('Sito web', 'Website'))
      const webInp = el(webLbl, 'input')
      webInp.type = 'text'; webInp.value = draft.website_url
      webInp.placeholder = 'example.org'

      const onLangChange = () => {
        savedFlash = false
        resetBtn.disabled = !isProfileDirty()
        refreshPreview()
      }
      const redrawStud = buildLangPicker(form, 'lang', t('Lingue che studi', 'Studying'), 'studying', onLangChange)
      const redrawKnown = buildLangPicker(form, 'lang', t('Lingue conosciute', 'Known'), 'known', onLangChange)

      const actions = el(form, 'div', '', 'ac-actions ac-span-2')
      const saveBtn = el(actions, 'button', '', 'ac-btn is-primary')
      saveBtn.type = 'submit'
      saveBtn.append(makeIcon('check'))
      el(saveBtn, 'span', t('Salva profilo', 'Save profile'))
      const resetBtn = el(actions, 'button', '', 'ac-btn')
      resetBtn.type = 'button'
      resetBtn.append(makeIcon('refresh'))
      el(resetBtn, 'span', t('Ripristina', 'Discard'))

      function syncDraft() {
        savedFlash = false
        draft.public_profile = pubCheck.checked
        draft.bio = bioInp.value
        draft.github_url = ghInp.value
        draft.website_url = webInp.value
        resetBtn.disabled = !isProfileDirty()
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
        resetBtn.disabled = true
        setStatus(profStatus, '')
      }

      for (const inp of [pubCheck, bioInp, ghInp, webInp]) {
        inp.addEventListener('input', syncDraft)
        inp.addEventListener('change', syncDraft)
      }
      resetBtn.disabled = !isProfileDirty()
      resetBtn.onclick = () => {
        draft = { ...saved, studying: [...saved.studying], known: [...saved.known] }
        resetFormRef()
        refreshPreview()
      }

      async function doSave() {
        saveBtn.disabled = true
        quickSave.disabled = true
        try {
          const ghNorm = draft.github_url.trim() ? normalizeUrlInput(draft.github_url, { defaultGithub: true }) : null
          if (draft.github_url.trim() && !ghNorm) {
            setStatus(profStatus, t('Link GitHub non valido (usa es. github.com/username).', 'Invalid GitHub link (e.g. github.com/username).'), 'error')
            return
          }
          const webNorm = draft.website_url.trim() ? normalizeUrlInput(draft.website_url) : null
          if (draft.website_url.trim() && !webNorm) {
            setStatus(profStatus, t('Sito web non valido (usa es. example.org).', 'Invalid website (e.g. example.org).'), 'error')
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
            setStatus(profStatus, out.data?.error || t('Errore salvataggio.', 'Save failed.'), 'error')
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
          resetBtn.disabled = true
          const curSession = readSession()
          if (curSession) writeSession({ ...curSession, user: { ...curSession.user, ...payload } })
          setStatus(profStatus, t('Profilo salvato.', 'Profile saved.'), 'ok')
          refreshPreview()
        } catch {
          setStatus(profStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
        } finally {
          saveBtn.disabled = false
          quickSave.disabled = false
        }
      }
      saveProfileRef = doSave
      form.onsubmit = (e) => { e.preventDefault(); doSave() }
    }

    function renderSecurityTab(host) {
      const grid = el(host, 'div', '', 'ac-sec-grid')

      // Card A: 2FA (TOTP)
      const totpCard = el(grid, 'section', '', 'ac-card')
      makeCardHead(totpCard, 'shield', '2FA (TOTP)')
      const totpStatus = el(totpCard, 'p', '', 'ac-status')
      totpStatus.setAttribute('role', 'status')
      if (!sec.totp_enabled) {
        const setupForm = el(totpCard, 'form', '', 'ac-form')
        let pwInp = null
        if (!ztBypass) {
          pwInp = el(el(setupForm, 'label', t('Password attuale', 'Current password')), 'input')
          pwInp.type = 'password'; pwInp.required = true; pwInp.autocomplete = 'current-password'
        }
        const startBtn = el(setupForm, 'button', '', 'ac-btn is-primary')
        startBtn.type = 'submit'
        startBtn.append(makeIcon('shield'))
        el(startBtn, 'span', t('Attiva 2FA', 'Enable 2FA'))
        const qrHost = el(totpCard, 'div', '', 'ac-qr-host')
        qrHost.hidden = true

        setupForm.onsubmit = async (e) => {
          e.preventDefault()
          startBtn.disabled = true
          setStatus(totpStatus, '')
          try {
            const out = await api('/api/me/totp/setup', { method: 'POST', body: pwInp ? { password: pwInp.value } : {} })
            if (!out.ok) { setStatus(totpStatus, out.data?.error || t('Impossibile avviare 2FA.', 'Unable to start 2FA.'), 'error'); return }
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
            const copyText = el(copySecret, 'span', t('Copia chiave', 'Copy key'))
            copySecret.onclick = () => {
              navigator.clipboard?.writeText(out.data.secret)
              copyText.textContent = t('Copiata', 'Copied')
              setTimeout(() => { copyText.textContent = t('Copia chiave', 'Copy key') }, 1600)
            }
            el(qrHost, 'small', 'TOTP · 6 cifre · 30s · SHA-1 · Poliglotta', 'ac-manual-meta')

            const verifyForm = el(qrHost, 'form', '', 'ac-form')
            const codeInp = el(el(verifyForm, 'label', t('Codice a 6 cifre', '6-digit code')), 'input')
            codeInp.type = 'text'; codeInp.inputMode = 'numeric'; codeInp.pattern = '[0-9]{6}'; codeInp.maxLength = 6; codeInp.required = true; codeInp.autocomplete = 'one-time-code'; codeInp.placeholder = '000000'
            const verifyBtn = el(verifyForm, 'button', t('Verifica e attiva', 'Verify & enable'), 'ac-btn is-primary')
            verifyBtn.type = 'submit'
            verifyForm.onsubmit = async (ev) => {
              ev.preventDefault()
              verifyBtn.disabled = true
              try {
                const vr = await api('/api/me/totp/verify', { method: 'POST', body: { code: codeInp.value.trim() } })
                if (!vr.ok) { setStatus(totpStatus, vr.data?.error || t('Codice non valido.', 'Invalid code.'), 'error'); return }
                await loadAccount(t('2FA attivata.', '2FA enabled.'))
              } finally { verifyBtn.disabled = false }
            }
          } catch {
            setStatus(totpStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally { startBtn.disabled = false }
        }
      } else {
        const disForm = el(totpCard, 'form', '', 'ac-form')
        let pwInp = null
        let codeInp = null
        if (!ztBypass) {
          pwInp = el(el(disForm, 'label', t('Password attuale', 'Current password')), 'input')
          pwInp.type = 'password'; pwInp.required = true; pwInp.autocomplete = 'current-password'
          codeInp = el(el(disForm, 'label', t('Codice TOTP (6 cifre)', '6-digit TOTP code')), 'input')
          codeInp.type = 'text'; codeInp.inputMode = 'numeric'; codeInp.pattern = '[0-9]{6}'; codeInp.maxLength = 6; codeInp.required = true
        }
        const disBtn = el(disForm, 'button', t('Disattiva 2FA', 'Disable 2FA'), 'ac-btn')
        disBtn.type = 'submit'
        disForm.onsubmit = async (e) => {
          e.preventDefault()
          disBtn.disabled = true
          try {
            const out = await api('/api/me/totp/disable', {
              method: 'POST',
              body: ztBypass ? {} : { password: pwInp.value, totp_code: codeInp.value.trim() },
            })
            if (!out.ok) { setStatus(totpStatus, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
            await loadAccount(t('2FA disattivata.', '2FA disabled.'))
          } finally { disBtn.disabled = false }
        }
      }

      // Card B: Password (current + new + confirm)
      const pwCard = el(grid, 'section', '', 'ac-card')
      makeCardHead(pwCard, 'lock', hasPassword ? t('Password', 'Password') : t('Imposta password', 'Set password'))
      const pwForm = el(pwCard, 'form', '', 'ac-form')
      let curPw = null
      let pwTotp = null
      if (!ztBypass) {
        curPw = el(el(pwForm, 'label', t('Password attuale', 'Current password')), 'input')
        curPw.type = 'password'; curPw.required = true; curPw.autocomplete = 'current-password'
      }
      const newPw = el(el(pwForm, 'label', t('Nuova password (min. 8)', 'New password (min. 8)')), 'input')
      newPw.type = 'password'; newPw.required = true; newPw.minLength = 8; newPw.autocomplete = 'new-password'
      const confPw = el(el(pwForm, 'label', t('Conferma nuova password', 'Confirm new password')), 'input')
      confPw.type = 'password'; confPw.required = true; confPw.minLength = 8; confPw.autocomplete = 'new-password'
      if (!ztBypass && sec.totp_enabled) {
        pwTotp = el(el(pwForm, 'label', t('Codice TOTP (6 cifre)', '6-digit TOTP code')), 'input')
        pwTotp.type = 'text'; pwTotp.inputMode = 'numeric'; pwTotp.pattern = '[0-9]{6}'; pwTotp.maxLength = 6; pwTotp.required = true
      }
      const pwBtn = el(pwForm, 'button', hasPassword ? t('Aggiorna password', 'Update password') : t('Salva password', 'Save password'), 'ac-btn is-primary')
      pwBtn.type = 'submit'
      const pwStatus = el(pwCard, 'p', '', 'ac-status')
      pwForm.onsubmit = async (e) => {
        e.preventDefault()
        if (newPw.value !== confPw.value) {
          setStatus(pwStatus, t('Le nuove password non coincidono.', 'New passwords do not match.'), 'error')
          return
        }
        pwBtn.disabled = true
        try {
          const out = await api('/api/me/password', {
            method: 'POST',
            body: {
              ...(curPw ? { current_password: curPw.value } : {}),
              new_password: newPw.value,
              ...(pwTotp ? { totp_code: pwTotp.value.trim() } : {}),
            },
          })
          if (out.ok) await loadAccount(t('Password aggiornata.', 'Password updated.'))
          else setStatus(pwStatus, out.data?.error || t('Errore.', 'Error.'), 'error')
        } finally { pwBtn.disabled = false }
      }

      // Card C: Username
      const unCard = el(grid, 'section', '', 'ac-card')
      makeCardHead(unCard, 'at', 'Username')
      const unForm = el(unCard, 'form', '', 'ac-form')
      const newUn = el(el(unForm, 'label', t('Nuovo username', 'New username')), 'input')
      newUn.type = 'text'; newUn.required = true; newUn.pattern = '[a-zA-Z0-9_-]{3,30}'; newUn.autocomplete = 'username'
      newUn.value = user.username || ''
      let unPw = null
      let unTotp = null
      if (!ztBypass) {
        unPw = el(el(unForm, 'label', t('Password attuale', 'Current password')), 'input')
        unPw.type = 'password'; unPw.required = true; unPw.autocomplete = 'current-password'
        if (sec.totp_enabled) {
          unTotp = el(el(unForm, 'label', t('Codice TOTP (6 cifre)', '6-digit TOTP code')), 'input')
          unTotp.type = 'text'; unTotp.inputMode = 'numeric'; unTotp.pattern = '[0-9]{6}'; unTotp.maxLength = 6; unTotp.required = true
        }
      }
      const unBtn = el(unForm, 'button', t('Salva username', 'Save username'), 'ac-btn')
      unBtn.type = 'submit'
      const unStatus = el(unCard, 'p', '', 'ac-status')
      unForm.onsubmit = async (e) => {
        e.preventDefault()
        unBtn.disabled = true
        try {
          const out = await api('/api/me/username', {
            method: 'POST',
            body: {
              username: newUn.value.trim().replace(/^@+/, ''),
              ...(unPw ? { password: unPw.value } : {}),
              ...(unTotp ? { totp_code: unTotp.value.trim() } : {}),
            },
          })
          if (out.ok) await loadAccount(t(`Username aggiornato a @${out.data.username}.`, `Username updated to @${out.data.username}.`))
          else setStatus(unStatus, out.data?.error || t('Errore.', 'Error.'), 'error')
        } finally { unBtn.disabled = false }
      }

      // Card D: Recovery code (24-char PG-...) & sessions
      const recCard = el(grid, 'section', '', 'ac-card')
      makeCardHead(recCard, 'key', t('Codice di recupero & Sessioni', 'Recovery code & Sessions'))
      el(
        recCard,
        'small',
        t(
          'Chiave monouso PG-… (24 caratteri) per reimpostare password e 2FA senza email.',
          'One-time 24-character PG-… key to reset password and 2FA without email.',
        ),
        'ac-muted',
      )
      const recForm = el(recCard, 'form', '', 'ac-form')
      let recPw = null
      let recTotp = null
      if (!ztBypass) {
        recPw = el(el(recForm, 'label', t('Password attuale', 'Current password')), 'input')
        recPw.type = 'password'; recPw.required = true
        if (sec.totp_enabled) {
          recTotp = el(el(recForm, 'label', t('Codice TOTP (6 cifre)', '6-digit TOTP code')), 'input')
          recTotp.type = 'text'; recTotp.inputMode = 'numeric'; recTotp.pattern = '[0-9]{6}'; recTotp.maxLength = 6; recTotp.required = true
        }
      }
      const recBtn = el(recForm, 'button', t('Nuovo codice PG-…', 'New PG-… code'), 'ac-btn')
      recBtn.type = 'submit'
      const recOut = el(recCard, 'div', '', 'ac-status')
      recForm.onsubmit = async (e) => {
        e.preventDefault()
        recBtn.disabled = true
        try {
          const out = await api('/api/me/recovery-code', {
            method: 'POST',
            body: { ...(recPw ? { password: recPw.value } : {}), ...(recTotp ? { totp_code: recTotp.value.trim() } : {}) },
          })
          if (!out.ok) { setStatus(recOut, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
          if (recPw) recPw.value = ''
          if (recTotp) recTotp.value = ''
          recOut.replaceChildren()
          const row = el(recOut, 'div', '', 'ac-copy-row')
          el(row, 'code', out.data.recovery_code, 'ac-code-box').dir = 'ltr'
          const cp = el(row, 'button', '', 'ac-btn')
          cp.type = 'button'
          cp.append(makeIcon('copy'))
          const cpTxt = el(cp, 'span', t('Copia', 'Copy'))
          cp.onclick = () => {
            navigator.clipboard?.writeText(out.data.recovery_code)
            cpTxt.textContent = t('Copiato', 'Copied')
          }
        } finally { recBtn.disabled = false }
      }
      const logoutAllBtn = el(recCard, 'button', '', 'ac-btn')
      logoutAllBtn.type = 'button'
      logoutAllBtn.append(makeIcon('logout'))
      el(logoutAllBtn, 'span', t('Disconnetti tutti i dispositivi', 'Sign out all devices'))
      logoutAllBtn.onclick = async () => {
        logoutAllBtn.disabled = true
        try { await api('/api/auth/logout-all', { method: 'POST' }) } catch {}
        clearSession()
        renderGuestAuth('login')
      }
    }

    function renderTokensTab(host) {
      const tokCard = el(host, 'section', '', 'ac-card')
      makeCardHead(tokCard, 'sparkles', t('Token personali AI (pg_pat_…)', 'Personal AI tokens (pg_pat_…)'))
      el(
        tokCard,
        'small',
        t(
          'Il server salva solo l’hash SHA-256; i token creati su questo browser restano visualizzabili in locale finché non li revochi o esci.',
          'Only the SHA-256 hash is stored on the server; tokens created in this browser remain revealable locally until revoked or signed out.',
        ),
        'ac-muted',
      )
      const tokForm = el(tokCard, 'form', '', 'ac-inline-form')
      const tokName = el(tokForm, 'input')
      tokName.type = 'text'; tokName.maxLength = 60
      tokName.placeholder = t('Nome dispositivo (es. codex-laptop)', 'Device name (e.g. codex-laptop)')
      const tokCreate = el(tokForm, 'button', t('Genera token', 'Create token'), 'ac-btn is-primary')
      tokCreate.type = 'submit'
      const tokOut = el(tokCard, 'div', '', 'ac-status')
      const tokList = el(tokCard, 'div', '', 'ac-token-list')

      async function refreshTokens() {
        tokList.replaceChildren()
        const localTokens = readSavedTokens()
        try {
          const out = await api('/api/me/contrib-tokens')
          if (!out.ok || !Array.isArray(out.data?.tokens)) return
          const active = out.data.tokens.filter((tk) => !tk.revoked_at)
          if (!active.length) { el(tokList, 'small', t('Nessun token attivo.', 'No active tokens.'), 'ac-muted'); return }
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
              eyeBtn.title = t('Mostra / nascondi token', 'Show / hide token')
              eyeBtn.append(makeIcon('eye'))
              eyeBtn.onclick = () => {
                revealed = !revealed
                valLine.textContent = revealed ? savedVal : 'pg_pat_••••••••••••'
                eyeBtn.replaceChildren(makeIcon(revealed ? 'eyeOff' : 'eye'))
              }
              const cp = el(row, 'button', '', 'ac-btn')
              cp.type = 'button'
              cp.append(makeIcon('copy'))
              const cpLbl = el(cp, 'span', t('Copia', 'Copy'))
              cp.onclick = () => {
                navigator.clipboard?.writeText(savedVal)
                cpLbl.textContent = t('Copiato', 'Copied')
                setTimeout(() => { cpLbl.textContent = t('Copia', 'Copy') }, 1500)
              }
            } else {
              el(info, 'small', tk.last_used_at ? new Date(tk.last_used_at).toLocaleString() : t('Creato altrove · solo hash sul server', 'Created elsewhere · hash only on server'), 'ac-muted')
            }
            const rev = el(row, 'button', '', 'ac-btn is-danger-outline')
            rev.type = 'button'
            rev.append(makeIcon('trash'))
            el(rev, 'span', t('Revoca', 'Revoke'))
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
        tokCreate.disabled = true
        try {
          const out = await api('/api/me/contrib-token', { method: 'POST', body: { name: tokName.value.trim() || undefined } })
          if (!out.ok || !out.data?.token) { setStatus(tokOut, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
          if (out.data.id) writeSavedToken(out.data.id, out.data.token)
          tokName.value = ''
          setStatus(tokOut, t('Token creato e salvato localmente su questo browser.', 'Token created and saved locally in this browser.'), 'ok')
          await refreshTokens()
        } finally { tokCreate.disabled = false }
      }
    }

    function renderDeleteTab(host) {
      const dangerCard = el(host, 'section', '', 'ac-card ac-danger-card')
      makeCardHead(dangerCard, 'trash', t('Elimina account', 'Delete account'))
      el(
        dangerCard,
        'p',
        t(
          'Rimuove profilo, sessioni, 2FA, token e progressi locali di questo account. I contributi CC BY 4.0 già approvati restano attribuiti in forma anonima.',
          'Removes your profile, sessions, 2FA, tokens, and local progress for this account. Approved CC BY 4.0 contributions remain attributed anonymously.',
        ),
      )
      const delForm = el(dangerCard, 'form', '', 'ac-form')
      const delPw = el(el(delForm, 'label', t('Password attuale', 'Current password')), 'input')
      delPw.type = 'password'; delPw.required = true; delPw.autocomplete = 'current-password'
      let delTotp = null
      if (sec.totp_enabled) {
        delTotp = el(el(delForm, 'label', t('Codice TOTP (6 cifre)', '6-digit TOTP code')), 'input')
        delTotp.type = 'text'; delTotp.inputMode = 'numeric'; delTotp.pattern = '[0-9]{6}'; delTotp.maxLength = 6; delTotp.required = true
      }
      const requiredConfirm = user.username ? `${user.username.toUpperCase()}-DELETE` : 'DELETE'
      const delConfirm = el(el(delForm, 'label', t(`Digita "${requiredConfirm}"`, `Type "${requiredConfirm}"`)), 'input')
      delConfirm.type = 'text'; delConfirm.required = true; delConfirm.autocomplete = 'off'; delConfirm.placeholder = requiredConfirm
      const delBtn = el(delForm, 'button', '', 'ac-btn is-danger')
      delBtn.type = 'submit'
      delBtn.append(makeIcon('trash'))
      el(delBtn, 'span', t('Elimina definitivamente', 'Permanently delete'))
      const delStatus = el(dangerCard, 'p', '', 'ac-status')
      delStatus.setAttribute('role', 'status')

      delForm.onsubmit = async (e) => {
        e.preventDefault()
        delBtn.disabled = true
        try {
          const out = await api('/api/me/delete', {
            method: 'POST',
            body: {
              password: delPw.value,
              confirm_username: delConfirm.value.trim(),
              ...(delTotp ? { totp_code: delTotp.value.trim() } : {}),
            },
          })
          if (!out.ok) { setStatus(delStatus, out.data?.error || t('Impossibile eliminare.', 'Unable to delete.'), 'error'); return }
          clearSession()
          clearLocalStudyProgress()
          renderDeletedNotice()
        } catch {
          setStatus(delStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
        } finally { delBtn.disabled = false }
      }
    }

    function activateTab(key) {
      activeTab = key
      for (const [k, btn] of Object.entries(navBtns)) btn.classList.toggle('is-active', k === key)
      panelHost.replaceChildren()
      if (key === 'profile') renderProfileTab(panelHost)
      else if (key === 'security') renderSecurityTab(panelHost)
      else if (key === 'tokens') renderTokensTab(panelHost)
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
      el(root, 'p', t('Verifica Zero Trust in corso…', 'Verifying Zero Trust…'), 'ac-muted')
      try {
        const ex = await api('/api/auth/zt-exchange', {
          method: 'POST',
          auth: false,
          body: { code: ztMatch[1] },
        })
        if (!ex.ok || !ex.data?.token) {
          renderGuestAuth('login', ex.data?.error || t('Codice scaduto o non valido.', 'Code expired or invalid.'))
          return
        }
        writeSession(ex.data)
        await loadAccount(t('Zero Trust verificato.', 'Zero Trust verified.'))
      } catch {
        renderGuestAuth('login', t('API non raggiungibile.', 'API unreachable.'))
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
    el(root, 'p', t('Caricamento…', 'Loading…'), 'ac-muted')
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
    lang = String(e.detail || 'it').toLowerCase().startsWith('it') ? 'it' : 'en'
    loadAccount()
  })

  loadAccount()
}
