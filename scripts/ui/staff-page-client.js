// Unified Role-Gated Staff & Admin Area (/staff/index.html) client.
// Pure DOM APIs only (never injects raw HTML strings). Replaces the duplicate Worker /admin page.
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'

const STAFF_ROLES = new Set(['teacher', 'editor', 'moderator', 'admin'])
const ALL_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin']
const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

const root = document.getElementById('staff-page-root')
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

  function renderAccessNotice(titleText, bodyText, links = []) {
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

  function renderZeroTrustBanner(container, user) {
    const sec = user.security || {}
    const banner = el(container, 'div', '', 'st-security-banner')
    const info = el(banner, 'div', '', 'st-banner-copy')
    const actions = el(banner, 'div', '', 'st-actions')

    if (sec.admin_access_required) {
      if (sec.admin_elevated) {
        banner.classList.add('is-good')
        const until = sec.admin_elevated_until ? new Date(sec.admin_elevated_until).toLocaleString() : ''
        el(info, 'strong', t('Cloudflare Zero Trust verificato', 'Cloudflare Zero Trust verified'))
        el(info, 'small', t('Sessione admin elevata fino a: ', 'Admin session elevated until: ') + until)
      } else {
        banner.classList.add('is-warn')
        el(info, 'strong', t('Verifica Cloudflare Zero Trust richiesta per azioni admin', 'Cloudflare Zero Trust required for admin actions'))
        el(info, 'small', t('Puoi consultare le sezioni, ma cambi ruolo, inviti, token agenti e rollback richiedono il pass Zero Trust.', 'Read views work now; role changes, invites, agent tokens, and rollbacks require Zero Trust elevation.'))
        const elevBtn = el(actions, 'button', t('Verifica Cloudflare Zero Trust →', 'Verify Cloudflare Zero Trust →'), 'st-btn is-primary')
        elevBtn.type = 'button'
        elevBtn.onclick = async () => {
          elevBtn.disabled = true
          try {
            const out = await api('/api/auth/admin-elevate/start', { method: 'POST' })
            if (out.ok && out.data?.elevate_url) {
              location.assign(out.data.elevate_url)
            } else {
              el(info, 'small', out.data?.error || t('Impossibile avviare la verifica.', 'Unable to start verification.'))
            }
          } finally {
            elevBtn.disabled = false
          }
        }
      }
    } else {
      el(info, 'strong', t('Protezione admin locale / RBAC', 'Admin protection: RBAC active'))
      el(info, 'small', t('Per abilitare Cloudflare Zero Trust imposta CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD e ADMIN_ACCESS_EMAIL sul Worker.', 'To enable Cloudflare Zero Trust, configure CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD, and ADMIN_ACCESS_EMAIL on the Worker.'))
    }

    if (!sec.totp_enabled) {
      const totpLink = el(actions, 'a', t('Attiva 2FA (TOTP)', 'Enable 2FA (TOTP)'), 'st-btn')
      totpLink.href = '../account/index.html'
    }
  }

  function buildReviewTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('Revisione linguistica', 'Linguistic review'))
    el(card, 'p', t('Copertura e confidenza ponderata media delle schede pubblicate per livello CEFR.', 'Coverage and average weighted confidence across published CEFR levels.'))

    const filterRow = el(card, 'div', '', 'st-inline')
    const courseLbl = el(filterRow, 'label', t('Corso', 'Course'))
    const courseSel = el(courseLbl, 'select')
    for (const [val, txt] of [['', t('Tutte le lingue', 'All languages')], ['en', 'English'], ['de', 'Deutsch']]) {
      const opt = el(courseSel, 'option', txt)
      opt.value = val
    }
    const levelLbl = el(filterRow, 'label', t('Livello', 'Level'))
    const levelSel = el(levelLbl, 'select')
    levelSel.id = 'queue-level'
    for (const val of ['', ...CEFR_LEVELS, 'unknown']) {
      const opt = el(levelSel, 'option', val || t('Tutti i livelli', 'All levels'))
      opt.value = val
    }
    const refreshBtn = el(filterRow, 'button', t('Aggiorna coda', 'Refresh queue'), 'st-btn is-primary')
    refreshBtn.type = 'button'

    const levelGrid = el(card, 'div', '', 'review-level-grid')
    levelGrid.id = 'review-level-grid'
    const metrics = el(card, 'p', '', 'st-status')
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')

    async function loadQueue() {
      setStatus(status, t('Caricamento…', 'Loading…'))
      levelGrid.replaceChildren()
      list.replaceChildren()
      const qs = new URLSearchParams()
      if (courseSel.value) qs.set('course', courseSel.value)
      if (levelSel.value) qs.set('level', levelSel.value)
      const out = await api('/api/review/queue' + (qs.toString() ? '?' + qs.toString() : ''))
      if (!out.ok) {
        setStatus(status, out.data?.error || t('Coda non disponibile.', 'Queue unavailable.'), 'error')
        return
      }
      const items = Array.isArray(out.data?.items) ? out.data.items : Array.isArray(out.data?.queue) ? out.data.queue : []
      const reviewed = items.filter((it) => Number(it.correct_verdicts || 0) + Number(it.wrong_verdicts || 0) > 0).length
      const pct = items.length ? Math.round((reviewed / items.length) * 100) : 0
      metrics.textContent = t('Copertura revisione della coda: ', 'Queue review coverage: ') + `${reviewed}/${items.length} (${pct}%)`

      for (const lvl of CEFR_LEVELS) {
        const sub = items.filter((it) => String(it.level || '').toUpperCase() === lvl)
        const box = el(levelGrid, 'button', '', 'review-level-card')
        box.type = 'button'
        box.dataset.level = lvl.toLowerCase()
        box.setAttribute('aria-pressed', String(levelSel.value === lvl))
        el(box, 'strong', lvl)
        el(box, 'small', `${sub.length} ${t('elementi', 'items')}`)
        box.onclick = () => {
          levelSel.value = levelSel.value === lvl ? '' : lvl
          loadQueue()
        }
      }

      setStatus(status, '')
      if (!items.length) {
        el(list, 'p', t('Nessun elemento nella coda per questo filtro.', 'No queued items for this filter.'), 'st-muted')
        return
      }
      for (const item of items.slice(0, 50)) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', item.record_id || item.id || '?')
        el(row, 'small', `${item.level || '—'} · ${t('Voti', 'Votes')}: ${item.votes || 0} · ${t('Confidenza', 'Confidence')}: ${Math.round((Number(item.confidence ?? 0.5)) * 100)}%`, 'st-muted')
      }
    }

    refreshBtn.onclick = loadQueue
    courseSel.onchange = loadQueue
    levelSel.onchange = loadQueue
    loadQueue()
  }

  function buildProposalsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('Proposte', 'Proposals'))
    const btn = el(card, 'button', t('Aggiorna elenco', 'Refresh list'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/proposals')
      if (!out.ok) { setStatus(status, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
      const rows = Array.isArray(out.data?.proposals) ? out.data.proposals : Array.isArray(out.data) ? out.data : []
      if (!rows.length) { el(list, 'p', t('Nessuna proposta in attesa.', 'No pending proposals.'), 'st-muted'); return }
      for (const p of rows) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${p.item_slug || p.id} · ${p.tipo || ''} (${p.status || ''})`)
        const acts = el(row, 'div', '', 'st-actions')
        if (p.status === 'pending') {
          const ap = el(acts, 'button', t('Approva', 'Approve'), 'st-btn is-primary')
          ap.type = 'button'
          ap.onclick = async () => { await api(`/api/proposals/${encodeURIComponent(p.id)}/approve`, { method: 'POST' }); load() }
          const rj = el(acts, 'button', t('Rifiuta', 'Reject'), 'st-btn')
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
    el(card, 'h2', t('Contributi API & Comunità', 'API & Community Contributions'))
    const btn = el(card, 'button', t('Aggiorna contributi', 'Refresh submissions'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/contrib/submissions')
      if (!out.ok) { setStatus(status, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
      const rows = Array.isArray(out.data?.submissions) ? out.data.submissions : []
      if (!rows.length) { el(list, 'p', t('Nessun contributo in coda.', 'No submissions in queue.'), 'st-muted'); return }
      for (const s of rows.slice(0, 50)) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${s.target_id} · ${s.course}/${s.level} → ${s.target_locale} (${s.status})`)
        el(row, 'small', `${t('Licenza', 'License')}: ${s.license} · CC: ${s.cc_status} · +${s.votes_up || 0}/-${s.votes_down || 0}`, 'st-muted')
        if (s.status === 'pending' || s.status === 'crowd_ready') {
          const acts = el(row, 'div', '', 'st-actions')
          for (const [dec, label] of [['approve', t('Approva', 'Approve')], ['reject', t('Rifiuta', 'Reject')]]) {
            const db = el(acts, 'button', label, 'st-btn' + (dec === 'approve' ? ' is-primary' : ''))
            db.type = 'button'
            db.onclick = async () => {
              const r = await api(`/api/contrib/submissions/${encodeURIComponent(s.id)}/decision`, {
                method: 'POST',
                body: { decision: dec },
              })
              if (!r.ok) setStatus(status, r.data?.error || t('Errore decisione.', 'Decision failed.'), 'error')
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
    el(card, 'h2', t('Segnalazioni', 'Reports'))
    const btn = el(card, 'button', t('Aggiorna segnalazioni', 'Refresh reports'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const out = await api('/api/reports')
      if (!out.ok) { setStatus(status, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
      const rows = Array.isArray(out.data?.reports) ? out.data.reports : Array.isArray(out.data) ? out.data : []
      if (!rows.length) { el(list, 'p', t('Nessuna segnalazione aperta.', 'No open reports.'), 'st-muted'); return }
      for (const r of rows) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${r.domanda_id} (${r.status})`)
        el(row, 'p', r.messaggio)
        if (r.status === 'open') {
          const resBtn = el(row, 'button', t('Segna come risolta', 'Mark resolved'), 'st-btn')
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
    el(card, 'h2', t('Utenti & Ruoli', 'Users & Roles'))
    const bar = el(card, 'form', '', 'st-inline')
    const qInp = el(bar, 'input')
    qInp.type = 'search'
    qInp.placeholder = t('Cerca username o email…', 'Search username or email…')
    const searchBtn = el(bar, 'button', t('Cerca', 'Search'), 'st-btn is-primary')
    searchBtn.type = 'submit'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')

    async function load() {
      list.replaceChildren()
      const qs = qInp.value.trim() ? '?q=' + encodeURIComponent(qInp.value.trim()) : ''
      const out = await api('/api/admin/users' + qs)
      if (!out.ok) { setStatus(status, out.data?.error || t('Errore.', 'Error.'), 'error'); return }
      const rows = Array.isArray(out.data?.users) ? out.data.users : []
      if (!rows.length) { el(list, 'p', t('Nessun utente trovato.', 'No users found.'), 'st-muted'); return }
      for (const u of rows) {
        const row = el(list, 'div', '', 'st-row')
        const head = el(row, 'div', '', 'st-inline')
        el(head, 'strong', u.username ? `@${u.username}` : u.email)
        el(head, 'small', `${u.email} · Lv.${u.level || 1} · ${u.xp || 0} XP${u.suspended ? ' · SOSPESO' : ''}`, 'st-muted')

        if (isAdmin) {
          const fieldset = el(row, 'fieldset', '', 'st-role-select')
          el(fieldset, 'legend', t('Ruoli assegnati', 'Assigned roles'))
          const current = new Set(Array.isArray(u.ruoli) ? u.ruoli : [u.ruolo])
          const checks = []
          for (const r of ALL_ROLES) {
            const chip = el(fieldset, 'label', '', 'st-role-chip')
            const cb = el(chip, 'input')
            cb.type = 'checkbox'
            cb.value = r
            cb.checked = current.has(r)
            el(chip, 'span', r)
            checks.push(cb)
          }
          const acts = el(row, 'div', '', 'st-actions')
          const saveBtn = el(acts, 'button', t('Salva ruoli', 'Save roles'), 'st-btn is-primary')
          saveBtn.type = 'button'
          saveBtn.onclick = async () => {
            const selected = checks.filter((c) => c.checked).map((c) => c.value)
            const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}/role`, {
              method: 'POST',
              body: { ruoli: selected },
            })
            if (!r.ok) {
              setStatus(status, r.data?.error || t('Errore aggiornamento ruoli.', 'Role update failed.'), 'error')
            } else {
              setStatus(status, t('Ruoli aggiornati.', 'Roles updated.'), 'ok')
              load()
            }
          }
          if (u.ruolo !== 'admin') {
            const delBtn = el(acts, 'button', t('Elimina', 'Delete'), 'st-btn is-danger')
            delBtn.type = 'button'
            delBtn.onclick = async () => {
              const r = await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE' })
              if (!r.ok) setStatus(status, r.data?.error || t('Eliminazione fallita.', 'Delete failed.'), 'error')
              else load()
            }
          }
        }
      }
    }

    bar.onsubmit = (e) => { e.preventDefault(); load() }
    load()
  }

  function buildInvitesAndTokensTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('Inviti Editor & Token Agenti', 'Editor Invites & Agent Tokens'))
    const status = el(card, 'p', '', 'st-status')

    const invRow = el(card, 'div', '', 'st-actions')
    const invBtn = el(invRow, 'button', t('Genera codice invito Editor', 'Generate Editor invite'), 'st-btn is-primary')
    invBtn.type = 'button'
    const invOut = el(card, 'code', '', 'st-code')
    invOut.hidden = true
    invBtn.onclick = async () => {
      const r = await api('/api/auth/invite', { method: 'POST', body: { ruolo: 'editor' } })
      if (!r.ok) { setStatus(status, r.data?.error || t('Errore.', 'Error.'), 'error'); return }
      invOut.hidden = false
      invOut.textContent = r.data.code
    }

    el(card, 'h3', t('Token agenti revisori (pg_agent_…)', 'Reviewer agent tokens (pg_agent_…)'))
    const tokForm = el(card, 'form', '', 'st-inline')
    const tokName = el(tokForm, 'input')
    tokName.type = 'text'
    tokName.required = true
    tokName.placeholder = 'reviewer-01'
    const tokBtn = el(tokForm, 'button', t('Crea token', 'Create token'), 'st-btn is-primary')
    tokBtn.type = 'submit'
    const tokSecret = el(card, 'code', '', 'st-code')
    tokSecret.hidden = true
    const tokList = el(card, 'div', '', 'st-list')

    async function loadTokens() {
      tokList.replaceChildren()
      const r = await api('/api/admin/agent-tokens')
      if (!r.ok) return
      for (const tk of r.data?.tokens || []) {
        const row = el(tokList, 'div', '', 'st-row')
        el(row, 'strong', `${tk.name}${tk.revoked_at ? ' (REVOCATO)' : ''}`)
        el(row, 'small', tk.scopes || '', 'st-muted')
        if (!tk.revoked_at) {
          const rev = el(row, 'button', t('Revoca', 'Revoke'), 'st-btn')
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
      const r = await api('/api/admin/agent-tokens', { method: 'POST', body: { name: tokName.value.trim() } })
      if (!r.ok) { setStatus(status, r.data?.error || t('Errore.', 'Error.'), 'error'); return }
      tokName.value = ''
      tokSecret.hidden = false
      tokSecret.textContent = r.data.token
      loadTokens()
    }
    loadTokens()
  }

  function buildRevisionsTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('Revisioni & Rollback', 'Revisions & Rollback'))
    const btn = el(card, 'button', t('Aggiorna revisioni', 'Refresh revisions'), 'st-btn is-primary')
    btn.type = 'button'
    const status = el(card, 'p', '', 'st-status')
    const list = el(card, 'div', '', 'st-list')
    async function load() {
      list.replaceChildren()
      const r = await api('/api/revisions')
      if (!r.ok) { setStatus(status, r.data?.error || t('Errore.', 'Error.'), 'error'); return }
      const rows = Array.isArray(r.data?.revisions) ? r.data.revisions : []
      if (!rows.length) { el(list, 'p', t('Nessuna revisione.', 'No revisions.'), 'st-muted'); return }
      for (const rev of rows.slice(0, 50)) {
        const row = el(list, 'div', '', 'st-row')
        el(row, 'strong', `${rev.item_slug} (${rev.tipo})`)
        el(row, 'small', `${rev.created_at || ''}${rev.reverted_at ? ' · REVERTED' : ''}`, 'st-muted')
        if (!rev.reverted_at) {
          const rb = el(row, 'button', t('Rollback', 'Rollback'), 'st-btn')
          rb.type = 'button'
          rb.onclick = async () => {
            const out = await api(`/api/revisions/${encodeURIComponent(rev.id)}/rollback`, {
              method: 'POST',
              body: { reason: 'Admin rollback via /staff/' },
            })
            if (!out.ok) setStatus(status, out.data?.error || t('Errore rollback.', 'Rollback failed.'), 'error')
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
    el(card, 'h2', t('Guida redazione & staff', 'Editorial & staff guide'))
    el(card, 'p', t('Ogni sezione visibile dipende dai ruoli assegnati al tuo account. I permessi sono sempre verificati anche lato server su ogni endpoint API.', 'Every visible section reflects the roles assigned to your account. Permissions are always enforced server-side on every API endpoint.'))
    el(card, 'p', t('Per azioni amministrative sensibili (ruoli, eliminazione utenti, inviti, token agenti e rollback) è attiva la verifica aggiuntiva Cloudflare Zero Trust Access riservata al solo account admin.', 'Sensitive admin actions (roles, user deletion, invites, agent tokens, and rollbacks) enforce an additional Cloudflare Zero Trust Access check reserved for the sole admin account.'))
  }

  function renderStaffShell(user) {
    root.replaceChildren()
    const roles = Array.isArray(user.ruoli) ? user.ruoli : [user.ruolo]
    const isAdmin = roles.includes('admin')

    const hero = el(root, 'section', '', 'st-hero')
    el(hero, 'h1', t('Area Staff & Redazione', 'Staff & Editorial Area'))
    const metaRow = el(hero, 'div', '', 'st-actions')
    el(metaRow, 'span', user.username ? '@' + user.username : user.email, 'st-pill')
    for (const r of roles) el(metaRow, 'span', r, 'st-pill is-accent')
    const acctLink = el(metaRow, 'a', t('Area privata & 2FA', 'Private account & 2FA'), 'st-btn')
    acctLink.href = '../account/index.html'

    if (isAdmin) renderZeroTrustBanner(root, user)

    const availableTabs = []
    if (hasAny(roles, ['teacher', 'editor', 'admin'])) {
      availableTabs.push(['review', t('Revisione linguistica', 'Linguistic review'), buildReviewTab])
      availableTabs.push(['proposals', t('Proposte', 'Proposals'), buildProposalsTab])
    }
    if (hasAny(roles, ['teacher', 'editor', 'moderator', 'admin'])) {
      availableTabs.push(['contrib', t('Contributi API', 'API Contributions'), buildContributionsTab])
    }
    if (hasAny(roles, ['moderator', 'admin'])) {
      availableTabs.push(['reports', t('Segnalazioni', 'Reports'), buildReportsTab])
      availableTabs.push(['users', t('Utenti & Ruoli', 'Users & Roles'), (h) => buildUsersTab(h, isAdmin)])
    }
    if (isAdmin) {
      availableTabs.push(['revisions', t('Revisioni & Rollback', 'Revisions & Rollback'), buildRevisionsTab])
      availableTabs.push(['invites', t('Inviti & Token', 'Invites & Tokens'), buildInvitesAndTokensTab])
    }
    availableTabs.push(['guide', t('Guida', 'Guide'), buildGuideTab])

    const tabBar = el(root, 'nav', '', 'st-tabs')
    const tabHost = el(root, 'div')
    const btns = {}

    function activate(key) {
      for (const [k, b] of Object.entries(btns)) b.classList.toggle('is-active', k === key)
      tabHost.replaceChildren()
      const found = availableTabs.find((d) => d[0] === key)
      if (found) found[2](tabHost)
    }

    for (const [key, label] of availableTabs) {
      const b = el(tabBar, 'button', label, 'st-tab')
      b.type = 'button'
      b.onclick = () => activate(key)
      btns[key] = b
    }

    activate(availableTabs[0][0])
  }

  async function boot() {
    const session = readCloudSession()
    if (!session) {
      renderAccessNotice(
        t('Accesso richiesto', 'Sign in required'),
        t('Accedi con il tuo account Poliglotta per aprire gli strumenti staff assegnati al tuo ruolo.', 'Sign in with your Poliglotta account to open the staff tools assigned to your role.'),
        [
          [t('Vai all’accesso →', 'Go to Sign in →'), '../account/index.html?next=staff', true],
          [t('Accesso Admin (Zero Trust) →', 'Admin Sign in (Zero Trust) →'), getApiOrigin() + '/api/auth/admin-elevate?mode=login', false],
          [t('Pagina iniziale', 'Home'), '../index.html', false],
        ],
      )
      return
    }
    root.replaceChildren()
    el(root, 'p', t('Verifica permessi in corso…', 'Verifying permissions…'), 'st-muted')
    try {
      const out = await api('/api/me')
      if (!out.ok || !out.data?.user) {
        localStorage.removeItem(STORAGE_KEYS.session)
        renderAccessNotice(
          t('Sessione scaduta', 'Session expired'),
          t('Accedi di nuovo per continuare.', 'Please sign in again to continue.'),
          [[t('Accedi', 'Sign in'), '../account/index.html?next=staff', true]],
        )
        return
      }
      const user = out.data.user
      const roles = Array.isArray(user.ruoli) ? user.ruoli : [user.ruolo]
      if (!roles.some((r) => STAFF_ROLES.has(String(r || '').toLowerCase()))) {
        renderAccessNotice(
          t('Accesso riservato allo staff', 'Staff access only'),
          t('Il tuo account ha ruolo studente/contributore. Questa area è riservata a docenti, editor, moderatori e amministratori.', 'Your account is a learner/contributor account. This area is restricted to teachers, editors, moderators, and administrators.'),
          [
            [t('Apri Area privata', 'Open Private account'), '../account/index.html', true],
            [t('Torna alla home', 'Back to Home'), '../index.html', false],
          ],
        )
        return
      }
      renderStaffShell(user)
    } catch {
      renderAccessNotice(
        t('API non raggiungibile', 'API unreachable'),
        t('Impossibile verificare i permessi in questo momento.', 'Unable to verify permissions right now.'),
        [[t('Riprova', 'Retry'), './index.html', true]],
      )
    }
  }

  window.addEventListener('poliglotta:language', (e) => {
    lang = String(e.detail || 'it').toLowerCase().startsWith('it') ? 'it' : 'en'
    boot()
  })

  boot()
}
