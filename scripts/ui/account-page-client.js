// Private User Area (/account/index.html) client.
// Pure DOM APIs only and offline SVG QR code via qrcode-generator.
import qrcode from 'qrcode-generator'
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'

const STAFF_ROLES = new Set(['teacher', 'editor', 'moderator', 'admin'])
const EXCLUDED_CLEAR_KEYS = new Set([STORAGE_KEYS.ui, STORAGE_KEYS.reading, STORAGE_KEYS.apiOrigin])
const SVG_NS = 'http://www.w3.org/2000/svg'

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

  function setStatus(node, text, kind = '') {
    if (!node) return
    node.textContent = text
    node.className = 'ac-status' + (kind ? ' is-' + kind : '')
  }

  function readSession() {
    return readCloudSession()
  }

  function writeSession(data) {
    try {
      localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(data))
    } catch {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEYS.session)
      sessionStorage.removeItem('polyglotta.cloudRevision')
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

  function hasStaffRole(user) {
    if (!user) return false
    const roles = Array.isArray(user.ruoli) ? user.ruoli : [user.ruolo || user.role]
    return roles.some((r) => STAFF_ROLES.has(String(r || '').toLowerCase()))
  }

  function avatarRingClass(level) {
    const rings = ['ring-slate', 'ring-copper', 'ring-bronze', 'ring-silver', 'ring-emerald', 'ring-gold', 'ring-royal']
    return rings[Math.max(0, Math.min(rings.length - 1, (Number(level) || 1) - 1))]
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

  function renderOfflineQrSvg(uri) {
    const qr = qrcode(0, 'M')
    qr.addData(uri)
    qr.make()
    const count = qr.getModuleCount()
    const margin = 3
    const size = count + margin * 2
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`)
    svg.setAttribute('width', '196')
    svg.setAttribute('height', '196')
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', t('Codice QR per app di autenticazione TOTP', 'QR code for TOTP authenticator app'))
    svg.classList.add('ac-qr-svg')
    const bg = document.createElementNS(SVG_NS, 'rect')
    bg.setAttribute('width', String(size))
    bg.setAttribute('height', String(size))
    bg.setAttribute('fill', '#ffffff')
    svg.append(bg)
    let pathData = ''
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          pathData += `M${c + margin},${r + margin}h1v1h-1z`
        }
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
    if (next === 'staff') return '../staff/index.html'
    return ''
  }

  function renderRecoveryNotice(code, onDone) {
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card ac-recovery-card')
    el(card, 'h1', t('Salva il codice di recupero', 'Save your recovery code'))
    el(
      card,
      'p',
      t(
        'Questo codice viene mostrato una sola volta. Conservalo al sicuro (es. password manager): serve a reimpostare password e 2FA senza email.',
        'This code is shown only once. Save it securely (e.g. a password manager): you need it to reset your password and 2FA without email.',
      ),
    )
    const row = el(card, 'div', '', 'ac-copy-row')
    const codeBox = el(row, 'code', code, 'ac-code-box')
    codeBox.dir = 'ltr'
    const copyBtn = el(row, 'button', t('Copia', 'Copy'), 'ac-btn')
    copyBtn.type = 'button'
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(code)
      copyBtn.textContent = t('Copiato', 'Copied')
      setTimeout(() => { copyBtn.textContent = t('Copia', 'Copy') }, 1600)
    }
    const contBtn = el(card, 'button', t('Ho salvato il codice, continua', 'I saved it, continue'), 'ac-btn is-primary')
    contBtn.type = 'button'
    contBtn.onclick = onDone
  }

  function renderDeletedNotice() {
    root.replaceChildren()
    const card = el(root, 'section', '', 'ac-card')
    el(card, 'h1', t('Account eliminato', 'Account deleted'))
    el(
      card,
      'p',
      t(
        'Il tuo account e tutte le sessioni attive sono stati rimossi. Puoi continuare a studiare liberamente come ospite.',
        'Your account and all active sessions have been removed. You can keep studying freely as a guest.',
      ),
    )
    const actions = el(card, 'div', '', 'ac-actions')
    const home = el(actions, 'a', t('Torna alla pagina iniziale', 'Back to Home'), 'ac-btn is-primary')
    home.href = '../index.html'
  }

  function renderGuestAuth(initialTab = 'login') {
    root.replaceChildren()
    const hero = el(root, 'section', '', 'ac-hero')
    el(hero, 'h1', t('Area privata', 'Private account'))
    el(
      hero,
      'p',
      t(
        'Accedi o crea un account senza email per sincronizzare i progressi, attivare la 2FA (TOTP), gestire i token LLM o eliminare il tuo account.',
        'Sign in or create an email-free account to sync progress, enable TOTP 2FA, manage LLM tokens, or delete your account.',
      ),
    )

    const card = el(root, 'section', '', 'ac-card ac-auth-card')
    const tabs = el(card, 'div', '', 'ac-tabs')
    let activeTab = initialTab
    const formHost = el(card, 'div')

    const tabDefs = [
      ['login', t('Accedi', 'Sign in')],
      ['register', t('Registrati', 'Sign up')],
      ['recover', t('Recupera', 'Recover')],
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
        uInput.type = 'text'
        uInput.required = true
        uInput.autocomplete = 'username'
        uInput.placeholder = 'giulia_en'

        const pLabel = el(form, 'label', t('Password', 'Password'))
        const pInput = el(pLabel, 'input')
        pInput.type = 'password'
        pInput.required = true
        pInput.autocomplete = 'current-password'

        const totpWrap = el(form, 'label', t('Codice 2FA (6 cifre)', '2FA code (6 digits)'))
        totpWrap.hidden = true
        const totpInput = el(totpWrap, 'input')
        totpInput.type = 'text'
        totpInput.inputMode = 'numeric'
        totpInput.pattern = '[0-9]{6}'
        totpInput.maxLength = 6
        totpInput.autocomplete = 'one-time-code'
        totpInput.placeholder = '000000'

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
              if (out.data?.totp_required) {
                totpWrap.hidden = false
                totpInput.required = true
                totpInput.focus()
              }
              setStatus(status, out.data?.error || t('Credenziali non valide.', 'Invalid credentials.'), 'error')
              return
            }
            writeSession(out.data)
            const nextUrl = nextTargetAfterAuth()
            if (nextUrl) {
              location.assign(nextUrl)
              return
            }
            await loadAccount()
          } catch {
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally {
            submit.disabled = false
          }
        }
      } else if (activeTab === 'register') {
        const uLabel = el(form, 'label', t('Username (3–30 caratteri: a-z, 0-9, _, -)', 'Username (3–30 chars: a-z, 0-9, _, -)'))
        const uInput = el(uLabel, 'input')
        uInput.type = 'text'
        uInput.required = true
        uInput.pattern = '[a-zA-Z0-9_-]{3,30}'
        uInput.autocomplete = 'username'
        uInput.placeholder = 'giulia_en'

        const pLabel = el(form, 'label', t('Password (min. 8 caratteri)', 'Password (min. 8 chars)'))
        const pInput = el(pLabel, 'input')
        pInput.type = 'password'
        pInput.required = true
        pInput.minLength = 8
        pInput.autocomplete = 'new-password'

        const p2Label = el(form, 'label', t('Conferma password', 'Confirm password'))
        const p2Input = el(p2Label, 'input')
        p2Input.type = 'password'
        p2Input.required = true
        p2Input.minLength = 8
        p2Input.autocomplete = 'new-password'

        el(form, 'small', t('Nessuna email richiesta. Riceverai un codice di recupero monouso.', 'No email required. You will receive a one-time recovery code.'), 'ac-muted')
        const submit = el(form, 'button', t('Crea account', 'Create account'), 'ac-btn is-primary')
        submit.type = 'submit'

        form.onsubmit = async (e) => {
          e.preventDefault()
          if (pInput.value !== p2Input.value) {
            setStatus(status, t('Le password non coincidono.', 'Passwords do not match.'), 'error')
            return
          }
          submit.disabled = true
          setStatus(status, t('Creazione in corso…', 'Creating account…'))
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
            } else {
              await loadAccount()
            }
          } catch {
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally {
            submit.disabled = false
          }
        }
      } else {
        const uLabel = el(form, 'label', t('Username', 'Username'))
        const uInput = el(uLabel, 'input')
        uInput.type = 'text'
        uInput.required = true
        uInput.autocomplete = 'username'

        const cLabel = el(form, 'label', t('Codice di recupero (PG-…)', 'Recovery code (PG-…)'))
        const cInput = el(cLabel, 'input')
        cInput.type = 'text'
        cInput.required = true
        cInput.placeholder = 'PG-XXXX-XXXX-XXXX-XXXX'
        cInput.dir = 'ltr'

        const pLabel = el(form, 'label', t('Nuova password (min. 8 caratteri)', 'New password (min. 8 chars)'))
        const pInput = el(pLabel, 'input')
        pInput.type = 'password'
        pInput.required = true
        pInput.minLength = 8
        pInput.autocomplete = 'new-password'

        el(form, 'small', t('Il recupero ruota il codice e disattiva l’eventuale 2FA precedente (utile se hai perso il telefono).', 'Recovery rotates the code and clears any previous 2FA (useful if you lost your phone).'), 'ac-muted')
        const submit = el(form, 'button', t('Reimposta password', 'Reset password'), 'ac-btn is-primary')
        submit.type = 'submit'

        form.onsubmit = async (e) => {
          e.preventDefault()
          submit.disabled = true
          try {
            const out = await api('/api/auth/recover', {
              method: 'POST',
              auth: false,
              body: {
                username: uInput.value.trim().replace(/^@+/, ''),
                recovery_code: cInput.value.trim(),
                new_password: pInput.value,
              },
            })
            if (!out.ok) {
              setStatus(status, out.data?.error || t('Recupero non riuscito.', 'Recovery failed.'), 'error')
              return
            }
            writeSession(out.data)
            renderRecoveryNotice(out.data.recovery_code, () => loadAccount())
          } catch {
            setStatus(status, t('API non raggiungibile.', 'API unreachable.'), 'error')
          } finally {
            submit.disabled = false
          }
        }
      }
    }

    renderForm()
  }

  function renderDashboard(user) {
    root.replaceChildren()
    const sec = user.security || {}
    const rep = user.reputation || {}
    const roles = Array.isArray(user.ruoli) ? user.ruoli : [user.ruolo || 'student']
    const displayName = user.username ? '@' + user.username : user.email
    const initial = String(user.username || user.email || '?').slice(0, 1).toUpperCase()

    const hero = el(root, 'section', '', 'ac-hero')
    el(hero, 'h1', t('Area privata', 'Private account'))
    el(hero, 'p', t('Gestisci profilo, sicurezza, 2FA (TOTP), sessioni, token LLM ed eliminazione dell’account.', 'Manage your profile, security, TOTP 2FA, sessions, LLM tokens, and account deletion.'))

    const grid = el(root, 'div', '', 'ac-grid')

    // 1. Identity & Roles Card
    const idCard = el(grid, 'section', '', 'ac-card ac-card-wide')
    const idTop = el(idCard, 'div', '', 'ac-identity-row')
    const avatar = el(idTop, 'span', initial, 'avatar-ring is-lg ' + avatarRingClass(rep.level))
    avatar.setAttribute('aria-hidden', 'true')
    const idMeta = el(idTop, 'div', '', 'ac-identity-meta')
    el(idMeta, 'h2', displayName)
    const badges = el(idMeta, 'div', '', 'ac-badges')
    for (const r of roles) el(badges, 'span', r, 'ac-pill')
    el(badges, 'span', `Lv. ${rep.level || 1} · ${rep.xp || 0} XP`, 'ac-pill')
    el(badges, 'span', sec.totp_enabled ? t('2FA attiva', '2FA active') : t('2FA non attiva', '2FA off'), 'ac-pill ' + (sec.totp_enabled ? 'is-good' : 'is-warn'))

    const idActions = el(idTop, 'div', '', 'ac-identity-actions')
    if (hasStaffRole(user)) {
      const staffLink = el(idActions, 'a', t('Apri Area Staff →', 'Open Staff Area →'), 'ac-btn is-primary')
      staffLink.href = '../staff/index.html'
    }
    const signOutBtn = el(idActions, 'button', t('Esci', 'Sign out'), 'ac-btn')
    signOutBtn.type = 'button'
    signOutBtn.onclick = async () => {
      signOutBtn.disabled = true
      try { await api('/api/auth/logout', { method: 'POST' }) } catch {}
      clearSession()
      renderGuestAuth('login')
    }

    // 2. Public Profile & Languages
    const profCard = el(grid, 'section', '', 'ac-card')
    el(profCard, 'h2', t('Profilo & lingue', 'Profile & languages'))
    const profForm = el(profCard, 'form', '', 'ac-form')
    const pubLabel = el(profForm, 'label', '', 'ac-check')
    const pubCheck = el(pubLabel, 'input')
    pubCheck.type = 'checkbox'
    pubCheck.checked = Boolean(user.public_profile)
    el(pubLabel, 'span', t('Mostra nella classifica pubblica', 'Show in public leaderboard'))

    const bioLbl = el(profForm, 'label', t('Bio (max 240 caratteri)', 'Bio (max 240 chars)'))
    const bioInp = el(bioLbl, 'textarea')
    bioInp.maxLength = 240
    bioInp.rows = 2
    bioInp.value = user.bio || ''

    const webLbl = el(profForm, 'label', t('Sito web (https://)', 'Website (https://)'))
    const webInp = el(webLbl, 'input')
    webInp.type = 'url'
    webInp.value = user.website_url || ''
    webInp.placeholder = 'https://example.org'

    const ghLbl = el(profForm, 'label', t('GitHub (https://)', 'GitHub (https://)'))
    const ghInp = el(ghLbl, 'input')
    ghInp.type = 'url'
    ghInp.value = user.github_url || ''
    ghInp.placeholder = 'https://github.com/username'

    const studLbl = el(profForm, 'label', t('Lingue che studi (codici ISO, es. en, de)', 'Studying (ISO codes, e.g. en, de)'))
    const studInp = el(studLbl, 'input')
    studInp.type = 'text'
    studInp.value = (user.languages?.studying || []).join(', ')

    const knownLbl = el(profForm, 'label', t('Lingue conosciute (codici ISO, es. it, en)', 'Known (ISO codes, e.g. it, en)'))
    const knownInp = el(knownLbl, 'input')
    knownInp.type = 'text'
    knownInp.value = (user.languages?.known || []).join(', ')

    const profSave = el(profForm, 'button', t('Salva profilo', 'Save profile'), 'ac-btn is-primary')
    profSave.type = 'submit'
    const profStatus = el(profCard, 'p', '', 'ac-status')
    profStatus.setAttribute('role', 'status')

    const parseIsoList = (raw) =>
      raw
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => /^[a-z]{2,3}$/.test(s))

    profForm.onsubmit = async (e) => {
      e.preventDefault()
      profSave.disabled = true
      try {
        const out = await api('/api/me/profile', {
          method: 'PUT',
          body: {
            public_profile: pubCheck.checked,
            bio: bioInp.value.trim() || null,
            website_url: webInp.value.trim() || null,
            github_url: ghInp.value.trim() || null,
            languages: {
              studying: parseIsoList(studInp.value),
              known: parseIsoList(knownInp.value),
            },
          },
        })
        setStatus(profStatus, out.ok ? t('Profilo salvato.', 'Profile saved.') : (out.data?.error || t('Errore salvataggio.', 'Save failed.')), out.ok ? 'ok' : 'error')
      } catch {
        setStatus(profStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
      } finally {
        profSave.disabled = false
      }
    }

    // 3. Security & TOTP 2FA
    const secCard = el(grid, 'section', '', 'ac-card')
    el(secCard, 'h2', t('Sicurezza & 2FA (TOTP)', 'Security & 2FA (TOTP)'))
    if (hasStaffRole(user) && !sec.totp_enabled) {
      el(
        secCard,
        'p',
        t(
          'Consigliato per account staff/admin: attiva un’app di autenticazione (Aegis, FreeOTP, Bitwarden, Google Authenticator).',
          'Recommended for staff/admin accounts: enable an authenticator app (Aegis, FreeOTP, Bitwarden, Google Authenticator).',
        ),
        'ac-callout',
      )
    }

    const totpStatus = el(secCard, 'p', '', 'ac-status')
    totpStatus.setAttribute('role', 'status')
    const totpBox = el(secCard, 'div', '', 'ac-form')

    if (!sec.totp_enabled) {
      const setupForm = el(totpBox, 'form', '', 'ac-form')
      const pwLbl = el(setupForm, 'label', t('Password attuale per attivare la 2FA', 'Current password to enable 2FA'))
      const pwInp = el(pwLbl, 'input')
      pwInp.type = 'password'
      pwInp.required = true
      pwInp.autocomplete = 'current-password'
      const startBtn = el(setupForm, 'button', t('Attiva 2FA (TOTP)', 'Enable 2FA (TOTP)'), 'ac-btn is-primary')
      startBtn.type = 'submit'
      const qrHost = el(totpBox, 'div', '', 'ac-qr-host')
      qrHost.hidden = true

      setupForm.onsubmit = async (e) => {
        e.preventDefault()
        startBtn.disabled = true
        setStatus(totpStatus, '')
        try {
          const out = await api('/api/me/totp/setup', { method: 'POST', body: { password: pwInp.value } })
          if (!out.ok) {
            setStatus(totpStatus, out.data?.error || t('Impossibile avviare 2FA.', 'Unable to start 2FA.'), 'error')
            return
          }
          pwInp.value = ''
          setupForm.hidden = true
          qrHost.hidden = false
          qrHost.replaceChildren()
          el(qrHost, 'p', t('1. Scansiona il codice QR con la tua app (generato 100% in locale nel browser):', '1. Scan the QR code with your app (generated 100% locally in your browser):'))
          const qrWrap = el(qrHost, 'div', '', 'ac-qr-wrap')
          qrWrap.append(renderOfflineQrSvg(out.data.otpauth_uri))
          el(qrHost, 'small', t('Oppure inserisci manualmente il segreto Base32:', 'Or enter the Base32 secret manually:'), 'ac-muted')
          const secretRow = el(qrHost, 'div', '', 'ac-copy-row')
          const secretEl = el(secretRow, 'code', out.data.secret, 'ac-code-box')
          secretEl.dir = 'ltr'
          const copySecret = el(secretRow, 'button', t('Copia', 'Copy'), 'ac-btn')
          copySecret.type = 'button'
          copySecret.onclick = () => {
            navigator.clipboard?.writeText(out.data.secret)
            copySecret.textContent = t('Copiato', 'Copied')
          }

          const verifyForm = el(qrHost, 'form', '', 'ac-form')
          const codeLbl = el(verifyForm, 'label', t('2. Inserisci il codice a 6 cifre generato dall’app:', '2. Enter the 6-digit code shown in your app:'))
          const codeInp = el(codeLbl, 'input')
          codeInp.type = 'text'
          codeInp.inputMode = 'numeric'
          codeInp.pattern = '[0-9]{6}'
          codeInp.maxLength = 6
          codeInp.required = true
          codeInp.autocomplete = 'one-time-code'
          codeInp.placeholder = '000000'
          const verifyBtn = el(verifyForm, 'button', t('Verifica e attiva 2FA', 'Verify & enable 2FA'), 'ac-btn is-primary')
          verifyBtn.type = 'submit'

          verifyForm.onsubmit = async (ev) => {
            ev.preventDefault()
            verifyBtn.disabled = true
            try {
              const vr = await api('/api/me/totp/verify', { method: 'POST', body: { code: codeInp.value.trim() } })
              if (!vr.ok) {
                setStatus(totpStatus, vr.data?.error || t('Codice non valido.', 'Invalid code.'), 'error')
                return
              }
              await loadAccount()
            } finally {
              verifyBtn.disabled = false
            }
          }
        } catch {
          setStatus(totpStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
        } finally {
          startBtn.disabled = false
        }
      }
    } else {
      const disForm = el(totpBox, 'form', '', 'ac-form')
      el(disForm, 'p', t('La tua app di autenticazione TOTP è attiva ad ogni accesso.', 'Your TOTP authenticator app is required on every login.'), 'ac-muted')
      const pwLbl = el(disForm, 'label', t('Password attuale', 'Current password'))
      const pwInp = el(pwLbl, 'input')
      pwInp.type = 'password'
      pwInp.required = true
      pwInp.autocomplete = 'current-password'
      const codeLbl = el(disForm, 'label', t('Codice TOTP a 6 cifre', '6-digit TOTP code'))
      const codeInp = el(codeLbl, 'input')
      codeInp.type = 'text'
      codeInp.inputMode = 'numeric'
      codeInp.pattern = '[0-9]{6}'
      codeInp.maxLength = 6
      codeInp.required = true
      codeInp.autocomplete = 'one-time-code'
      const disBtn = el(disForm, 'button', t('Disattiva 2FA', 'Disable 2FA'), 'ac-btn')
      disBtn.type = 'submit'
      disForm.onsubmit = async (e) => {
        e.preventDefault()
        disBtn.disabled = true
        try {
          const out = await api('/api/me/totp/disable', {
            method: 'POST',
            body: { password: pwInp.value, totp_code: codeInp.value.trim() },
          })
          if (!out.ok) {
            setStatus(totpStatus, out.data?.error || t('Impossibile disattivare 2FA.', 'Unable to disable 2FA.'), 'error')
            return
          }
          await loadAccount()
        } finally {
          disBtn.disabled = false
        }
      }
    }

    // Password change
    const pwSec = el(secCard, 'details', '', 'ac-details')
    el(pwSec, 'summary', t('Cambia password', 'Change password'))
    const pwForm = el(pwSec, 'form', '', 'ac-form')
    const curPw = el(el(pwForm, 'label', t('Password attuale', 'Current password')), 'input')
    curPw.type = 'password'; curPw.required = true; curPw.autocomplete = 'current-password'
    const newPw = el(el(pwForm, 'label', t('Nuova password (min. 8 caratteri)', 'New password (min. 8 chars)')), 'input')
    newPw.type = 'password'; newPw.required = true; newPw.minLength = 8; newPw.autocomplete = 'new-password'
    let pwTotp = null
    if (sec.totp_enabled) {
      pwTotp = el(el(pwForm, 'label', t('Codice TOTP (6 cifre)', 'TOTP code (6 digits)')), 'input')
      pwTotp.type = 'text'; pwTotp.inputMode = 'numeric'; pwTotp.pattern = '[0-9]{6}'; pwTotp.maxLength = 6; pwTotp.required = true
    }
    const pwBtn = el(pwForm, 'button', t('Aggiorna password', 'Update password'), 'ac-btn')
    pwBtn.type = 'submit'
    const pwStatus = el(pwSec, 'p', '', 'ac-status')
    pwForm.onsubmit = async (e) => {
      e.preventDefault()
      pwBtn.disabled = true
      try {
        const out = await api('/api/me/password', {
          method: 'POST',
          body: {
            current_password: curPw.value,
            new_password: newPw.value,
            ...(pwTotp ? { totp_code: pwTotp.value.trim() } : {}),
          },
        })
        if (out.ok) {
          curPw.value = ''; newPw.value = ''; if (pwTotp) pwTotp.value = ''
          setStatus(pwStatus, t('Password aggiornata. Le altre sessioni sono state chiuse.', 'Password updated. All other sessions were closed.'), 'ok')
        } else {
          setStatus(pwStatus, out.data?.error || t('Errore.', 'Error.'), 'error')
        }
      } finally { pwBtn.disabled = false }
    }

    // Rotate recovery code
    const recSec = el(secCard, 'details', '', 'ac-details')
    el(recSec, 'summary', t('Rigenera codice di recupero', 'Regenerate recovery code'))
    const recForm = el(recSec, 'form', '', 'ac-form')
    const recPw = el(el(recForm, 'label', t('Password attuale', 'Current password')), 'input')
    recPw.type = 'password'; recPw.required = true
    let recTotp = null
    if (sec.totp_enabled) {
      recTotp = el(el(recForm, 'label', t('Codice TOTP (6 cifre)', 'TOTP code (6 digits)')), 'input')
      recTotp.type = 'text'; recTotp.inputMode = 'numeric'; recTotp.pattern = '[0-9]{6}'; recTotp.maxLength = 6; recTotp.required = true
    }
    const recBtn = el(recForm, 'button', t('Genera nuovo codice PG-…', 'Generate new PG-… code'), 'ac-btn')
    recBtn.type = 'submit'
    const recOut = el(recSec, 'div', '', 'ac-status')
    recForm.onsubmit = async (e) => {
      e.preventDefault()
      recBtn.disabled = true
      try {
        const out = await api('/api/me/recovery-code', {
          method: 'POST',
          body: { password: recPw.value, ...(recTotp ? { totp_code: recTotp.value.trim() } : {}) },
        })
        if (!out.ok) {
          setStatus(recOut, out.data?.error || t('Errore.', 'Error.'), 'error')
          return
        }
        recPw.value = ''; if (recTotp) recTotp.value = ''
        recOut.replaceChildren()
        const row = el(recOut, 'div', '', 'ac-copy-row')
        el(row, 'code', out.data.recovery_code, 'ac-code-box').dir = 'ltr'
        const cp = el(row, 'button', t('Copia', 'Copy'), 'ac-btn')
        cp.type = 'button'
        cp.onclick = () => {
          navigator.clipboard?.writeText(out.data.recovery_code)
          cp.textContent = t('Copiato', 'Copied')
        }
        el(recOut, 'small', t('Mostrato una sola volta: sostituisce il codice precedente.', 'Shown once: replaces the previous code.'), 'ac-muted')
      } finally { recBtn.disabled = false }
    }

    // Sessions logout-all
    const sessRow = el(secCard, 'div', '', 'ac-actions')
    const logoutAllBtn = el(sessRow, 'button', t('Disconnetti tutti i dispositivi', 'Sign out all devices'), 'ac-btn')
    logoutAllBtn.type = 'button'
    logoutAllBtn.onclick = async () => {
      logoutAllBtn.disabled = true
      try { await api('/api/auth/logout-all', { method: 'POST' }) } catch {}
      clearSession()
      renderGuestAuth('login')
    }

    // 4. Personal LLM Tokens (pg_pat_*)
    const tokCard = el(grid, 'section', '', 'ac-card ac-card-wide')
    el(tokCard, 'h2', t('Token personali LLM (Codex / AI)', 'Personal LLM tokens (Codex / AI)'))
    el(tokCard, 'p', t('Crea token revocabili pg_pat_… da usare come variabile POLIGLOTTA_TOKEN per inviare traduzioni o contributi CC BY 4.0.', 'Create revocable pg_pat_… tokens to use as POLIGLOTTA_TOKEN for CC BY 4.0 translations and contributions.'), 'ac-muted')
    const tokForm = el(tokCard, 'form', '', 'ac-inline-form')
    const tokName = el(tokForm, 'input')
    tokName.type = 'text'
    tokName.maxLength = 60
    tokName.placeholder = t('Nome dispositivo (es. codex-laptop)', 'Device name (e.g. codex-laptop)')
    const tokCreate = el(tokForm, 'button', t('Genera token', 'Create token'), 'ac-btn is-primary')
    tokCreate.type = 'submit'
    const tokOut = el(tokCard, 'div', '', 'ac-status')
    const tokList = el(tokCard, 'div', '', 'ac-token-list')

    async function refreshTokens() {
      tokList.replaceChildren()
      try {
        const out = await api('/api/me/contrib-tokens')
        if (!out.ok || !Array.isArray(out.data?.tokens)) return
        const active = out.data.tokens.filter((tk) => !tk.revoked_at)
        if (!active.length) {
          el(tokList, 'small', t('Nessun token attivo.', 'No active tokens.'), 'ac-muted')
          return
        }
        for (const tk of active) {
          const row = el(tokList, 'div', '', 'ac-token-row')
          el(row, 'strong', tk.name)
          el(row, 'small', tk.last_used_at ? new Date(tk.last_used_at).toLocaleString() : t('Mai usato', 'Never used'), 'ac-muted')
          const rev = el(row, 'button', t('Revoca', 'Revoke'), 'ac-btn')
          rev.type = 'button'
          rev.onclick = async () => {
            rev.disabled = true
            await api('/api/me/contrib-tokens/' + encodeURIComponent(tk.id) + '/revoke', { method: 'POST' })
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
        const out = await api('/api/me/contrib-token', {
          method: 'POST',
          body: { name: tokName.value.trim() || undefined },
        })
        if (!out.ok || !out.data?.token) {
          setStatus(tokOut, out.data?.error || t('Errore generazione token.', 'Token creation failed.'), 'error')
          return
        }
        tokName.value = ''
        tokOut.replaceChildren()
        const row = el(tokOut, 'div', '', 'ac-copy-row')
        el(row, 'code', out.data.token, 'ac-code-box').dir = 'ltr'
        const cp = el(row, 'button', t('Copia', 'Copy'), 'ac-btn')
        cp.type = 'button'
        cp.onclick = () => {
          navigator.clipboard?.writeText(out.data.token)
          cp.textContent = t('Copiato', 'Copied')
        }
        el(tokOut, 'small', t('Mostrato una sola volta. Usalo come POLIGLOTTA_TOKEN.', 'Shown once. Use as POLIGLOTTA_TOKEN.'), 'ac-muted')
        await refreshTokens()
      } finally { tokCreate.disabled = false }
    }

    // 5. Danger Zone — Account Deletion
    const dangerCard = el(grid, 'section', '', 'ac-card ac-card-wide ac-danger-card')
    el(dangerCard, 'h2', t('Zona pericolosa — Elimina account', 'Danger zone — Delete account'))
    el(
      dangerCard,
      'p',
      t(
        'Elimina definitivamente il tuo profilo, i progressi cloud, i segreti 2FA, i token e tutte le sessioni attive. Se hai già contributi CC BY 4.0 approvati o storico editoriale, l’account viene anonimizzato e bloccato in modo irreversibile per preservare l’attribuzione.',
        'Permanently removes your profile, cloud progress, 2FA secrets, tokens, and active sessions. If you have approved CC BY 4.0 contributions or editorial history, the account is irreversibly anonymized and locked to preserve attribution.',
      ),
    )
    const delForm = el(dangerCard, 'form', '', 'ac-form')
    const delPw = el(el(delForm, 'label', t('Password attuale', 'Current password')), 'input')
    delPw.type = 'password'; delPw.required = true; delPw.autocomplete = 'current-password'
    let delTotp = null
    if (sec.totp_enabled) {
      delTotp = el(el(delForm, 'label', t('Codice TOTP (6 cifre)', 'TOTP code (6 digits)')), 'input')
      delTotp.type = 'text'; delTotp.inputMode = 'numeric'; delTotp.pattern = '[0-9]{6}'; delTotp.maxLength = 6; delTotp.required = true
    }
    const expectedConfirm = user.username || 'DELETE'
    const delConfirm = el(
      el(delForm, 'label', t(`Digita "${expectedConfirm}" (o DELETE) per confermare`, `Type "${expectedConfirm}" (or DELETE) to confirm`)),
      'input',
    )
    delConfirm.type = 'text'; delConfirm.required = true; delConfirm.autocomplete = 'off'
    const delLocalLbl = el(delForm, 'label', '', 'ac-check')
    const delLocal = el(delLocalLbl, 'input')
    delLocal.type = 'checkbox'
    el(delLocalLbl, 'span', t('Elimina anche i progressi locali in questo browser', 'Also delete local progress in this browser'))

    const delBtn = el(delForm, 'button', t('Elimina definitivamente il mio account', 'Permanently delete my account'), 'ac-btn is-danger')
    delBtn.type = 'submit'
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
        if (!out.ok) {
          setStatus(delStatus, out.data?.error || t('Impossibile eliminare l’account.', 'Unable to delete account.'), 'error')
          return
        }
        clearSession()
        if (delLocal.checked) clearLocalStudyProgress()
        renderDeletedNotice()
      } catch {
        setStatus(delStatus, t('API non raggiungibile.', 'API unreachable.'), 'error')
      } finally {
        delBtn.disabled = false
      }
    }
  }

  async function loadAccount() {
    const session = readSession()
    if (!session) {
      renderGuestAuth(new URLSearchParams(location.search).get('tab') || 'login')
      return
    }
    root.replaceChildren()
    el(root, 'p', t('Caricamento area privata…', 'Loading private account…'), 'ac-muted')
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
      // Keep local session metadata synced (roles, username)
      writeSession({ ...session, user: { ...session.user, ...out.data.user } })
      renderDashboard(out.data.user)
    } catch {
      renderDashboard(session.user || { username: 'offline', ruolo: 'student' })
    }
  }

  window.addEventListener('poliglotta:language', (e) => {
    lang = String(e.detail || 'it').toLowerCase().startsWith('it') ? 'it' : 'en'
    loadAccount()
  })

  loadAccount()
}
