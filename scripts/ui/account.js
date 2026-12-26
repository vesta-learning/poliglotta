(function () {
  if (window.__poliglottaAccountInit) return
  window.__poliglottaAccountInit = true

  var SESSION_KEY = 'polyglotta.session.v1'
  var API_ORIGIN_KEY = 'polyglotta.apiOrigin'
  var DEFAULT_API_ORIGIN = 'https://staff.poliglotta.org'
  var EXCLUDED_SYNC_KEYS = {
    'polyglotta.session.v1': true,
    'polyglotta.apiOrigin': true,
    'polyglotta.lastSyncAt': true,
  }
  var LAST_SYNC_KEY = 'polyglotta.lastSyncAt'
  var autoSyncTimer = null

  function recordLastSync() {
    try { localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString()) } catch (e) {}
  }

  function readLastSync() {
    try {
      var raw = localStorage.getItem(LAST_SYNC_KEY)
      if (!raw) return ''
      var d = new Date(raw)
      if (!Number.isFinite(d.getTime())) return ''
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch (e) {
      return ''
    }
  }

  function cloudProgressMap(payload) {
    function object(value) {
      if (typeof value === 'string') {
        try { value = JSON.parse(value) } catch (e) { return null }
      }
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null
    }
    var map = object(payload)
    if (!map) return null
    if (Object.prototype.hasOwnProperty.call(map, 'payload')) map = object(map.payload)
    if (!map) return null
    if (Object.prototype.hasOwnProperty.call(map, 'progress')) map = object(map.progress)
    return map
  }

  function mergeMissingCloudKeys(payload) {
    var map = cloudProgressMap(payload)
    if (!map) return 0
    var count = 0
    for (var k of Object.keys(map)) {
      if (!k.startsWith('polyglotta.') || EXCLUDED_SYNC_KEYS[k]) continue
      try {
        if (localStorage.getItem(k) !== null) continue
        var v = map[k]
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
        count++
      } catch (e) {}
    }
    return count
  }

  var revisionKey = 'polyglotta.cloudRevision'
  var syncFailure = ''
  var syncInFlight = false

  function setSyncFailure(message) {
    syncFailure = message
    updateTrigger()
    var status = dialog.querySelector('[data-cloud-sync-status]')
    if (status) setStatus(status, message, message ? 'error' : '')
  }

  function conflictMessage() {
    return t(
      'I progressi cloud sono cambiati. Sincronizzazione sospesa. I progressi locali sono conservati.',
      'Cloud progress changed. Sync paused. Local progress is preserved.'
    )
  }

  function rememberRevision(token, data) {
    if (!data || !Object.prototype.hasOwnProperty.call(data, 'updated_at')) return
    try {
      sessionStorage.setItem(revisionKey, JSON.stringify({ token: token, updated_at: data.updated_at }))
    } catch (e) {}
  }

  function readRevision(token) {
    try {
      var revision = JSON.parse(sessionStorage.getItem(revisionKey))
      if (revision && revision.token === token) return revision
    } catch (e) {}
    return null
  }

  function cloudMatchesLocal(payload) {
    var remote = cloudProgressMap(payload)
    if (!remote) return payload && payload.payload === null
    var local = collectProgressKeys()
    return Object.keys(remote).every(function (key) {
      return !key.startsWith('polyglotta.') || EXCLUDED_SYNC_KEYS[key] ||
        JSON.stringify(remote[key]) === JSON.stringify(local[key])
    })
  }

  async function sendProgress() {
    if (syncInFlight) return null
    var token = (readSession() || {}).token
    if (!token) return null
    syncInFlight = true
    try {
      var revision = readRevision(token)
      if (!revision) {
        var current = await apiFetch('/api/me/progress', { method: 'GET' })
        if ((readSession() || {}).token !== token) return null
        if (!current.res.ok) return current
        mergeMissingCloudKeys(current.data)
        if (!cloudMatchesLocal(current.data)) {
          return { res: { ok: false, status: 409 }, data: { error: conflictMessage() } }
        }
        rememberRevision(token, current.data)
        revision = readRevision(token)
      }
      var progress = collectProgressKeys()
      var out = await apiFetch('/api/me/progress', {
        method: 'PUT',
        body: { payload: { progress: progress }, updated_at: revision ? revision.updated_at : null },
      })
      if ((readSession() || {}).token !== token) return null
      if (out.res.ok) {
        rememberRevision(token, out.data)
        recordLastSync()
        setSyncFailure('')
      } else if (out.res.status === 409) {
        try { sessionStorage.removeItem(revisionKey) } catch (e) {}
      }
      return out
    } finally {
      syncInFlight = false
    }
  }

  function scheduleAutoSync() {
    if (!readSession()) return
    if (autoSyncTimer) clearTimeout(autoSyncTimer)
    autoSyncTimer = setTimeout(async function () {
      autoSyncTimer = null
      if (!readSession()) return
      if (syncInFlight) {
        scheduleAutoSync()
        return
      }
      var token = (readSession() || {}).token
      try {
        var out = await sendProgress()
        if (!out || (readSession() || {}).token !== token) return
        if (out.res.status === 401) {
          clearSession()
          return
        }
        if (!out.res.ok) setSyncFailure(out.res.status === 409 ? conflictMessage() : unreachableMessage())
      } catch (e) {
        if ((readSession() || {}).token === token) setSyncFailure(unreachableMessage())
      }
    }, 2500)
  }

  function isIt() {
    return uiLangCode() === 'it'
  }

  function t(itText, enText) {
    return isIt() ? itText : enText
  }

  function getApiBase() {
    try {
      var custom = (localStorage.getItem(API_ORIGIN_KEY) || '').trim()
      if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, '')
    } catch (e) {}
    if (typeof location !== 'undefined' && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      return 'http://127.0.0.1:8791'
    }
    return DEFAULT_API_ORIGIN
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY)
      if (!raw) return null
      var parsed = JSON.parse(raw)
      if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null
      var exp = parsed.expiresAt || parsed.expires_at
      if (exp && Number.isFinite(Date.parse(exp)) && Date.parse(exp) <= Date.now()) {
        localStorage.removeItem(SESSION_KEY)
        return null
      }
      return parsed
    } catch (e) {
      return null
    }
  }

  function writeSession(data) {
    if (!data || typeof data.token !== 'string' || !data.token) return null
    var exp = data.expiresAt || data.expires_at || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString()
    var session = {
      token: data.token,
      expiresAt: exp,
      user: data.user || {},
    }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    } catch (e) {}
    updateTrigger()
    window.dispatchEvent(new Event('poliglotta:session'))
    return session
  }

  var LEVEL_TIERS = [
    { level: 1, ring: 'ring-slate', it: 'Apprendista', en: 'Apprentice' },
    { level: 2, ring: 'ring-copper', it: 'Esploratore', en: 'Explorer' },
    { level: 3, ring: 'ring-emerald', it: 'Revisore', en: 'Reviewer' },
    { level: 4, ring: 'ring-gold', it: 'Mentore', en: 'Mentor' },
    { level: 5, ring: 'ring-royal', it: 'Maestro', en: 'Master' },
  ]
  var cachedRep = null
  var cachedRepKey = ''

  function getTier(lvl) {
    var n = Math.max(1, Math.min(5, Math.floor(Number(lvl) || 1)))
    return LEVEL_TIERS[n - 1]
  }

  function defaultReputation() {
    var tier = getTier(1)
    return {
      level: 1,
      ring: tier.ring,
      badge: t(tier.it, tier.en),
      xp: 0,
      levelStartXp: 0,
      nextLevelXp: 100,
      multiplier: 1,
      votesAligned: 0,
    }
  }

  function normalizeReputation(raw) {
    if (!raw || typeof raw !== 'object') return defaultReputation()
    var lvl = Math.max(1, Math.min(5, Math.floor(Number(raw.level) || 1)))
    var tier = getTier(lvl)
    var badge = (typeof raw.badge === 'string' && raw.badge.trim())
      || (typeof raw.badge_name === 'string' && raw.badge_name.trim())
      || t(tier.it, tier.en)
    var xpRaw = raw.xp !== undefined ? raw.xp : raw.total_xp
    var xp = Math.max(0, Number(xpRaw) || 0)
    var startRaw = raw.level_start_xp !== undefined ? raw.level_start_xp : raw.current_level_xp
    var levelStartXp = Math.max(0, Number(startRaw) || 0)
    var nextRaw = raw.next_level_xp !== undefined ? raw.next_level_xp : raw.nextLevelXp
    var nextLevelXp = Math.max(levelStartXp + 1, Number(nextRaw !== undefined ? nextRaw : 100) || 100)
    var multSource = raw.credibility_multiplier !== undefined
      ? raw.credibility_multiplier
      : (raw.multiplier !== undefined ? raw.multiplier : raw.weight)
    var multRaw = Number(multSource !== undefined ? multSource : 1)
    var multiplier = Number.isFinite(multRaw) && multRaw > 0 ? multRaw : 1
    var votesRaw = raw.votes_aligned !== undefined ? raw.votes_aligned : raw.aligned_votes
    var votesAligned = Math.max(0, Math.floor(Number(votesRaw) || 0))
    return {
      level: lvl,
      ring: tier.ring,
      badge: badge,
      xp: xp,
      levelStartXp: levelStartXp,
      nextLevelXp: nextLevelXp,
      multiplier: multiplier,
      votesAligned: votesAligned,
    }
  }

  function userInitial(session) {
    var handle = userHandle(session).replace(/^@+/, '')
    var match = handle.match(/[A-Za-z0-9À-ÖØ-öø-ÿ]/)
    return match ? match[0].toUpperCase() : 'P'
  }

  function hasStaffRole(user) {
    return (user?.ruoli || [user?.ruolo || user?.role]).some(isStaffRole)
  }

  function isStaffRole(role) {
    var r = String(role || '').toLowerCase()
    return r === 'editor' || r === 'teacher' || r === 'moderator' || r === 'admin'
  }

  function clearSession() {
    cachedRep = null
    cachedRepKey = ''
    syncFailure = ''
    try { sessionStorage.removeItem(revisionKey) } catch (e) {}
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch (e) {}
    updateTrigger()
    window.dispatchEvent(new Event('poliglotta:session'))
  }

  function clearLocalStudyProgress() {
    var remove = []
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!k) continue
        if (
          /^polyglotta\.(studio|vocab|listening|placement|last)\./.test(k) ||
          k === 'polyglotta.placement' ||
          k === 'polyglotta.de.done.v1' ||
          k === 'polyglotta.votes.v1' ||
          k === 'polyglotta.lastSyncAt' ||
          k === 'polyglotta.cloudRevision'
        ) {
          remove.push(k)
        }
      }
      for (var j = 0; j < remove.length; j++) {
        localStorage.removeItem(remove[j])
      }
    } catch (e) {}
    window.dispatchEvent(new Event('poliglotta:progress'))
  }

  function el(parent, tag, text, cls) {
    var node = document.createElement(tag)
    if (text) node.textContent = text
    if (cls) node.className = cls
    if (parent) parent.append(node)
    return node
  }

  function collectProgressKeys() {
    var out = {}
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!k || !k.startsWith('polyglotta.') || EXCLUDED_SYNC_KEYS[k]) continue
        var raw = localStorage.getItem(k)
        if (raw === null) continue
        try {
          out[k] = JSON.parse(raw)
        } catch (e) {
          out[k] = raw
        }
      }
    } catch (e) {}
    return out
  }

  function restoreProgressKeys(payload) {
    var map = cloudProgressMap(payload)
    if (!map) return 0
    var count = 0
    for (var k of Object.keys(map)) {
      if (!k.startsWith('polyglotta.') || EXCLUDED_SYNC_KEYS[k]) continue
      var v = map[k]
      try {
        // Keep existing study snapshots until a validated per-entry merge is available.
        if (/^polyglotta\.(studio|vocab|listening)\./.test(k) && localStorage.getItem(k) !== null) continue
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
        count++
      } catch (e) {}
    }
    return count
  }

  function userHandle(session) {
    var u = session && session.user ? session.user : {}
    var raw = u.username || (typeof u.email === 'string' ? u.email.split('@')[0] : '') || 'account'
    return '@' + String(raw).replace(/^@+/, '')
  }

  function userRole(session) {
    var u = session && session.user ? session.user : {}
    return String(u.role || u.ruolo || 'learner')
  }

  function isValidHttpsOrEmpty(value) {
    if (!value) return true
    try {
      var u = new URL(value)
      return u.protocol === 'https:'
    } catch (e) {
      return false
    }
  }

  function setStatus(node, msg, kind) {
    if (!node) return
    node.textContent = msg || ''
    node.className = 'account-status' + (kind ? ' is-' + kind : '')
    if (node.closest('.account-auth')) {
      clearTimeout(node.dismissTimer)
      node.hidden = !msg
      if (!msg) return
      el(node, 'span', '', 'account-countdown')
      node.dismissTimer = setTimeout(function () {
        node.hidden = true
        node.replaceChildren()
      }, 6000)
    }
  }

  function unreachableMessage() {
    return t(
      'Server di sincronizzazione non raggiungibile. La modalità ospite locale e il backup JSON restano pienamente disponibili.',
      'Sync server is currently unreachable. Guest local mode and JSON backup remain fully available.'
    )
  }

  async function apiFetch(path, options) {
    var opts = options || {}
    var headers = Object.assign({ Accept: 'application/json' }, opts.headers || {})
    if (opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
    var session = readSession()
    if (opts.auth !== false && session && session.token) {
      headers.Authorization = 'Bearer ' + session.token
    }
    var res = await fetch(getApiBase() + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
    var data = null
    try {
      data = await res.json()
    } catch (e) {}
    return { res: res, data: data }
  }

  var controls = document.querySelector('.header-controls') || document.querySelector('header')
  var trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'account-btn'
  trigger.dataset.accountTrigger = 'true'
  if (controls) {
    controls.append(trigger)
  }

  function siteRootPrefix() {
    var icon = document.querySelector('link[rel="icon"]')
    var href = icon ? icon.getAttribute('href') || '' : ''
    if (href.endsWith('favicon.svg')) return href.slice(0, href.length - 'favicon.svg'.length)
    return '/'
  }

  var dashboard = document.createElement('button')
  dashboard.type = 'button'
  dashboard.className = 'account-btn account-console-link'
  dashboard.hidden = true
  if (controls) controls.insertBefore(dashboard, trigger)
  dashboard.onclick = function () {
    var session = readSession()
    var apiBase = getApiBase()
    var local = /^http:\/\/(127\.0\.0\.1|localhost)(:[0-9]+)?$/i.test(apiBase)
    if (local && session && hasStaffRole(session.user)) {
      window.open(new URL('/#hub', apiBase).href, '_blank')
      return
    }
    location.assign(siteRootPrefix() + 'staff/index.html')
  }

  function createDashboardIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;[
      ['3', '3', '7', '7', '1.2'],
      ['14', '3', '7', '7', '1.2'],
      ['14', '14', '7', '7', '1.2'],
      ['3', '14', '7', '7', '1.2'],
    ].forEach(function (d) {
      var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      rect.setAttribute('x', d[0])
      rect.setAttribute('y', d[1])
      rect.setAttribute('width', d[2])
      rect.setAttribute('height', d[3])
      rect.setAttribute('rx', d[4])
      svg.append(rect)
    })
    return svg
  }

  function createShieldUserIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z')
    svg.append(p)
    var p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p2.setAttribute('d', 'm9 12 2 2 4-4')
    svg.append(p2)
    return svg
  }

  var dialog = document.createElement('dialog')
  dialog.className = 'account-dialog'
  dialog.setAttribute('aria-labelledby', 'account-dialog-title')
  document.body.append(dialog)

  var lastOpener = null
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', function () {
    var opener = lastOpener
    lastOpener = null
    if (opener && opener.isConnected && typeof opener.focus === 'function') {
      opener.focus()
    }
  })

  var activeTab = 'login'
  var pendingRecovery = null

  function createUserIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    c.setAttribute('cx', '12')
    c.setAttribute('cy', '8')
    c.setAttribute('r', '4')
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', 'M4 20c0-4 3.6-7 8-7s8 3 8 7')
    svg.append(c, p)
    return svg
  }

  var SIGNIN_I18N = {
    ar: 'تسجيل الدخول',
    de: 'Anmelden',
    en: 'Sign in',
    es: 'Iniciar sesión',
    fr: 'Connexion',
    hi: 'साइन इन',
    it: 'Accedi',
    ja: 'ログイン',
    ko: '로그인',
    nl: 'Inloggen',
    pl: 'Zaloguj się',
    pt: 'Entrar',
    ru: 'Войти',
    tr: 'Giriş yap',
    zh: '登录',
  }

  var ACCOUNT_I18N = {
    en: {
      suggest: "Suggest password",
      show: "Show",
      hide: "Hide",
      chars: "characters",
      upper: "Uppercase",
      lower: "Lowercase",
      digit: "Number",
      special: "Special",
      mismatch: "Passwords do not match.",
      taken: "Username taken.",
      capacity: "Registration temporarily closed.",
      retry: "Try again later.",
      invalid: "Invalid username.",
      lastUsed: "Last used",
      never: "Never",
      titleGuest: 'Poliglotta Account',
      titleProfile: 'Account profile',
      close: 'Close',
      tabLogin: 'Login',
      tabRegister: 'Register',
      username: 'Username',
      password: 'Password',
      confirmPassword: 'Confirm password',
      newPassword: 'New password',
      forgotPassword: 'Forgot your password?',
      submitLogin: 'Sign in',
      submitRegister: 'Create account',
      submitRecover: 'Recover account',
      recoveryHeading: 'Save your recovery code',
      recoveryCode: 'Recovery code',
      copy: 'Copy',
      copied: 'Copied!',
      recoveryDone: 'I saved it, continue',
      syncHeading: 'Cloud sync',
      syncNow: 'Cloud Sync',
      syncRestore: 'Restore from cloud',
      crowdHeading: 'Community votes',
      crowdRefresh: 'Refresh',
      crowdApprove: '+1 Approve',
      crowdReject: '-1 Reject',
      crowdEmpty: 'No pending contributions.',
      signOut: 'Sign out',
      clearLocalOnSignOut: 'Clear local progress on this browser',
    },
    it: {
      suggest: "Suggerisci password",
      show: "Mostra",
      hide: "Nascondi",
      chars: "caratteri",
      upper: "Maiuscola",
      lower: "Minuscola",
      digit: "Numero",
      special: "Speciale",
      mismatch: "Le password non coincidono.",
      taken: "Nome utente già in uso.",
      capacity: "Registrazioni temporaneamente chiuse.",
      retry: "Riprova tra poco.",
      invalid: "Nome utente non valido.",
      lastUsed: "Ultimo utilizzo",
      never: "Mai",
      titleGuest: 'Account Poliglotta',
      titleProfile: 'Profilo account',
      close: 'Chiudi',
      tabLogin: 'Accedi',
      tabRegister: 'Registrati',
      username: 'Nome utente',
      password: 'Password',
      confirmPassword: 'Conferma password',
      newPassword: 'Nuova password',
      forgotPassword: 'Password dimenticata?',
      submitLogin: 'Accedi',
      submitRegister: 'Crea account',
      submitRecover: 'Ripristina accesso',
      recoveryHeading: 'Salva il tuo codice di recupero',
      recoveryCode: 'Codice di recupero',
      copy: 'Copia',
      copied: 'Copiato!',
      recoveryDone: 'L’ho salvato, continua',
      syncHeading: 'Sincronizzazione cloud',
      syncNow: 'Sincronizza ora',
      syncRestore: 'Ripristina dal cloud',
      crowdHeading: 'Voti comunità',
      crowdRefresh: 'Aggiorna',
      crowdApprove: '+1 Approva',
      crowdReject: '-1 Rifiuta',
      crowdEmpty: 'Nessun contributo in attesa.',
      signOut: 'Esci',
      clearLocalOnSignOut: 'Cancella progressi locali su questo browser',
    },
    fr: {
      suggest: "Suggérer un mot de passe",
      show: "Afficher",
      hide: "Masquer",
      chars: "caractères",
      upper: "Majuscule",
      lower: "Minuscule",
      digit: "Chiffre",
      special: "Symbole",
      mismatch: "Les mots de passe diffèrent.",
      taken: "Nom déjà utilisé.",
      capacity: "Inscriptions temporairement fermées.",
      retry: "Réessayez plus tard.",
      invalid: "Nom invalide.",
      lastUsed: "Dernière utilisation",
      never: "Jamais",
      titleGuest: 'Compte Poliglotta',
      titleProfile: 'Profil du compte',
      close: 'Fermer',
      tabLogin: 'Connexion',
      tabRegister: 'Inscription',
      username: 'Nom d’utilisateur',
      password: 'Mot de passe',
      confirmPassword: 'Confirmer le mot de passe',
      newPassword: 'Nouveau mot de passe',
      forgotPassword: 'Mot de passe oublié ?',
      submitLogin: 'Se connecter',
      submitRegister: 'Créer un compte',
      submitRecover: 'Récupérer le compte',
      recoveryHeading: 'Enregistrez votre code de récupération',
      recoveryCode: 'Code de récupération',
      copy: 'Copier',
      copied: 'Copié !',
      recoveryDone: 'Je l’ai sauvegardé, continuer',
      syncHeading: 'Synchronisation cloud',
      syncNow: 'Synchroniser',
      syncRestore: 'Restaurer depuis le cloud',
      crowdHeading: 'Votes de la communauté',
      crowdRefresh: 'Actualiser',
      crowdApprove: '+1 Approuver',
      crowdReject: '-1 Rejeter',
      crowdEmpty: 'Aucune contribution en attente.',
      signOut: 'Déconnexion',
      clearLocalOnSignOut: 'Effacer les progrès locaux sur ce navigateur',
    },
    es: {
      suggest: "Sugerir contraseña",
      show: "Mostrar",
      hide: "Ocultar",
      chars: "caracteres",
      upper: "Mayúscula",
      lower: "Minúscula",
      digit: "Número",
      special: "Símbolo",
      mismatch: "Las contraseñas no coinciden.",
      taken: "Usuario en uso.",
      capacity: "Registro cerrado temporalmente.",
      retry: "Inténtalo más tarde.",
      invalid: "Usuario no válido.",
      lastUsed: "Último uso",
      never: "Nunca",
      titleGuest: 'Cuenta de Poliglotta',
      titleProfile: 'Perfil de cuenta',
      close: 'Cerrar',
      tabLogin: 'Acceder',
      tabRegister: 'Registrarse',
      username: 'Usuario',
      password: 'Contraseña',
      confirmPassword: 'Confirmar contraseña',
      newPassword: 'Nueva contraseña',
      forgotPassword: '¿Olvidaste tu contraseña?',
      submitLogin: 'Iniciar sesión',
      submitRegister: 'Crear cuenta',
      submitRecover: 'Recuperar cuenta',
      recoveryHeading: 'Guarda tu código de recuperación',
      recoveryCode: 'Código de recuperación',
      copy: 'Copiar',
      copied: '¡Copiado!',
      recoveryDone: 'Lo guardé, continuar',
      syncHeading: 'Sincronización en la nube',
      syncNow: 'Sincronizar ahora',
      syncRestore: 'Restaurar desde la nube',
      crowdHeading: 'Votos de la comunidad',
      crowdRefresh: 'Actualizar',
      crowdApprove: '+1 Aprobar',
      crowdReject: '-1 Rechazar',
      crowdEmpty: 'No hay contribuciones pendientes.',
      signOut: 'Cerrar sesión',
      clearLocalOnSignOut: 'Borrar el progreso local en este navegador',
    },
    de: {
      suggest: "Passwort vorschlagen",
      show: "Anzeigen",
      hide: "Verbergen",
      chars: "Zeichen",
      upper: "Großbuchstabe",
      lower: "Kleinbuchstabe",
      digit: "Zahl",
      special: "Sonderzeichen",
      mismatch: "Passwörter stimmen nicht überein.",
      taken: "Benutzername vergeben.",
      capacity: "Registrierung vorübergehend geschlossen.",
      retry: "Später erneut versuchen.",
      invalid: "Ungültiger Benutzername.",
      lastUsed: "Zuletzt verwendet",
      never: "Nie",
      titleGuest: 'Poliglotta-Konto',
      titleProfile: 'Kontoprofil',
      close: 'Schließen',
      tabLogin: 'Anmelden',
      tabRegister: 'Registrieren',
      username: 'Benutzername',
      password: 'Passwort',
      confirmPassword: 'Passwort bestätigen',
      newPassword: 'Neues Passwort',
      forgotPassword: 'Passwort vergessen?',
      submitLogin: 'Anmelden',
      submitRegister: 'Konto erstellen',
      submitRecover: 'Konto wiederherstellen',
      recoveryHeading: 'Wiederherstellungscode speichern',
      recoveryCode: 'Wiederherstellungscode',
      copy: 'Kopieren',
      copied: 'Kopiert!',
      recoveryDone: 'Gespeichert, weiter',
      syncHeading: 'Cloud-Synchronisierung',
      syncNow: 'Jetzt synchronisieren',
      syncRestore: 'Aus Cloud wiederherstellen',
      crowdHeading: 'Community-Abstimmungen',
      crowdRefresh: 'Aktualisieren',
      crowdApprove: '+1 Zustimmen',
      crowdReject: '-1 Ablehnen',
      crowdEmpty: 'Keine ausstehenden Beiträge.',
      signOut: 'Abmelden',
      clearLocalOnSignOut: 'Lokalen Fortschritt in diesem Browser löschen',
    },
    pt: {
      suggest: "Sugerir senha",
      show: "Mostrar",
      hide: "Ocultar",
      chars: "caracteres",
      upper: "Maiúscula",
      lower: "Minúscula",
      digit: "Número",
      special: "Símbolo",
      mismatch: "As senhas não coincidem.",
      taken: "Nome em uso.",
      capacity: "Registos temporariamente encerrados.",
      retry: "Tente mais tarde.",
      invalid: "Nome inválido.",
      lastUsed: "Última utilização",
      never: "Nunca",
      titleGuest: 'Conta Poliglotta',
      titleProfile: 'Perfil da conta',
      close: 'Fechar',
      tabLogin: 'Entrar',
      tabRegister: 'Registrar',
      username: 'Usuário',
      password: 'Senha',
      confirmPassword: 'Confirmar senha',
      newPassword: 'Nova senha',
      forgotPassword: 'Esqueceu sua senha?',
      submitLogin: 'Entrar',
      submitRegister: 'Criar conta',
      submitRecover: 'Recuperar conta',
      recoveryHeading: 'Salve seu código de recuperação',
      recoveryCode: 'Código de recuperação',
      copy: 'Copiar',
      copied: 'Copiado!',
      recoveryDone: 'Salvei, continuar',
      syncHeading: 'Sincronização na nuvem',
      syncNow: 'Sincronizar agora',
      syncRestore: 'Restaurar da nuvem',
      crowdHeading: 'Votos da comunidade',
      crowdRefresh: 'Atualizar',
      crowdApprove: '+1 Aprovar',
      crowdReject: '-1 Rejeitar',
      crowdEmpty: 'Nenhuma contribuição pendente.',
      signOut: 'Sair',
      clearLocalOnSignOut: 'Limpar progresso local neste navegador',
    },
    nl: {
      suggest: "Wachtwoord voorstellen",
      show: "Tonen",
      hide: "Verbergen",
      chars: "tekens",
      upper: "Hoofdletter",
      lower: "Kleine letter",
      digit: "Cijfer",
      special: "Symbool",
      mismatch: "Wachtwoorden verschillen.",
      taken: "Naam in gebruik.",
      capacity: "Registratie tijdelijk gesloten.",
      retry: "Probeer het later opnieuw.",
      invalid: "Ongeldige gebruikersnaam.",
      lastUsed: "Laatst gebruikt",
      never: "Nooit",
      titleGuest: 'Poliglotta-account',
      titleProfile: 'Accountprofiel',
      close: 'Sluiten',
      tabLogin: 'Inloggen',
      tabRegister: 'Registreren',
      username: 'Gebruikersnaam',
      password: 'Wachtwoord',
      confirmPassword: 'Wachtwoord bevestigen',
      newPassword: 'Nieuw wachtwoord',
      forgotPassword: 'Wachtwoord vergeten?',
      submitLogin: 'Inloggen',
      submitRegister: 'Account aanmaken',
      submitRecover: 'Account herstellen',
      recoveryHeading: 'Bewaar je herstelcode',
      recoveryCode: 'Herstelcode',
      copy: 'Kopiëren',
      copied: 'Gekopieerd!',
      recoveryDone: 'Opgeslagen, doorgaan',
      syncHeading: 'Cloudsynchronisatie',
      syncNow: 'Nu synchroniseren',
      syncRestore: 'Herstellen uit cloud',
      crowdHeading: 'Communitystemmen',
      crowdRefresh: 'Vernieuwen',
      crowdApprove: '+1 Goedkeuren',
      crowdReject: '-1 Afwijzen',
      crowdEmpty: 'Geen openstaande bijdragen.',
      signOut: 'Uitloggen',
      clearLocalOnSignOut: 'Lokale voortgang in deze browser wissen',
    },
    pl: {
      suggest: "Zaproponuj hasło",
      show: "Pokaż",
      hide: "Ukryj",
      chars: "znaków",
      upper: "Wielka litera",
      lower: "Mała litera",
      digit: "Cyfra",
      special: "Symbol",
      mismatch: "Hasła się różnią.",
      taken: "Nazwa zajęta.",
      capacity: "Rejestracja tymczasowo zamknięta.",
      retry: "Spróbuj później.",
      invalid: "Nieprawidłowa nazwa.",
      lastUsed: "Ostatnie użycie",
      never: "Nigdy",
      titleGuest: 'Konto Poliglotta',
      titleProfile: 'Profil konta',
      close: 'Zamknij',
      tabLogin: 'Logowanie',
      tabRegister: 'Rejestracja',
      username: 'Nazwa użytkownika',
      password: 'Hasło',
      confirmPassword: 'Potwierdź hasło',
      newPassword: 'Nowe hasło',
      forgotPassword: 'Nie pamiętasz hasła?',
      submitLogin: 'Zaloguj się',
      submitRegister: 'Utwórz konto',
      submitRecover: 'Odzyskaj konto',
      recoveryHeading: 'Zapisz swój kod odzyskiwania',
      recoveryCode: 'Kod odzyskiwania',
      copy: 'Kopiuj',
      copied: 'Skopiowano!',
      recoveryDone: 'Zapisano, dalej',
      syncHeading: 'Synchronizacja w chmurze',
      syncNow: 'Synchronizuj teraz',
      syncRestore: 'Przywróć z chmury',
      crowdHeading: 'Głosy społeczności',
      crowdRefresh: 'Odśwież',
      crowdApprove: '+1 Zatwierdź',
      crowdReject: '-1 Odrzuć',
      crowdEmpty: 'Brak oczekujących zgłoszeń.',
      signOut: 'Wyloguj się',
      clearLocalOnSignOut: 'Wyczyść lokalne postępy w tej przeglądarce',
    },
    ru: {
      suggest: "Предложить пароль",
      show: "Показать",
      hide: "Скрыть",
      chars: "символов",
      upper: "Заглавная",
      lower: "Строчная",
      digit: "Цифра",
      special: "Спецсимвол",
      mismatch: "Пароли не совпадают.",
      taken: "Имя занято.",
      capacity: "Регистрация временно закрыта.",
      retry: "Попробуйте позже.",
      invalid: "Недопустимое имя.",
      lastUsed: "Последнее использование",
      never: "Никогда",
      titleGuest: 'Аккаунт Poliglotta',
      titleProfile: 'Профиль аккаунта',
      close: 'Закрыть',
      tabLogin: 'Вход',
      tabRegister: 'Регистрация',
      username: 'Имя пользователя',
      password: 'Пароль',
      confirmPassword: 'Подтвердите пароль',
      newPassword: 'Новый пароль',
      forgotPassword: 'Забыли пароль?',
      submitLogin: 'Войти',
      submitRegister: 'Создать аккаунт',
      submitRecover: 'Восстановить аккаунт',
      recoveryHeading: 'Сохраните код восстановления',
      recoveryCode: 'Код восстановления',
      copy: 'Копировать',
      copied: 'Скопировано!',
      recoveryDone: 'Сохранено, продолжить',
      syncHeading: 'Облачная синхронизация',
      syncNow: 'Синхронизировать',
      syncRestore: 'Восстановить из облака',
      crowdHeading: 'Голоса сообщества',
      crowdRefresh: 'Обновить',
      crowdApprove: '+1 Одобрить',
      crowdReject: '-1 Отклонить',
      crowdEmpty: 'Нет ожидающих материалов.',
      signOut: 'Выйти',
      clearLocalOnSignOut: 'Очистить локальный прогресс в этом браузере',
    },
    tr: {
      suggest: "Şifre öner",
      show: "Göster",
      hide: "Gizle",
      chars: "karakter",
      upper: "Büyük harf",
      lower: "Küçük harf",
      digit: "Sayı",
      special: "Simge",
      mismatch: "Şifreler uyuşmuyor.",
      taken: "Kullanıcı adı alınmış.",
      capacity: "Kayıt geçici olarak kapalı.",
      retry: "Daha sonra tekrar deneyin.",
      invalid: "Geçersiz kullanıcı adı.",
      lastUsed: "Son kullanım",
      never: "Hiç",
      titleGuest: 'Poliglotta Hesabı',
      titleProfile: 'Hesap profili',
      close: 'Kapat',
      tabLogin: 'Giriş',
      tabRegister: 'Kayıt ol',
      username: 'Kullanıcı adı',
      password: 'Şifre',
      confirmPassword: 'Şifreyi onayla',
      newPassword: 'Yeni şifre',
      forgotPassword: 'Şifreni mi unuttun?',
      submitLogin: 'Giriş yap',
      submitRegister: 'Hesap oluştur',
      submitRecover: 'Hesabı kurtar',
      recoveryHeading: 'Kurtarma kodunu kaydet',
      recoveryCode: 'Kurtarma kodu',
      copy: 'Kopyala',
      copied: 'Kopyalandı!',
      recoveryDone: 'Kaydettim, devam et',
      syncHeading: 'Bulut senkronizasyonu',
      syncNow: 'Şimdi eşitle',
      syncRestore: 'Buluttan geri yükle',
      crowdHeading: 'Topluluk oyları',
      crowdRefresh: 'Yenile',
      crowdApprove: '+1 Onayla',
      crowdReject: '-1 Reddet',
      crowdEmpty: 'Bekleyen katkı yok.',
      signOut: 'Çıkış yap',
      clearLocalOnSignOut: 'Bu tarayıcıdaki yerel ilerlemeyi temizle',
    },
    ar: {
      suggest: "اقتراح كلمة مرور",
      show: "إظهار",
      hide: "إخفاء",
      chars: "حرفًا",
      upper: "حرف كبير",
      lower: "حرف صغير",
      digit: "رقم",
      special: "رمز",
      mismatch: "كلمتا المرور غير متطابقتين.",
      taken: "اسم المستخدم محجوز.",
      capacity: "التسجيل مغلق مؤقتًا.",
      retry: "حاول لاحقًا.",
      invalid: "اسم المستخدم غير صالح.",
      lastUsed: "آخر استخدام",
      never: "أبدًا",
      titleGuest: 'حساب Poliglotta',
      titleProfile: 'ملف الحساب',
      close: 'إغلاق',
      tabLogin: 'تسجيل الدخول',
      tabRegister: 'إنشاء حساب',
      username: 'اسم المستخدم',
      password: 'كلمة المرور',
      confirmPassword: 'تأكيد كلمة المرور',
      newPassword: 'كلمة مرور جديدة',
      forgotPassword: 'هل نسيت كلمة المرور؟',
      submitLogin: 'تسجيل الدخول',
      submitRegister: 'إنشاء حساب',
      submitRecover: 'استعادة الحساب',
      recoveryHeading: 'احفظ رمز الاسترداد الخاص بك',
      recoveryCode: 'رمز الاسترداد',
      copy: 'نسخ',
      copied: 'تم النسخ!',
      recoveryDone: 'تم الحفظ، متابعة',
      syncHeading: 'المزامنة السحابية',
      syncNow: 'مزامنة الآن',
      syncRestore: 'استعادة من السحابة',
      crowdHeading: 'تصويت المجتمع',
      crowdRefresh: 'تحديث',
      crowdApprove: '+1 موافقة',
      crowdReject: '-1 رفض',
      crowdEmpty: 'لا توجد مساهمات معلّقة.',
      signOut: 'تسجيل الخروج',
      clearLocalOnSignOut: 'مسح التقدم المحلي في هذا المتصفح',
    },
    hi: {
      suggest: "पासवर्ड सुझाएँ",
      show: "दिखाएँ",
      hide: "छिपाएँ",
      chars: "अक्षर",
      upper: "बड़ा अक्षर",
      lower: "छोटा अक्षर",
      digit: "अंक",
      special: "चिह्न",
      mismatch: "पासवर्ड मेल नहीं खाते।",
      taken: "नाम पहले से उपयोग में है।",
      capacity: "पंजीकरण अस्थायी रूप से बंद है।",
      retry: "बाद में प्रयास करें।",
      invalid: "अमान्य नाम।",
      lastUsed: "अंतिम उपयोग",
      never: "कभी नहीं",
      titleGuest: 'Poliglotta खाता',
      titleProfile: 'खाता प्रोफ़ाइल',
      close: 'बंद करें',
      tabLogin: 'लॉगिन',
      tabRegister: 'पंजीकरण',
      username: 'उपयोगकर्ता नाम',
      password: 'पासवर्ड',
      confirmPassword: 'पासवर्ड की पुष्टि करें',
      newPassword: 'नया पासवर्ड',
      forgotPassword: 'पासवर्ड भूल गए?',
      submitLogin: 'साइन इन',
      submitRegister: 'खाता बनाएँ',
      submitRecover: 'खाता पुनर्प्राप्त करें',
      recoveryHeading: 'अपना रिकवरी कोड सहेजें',
      recoveryCode: 'रिकवरी कोड',
      copy: 'कॉपी करें',
      copied: 'कॉपी हो गया!',
      recoveryDone: 'सहेज लिया, जारी रखें',
      syncHeading: 'क्लाउड सिंक',
      syncNow: 'अभी सिंक करें',
      syncRestore: 'क्लाउड से पुनर्स्थापित करें',
      crowdHeading: 'समुदाय के वोट',
      crowdRefresh: 'ताज़ा करें',
      crowdApprove: '+1 स्वीकृत करें',
      crowdReject: '-1 अस्वीकार करें',
      crowdEmpty: 'कोई लंबित योगदान नहीं।',
      signOut: 'साइन आउट',
      clearLocalOnSignOut: 'इस ब्राउज़र की स्थानीय प्रगति हटाएँ',
    },
    ja: {
      suggest: "パスワードを提案",
      show: "表示",
      hide: "隠す",
      chars: "文字",
      upper: "大文字",
      lower: "小文字",
      digit: "数字",
      special: "記号",
      mismatch: "パスワードが一致しません。",
      taken: "使用済みのユーザー名です。",
      capacity: "登録は一時停止中です。",
      retry: "後でもう一度お試しください。",
      invalid: "ユーザー名が無効です。",
      lastUsed: "最終使用",
      never: "未使用",
      titleGuest: 'Poliglotta アカウント',
      titleProfile: 'アカウントプロフィール',
      close: '閉じる',
      tabLogin: 'ログイン',
      tabRegister: '新規登録',
      username: 'ユーザー名',
      password: 'パスワード',
      confirmPassword: 'パスワード確認',
      newPassword: '新しいパスワード',
      forgotPassword: 'パスワードをお忘れですか？',
      submitLogin: 'ログイン',
      submitRegister: 'アカウント作成',
      submitRecover: 'アカウントを復元',
      recoveryHeading: '復旧コードを保存してください',
      recoveryCode: '復旧コード',
      copy: 'コピー',
      copied: 'コピーしました！',
      recoveryDone: '保存しました、続行',
      syncHeading: 'クラウド同期',
      syncNow: '今すぐ同期',
      syncRestore: 'クラウドから復元',
      crowdHeading: 'コミュニティ投票',
      crowdRefresh: '更新',
      crowdApprove: '+1 承認',
      crowdReject: '-1 却下',
      crowdEmpty: '保留中の投稿はありません。',
      signOut: 'ログアウト',
      clearLocalOnSignOut: 'このブラウザのローカル進捗を消去',
    },
    ko: {
      suggest: "비밀번호 추천",
      show: "보기",
      hide: "숨기기",
      chars: "자",
      upper: "대문자",
      lower: "소문자",
      digit: "숫자",
      special: "기호",
      mismatch: "비밀번호가 다릅니다.",
      taken: "이미 사용 중인 이름입니다.",
      capacity: "가입이 일시 중단되었습니다.",
      retry: "나중에 다시 시도하세요.",
      invalid: "잘못된 이름입니다.",
      lastUsed: "마지막 사용",
      never: "사용 안 함",
      titleGuest: 'Poliglotta 계정',
      titleProfile: '계정 프로필',
      close: '닫기',
      tabLogin: '로그인',
      tabRegister: '회원가입',
      username: '사용자 이름',
      password: '비밀번호',
      confirmPassword: '비밀번호 확인',
      newPassword: '새 비밀번호',
      forgotPassword: '비밀번호를 잊으셨나요?',
      submitLogin: '로그인',
      submitRegister: '계정 만들기',
      submitRecover: '계정 복구',
      recoveryHeading: '복구 코드를 저장하세요',
      recoveryCode: '복구 코드',
      copy: '복사',
      copied: '복사됨!',
      recoveryDone: '저장했습니다, 계속',
      syncHeading: '클라우드 동기화',
      syncNow: '지금 동기화',
      syncRestore: '클라우드에서 복원',
      crowdHeading: '커뮤니티 투표',
      crowdRefresh: '새로고침',
      crowdApprove: '+1 승인',
      crowdReject: '-1 거절',
      crowdEmpty: '대기 중인 기여가 없습니다.',
      signOut: '로그아웃',
      clearLocalOnSignOut: '이 브라우저의 로컬 진행률 삭제',
    },
    zh: {
      suggest: "建议密码",
      show: "显示",
      hide: "隐藏",
      chars: "个字符",
      upper: "大写字母",
      lower: "小写字母",
      digit: "数字",
      special: "符号",
      mismatch: "两次密码不一致。",
      taken: "用户名已被使用。",
      capacity: "暂时关闭注册。",
      retry: "请稍后再试。",
      invalid: "用户名无效。",
      lastUsed: "上次使用",
      never: "从未使用",
      titleGuest: 'Poliglotta 账户',
      titleProfile: '账户资料',
      close: '关闭',
      tabLogin: '登录',
      tabRegister: '注册',
      username: '用户名',
      password: '密码',
      confirmPassword: '确认密码',
      newPassword: '新密码',
      forgotPassword: '忘记密码？',
      submitLogin: '登录',
      submitRegister: '创建账户',
      submitRecover: '恢复账户',
      recoveryHeading: '请保存您的恢复码',
      recoveryCode: '恢复码',
      copy: '复制',
      copied: '已复制！',
      recoveryDone: '已保存，继续',
      syncHeading: '云端同步',
      syncNow: '立即同步',
      syncRestore: '从云端恢复',
      crowdHeading: '社区投票',
      crowdRefresh: '刷新',
      crowdApprove: '+1 批准',
      crowdReject: '-1 拒绝',
      crowdEmpty: '暂无待审贡献。',
      signOut: '退出登录',
      clearLocalOnSignOut: '清除此浏览器中的本地进度',
    },
  }

  function msg(key) {
    var code = uiLangCode()
    var table = ACCOUNT_I18N[code]
    if (table && table[key]) return table[key]
    return (ACCOUNT_I18N.en && ACCOUNT_I18N.en[key]) || ''
  }

  function uiLangCode(overrideCode) {
    if (overrideCode && typeof overrideCode === 'string') return overrideCode.toLowerCase().slice(0, 2)
    var ds = document.documentElement.dataset && document.documentElement.dataset.uiLang
    if (ds) return ds.toLowerCase().slice(0, 2)
    try {
      var stored = localStorage.getItem('polyglotta.ui')
      if (stored) return stored.toLowerCase().slice(0, 2)
    } catch (e) {}
    return (document.documentElement.lang || 'it').toLowerCase().slice(0, 2)
  }

  function renderPixelArtSvg(px) {
    if (typeof px !== 'string' || !/^PX1:[0-9a-f]{6}(?:[0-9a-f]{6}){0,15}:[0-9a-f]{256}$/.test(px)) return null
    var parts = px.split(':')
    var palHex = parts[1]
    var data = parts[2]
    var palette = []
    for (var i = 0; i < palHex.length; i += 6) palette.push('#' + palHex.slice(i, i + 6))
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 16 16')
    svg.setAttribute('shape-rendering', 'crispEdges')
    svg.setAttribute('class', 'avatar-px-svg')
    svg.setAttribute('aria-hidden', 'true')
    for (var idx = 0; idx < 256; idx++) {
      var ci = parseInt(data[idx], 16)
      var color = palette[ci] || palette[0]
      var r = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      r.setAttribute('x', String(idx % 16))
      r.setAttribute('y', String(Math.floor(idx / 16)))
      r.setAttribute('width', '1')
      r.setAttribute('height', '1')
      r.setAttribute('fill', color)
      svg.append(r)
    }
    return svg
  }

  function createLogoutIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.9')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    ;['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d)
      svg.append(p)
    })
    return svg
  }

  function updateTrigger(evt) {
    var session = readSession()
    trigger.replaceChildren()
    dashboard.replaceChildren()
    dashboard.append(createDashboardIcon())
    el(dashboard, 'span', t('Dashboard', 'Dashboard'))
    dashboard.hidden = !session
    if (session) {
      var handle = userHandle(session)
      var rep = cachedRep && cachedRepKey === handle ? cachedRep : defaultReputation()
      var pxSvg = renderPixelArtSvg(session.user && session.user.avatar_px)
      var ring = el(trigger, 'span', pxSvg ? '' : userInitial(session), 'avatar-ring ' + rep.ring)
      if (pxSvg) ring.append(pxSvg)
      ring.setAttribute('aria-hidden', 'true')
      el(trigger, 'span', handle, 'account-btn-handle')
      trigger.classList.add('signed-in')
      var label = t('Account di ', 'Account for ') + handle
      trigger.setAttribute('aria-label', label)
      trigger.title = syncFailure ? label + ' · ' + syncFailure : label
      if (syncFailure) {
        el(trigger, 'span', '⚠')
        trigger.setAttribute('aria-label', trigger.title)
      }
    } else {
      var code = uiLangCode(evt && evt.detail)
      var signinLabel = SIGNIN_I18N[code] || t('Accedi', 'Sign in')
      try {
        var trEl = document.getElementById('translations')
        if (trEl) {
          var trObj = JSON.parse(trEl.textContent || 'null')
          if (trObj && trObj[code] && trObj[code].signin) signinLabel = trObj[code].signin
        }
      } catch (e) {}
      trigger.append(createUserIcon())
      el(trigger, 'span', signinLabel)
      trigger.classList.remove('signed-in')
      var guestTip = t('Accedi o sincronizza i progressi (opzionale)', 'Sign in or sync progress (optional)')
      trigger.setAttribute('aria-label', guestTip)
      trigger.title = guestTip
    }
  }

  function renderDialog() {
    var uiLang = uiLangCode()
    dialog.dir = uiLang === 'ar' ? 'rtl' : 'ltr'
    dialog.lang = uiLang
    dialog.replaceChildren()
    var session = readSession()
    dialog.classList.toggle('is-menu', Boolean(session && !pendingRecovery))

    var shell = el(dialog, 'div', '', 'account-shell')
    var head = el(shell, 'div', '', 'account-head')
    var title = el(head, 'h2', '', 'account-title')
    title.id = 'account-dialog-title'
    title.textContent = session
      ? msg('titleProfile')
      : msg('titleGuest')

    var closeBtn = el(head, 'button', '×', 'account-close')
    closeBtn.type = 'button'
    closeBtn.setAttribute('aria-label', msg('close'))
    closeBtn.onclick = function () { dialog.close() }

    if (session && pendingRecovery) {
      renderRecoveryBox(shell, pendingRecovery)
    } else if (session) {
      renderAccountView(shell, session)
    } else {
      renderAuthView(shell)
    }
  }

  function renderRecoveryBox(shell, code) {
    var box = el(shell, 'div', '', 'account-recovery-box')
    el(box, 'strong', msg('recoveryHeading'))
    el(
      box,
      'p',
      t(
        'Non raccogliamo email per la tua privacy. Questo codice viene mostrato una sola volta: è l’unico modo per ripristinare la password.',
        'We do not collect email addresses. This code is shown once and is the only way to recover your password.'
      ),
      'account-note'
    )
    var codeRow = el(box, 'div', '', 'account-recovery-row')
    el(codeRow, 'code', code, 'account-recovery-code')
    var copyBtn = el(codeRow, 'button', msg('copy'))
    copyBtn.type = 'button'
    copyBtn.onclick = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(function () {
          copyBtn.textContent = msg('copied')
        }).catch(function () {})
      }
    }
    var doneBtn = el(box, 'button', msg('recoveryDone'), 'primary account-submit')
    doneBtn.type = 'button'
    doneBtn.onclick = function () {
      pendingRecovery = null
      renderDialog()
    }
  }

  function renderAuthView(shell) {
    shell.classList.add('account-auth')
    var tabs = el(shell, 'div', '', 'account-tabs')
    tabs.setAttribute('role', 'tablist')

    var loginTab = el(tabs, 'button', msg('tabLogin'), 'account-tab')
    loginTab.type = 'button'
    loginTab.setAttribute('role', 'tab')
    loginTab.setAttribute('aria-selected', String(activeTab === 'login'))
    if (activeTab === 'login') loginTab.classList.add('is-active')
    loginTab.onclick = function () {
      activeTab = 'login'
      renderDialog()
    }

    var regTab = el(tabs, 'button', msg('tabRegister'), 'account-tab')
    regTab.type = 'button'
    regTab.setAttribute('role', 'tab')
    regTab.setAttribute('aria-selected', String(activeTab === 'register'))
    if (activeTab === 'register') regTab.classList.add('is-active')
    regTab.onclick = function () {
      activeTab = 'register'
      renderDialog()
    }

    var form = el(shell, 'form', '', 'account-form')
    var status = el(shell, 'p', '', 'account-status')
    status.setAttribute('role', 'status')
    status.hidden = true

    var generateStrongPassword = function () {
      var upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
      var lower = 'abcdefghijkmnopqrstuvwxyz'
      var digits = '23456789'
      var symbols = '!@#$%^&*-_=+'
      var all = upper + lower + digits + symbols
      var buf = new Uint32Array(16)
      crypto.getRandomValues(buf)
      var chars = [
        upper[buf[0] % upper.length],
        lower[buf[1] % lower.length],
        digits[buf[2] % digits.length],
        symbols[buf[3] % symbols.length],
      ]
      for (var i = 4; i < 16; i++) chars.push(all[buf[i] % all.length])
      for (var j = chars.length - 1; j > 0; j--) {
        var swap = buf[j] % (j + 1)
        var tmp = chars[j]
        chars[j] = chars[swap]
        chars[swap] = tmp
      }
      return chars.join('')
    }
    var eyeSvg = function (shown) {
      var ns = 'http://www.w3.org/2000/svg'
      var svg = document.createElementNS(ns, 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '2')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      var p1 = document.createElementNS(ns, 'path')
      p1.setAttribute('d', 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z')
      svg.appendChild(p1)
      var c = document.createElementNS(ns, 'circle')
      c.setAttribute('cx', '12')
      c.setAttribute('cy', '12')
      c.setAttribute('r', '3')
      svg.appendChild(c)
      if (shown) {
        var slash = document.createElementNS(ns, 'path')
        slash.setAttribute('d', 'M3 3l18 18')
        svg.appendChild(slash)
      }
      return svg
    }
    var makePasswordField = function (parent, opts) {
      var group = el(parent, 'div', '', 'account-pw-group')
      var head = el(group, 'div', '', 'account-pw-head')
      var lbl = el(head, 'label', opts.labelText)
      var inpId = 'account-pw-' + opts.name
      lbl.htmlFor = inpId
      var wrap = el(group, 'div', '', 'account-pw-wrap')
      var inp = el(wrap, 'input')
      inp.id = inpId
      inp.type = 'password'
      inp.name = opts.name
      inp.required = true
      inp.autocomplete = opts.autocomplete
      if (opts.minLength) inp.minLength = opts.minLength
      if (opts.maxLength) inp.maxLength = opts.maxLength
      var eye = el(wrap, 'button', '', 'account-pw-eye')
      eye.type = 'button'
      var setShown = function (shown) {
        inp.type = shown ? 'text' : 'password'
        eye.setAttribute('aria-pressed', String(shown))
        var txt = shown ? msg('hide') : msg('show')
        eye.setAttribute('aria-label', txt + ' · ' + opts.labelText)
        eye.title = txt
        eye.replaceChildren(eyeSvg(shown))
      }
      setShown(false)
      eye.onclick = function () { setShown(inp.type === 'password') }
      if (opts.withSuggest) {
        var sug = el(head, 'button', msg('suggest'), 'account-pw-suggest')
        sug.type = 'button'
        sug.title = msg('suggest')
        sug.onclick = function () {
          var pw = generateStrongPassword()
          inp.value = pw
          setShown(true)
          inp.dispatchEvent(new Event('input'))
          if (typeof opts.onSuggest === 'function') opts.onSuggest(pw)
        }
      }
      return inp
    }

    if (activeTab === 'login') {
      var idLabel = el(form, 'label', msg('username'))
      var idInput = el(idLabel, 'input')
      idInput.type = 'text'
      idInput.name = 'identifier'
      idInput.required = true
      idInput.autocomplete = 'username'
      idInput.placeholder = 'giulia_en'

      var pwInput = makePasswordField(form, {
        labelText: msg('password'),
        name: 'password',
        autocomplete: 'current-password',
      })

      var totpLabel = el(form, 'label', t('Codice 2FA (6 cifre)', '2FA code (6 digits)'))
      totpLabel.hidden = true
      var totpInput = el(totpLabel, 'input')
      totpInput.type = 'text'
      totpInput.name = 'totp_code'
      totpInput.inputMode = 'numeric'
      totpInput.pattern = '[0-9]{6}'
      totpInput.maxLength = 6
      totpInput.autocomplete = 'one-time-code'
      totpInput.placeholder = '000000'

      var forgotBtn = el(form, 'button', msg('forgotPassword'), 'account-link')
      forgotBtn.type = 'button'
      forgotBtn.onclick = function () {
        activeTab = 'recover'
        renderDialog()
      }

      el(
        form,
        'small',
        t('Sessione locale di 30 giorni salvata su questo dispositivo.', '30-day session stored in this browser.'),
        'account-hint'
      )

      var submitLogin = el(form, 'button', msg('submitLogin'), 'primary account-submit')
      submitLogin.type = 'submit'

      form.onsubmit = async function (e) {
        e.preventDefault()
        var identifier = idInput.value.trim()
        var password = pwInput.value
        var totpCode = totpInput.value.trim()
        if (!identifier || !password) return
        submitLogin.disabled = true
        setStatus(status, t('Accesso in corso…', 'Signing in…'), '')
        try {
          var loginPayload = { identifier: identifier, email: identifier, password: password }
          if (totpCode) loginPayload.totp_code = totpCode
          var out = await apiFetch('/api/auth/login', {
            method: 'POST',
            auth: false,
            body: loginPayload,
          })
          if (!out.res.ok) {
            if (out.data && out.data.totp_required) {
              totpLabel.hidden = false
              totpInput.required = true
              totpInput.focus()
            }
            var errMsg = (out.data && out.data.error) || (
              out.res.status === 429
                ? t('Troppe richieste. Riprova tra poco.', 'Too many requests. Please try again shortly.')
                : out.res.status === 401
                  ? t('Credenziali non valide.', 'Invalid credentials.')
                  : out.res.status >= 500 || out.res.status === 404
                    ? unreachableMessage()
                    : t('Impossibile accedere.', 'Unable to sign in.')
            )
            setStatus(status, errMsg, 'error')
            return
          }
          if (!out.data || !out.data.token) {
            setStatus(status, unreachableMessage(), 'error')
            return
          }
          writeSession(out.data)
          apiFetch('/api/me/progress', { method: 'GET' })
            .then(function (pOut) {
              if ((readSession() || {}).token === out.data.token && pOut && pOut.res && pOut.res.ok && pOut.data) {
                mergeMissingCloudKeys(pOut.data)
                if (cloudMatchesLocal(pOut.data)) rememberRevision(out.data.token, pOut.data)
                else setSyncFailure(conflictMessage())
                recordLastSync()
              }
            })
            .catch(function () {
              if ((readSession() || {}).token === out.data.token) setSyncFailure(unreachableMessage())
            })
          renderDialog()
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          submitLogin.disabled = false
        }
      }
    } else if (activeTab === 'recover') {
      var recUserLabel = el(form, 'label', msg('username'))
      var recUserInput = el(recUserLabel, 'input')
      recUserInput.type = 'text'
      recUserInput.required = true
      recUserInput.autocomplete = 'username'

      var recCodeLabel = el(form, 'label', msg('recoveryCode'))
      var recCodeInput = el(recCodeLabel, 'input')
      recCodeInput.type = 'text'
      recCodeInput.required = true
      recCodeInput.placeholder = 'PG-XXXX-XXXX-XXXX-XXXX'
      recCodeInput.autocomplete = 'off'

      var recPwInput = makePasswordField(form, {
        labelText: msg('newPassword'),
        name: 'new_password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
        withSuggest: true,
      })

      var submitRec = el(form, 'button', msg('submitRecover'), 'primary account-submit')
      submitRec.type = 'submit'

      form.onsubmit = async function (e) {
        e.preventDefault()
        submitRec.disabled = true
        setStatus(status, t('Verifica in corso…', 'Verifying…'), '')
        try {
          var out = await apiFetch('/api/auth/recover', {
            method: 'POST',
            auth: false,
            body: {
              username: recUserInput.value.trim(),
              recovery_code: recCodeInput.value.trim(),
              new_password: recPwInput.value,
            },
          })
          if (!out.res.ok) {
            setStatus(status, (out.data && out.data.error) || t('Codice non valido.', 'Invalid code.'), 'error')
            return
          }
          if (out.data && out.data.token) {
            pendingRecovery = out.data.recovery_code || null
            writeSession(out.data)
            renderDialog()
          }
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          submitRec.disabled = false
        }
      }
    } else {
      var userLabel = el(form, 'label', msg('username'))
      var userInput = el(userLabel, 'input')
      userInput.type = 'text'
      userInput.name = 'username'
      userInput.required = true
      userInput.minLength = 3
      userInput.maxLength = 30
      userInput.autocomplete = 'username'
      userInput.placeholder = 'giulia_en'

      var regPw2Input = null
      var regPwInput = makePasswordField(form, {
        labelText: msg('password'),
        name: 'password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
        withSuggest: true,
        onSuggest: function (pw) {
          if (regPw2Input) {
            regPw2Input.value = pw
            regPw2Input.dispatchEvent(new Event('input'))
          }
        },
      })

      var rulesBar = el(form, 'div', '', 'account-pw-rules')
      var ruleSpecs = [
        ['8–64 ' + msg('chars'), function (v) { return v.length >= 8 && v.length <= 64 }],
        [msg('upper'), function (v) { return /[A-Z]/.test(v) }],
        [msg('lower'), function (v) { return /[a-z]/.test(v) }],
        [msg('digit'), function (v) { return /\d/.test(v) }],
        [msg('special'), function (v) { return /[^A-Za-z0-9]/.test(v) }],
      ]
      var ruleEls = ruleSpecs.map(function (spec) {
        return el(rulesBar, 'span', '○ ' + spec[0], 'account-pw-rule')
      })
      var updateRules = function () {
        var val = regPwInput.value
        ruleSpecs.forEach(function (spec, idx) {
          var ok = spec[1](val)
          ruleEls[idx].classList.toggle('is-met', ok)
          ruleEls[idx].textContent = (ok ? '✓ ' : '○ ') + spec[0]
        })
      }
      regPwInput.addEventListener('input', updateRules)

      regPw2Input = makePasswordField(form, {
        labelText: msg('confirmPassword'),
        name: 'confirm_password',
        autocomplete: 'new-password',
        minLength: 8,
        maxLength: 64,
      })

      var submitReg = el(form, 'button', msg('submitRegister'), 'primary account-submit')
      submitReg.type = 'submit'

      form.onsubmit = async function (e) {
        e.preventDefault()
        var username = userInput.value.trim().replace(/^@+/, '')
        var password = regPwInput.value
        var confirmPassword = regPw2Input.value
        if (!username || !password) return
        if (password.length < 8 || password.length > 64 || !/\d/.test(password)) {
          setStatus(status, '8–64 ' + msg('chars') + ' · 1 ' + msg('digit'), 'error')
          return
        }
        if (password !== confirmPassword) {
          setStatus(status, msg('mismatch'), 'error')
          return
        }
        submitReg.disabled = true
        setStatus(status, msg('submitRegister') + '…', '')
        try {
          var out = await apiFetch('/api/auth/register', {
            method: 'POST',
            auth: false,
            body: { username: username, password: password },
          })
          if (!out.res.ok) {
            var reason = {400:'invalid',409:'taken',503:'capacity'}[out.res.status] || 'retry'
            setStatus(status, msg(reason), 'error')
            return
          }
          if (out.data && out.data.token) {
            pendingRecovery = out.data.recovery_code || null
            writeSession(out.data)
            renderDialog()
          } else {
            activeTab = 'login'
            renderDialog()
            var afterStatus = dialog.querySelector('.account-status')
            setStatus(
              afterStatus,
              t('Account creato. Ora puoi accedere.', 'Account created. You can sign in now.'),
              'ok'
            )
          }
        } catch (err) {
          setStatus(status, unreachableMessage(), 'error')
        } finally {
          submitReg.disabled = false
        }
      }
    }
  }

  function learningProgress(progress) {
    var levels = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']
    var courses = new Map()
    var points = 0
    function qualifies(score) {
      var parts = String(score || '').match(/^(\d+)\s*\/\s*(\d+)$/)
      return Boolean(parts && Number(parts[2]) > 0 && Number(parts[1]) <= Number(parts[2]) && Number(parts[1]) / Number(parts[2]) >= 0.95)
    }
    for (var [key, state] of Object.entries(progress)) {
      var match = key.match(/^polyglotta\.studio\.(?:([a-z]{2})\.)?(a1|a2|b1|b2|c1|c2)\.v1$/)
      if (!match || !state) continue
      var path
      try { path = JSON.parse(state.version) } catch (e) { continue }
      if (!Array.isArray(path) || !path.length) continue
      var lessons = [...new Set(path.map(function (row) { return row.slug }).filter(Boolean))]
      var chapters = [...new Set(path.map(function (row) { return row.chapter }).filter(Boolean))]
      if (!lessons.length || !chapters.length) continue
      var passedLessons = lessons.filter(function (slug) { return qualifies(state.scores?.[slug]) }).length
      function passedTest(scope) {
        return qualifies(state.tests?.[scope]) || (Array.isArray(state.testHistory?.[scope]) && state.testHistory[scope].some(function (entry) { return qualifies(entry.score) }))
      }
      var passedChapters = chapters.filter(passedTest).length
      var finalPassed = passedTest('final')
      points += passedLessons + 5 * passedChapters + 10 * Number(finalPassed)
      var course = match[1] || 'en'
      if (!courses.has(course)) courses.set(course, new Set())
      if (passedLessons === lessons.length && passedChapters === chapters.length && finalPassed) courses.get(course).add(match[2])
    }
    return { points: points, courses: [...courses].map(function ([code, complete]) {
      return {code: code, completed: complete.size, badge: levels.every(function (level) { return complete.has(level) })}
    }) }
  }

  function renderLearningProfile(shell) {
    var progress = learningProgress(collectProgressKeys())
    var card = el(shell, 'section', '', 'account-rep-card')
    el(card, 'h3', t('Lega di apprendimento', 'Learning league'))
    var metals = [
      [t('Rame','Copper'), 'ring-copper'],
      [t('Bronzo','Bronze'), 'ring-bronze'],
      [t('Argento','Silver'), 'ring-silver'],
      [t('Oro','Gold'), 'ring-gold'],
      [t('Platino','Platinum'), 'ring-platinum']
    ]
    var rank = Math.min(24, Math.floor(progress.points / 25))
    var metal = metals[Math.floor(rank / 5)]
    var row = el(card, 'div', '', 'account-rep-top')
    el(row, 'span', String(rank % 5 + 1), 'avatar-ring ' + metal[1])
    el(row, 'strong', metal[0] + ' ' + (rank % 5 + 1) + ' · ' + progress.points + ' ' + t('punti', 'points'))
    el(card, 'p', t('Un punto per lezione, cinque per test di capitolo, dieci per test finale, tutti con almeno il 95%. Ogni 25 punti avanzi di grado. Cinque gradi per metallo.', 'Earn one point per lesson, five per chapter test and ten per final test scored at least 95%. Advance one grade every 25 points, five grades per metal.'))
    el(card, 'h4', t('Distintivi per lingua', 'Language badges'))
    el(card, 'p', t('Completa tutte le lezioni, i test di capitolo e i test finali dal livello A1 al C2 con almeno il 95% per ottenere il distintivo.', 'Complete every lesson, chapter test and final test from A1 through C2 with at least 95% to earn a language badge.'))
    var languages = new Intl.DisplayNames([isIt()?'it':'en'], {type:'language'})
    for (var course of progress.courses) {
      el(card, 'p', (course.badge ? '🏅 ' : '') + languages.of(course.code) + ' · ' + course.completed + ' / 6 ' + t('livelli completati','levels completed'))
    }
  }

  function renderAccountView(shell, session) {
    var user = session.user || {}
    var handle = userHandle(session)
    var role = userRole(session)
    var initialRep = cachedRep && cachedRepKey === handle ? cachedRep : defaultReputation()

    // Sleek dropdown header (avatar + @handle + level/role, NO email)
    var menuHead = el(shell, 'div', '', 'account-menu-head')
    var pxSvg = renderPixelArtSvg(user.avatar_px)
    var avatar = el(menuHead, 'span', pxSvg ? '' : userInitial(session), 'avatar-ring is-lg ' + initialRep.ring)
    if (pxSvg) avatar.append(pxSvg)
    avatar.setAttribute('aria-hidden', 'true')
    var repMeta = el(menuHead, 'div', '', 'account-menu-meta')
    el(repMeta, 'strong', handle)
    var badges = el(repMeta, 'div', '', 'account-rep-badges')
    el(badges, 'span', role, 'account-role-badge')
    var badgePill = el(badges, 'span', 'Lv. ' + initialRep.level + ' · ' + initialRep.xp + ' XP', 'level-badge-pill')

    // Primary dropdown menu navigation
    var menuList = el(shell, 'nav', '', 'account-menu-list')
    menuList.setAttribute('aria-label', t('Menu account', 'Account menu'))
    var dashLink = el(menuList, 'a', '', 'account-menu-item')
    dashLink.href = siteRootPrefix() + 'staff/index.html'
    dashLink.append(createDashboardIcon())
    el(dashLink, 'span', t('Dashboard', 'Dashboard'))
    var privateLink = el(menuList, 'a', '', 'account-menu-item')
    privateLink.href = siteRootPrefix() + 'account/index.html'
    privateLink.append(createShieldUserIcon())
    el(privateLink, 'span', t('Area privata', 'Private account'))
    el(shell, 'div', '', 'account-menu-divider')

    // Quietly refresh reputation & avatar
    function applyReputation(rep) {
      avatar.className = 'avatar-ring is-lg ' + rep.ring
      badgePill.textContent = 'Lv. ' + rep.level + ' · ' + rep.xp + ' XP'
    }
    applyReputation(initialRep)

    apiFetch('/api/reputation/me', { method: 'GET' })
      .then(function (out) {
        if (!out || !out.res || !out.res.ok || !out.data) return
        var current = readSession()
        if (!current || userHandle(current) !== handle) return
        var rep = normalizeReputation(out.data)
        cachedRep = rep
        cachedRepKey = handle
        applyReputation(rep)
        updateTrigger()
      })
      .catch(function () {})

    renderLearningProfile(shell)

    // Compact cloud sync controls
    var syncSec = el(shell, 'div', '', 'account-section')
    el(syncSec, 'h3', msg('syncHeading'))
    var syncNoteText = t(
      'Sincronizzazione automatica attiva quando sei connesso.',
      'Automatic cloud sync is active while signed in.'
    )
    var lastSync = readLastSync()
    if (lastSync) {
      syncNoteText += ' ' + t('Ultima sincronizzazione: ' + lastSync + '.', 'Last synced: ' + lastSync + '.')
    }
    el(syncSec, 'p', syncNoteText, 'account-note')
    var syncActions = el(syncSec, 'div', '', 'account-actions')
    var pushBtn = el(syncActions, 'button', msg('syncNow'), 'primary')
    pushBtn.type = 'button'
    var pullBtn = el(syncActions, 'button', msg('syncRestore'), '')
    pullBtn.type = 'button'
    var syncStatus = el(syncSec, 'p', '', 'account-status')
    syncStatus.setAttribute('role', 'status')
    syncStatus.dataset.cloudSyncStatus = 'true'
    if (syncFailure) setStatus(syncStatus, syncFailure, 'error')

    pushBtn.onclick = async function () {
      pushBtn.disabled = true
      pullBtn.disabled = true
      setStatus(syncStatus, t('Invio progressi…', 'Syncing progress…'), '')
      try {
        var out = await sendProgress()
        if (!out) return
        var progress = collectProgressKeys()
        if (!out.res.ok) {
          if (out.res.status === 401) {
            clearSession()
            renderDialog()
            return
          }
          setStatus(
            syncStatus,
            out.res.status === 409 ? conflictMessage() : (out.data && out.data.error) || unreachableMessage(),
            'error'
          )
          return
        }
        setStatus(
          syncStatus,
          t(
            'Progressi sincronizzati (' + Object.keys(progress).length + ' chiavi).',
            'Progress synced (' + Object.keys(progress).length + ' keys).'
          ),
          'ok'
        )
      } catch (err) {
        setStatus(syncStatus, unreachableMessage(), 'error')
      } finally {
        pushBtn.disabled = false
        pullBtn.disabled = false
      }
    }

    pullBtn.onclick = async function () {
      pushBtn.disabled = true
      pullBtn.disabled = true
      setStatus(syncStatus, t('Recupero dal cloud…', 'Restoring from cloud…'), '')
      var restoreToken = (readSession() || {}).token
      try {
        var out = await apiFetch('/api/me/progress', { method: 'GET' })
        if ((readSession() || {}).token !== restoreToken) return
        if (!out.res.ok) {
          if (out.res.status === 401) {
            clearSession()
            renderDialog()
            return
          }
          setStatus(
            syncStatus,
            (out.data && out.data.error) || unreachableMessage(),
            'error'
          )
          return
        }
        var restored = restoreProgressKeys(out.data)
        if (!cloudMatchesLocal(out.data) && out.data && Object.prototype.hasOwnProperty.call(out.data, 'updated_at')) {
          setSyncFailure(conflictMessage())
          return
        }
        rememberRevision(restoreToken, out.data)
        setSyncFailure('')
        recordLastSync()
        setStatus(
          syncStatus,
          t(
            'Ripristinate ' + restored + ' chiavi. Ricarica la pagina per aggiornare la vista.',
            'Restored ' + restored + ' keys. Reload the page to refresh the view.'
          ),
          'ok'
        )
      } catch (err) {
        setStatus(syncStatus, unreachableMessage(), 'error')
      } finally {
        pushBtn.disabled = false
        pullBtn.disabled = false
      }
    }

    // Personal LLM / Codex Connector (available to ALL registered users, including student)
    var codexSec = el(shell, 'details', '', 'account-section')
    el(codexSec, 'summary', t('Connetti il tuo LLM (Codex / AI)', 'Connect your LLM (Codex / AI)'))
    el(
      codexSec,
      'small',
      t(
        'Genera un token personale (pg_pat_...) per collegare Codex, Claude o ChatGPT: traduce e invia contributi CC BY 4.0 attribuiti al tuo account, sempre soggetti ad approvazione.',
        'Generate a personal token (pg_pat_...) to connect Codex, Claude, or ChatGPT: translates and submits CC BY 4.0 contributions credited to your account, pending community and teacher approval.'
      )
    )
    el(codexSec, 'code', 'Authorization: Bearer ${POLIGLOTTA_TOKEN}').dir = 'ltr'
    var codexName = el(codexSec, 'input')
    codexName.type = 'text'
    codexName.placeholder = t('es. codex-laptop', 'e.g. codex-laptop')
    codexName.maxLength = 60
    codexName.style.marginTop = '0.5rem'
    var codexActions = el(codexSec, 'div', '', 'account-actions')
    var codexCreateBtn = el(codexActions, 'button', t('Genera token personale', 'Create personal token'), 'primary')
    codexCreateBtn.type = 'button'
    var codexPromptBtn = el(codexActions, 'button', t('Copia prompt Codex', 'Copy Codex prompt'), '')
    codexPromptBtn.type = 'button'
    var codexOut = el(codexSec, 'div', '', 'account-status')
    codexOut.setAttribute('role', 'status')
    var codexList = el(codexSec, 'div', '', 'account-note')

    async function refreshPersonalTokens() {
      codexList.replaceChildren()
      try {
        var r = await apiFetch('/api/me/contrib-tokens', { method: 'GET' })
        if (!r.res.ok || !r.data || !Array.isArray(r.data.tokens)) return
        var active = r.data.tokens.filter(function (tk) { return !tk.revoked_at })
        if (!active.length) return
        el(codexList, 'small', t('Token attivi:', 'Active tokens:'))
        active.forEach(function (tk) {
          var row = el(codexList, 'div', tk.name + ' ')
          row.style.marginTop = '0.25rem'
          var used = tk.last_used_at ? new Date(tk.last_used_at).toLocaleString(uiLangCode()) : msg('never')
          el(row, 'small', msg('lastUsed') + ' · ' + used + ' ')
          var rev = el(row, 'button', t('Revoca', 'Revoke'), 'account-mini-btn')
          rev.type = 'button'
          rev.onclick = async function () {
            rev.disabled = true
            try {
              await apiFetch('/api/me/contrib-tokens/' + encodeURIComponent(tk.id) + '/revoke', { method: 'POST' })
              await refreshPersonalTokens()
            } finally {
              rev.disabled = false
            }
          }
        })
      } catch (e) {}
    }

    codexSec.ontoggle = function () { if (codexSec.open) refreshPersonalTokens() }
    codexCreateBtn.onclick = async function () {
      codexCreateBtn.disabled = true
      try {
        var r = await apiFetch('/api/me/contrib-token', {
          method: 'POST',
          body: { name: codexName.value.trim() || undefined },
        })
        if (!r.res.ok || !r.data || !r.data.token) {
          setStatus(codexOut, (r.data && r.data.error) || unreachableMessage(), 'error')
          return
        }
        codexOut.replaceChildren()
        var codeEl = el(codexOut, 'code', r.data.token)
        codeEl.style.display = 'block'
        codeEl.style.wordBreak = 'break-all'
        codeEl.style.margin = '0.4rem 0'
        var copyTok = el(codexOut, 'button', t('Copia token', 'Copy token'), 'account-mini-btn')
        copyTok.type = 'button'
        copyTok.onclick = function () {
          navigator.clipboard?.writeText(r.data.token)
          copyTok.textContent = msg('copied')
        }
        setStatus(el(codexOut, 'small', ''), t('Mostrato una sola volta. Usalo come POLIGLOTTA_TOKEN (Bearer).', 'Shown once. Use it as POLIGLOTTA_TOKEN (Bearer).'), 'ok')
        codexName.value = ''
        await refreshPersonalTokens()
      } catch (e) {
        setStatus(codexOut, unreachableMessage(), 'error')
      } finally {
        codexCreateBtn.disabled = false
      }
    }
    codexPromptBtn.onclick = function () {
      var apiBase = getApiBase()
      var promptText =
        'Read ' + apiBase + '/api/contrib/guide. ' +
        'Authenticate with POLIGLOTTA_TOKEN (Bearer pg_pat_...) from my environment. ' +
        'Fetch open tasks from GET ' + apiBase + '/api/contrib/tasks?locale=es, ' +
        'produce original accurate CC-BY-4.0 translations preserving placeholders (___), ' +
        'and submit batches to POST ' + apiBase + '/api/contrib/submit with provenance {original_work:true, ai_assisted:true, tool_name:"codex", attribution_note:"..."}.'
      navigator.clipboard?.writeText(promptText).then(function () {
        setStatus(codexOut, t('Prompt copiato negli appunti.', 'Prompt copied to clipboard.'), 'ok')
      }).catch(function () {
        setStatus(codexOut, promptText, '')
      })
    }

    // Community Crowd-Vote UI (available to ALL signed-in users)
    var crowdSec = el(shell, 'details', '', 'account-section account-crowd-box')
    el(crowdSec, 'summary', msg('crowdHeading'))
    el(
      crowdSec,
      'small',
      t(
        'Aiuta a valutare i contributi in attesa con il tuo voto.',
        'Help evaluate pending contributions with your vote.'
      ),
      'account-hint'
    )
    var crowdToolbar = el(crowdSec, 'div', '', 'account-actions')
    var crowdRefreshBtn = el(crowdToolbar, 'button', msg('crowdRefresh'), 'account-mini-btn')
    crowdRefreshBtn.type = 'button'
    var crowdStatus = el(crowdSec, 'p', '', 'account-status')
    crowdStatus.setAttribute('role', 'status')
    var crowdList = el(crowdSec, 'div', '', 'account-crowd-list')
    var crowdSeq = 0

    function firstFieldSnippet(fields) {
      if (!fields || typeof fields !== 'object') return ''
      var keys = Object.keys(fields)
      for (var i = 0; i < keys.length; i++) {
        var val = fields[keys[i]]
        if (val === null || val === undefined) continue
        var text = typeof val === 'string'
          ? val
          : (typeof val === 'number' || typeof val === 'boolean' ? String(val) : '')
        if (!text) {
          try { text = JSON.stringify(val) } catch (e) { text = String(val) }
        }
        var trimmed = text.replace(/\s+/g, ' ').trim()
        if (!trimmed) continue
        return trimmed.length > 140 ? trimmed.slice(0, 139) + '…' : trimmed
      }
      return ''
    }

    function renderCrowdItems(items) {
      crowdList.replaceChildren()
      if (!items.length) {
        el(
          crowdList,
          'small',
          msg('crowdEmpty'),
          'account-hint'
        )
        return
      }
      items.forEach(function (sub) {
        var card = el(crowdList, 'div', '', 'account-section')
        card.style.marginTop = '0.5rem'

        var metaRow = el(card, 'div', '', 'account-rep-badges')
        var metaParts = []
        if (sub.target_id) metaParts.push(String(sub.target_id))
        var courseLevel = [
          sub.course ? String(sub.course).toUpperCase() : '',
          sub.level ? String(sub.level).toUpperCase() : '',
        ].filter(Boolean).join(' ')
        if (courseLevel) metaParts.push(courseLevel)
        if (sub.source_locale || sub.target_locale) {
          metaParts.push((sub.source_locale || '?') + ' → ' + (sub.target_locale || '?'))
        }
        el(metaRow, 'strong', metaParts.join(' · ') || String(sub.id || ''))

        var pillRow = el(card, 'div', '', 'account-rep-badges')
        pillRow.style.marginTop = '0.25rem'
        var ccOk = sub.cc_status === 'verified'
        var ccPill = el(
          pillRow,
          'span',
          ccOk
            ? t('CC BY 4.0 · Verificata', 'CC BY 4.0 · Verified')
            : t('CC BY 4.0 · Da verificare', 'CC BY 4.0 · Check'),
          ccOk ? 'level-badge-pill' : 'account-role-badge'
        )
        if (!ccOk && sub.cc_status) ccPill.title = String(sub.cc_status)

        var aiLabel = sub.ai_assisted
          ? (sub.tool_name ? 'AI · ' + String(sub.tool_name) : 'AI')
          : t('Umano', 'Human')
        el(pillRow, 'span', aiLabel, 'account-role-badge')

        var snippet = firstFieldSnippet(sub.fields)
        if (snippet) {
          var snippetEl = el(card, 'p', snippet, 'account-hint')
          snippetEl.style.margin = '0.35rem 0'
        }

        var voteRow = el(card, 'div', '', 'account-actions')
        var approveBtn = el(voteRow, 'button', msg('crowdApprove'), 'account-mini-btn')
        approveBtn.type = 'button'
        var rejectBtn = el(voteRow, 'button', msg('crowdReject'), 'account-mini-btn')
        rejectBtn.type = 'button'

        function sendCrowdVote(vote) {
          approveBtn.disabled = true
          rejectBtn.disabled = true
          setStatus(crowdStatus, t('Invio voto…', 'Sending vote…'), '')
          apiFetch('/api/contrib/submissions/' + encodeURIComponent(String(sub.id)) + '/vote', {
            method: 'POST',
            body: { vote: vote },
          })
            .then(function (out) {
              if (!out || !out.res) {
                setStatus(crowdStatus, unreachableMessage(), 'error')
                approveBtn.disabled = false
                rejectBtn.disabled = false
                return
              }
              if (out.res.status === 401) {
                setStatus(crowdStatus, t('Accesso richiesto. Effettua nuovamente il login.', 'Sign in required. Please sign in again.'), 'error')
                approveBtn.disabled = false
                rejectBtn.disabled = false
                return
              }
              if (out.res.status === 404) {
                setStatus(crowdStatus, t('Coda voti non disponibile al momento.', 'Voting queue is currently unavailable.'), 'error')
                approveBtn.disabled = false
                rejectBtn.disabled = false
                return
              }
              if (!out.res.ok) {
                setStatus(
                  crowdStatus,
                  (out.data && out.data.error) || t('Impossibile inviare il voto.', 'Unable to submit vote.'),
                  'error'
                )
                approveBtn.disabled = false
                rejectBtn.disabled = false
                return
              }
              var feedback = vote === 'approve'
                ? t('Voto registrato (+1).', 'Vote recorded (+1).')
                : t('Voto registrato (-1).', 'Vote recorded (-1).')
              loadCrowdVotes(feedback)
            })
            .catch(function () {
              setStatus(crowdStatus, unreachableMessage(), 'error')
              approveBtn.disabled = false
              rejectBtn.disabled = false
            })
        }

        approveBtn.onclick = function () { sendCrowdVote('approve') }
        rejectBtn.onclick = function () { sendCrowdVote('reject') }
      })
    }

    function loadCrowdVotes(successMsg) {
      var seq = ++crowdSeq
      crowdRefreshBtn.disabled = true
      if (!successMsg) setStatus(crowdStatus, t('Caricamento…', 'Loading…'), '')
      apiFetch('/api/contrib/submissions?status=pending&limit=6', { method: 'GET' })
        .then(function (out) {
          if (seq !== crowdSeq) return
          if (!out || !out.res) {
            crowdList.replaceChildren()
            setStatus(crowdStatus, unreachableMessage(), 'error')
            return
          }
          if (out.res.status === 401) {
            crowdList.replaceChildren()
            setStatus(crowdStatus, t('Accesso richiesto. Effettua nuovamente il login.', 'Sign in required. Please sign in again.'), 'error')
            return
          }
          if (out.res.status === 404) {
            crowdList.replaceChildren()
            setStatus(crowdStatus, t('Coda voti non disponibile al momento.', 'Voting queue is currently unavailable.'), 'error')
            return
          }
          if (!out.res.ok || !out.data) {
            crowdList.replaceChildren()
            setStatus(
              crowdStatus,
              (out.data && out.data.error) || t('Impossibile caricare i contributi.', 'Unable to load contributions.'),
              'error'
            )
            return
          }
          var items = Array.isArray(out.data.submissions) ? out.data.submissions : []
          renderCrowdItems(items)
          if (successMsg) {
            setStatus(crowdStatus, successMsg, 'ok')
          } else {
            setStatus(crowdStatus, '', '')
          }
        })
        .catch(function () {
          if (seq !== crowdSeq) return
          crowdList.replaceChildren()
          setStatus(crowdStatus, unreachableMessage(), 'error')
        })
        .finally(function () {
          if (seq === crowdSeq) crowdRefreshBtn.disabled = false
        })
    }

    crowdRefreshBtn.onclick = function () { loadCrowdVotes() }
    crowdSec.ontoggle = function () { if (crowdSec.open) loadCrowdVotes() }

    // Opt-in public profile section
    var profSec = el(shell, 'form', '', 'account-section account-form')
    el(profSec, 'h3', t('Profilo pubblico (opzionale)', 'Public profile (opt-in)'))

    var checkWrap = el(profSec, 'label', '', 'account-check')
    var publicCheck = el(checkWrap, 'input')
    publicCheck.type = 'checkbox'
    publicCheck.checked = Boolean(user.public_profile)
    el(
      checkWrap,
      'span',
      t('Mostra il mio profilo pubblico', 'Enable opt-in public profile')
    )

    var webLabel = el(profSec, 'label', t('Sito web (https://)', 'Website (https://)'))
    var webInput = el(webLabel, 'input')
    webInput.type = 'url'
    webInput.placeholder = 'https://example.org'
    webInput.value = user.website || ''

    var ghLabel = el(profSec, 'label', 'GitHub (https://)')
    var ghInput = el(ghLabel, 'input')
    ghInput.type = 'url'
    ghInput.placeholder = 'https://github.com/username'
    ghInput.value = user.github || ''

    var liLabel = el(profSec, 'label', 'LinkedIn (https://)')
    var liInput = el(liLabel, 'input')
    liInput.type = 'url'
    liInput.placeholder = 'https://linkedin.com/in/username'
    liInput.value = user.linkedin || ''

    var studying = el(el(profSec,'label',t('Studio · codici ISO','Studying · ISO codes')),'input')
    var known = el(el(profSec,'label',t('Conosco · codici ISO','Known · ISO codes')),'input')
    studying.placeholder='en, de'
    known.placeholder='it, es'
    function codes(input){ return input.value.toLowerCase().split(/[,\s]+/).filter(Boolean) }
    var saveProfBtn = el(profSec, 'button', t('Salva profilo', 'Save profile'), '')
    saveProfBtn.type = 'submit'
    var profStatus = el(profSec, 'p', '', 'account-status')
    profStatus.setAttribute('role', 'status')

    saveProfBtn.disabled=true
    apiFetch('/api/me').then(function(out){
      if(!out.res.ok || !out.data.user) throw Error()
      var me=out.data.user
      if((me.ruoli||[me.ruolo]).includes('contributor')||hasStaffRole(me)){
        var llmSec=el(shell,'details','','account-section')
        el(llmSec,'summary',t('Dona token LLM (Traduzioni)','Donate LLM tokens (Translations)'))
        el(llmSec,'small',t('Genera un token personale limitato a translations:read/write per inviare traduzioni (es. Hindi, Spagnolo) con il tuo LLM. Richiedono sempre approvazione umana.','Generate a personal token scoped to translations:read/write so your LLM can submit translations for human approval.'))
        var llmBtn=el(llmSec,'button',t('Genera token traduttore','Generate translator token'),'account-submit')
        llmBtn.type='button'
        var llmOut=el(llmSec,'div','','account-status')
        llmOut.setAttribute('role','status')
        llmBtn.onclick=async function(){
          llmBtn.disabled=true
          try{
            var tokRes=await apiFetch('/api/me/translator-token',{method:'POST',body:{}})
            if(!tokRes.res.ok||!tokRes.data||!tokRes.data.token){
              setStatus(llmOut,(tokRes.data&&tokRes.data.error)||unreachableMessage(),'error')
              return
            }
            llmOut.replaceChildren()
            var codeEl=el(llmOut,'code',tokRes.data.token)
            codeEl.style.display='block'
            codeEl.style.wordBreak='break-all'
            codeEl.style.margin='0.4rem 0'
            var copyBtn=el(llmOut,'button',t('Copia token','Copy token'),'account-mini-btn')
            copyBtn.type='button'
            copyBtn.onclick=function(){
              navigator.clipboard?.writeText(tokRes.data.token)
              copyBtn.textContent=msg('copied')
            }
            setStatus(el(llmOut,'small',''),t('Conservalo ora: viene mostrato una sola volta. Endpoint: /api/agent/translations','Save it now: shown only once. Endpoint: /api/agent/translations'),'ok')
          }catch(e){
            setStatus(llmOut,unreachableMessage(),'error')
          }finally{
            llmBtn.disabled=false
          }
        }
        shell.insertBefore(llmSec,profSec)
      }
      publicCheck.checked=me.public_profile
      webInput.value=me.website_url||''
      ghInput.value=me.github_url||''
      liInput.value=me.linkedin_url||''
      studying.value=(me.languages?.studying||[]).join(', ')
      known.value=(me.languages?.known||[]).join(', ')
      saveProfBtn.disabled=false
    }).catch(function(){setStatus(profStatus,unreachableMessage(),'error')})
    profSec.onsubmit = async function (e) {
      e.preventDefault()
      var website = webInput.value.trim()
      var github = ghInput.value.trim()
      var linkedin = liInput.value.trim()
      if (!isValidHttpsOrEmpty(website) || !isValidHttpsOrEmpty(github) || !isValidHttpsOrEmpty(linkedin)) {
        setStatus(
          profStatus,
          t('Tutti i link devono iniziare con https://', 'All profile links must start with https://'),
          'error'
        )
        return
      }
      saveProfBtn.disabled = true
      setStatus(profStatus, t('Salvataggio…', 'Saving…'), '')
      try {
        var body = {
          public_profile: publicCheck.checked,
          website_url: website || null,
          github_url: github || null,
          linkedin_url: linkedin || null,
          languages: {studying:codes(studying),known:codes(known)},
        }
        var out = await apiFetch('/api/me/profile', {
          method: 'PUT',
          body: body,
        })
        if (!out.res.ok) {
          if (out.res.status === 401) {
            clearSession()
            renderDialog()
            return
          }
          setStatus(
            profStatus,
            (out.data && out.data.error) || unreachableMessage(),
            'error'
          )
          return
        }
        var updatedUser = Object.assign({}, user, body, (out.data && out.data.user) || {})
        writeSession({ token: session.token, expiresAt: session.expiresAt, user: updatedUser })
        setStatus(profStatus, t('Profilo salvato.', 'Profile saved.'), 'ok')
      } catch (err) {
        setStatus(profStatus, unreachableMessage(), 'error')
      } finally {
        saveProfBtn.disabled = false
      }
    }

    var board=el(shell,'details','','account-section')
    el(board,'summary',t('Classifiche','Leaderboards'))
    var scope=el(board,'select')
    scope.setAttribute('aria-label',t('Corso','Course'))
    el(scope,'option',t('Tutte le lingue','All languages')).value=''
    el(scope,'option','🇬🇧 English').value='en'
    el(scope,'option','🇩🇪 Deutsch · German').value='de'
    var ranking=el(board,'ol')
    scope.onchange=async function(){
      var course=scope.value
      ranking.textContent='…'
      try{
        var response=await apiFetch('/api/leaderboard?course='+course,{auth:false})
        if(course!==scope.value)return
        ranking.replaceChildren()
        for(var member of response.data.leaderboard){
          var item=el(ranking,'li',member.username+' · '+member.contributions+t(' contributi',' contributions')+(course?'':' · '+member.reputation.xp+' XP'))
          if(!course&&member.courses?.length)el(item,'div',t('Ha contribuito','Contributed')+' ('+member.courses.length+') · '+member.courses.join(', ').toUpperCase())
          if(member.languages)for(var key of ['studying','known']){
            var names=member.languages[key]
            if(names.length)el(item,'div',(key==='known'?t('Conosce','Knows'):t('Studia','Studies'))+' ('+names.length+') · '+names.join(', ').toUpperCase())
          }
        }
        if(!ranking.children.length)ranking.textContent=t('Nessun profilo','No profiles')
      }catch{ranking.textContent=unreachableMessage()}
    }
    board.ontoggle=function(){if(board.open)scope.onchange()}
    el(shell, 'div', '', 'account-menu-divider')
    var foot = el(shell, 'div', '', 'account-foot')
    var clearLocalWrap = el(foot, 'label', '', 'account-check account-signout-clear')
    var clearLocalCheck = el(clearLocalWrap, 'input')
    clearLocalCheck.type = 'checkbox'
    clearLocalCheck.checked = false
    el(clearLocalWrap, 'span', msg('clearLocalOnSignOut'))
    var signOutBtn = el(foot, 'button', '', 'account-menu-item is-logout account-signout')
    signOutBtn.type = 'button'
    signOutBtn.append(createLogoutIcon())
    el(signOutBtn, 'span', msg('signOut'))
    signOutBtn.onclick = async function () {
      signOutBtn.disabled = true
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' })
      } catch (e) {}
      var shouldClearLocal = clearLocalCheck.checked
      try { localStorage.removeItem('polyglotta.savedContribTokens.v1') } catch (e) {}
      clearSession()
      if (shouldClearLocal) clearLocalStudyProgress()
      dialog.close()
      updateTrigger()
    }
  }

  function positionMenuDropdown() {
    if (!dialog.classList.contains('is-menu')) {
      dialog.style.top = ''
      dialog.style.left = ''
      return
    }
    var rect = trigger.getBoundingClientRect()
    var width = Math.min(336, Math.max(240, window.innerWidth - 24))
    var left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width))
    var top = Math.max(12, Math.min(window.innerHeight - 160, rect.bottom + 8))
    dialog.style.top = Math.round(top) + 'px'
    dialog.style.left = Math.round(left) + 'px'
  }

  function openAccount(tab) {
    if (tab === 'login' || tab === 'register' || tab === 'recover') activeTab = tab
    renderDialog()
    if (!dialog.open) {
      lastOpener = document.activeElement
      dialog.showModal()
    }
    positionMenuDropdown()
  }

  trigger.onclick = function () {
    if (dialog.open && dialog.classList.contains('is-menu')) {
      dialog.close()
      return
    }
    openAccount()
  }
  window.addEventListener('resize', function () {
    if (dialog.open && dialog.classList.contains('is-menu')) positionMenuDropdown()
  })
  window.poliglottaOpenAccount = openAccount
  window.addEventListener('poliglotta:lang', updateTrigger)
  window.addEventListener('poliglotta:progress', scheduleAutoSync)
  window.addEventListener('storage', function (e) {
    if (e.key === SESSION_KEY || e.key === null) updateTrigger()
  })
  updateTrigger()
})()
