const LOCALES = ['it', 'en', 'de', 'es', 'fr', 'pt', 'ja', 'zh', 'ar', 'hi', 'ko', 'nl', 'pl', 'ru', 'tr']
const REVIEWER_ROLES = new Set(['teacher', 'editor', 'admin'])

function formatFieldValue(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function defaultT(it) {
  return it
}

function statusMeta(status, t) {
  if (status === 'approved') return { label: t('Approvato', 'Approved', 'Aprobado'), cls: 'is-good' }
  if (status === 'rejected') return { label: t('Rifiutato', 'Rejected', 'Rechazado'), cls: 'is-bad' }
  if (status === 'crowd_ready') return { label: t('Pronto (comunità)', 'Crowd ready', 'Listo (comunidad)'), cls: 'is-warn' }
  return { label: t('In attesa', 'Pending', 'Pendiente'), cls: '' }
}

function consensusLabel(status, t) {
  if (!status) return ''
  const map = {
    crowd_likely_good: t('consenso positivo', 'likely good', 'consenso positivo'),
    crowd_likely_bad: t('consenso negativo', 'likely bad', 'consenso negativo'),
    teacher_approved: t('confermato docente', 'teacher approved', 'aprobado por docente'),
    teacher_rejected: t('rifiutato docente', 'teacher rejected', 'rechazado por docente'),
    contested: t('contestato', 'contested', 'disputado'),
    pending: t('in valutazione', 'in review', 'en evaluación'),
  }
  return map[status] || String(status).replace(/_/g, ' ')
}

function formatSettlementFeedback(data, decision, t) {
  const base = decision === 'approved'
    ? t('Contributo approvato.', 'Contribution approved.', 'Contribución aprobada.')
    : t('Contributo rifiutato.', 'Contribution rejected.', 'Contribución rechazada.')
  const parts = [base]
  const eloDelta = data?.author_settlement?.elo_delta
  if (typeof eloDelta === 'number' && Number.isFinite(eloDelta)) {
    const sign = eloDelta > 0 ? '+' : ''
    parts.push(`Elo ${sign}${eloDelta}`)
  }
  if (typeof data?.settled_voters === 'number' && data.settled_voters > 0) {
    parts.push(t(`${data.settled_voters} voti regolati`, `${data.settled_voters} votes settled`, `${data.settled_voters} votos liquidados`))
  }
  const chainRaw = data?.chained_updates
  const chainCount = Array.isArray(chainRaw)
    ? chainRaw.length
    : (typeof chainRaw === 'number' ? chainRaw : (typeof chainRaw?.updated === 'number' ? chainRaw.updated : 0))
  if (chainCount > 0) {
    parts.push(t(`catena di fiducia: ${chainCount}`, `trust chain: ${chainCount}`, `cadena de confianza: ${chainCount}`))
  }
  return parts.join(' · ')
}

function matchesQuery(sub, query) {
  if (!query) return true
  const needle = query.toLowerCase()
  if (String(sub.target_id || '').toLowerCase().includes(needle)) return true
  if (String(sub.author_username || '').toLowerCase().includes(needle)) return true
  if (sub.fields && typeof sub.fields === 'object') {
    for (const val of Object.values(sub.fields)) {
      if (formatFieldValue(val).toLowerCase().includes(needle)) return true
    }
  }
  return false
}

export function renderContribQueue({ main, add, button, view, api, user, t = defaultT }) {
  view('')
  const isReviewer = Boolean(user && REVIEWER_ROLES.has(user.ruolo))
  let allSubmissions = []
  let requestSeq = 0

  const head = add(main, 'div', '', 'portal-page-head')
  const titleBox = add(head, 'div', '', 'portal-page-title')
  const h = add(titleBox, 'h1', t('Contributi comunità & API', 'Community & API Contributions', 'Contribuciones de la comunidad y API'))
  h.tabIndex = -1
  h.focus({ preventScroll: true })
  add(
    titleBox,
    'p',
    t(
      'Rivedi proposte inviate da studenti e strumenti API, controlla la provenienza CC BY 4.0 e regola Elo e catena di fiducia.',
      'Review proposals sent by learners and API tools, verify CC BY 4.0 provenance, and settle Elo and trust chains.',
      'Revisa propuestas enviadas por estudiantes y herramientas API, verifica la procedencia CC BY 4.0 y liquida Elo.',
    ),
    'portal-page-sub',
  )
  const refreshBtn = button(head, t('Aggiorna', 'Refresh', 'Actualizar'), () => load(), 'portal-btn-secondary')

  const toolbar = add(main, 'div', '', 'portal-toolbar portal-toolbar-wrap')

  const statusSelect = add(toolbar, 'select')
  statusSelect.setAttribute('aria-label', t('Filtra per stato', 'Filter by status', 'Filtrar por estado'))
  for (const [val, lbl] of [
    ['', t('Tutti gli stati', 'All statuses', 'Todos los estados')],
    ['pending', t('In attesa', 'Pending', 'Pendiente')],
    ['crowd_ready', t('Pronto (comunità)', 'Crowd ready', 'Listo (comunidad)')],
    ['approved', t('Approvato', 'Approved', 'Aprobado')],
    ['rejected', t('Rifiutato', 'Rejected', 'Rechazado')],
  ]) {
    const opt = add(statusSelect, 'option', lbl)
    opt.value = val
  }

  const courseSelect = add(toolbar, 'select')
  courseSelect.setAttribute('aria-label', t('Filtra per corso', 'Filter by course', 'Filtrar por curso'))
  for (const [val, lbl] of [
    ['', t('Tutti i corsi', 'All courses', 'Todos los cursos')],
    ['en', 'EN'],
    ['de', 'DE'],
    ['ui', 'UI'],
  ]) {
    const opt = add(courseSelect, 'option', lbl)
    opt.value = val
  }

  const localeSelect = add(toolbar, 'select')
  localeSelect.setAttribute('aria-label', t('Filtra per lingua', 'Filter by locale', 'Filtrar por idioma'))
  const allLocOpt = add(localeSelect, 'option', t('Tutte le lingue', 'All locales', 'Todos los idiomas'))
  allLocOpt.value = ''
  for (const loc of LOCALES) {
    const opt = add(localeSelect, 'option', loc.toUpperCase())
    opt.value = loc
  }

  const searchInput = add(toolbar, 'input', '', 'portal-toolbar-search')
  searchInput.type = 'search'
  searchInput.placeholder = t(
    'Cerca target_id, autore o testo…',
    'Search target_id, author, or text…',
    'Buscar target_id, autor o texto…',
  )
  searchInput.setAttribute('aria-label', searchInput.placeholder)

  const toolbarMeta = add(toolbar, 'div', '', 'portal-toolbar-actions')
  const countPill = add(toolbarMeta, 'span', '', 'review-pill contrib-count-pill')

  const statusMsg = add(main, 'p', '', 'review-status-msg')
  statusMsg.setAttribute('role', 'status')

  const list = add(main, 'div', '', 'contrib-list')

  function setStatus(text, tone = '') {
    statusMsg.textContent = text
    statusMsg.className = 'review-status-msg' + (tone ? ' is-' + tone : '')
  }

  function updateCount(n) {
    const label = n === 1
      ? t('1 contributo', '1 contribution', '1 contribución')
      : t(`${n} contributi`, `${n} contributions`, `${n} contribuciones`)
    countPill.textContent = label
  }

  function renderList() {
    list.replaceChildren()
    const query = searchInput.value.trim()
    const visible = allSubmissions.filter(sub => matchesQuery(sub, query))
    updateCount(visible.length)

    if (!visible.length) {
      add(
        list,
        'div',
        allSubmissions.length
          ? t('Nessun contributo corrisponde alla ricerca.', 'No contributions match your search.', 'Ninguna contribución coincide con la búsqueda.')
          : t('Nessun contributo trovato per i filtri selezionati.', 'No contributions found for the selected filters.', 'No se encontraron contribuciones para los filtros seleccionados.'),
        'portal-empty',
      )
      return
    }

    for (const sub of visible) {
      const card = add(list, 'article', '', 'portal-item-card contrib-card')
      const meta = add(card, 'div', '', 'portal-item-meta')

      if (sub.level && sub.course !== 'ui') {
        const levelPill = add(meta, 'span', String(sub.level).toUpperCase(), 'review-pill contrib-level-pill')
        levelPill.dataset.level = String(sub.level).toLowerCase()
      }

      add(meta, 'span', String(sub.kind || 'contribution'), 'review-pill review-pill-type')

      const routeParts = []
      if (sub.course) routeParts.push(String(sub.course).toUpperCase())
      if (sub.source_locale || sub.target_locale) {
        routeParts.push(`${sub.source_locale || '?'} → ${sub.target_locale || '?'}`)
      }
      if (routeParts.length) {
        add(meta, 'span', routeParts.join(' · '), 'review-pill')
      }

      if (sub.target_id) {
        add(meta, 'span', String(sub.target_id), 'portal-item-id')
      }

      const st = statusMeta(sub.status, t)
      add(meta, 'span', st.label, 'pg-pill contrib-status-pill' + (st.cls ? ' ' + st.cls : ''))

      const badges = add(card, 'div', '', 'contrib-badges')

      const ccOk = sub.cc_status === 'verified'
      const ccParts = [
        'CC BY 4.0',
        ccOk
          ? t('Verificata', 'Verified', 'Verificada')
          : String(sub.cc_status || t('Da verificare', 'Needs review', 'Por verificar')),
      ]
      if (sub.provenance && typeof sub.provenance === 'object') {
        if (sub.provenance.source_type) ccParts.push(String(sub.provenance.source_type))
        if (sub.provenance.source_license) ccParts.push(String(sub.provenance.source_license))
      }
      add(badges, 'span', ccParts.join(' · '), 'pg-pill contrib-badge-cc ' + (ccOk ? 'is-good' : 'is-warn'))

      const aiText = sub.ai_assisted
        ? (sub.tool_name ? `IA · ${sub.tool_name}` : 'IA')
        : t('Umano', 'Human', 'Humano')
      add(badges, 'span', aiText, 'pg-pill contrib-badge-ai' + (sub.ai_assisted ? ' is-warn' : ''))

      const authorName = sub.author_username || t('utente', 'user', 'usuario')
      const authorElo = Math.round(Number(sub.author_elo) || 1000)
      const authorCred = (Number(sub.author_credibility) || 1).toFixed(2)
      add(badges, 'span', `@${authorName} · Elo ${authorElo} · Cred. ${authorCred}×`, 'review-pill')

      const crowdScore = (Number(sub.crowd_score) || 0).toFixed(2)
      const votesUp = Number(sub.votes_up) || 0
      const votesDown = Number(sub.votes_down) || 0
      const cLabel = consensusLabel(sub.crowd_consensus?.status, t)
      const scoreText = `Score ${crowdScore} · +${votesUp} / -${votesDown}` + (cLabel ? ` · ${cLabel}` : '')
      add(badges, 'span', scoreText, 'review-pill')

      if (sub.fields && typeof sub.fields === 'object') {
        const entries = Object.entries(sub.fields)
        if (entries.length) {
          const dl = add(card, 'dl', '', 'contrib-fields')
          for (const [k, v] of entries) {
            add(dl, 'dt', k)
            add(dl, 'dd', formatFieldValue(v))
          }
        }
      }

      if (sub.review_note) {
        add(card, 'p', t('Nota revisione: ', 'Review note: ', 'Nota de revisión: ') + String(sub.review_note), 'portal-item-note')
      }

      if (sub.status === 'pending' || sub.status === 'crowd_ready') {
        const actions = add(card, 'div', '', 'portal-item-actions')
        const voteButtons = []

        const castVote = async (vote) => {
          for (const b of voteButtons) b.disabled = true
          setStatus(t('Invio voto…', 'Submitting vote…', 'Enviando voto…'))
          try {
            const res = await api(`/api/contrib/submissions/${encodeURIComponent(sub.id)}/vote`, {
              method: 'POST',
              body: JSON.stringify({ vote }),
            })
            if (!res?.ok) {
              setStatus(res?.data?.error || t('Errore durante il voto.', 'Failed to submit vote.', 'Error al enviar el voto.'), 'bad')
              for (const b of voteButtons) b.disabled = false
              return
            }
            const msg = t('Voto registrato.', 'Vote recorded.', 'Voto registrado.')
            await load({ keepStatus: true })
            setStatus(msg, 'good')
          } catch {
            setStatus(t('API non raggiungibile: impossibile registrare il voto.', 'API unreachable: unable to record vote.', 'API no disponible: no se pudo registrar el voto.'), 'bad')
            for (const b of voteButtons) b.disabled = false
          }
        }

        voteButtons.push(button(actions, t('+1 Comunità', '+1 Community', '+1 Comunidad'), () => castVote('approve'), 'portal-btn-secondary'))
        voteButtons.push(button(actions, t('-1 Comunità', '-1 Community', '-1 Comunidad'), () => castVote('reject'), 'portal-btn-secondary'))

        if (isReviewer) {
          const decisionBar = add(card, 'div', '', 'contrib-decision-bar')
          const noteInput = add(decisionBar, 'input', '', 'contrib-note-input')
          noteInput.type = 'text'
          noteInput.placeholder = t('Nota revisione (opzionale)', 'Review note (optional)', 'Nota de revisión (opcional)')
          noteInput.setAttribute('aria-label', noteInput.placeholder)

          const decisionButtons = []
          const decide = async (decision) => {
            for (const b of decisionButtons) b.disabled = true
            for (const b of voteButtons) b.disabled = true
            setStatus(t('Salvataggio decisione…', 'Saving decision…', 'Guardando decisión…'))
            const note = noteInput.value.trim()
            const payload = note ? { decision, note } : { decision }
            try {
              const res = await api(`/api/contrib/submissions/${encodeURIComponent(sub.id)}/decision`, {
                method: 'POST',
                body: JSON.stringify(payload),
              })
              if (!res?.ok) {
                setStatus(res?.data?.error || t('Errore durante la decisione.', 'Failed to save decision.', 'Error al guardar la decisión.'), 'bad')
                for (const b of decisionButtons) b.disabled = false
                for (const b of voteButtons) b.disabled = false
                return
              }
              const feedback = formatSettlementFeedback(res.data, decision, t)
              await load({ keepStatus: true })
              setStatus(feedback, 'good')
            } catch {
              setStatus(t('API non raggiungibile: impossibile salvare la decisione.', 'API unreachable: unable to save decision.', 'API no disponible: no se pudo guardar la decisión.'), 'bad')
              for (const b of decisionButtons) b.disabled = false
              for (const b of voteButtons) b.disabled = false
            }
          }

          decisionButtons.push(button(decisionBar, t('✓ Approva', '✓ Approve', '✓ Aprobar'), () => decide('approved'), 'contrib-btn-approve'))
          decisionButtons.push(button(decisionBar, t('✕ Rifiuta', '✕ Reject', '✕ Rechazar'), () => decide('rejected'), 'contrib-btn-reject'))
        }
      }
    }
  }

  async function load({ keepStatus = false } = {}) {
    const seq = ++requestSeq
    refreshBtn.disabled = true
    if (!keepStatus) {
      setStatus(t('Caricamento contributi…', 'Loading contributions…', 'Cargando contribuciones…'))
    }
    const params = new URLSearchParams()
    if (statusSelect.value) params.set('status', statusSelect.value)
    if (courseSelect.value) params.set('course', courseSelect.value)
    if (localeSelect.value) params.set('locale', localeSelect.value)
    params.set('limit', '50')

    try {
      const res = await api('/api/contrib/submissions?' + params.toString())
      if (seq !== requestSeq) return
      if (!res?.ok) {
        allSubmissions = []
        list.replaceChildren()
        updateCount(0)
        if (res?.status === 401 || res?.status === 403) {
          setStatus(
            t(
              'Accesso richiesto: effettua il login cloud per consultare e moderare i contributi API.',
              'Sign-in required: sign in to your cloud account to view and moderate API contributions.',
              'Acceso requerido: inicia sesión para consultar y moderar contribuciones API.',
            ),
            'bad',
          )
        } else if (res?.status === 404) {
          setStatus(
            t(
              'Endpoint /api/contrib/submissions non disponibile in questa modalità locale. Collega l’API cloud per vedere i contributi.',
              'Endpoint /api/contrib/submissions is unavailable in this local-only mode. Connect the cloud API to review contributions.',
              'El endpoint /api/contrib/submissions no está disponible en modo local. Conecta la API en la nube.',
            ),
          )
        } else {
          setStatus(
            res?.data?.error || t('Impossibile caricare i contributi.', 'Unable to load contributions.', 'No se pudieron cargar las contribuciones.'),
            'bad',
          )
        }
        return
      }
      allSubmissions = Array.isArray(res.data?.submissions) ? res.data.submissions : []
      if (!keepStatus) setStatus('')
      renderList()
    } catch {
      if (seq !== requestSeq) return
      allSubmissions = []
      list.replaceChildren()
      updateCount(0)
      setStatus(
        t(
          'API cloud non raggiungibile al momento. Verifica la connessione o usa l’ambiente cloud.',
          'Cloud API is currently unreachable. Check your connection or switch to the cloud environment.',
          'La API en la nube no está disponible en este momento.',
        ),
        'bad',
      )
    } finally {
      if (seq === requestSeq) refreshBtn.disabled = false
    }
  }

  statusSelect.addEventListener('change', () => load())
  courseSelect.addEventListener('change', () => load())
  localeSelect.addEventListener('change', () => load())
  searchInput.addEventListener('input', () => renderList())

  updateCount(0)
  const ready = load()
  return { reload: load, ready }
}
