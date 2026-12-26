// Unified Role-Gated Dashboard Hub (/staff/index.html) client.
// Pure DOM APIs only. Every authenticated user lands here and sees cards for their role.
import { getApiOrigin, readCloudSession, STORAGE_KEYS } from './storage.js'

const ALL_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin']
const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const SVG_NS = 'http://www.w3.org/2000/svg'

const ICONS = {
  back: ['M19 12H5', 'm12 19-7-7 7-7'],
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
}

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

  function renderHeaderActions(signedIn) {
    const host = document.getElementById('dash-header-end')
    if (!host) return
    host.replaceChildren()
    const study = el(host, 'a', '', 'dash-header-btn')
    study.href = '../index.html'
    study.append(makeIcon('back'))
    el(study, 'span', t('Torna allo studio', 'Back to studio'))
    if (signedIn) {
      const logout = el(host, 'button', '', 'dash-header-btn is-logout')
      logout.type = 'button'
      logout.append(makeIcon('logout'))
      el(logout, 'span', t('Esci', 'Sign out'))
      logout.onclick = async () => {
        logout.disabled = true
        try { await api('/api/auth/logout', { method: 'POST' }) } catch {}
        try {
          localStorage.removeItem(STORAGE_KEYS.session)
          sessionStorage.removeItem('polyglotta.cloudRevision')
        } catch {}
        location.assign('../account/index.html')
      }
    }
  }

  function setHeaderCrumbs(sectionLabel = '', onHub = null) {
    const host = document.getElementById('shell-crumbs')
    if (!host) return
    host.replaceChildren()
    el(host, 'span', '/', 'crumb').setAttribute('aria-hidden', 'true')
    if (!sectionLabel) {
      const cur = el(host, 'span', 'Dashboard', 'crumb-current')
      cur.setAttribute('aria-current', 'page')
      return
    }
    const dashBtn = el(host, 'button', 'Dashboard', 'crumb-link')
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

  function renderZeroTrustBanner(container, user) {
    const sec = user.security || {}
    const banner = el(container, 'div', '', 'st-security-banner')
    const info = el(banner, 'div', '', 'st-banner-copy')
    const actions = el(banner, 'div', '', 'st-actions')

    if (sec.admin_access_required) {
      if (sec.admin_elevated) {
        banner.classList.add('is-good')
        const until = sec.admin_elevated_until ? new Date(sec.admin_elevated_until).toLocaleString() : ''
        const title = el(info, 'strong')
        title.append(makeIcon('shieldUser'))
        el(title, 'span', t('Cloudflare Zero Trust verificato', 'Cloudflare Zero Trust verified'))
        if (until) el(info, 'small', t('Sessione elevata fino a: ', 'Elevated until: ') + until)
      } else {
        banner.classList.add('is-warn')
        const title = el(info, 'strong')
        title.append(makeIcon('shieldAlert'))
        el(title, 'span', t('Verifica Zero Trust richiesta per azioni admin', 'Zero Trust required for admin actions'))
        const elevBtn = el(actions, 'button', '', 'st-btn is-primary')
        elevBtn.type = 'button'
        elevBtn.append(makeIcon('shieldUser'))
        el(elevBtn, 'span', t('Verifica Zero Trust', 'Verify Zero Trust'))
        elevBtn.onclick = async () => {
          elevBtn.disabled = true
          try {
            const out = await api('/api/auth/zt-start', { method: 'POST' })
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
      const title = el(info, 'strong')
      title.append(makeIcon('shieldUser'))
      el(title, 'span', t('Protezione admin locale / RBAC', 'Admin protection: RBAC active'))
    }

    if (!sec.totp_enabled) {
      const totpLink = el(actions, 'a', '', 'st-btn')
      totpLink.href = '../account/index.html#security'
      totpLink.append(makeIcon('key'))
      el(totpLink, 'span', t('Attiva 2FA', 'Enable 2FA'))
    }
  }

  function buildReviewTab(host) {
    const card = el(host, 'section', '', 'st-card')
    el(card, 'h2', t('Revisione linguistica', 'Linguistic review'))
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
    el(card, 'h2', t('Contributi API', 'API Contributions'))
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
          const acts = el(row, 'div', '', 'st-actions')
          const resBtn = el(acts, 'button', t('Segna come risolta', 'Mark resolved'), 'st-btn')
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
    el(card, 'p', t('Ogni sezione visibile dipende dai ruoli assegnati al tuo account. I permessi sono sempre verificati lato server su ogni endpoint API.', 'Every visible section reflects the roles assigned to your account. Permissions are always enforced server-side on every API endpoint.'))
  }

  let activeUser = null
  let activeTiles = []

  function buildTilesForUser(roles) {
    const isAdmin = roles.includes('admin')
    const isStaff = hasAny(roles, ['teacher', 'editor', 'moderator', 'admin'])
    const tiles = [
      { key: 'account', icon: 'shieldUser', title: t('Area privata', 'Private account'), href: '../account/index.html' },
    ]
    if (!isStaff) {
      tiles.push({ key: 'contribute', icon: 'contrib', title: t('Contribuisci', 'Contribute'), href: '../contribute/index.html' })
      return tiles
    }
    if (hasAny(roles, ['teacher', 'editor', 'admin'])) {
      tiles.push({ key: 'review', icon: 'review', title: t('Revisione', 'Review'), render: buildReviewTab })
    }
    if (isAdmin) {
      tiles.push({ key: 'proposals', icon: 'proposals', title: t('Proposte', 'Proposals'), render: buildProposalsTab })
    }
    tiles.push({ key: 'contrib', icon: 'contrib', title: t('Contributi API', 'API Contributions'), render: buildContributionsTab })
    if (hasAny(roles, ['moderator', 'admin'])) {
      tiles.push({ key: 'reports', icon: 'reports', title: t('Segnalazioni', 'Reports'), render: buildReportsTab })
      tiles.push({ key: 'users', icon: 'users', title: t('Utenti', 'Users'), render: (h) => buildUsersTab(h, isAdmin) })
    }
    if (isAdmin) {
      tiles.push({ key: 'revisions', icon: 'revisions', title: t('Revisioni', 'Revisions'), render: buildRevisionsTab })
      tiles.push({ key: 'invites', icon: 'key', title: t('Inviti & Token', 'Invites & Tokens'), render: buildInvitesAndTokensTab })
    }
    tiles.push({ key: 'guide', icon: 'guide', title: t('Guida', 'Guide'), render: buildGuideTab })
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
    el(head, 'h1', 'Dashboard')
    const rolePill = el(head, 'span', '', 'dash-role-pill')
    rolePill.append(makeIcon('badge'))
    el(rolePill, 'span', roles.join(' · '))

    if (isAdmin) renderZeroTrustBanner(root, activeUser)

    const grid = el(root, 'div', '', 'dash-hub-grid')
    for (const tile of activeTiles) {
      if (tile.href) {
        const card = el(grid, 'a', '', 'dash-hub-card')
        card.href = tile.href
        card.append(makeIcon(tile.icon, 'dash-hub-icon'))
        el(card, 'h2', tile.title)
      } else {
        const card = el(grid, 'button', '', 'dash-hub-card')
        card.type = 'button'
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
    const backBtn = el(head, 'button', '', 'st-btn')
    backBtn.type = 'button'
    backBtn.append(makeIcon('back'))
    el(backBtn, 'span', 'Dashboard')
    backBtn.onclick = () => {
      location.hash = '#hub'
      renderHub()
    }
    el(head, 'h1', tile.title)

    const body = el(root, 'div')
    tile.render(body)
  }

  function renderRouteFromHash() {
    const key = String(location.hash || '').replace(/^#+/, '').toLowerCase()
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
        t('Accedi a Dashboard', 'Sign in to Dashboard'),
        t('Accedi per gestire profilo, sicurezza, 2FA e gli strumenti assegnati al tuo ruolo.', 'Sign in to manage your profile, security, 2FA, and role tools.'),
        [
          [t('Accedi →', 'Sign in →'), '../account/index.html?next=dashboard', true],
          [t('Accesso Admin (Zero Trust) →', 'Admin Sign in (Zero Trust) →'), getApiOrigin() + '/api/auth/admin-elevate?mode=login', false],
        ],
      )
      return
    }
    renderHeaderActions(true)
    root.replaceChildren()
    el(root, 'p', t('Caricamento Dashboard…', 'Loading Dashboard…'), 'st-muted')
    try {
      const out = await api('/api/me')
      if (!out.ok || !out.data?.user) {
        try { localStorage.removeItem(STORAGE_KEYS.session) } catch {}
        renderAccessNotice(
          t('Sessione scaduta', 'Session expired'),
          t('Accedi di nuovo per continuare.', 'Please sign in again to continue.'),
          [[t('Accedi →', 'Sign in →'), '../account/index.html?next=dashboard', true]],
        )
        return
      }
      activeUser = out.data.user
      const roles = Array.isArray(activeUser.ruoli) ? activeUser.ruoli : [activeUser.ruolo || 'student']
      activeTiles = buildTilesForUser(roles)
      renderRouteFromHash()
    } catch {
      renderAccessNotice(
        t('API non raggiungibile', 'API unreachable'),
        t('Impossibile verificare la sessione in questo momento.', 'Unable to verify your session right now.'),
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
