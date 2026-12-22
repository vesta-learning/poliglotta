import { journal, downloadJSON } from './contributions.js'

const labels = {
  prompt: 'Consegna o titolo',
  answer: 'Soluzione',
  alternative: 'Alternative',
  it: 'Italiano',
  en: 'English',
  example: 'Esempio',
}
function fields(record) {
  return Object.keys(labels).filter((k) => typeof record[k] === 'string' && record[k].trim())
}
/** @param {number|null} restored */
export function revise(log, record, base, patch, reason, restored = null) {
  const previous = log.at(-1)
  if ((previous?.sequence || 0) !== base || !reason.trim() || reason.length > 300) throw Error()
  const keys = fields(record)
  const before = previous?.values || record
  const values = Object.fromEntries(keys.map((k) => [k, patch[k] ?? before[k]]))
  if (
    Object.keys(patch).some((k) => !keys.includes(k)) ||
    keys.some((k) => typeof values[k] !== 'string' || !values[k].trim() || values[k].length > 12000)
  )
    throw Error()
  const changes = keys.filter((k) => before[k] !== values[k])
  if (!changes.length) throw Error()
  return [
    ...log,
    {
      sequence: base + 1,
      record: record.id,
      revision: record.revision,
      at: new Date().toISOString(),
      values,
      changes,
      reason,
      restored,
    },
  ]
}

export function replay(record, doc) {
  if (
    doc?.format !== 'polyglotta-versions-1' ||
    doc.record?.revision !== record.revision ||
    doc.record.id !== record.id ||
    !Array.isArray(doc.versions) ||
    doc.versions.length > 1000 ||
    !Array.isArray(doc.working) ||
    doc.working.length > 1
  )
    throw Error()
  let rows = []
  for (const entry of doc.versions) {
    const { sequence, values, reason, at, restored } = entry
    if (
      sequence !== rows.length + 1 ||
      entry.record !== record.id ||
      entry.revision !== record.revision ||
      typeof at !== 'string' ||
      new Date(at).toISOString() !== at ||
      (restored !== null && (!Number.isInteger(restored) || restored < 0 || restored >= sequence))
    )
      throw Error()
    if (
      restored !== null &&
      fields(record).some((k) => values[k] !== (rows[restored - 1]?.values || record)[k])
    )
      throw Error()
    rows = revise(rows, record, sequence - 1, values, reason, restored)
    rows.at(-1).at = at
  }
  const pending = doc.working[0]
  if (
    doc.working.length &&
    (!pending ||
      pending.base !== rows.length ||
      typeof pending.reason !== 'string' ||
      pending.reason.length > 300 ||
      fields(record).some((k) => typeof pending.values[k] !== 'string' || pending.values[k].length > 12000))
  )
    throw Error()
  return {
    rows,
    working: pending
      ? [
          {
            base: pending.base,
            reason: pending.reason,
            values: Object.fromEntries(fields(record).map((k) => [k, pending.values[k]])),
          },
        ]
      : [],
  }
}

export function versionPanel({ parent, add, button, record }) {
  const panel = add(parent, 'details', '', 'versions')
  add(panel, 'summary', 'Bozze e cronologia')
  const root = add(panel, 'div')
  const key = 'polyglotta.drafts.v1.' + record.id + '@' + record.revision
  const warning = add(panel, 'p')
  warning.role = 'status'
  const warn = () =>
    (warning.textContent =
      'Salvataggio non riuscito o altra scheda attiva. Esporta la cronologia prima di ricaricare.')
  const store = journal(key, warn)
  const draft = journal(key + '.working', warn)
  const keys = fields(record)
  function draw() {
    root.replaceChildren()
    const log = store.read()
    const base = log.length
    const current = log.at(-1)?.values || record
    const pending = draft.read()[0]
    add(
      root,
      'p',
      'Bozza privata · v' +
        base +
        ' · Il corso resta invariato. Esporta la cronologia per la verifica editoriale.',
    )
    if (pending && pending.base !== base)
      add(
        root,
        'p',
        'Testo non registrato basato su v' +
          pending.base +
          '. Confrontalo con la cronologia prima di salvare.',
      )
    const controls = {}
    for (const k of keys) {
      const label = add(root, 'label', labels[k])
      const input = add(label, 'textarea')
      input.rows = k === 'it' || k === 'en' ? 4 : 2
      input.maxLength = 12000
      input.value = pending?.values?.[k] ?? current[k]
      controls[k] = input
    }
    const reason = add(add(root, 'label', 'Motivo della modifica'), 'input')
    reason.maxLength = 300
    reason.value = pending?.reason || ''
    const read = () => Object.fromEntries(keys.map((k) => [k, controls[k].value]))
    for (const input of [...Object.values(controls), reason])
      input.oninput = () => draft.write([{ base, reason: reason.value, values: read() }])
    const bar = add(root, 'div', '', 'actions')
    function save(values, note, restored) {
      let next
      try {
        next = revise(log, record, base, values, note, restored)
      } catch {
        warning.textContent = 'Modifica almeno un campo e compila tutti i testi e il motivo.'
        return
      }
      if (!store.write(next)) return
      if (!draft.write([])) return
      warning.textContent = 'Registrata v' + next.length
      draw()
    }
    button(bar, 'Registra versione', () => save(read(), reason.value, null), 'primary')
    button(bar, 'Esporta cronologia', () =>
      downloadJSON('versions-' + record.id, {
        format: 'polyglotta-versions-1',
        record,
        versions: store.read(),
        working: draft.read(),
      }),
    )
    if (!base && !pending) {
      const file = add(root, 'input')
      file.type = 'file'
      file.hidden = true
      file.accept = '.json'
      button(bar, 'Importa cronologia', () => file.click())
      file.onchange = async () => {
        try {
          const source = file.files[0]
          if (!source || source.size > 12000000) throw Error()
          const doc = replay(record, JSON.parse(await source.text()))
          if (draft.read().length || store.read().length) throw Error()
          if (!confirm('Caricare ' + doc.rows.length + ' versioni private?')) return
          if (!store.write(doc.rows) || !draft.write(doc.working)) return
          warning.textContent = 'Cronologia importata. Autore non verificato.'
          draw()
        } catch {
          warning.textContent = 'File incompatibile o bozza già presente.'
        }
        file.value = ''
      }
    }
    add(root, 'h3', 'Confronto con la versione precedente')
    for (let i = base; i >= 0; i--) {
      const row = log[i - 1]
      const prev = log[i - 2]?.values || record
      const group = add(root, 'details')
      add(group, 'summary', i ? 'v' + i + ' · ' + row.reason + ' · ' + row.at : 'v0 · Originale')
      for (const field of row?.changes || keys) {
        add(group, 'strong', labels[field])
        if (row) add(group, 'del', prev[field], 'verbatim')
        add(group, 'ins', row ? row.values[field] : record[field], 'verbatim')
      }
      if (i !== base)
        button(group, 'Ripristina v' + i, () => {
          if (!confirm('Sostituire anche il testo non registrato e creare una nuova versione da v' + i + '?'))
            return
          save(Object.fromEntries(keys.map((k) => [k, (row?.values || record)[k]])), 'Ripristino di v' + i, i)
        })
    }
  }
  draw()
}

export function archive(storage, byId) {
  const prefix = 'polyglotta.drafts.v1.'
  const keys = new Set()
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)
    if (name?.startsWith(prefix)) keys.add(name.replace(/\.working$/, ''))
  }
  const snapshots = []
  for (const key of [...keys].sort()) {
    const [id, revision] = key.slice(prefix.length).split('@')
    const row = byId.get(id)
    const current = row?.revision === revision
    const versions = JSON.parse(storage.getItem(key) || '[]')
    const working = JSON.parse(storage.getItem(key + '.working') || '[]')
    if (!versions.length && !working.length) continue
    snapshots.push({
      format: 'polyglotta-versions-1',
      record: current ? row : { id, revision },
      versions,
      working,
    })
  }
  return snapshots
}

export function archiveView({ main, byId, add, button, review, view }) {
  view('Archivio delle bozze')
  let items
  try {
    items = archive(localStorage, byId)
  } catch {
    add(main, 'p', 'Archivio locale non leggibile. Conserva i dati del browser e controlla le singole bozze.')
    return
  }
  add(
    main,
    'p',
    items.length +
      ' cronologie locali. Per una revisione superata puoi recuperare i testi salvati e confrontarli manualmente con il corso attuale.',
  )
  if (!items.length) return
  button(main, 'Esporta tutte le bozze', () =>
    downloadJSON('drafts', { format: 'polyglotta-archive-1', items }),
  )
  for (const doc of items) {
    const { id, revision } = doc.record
    const current = byId.get(id)
    const section = add(main, 'section')
    add(
      section,
      'small',
      id + ' · ' + revision + ' · ' + (current?.revision === revision ? 'corrente' : 'superata'),
    )
    add(
      section,
      'h2',
      doc.versions.length + ' versioni' + (doc.working.length ? ' · testo in lavorazione' : ''),
    )
    const latest = doc.working[0] || doc.versions.at(-1)
    const details = add(section, 'details')
    add(details, 'summary', 'Ultimo testo salvato')
    for (const [key, value] of Object.entries(latest.values)) {
      add(details, 'small', labels[key])
      add(details, 'p', value, 'verbatim')
    }
    const nav = add(section, 'div', '', 'actions')
    button(nav, 'Esporta cronologia', () => downloadJSON('versions-' + id, doc))
    if (current) button(nav, 'Apri voce corrente', () => review(id))
  }
}
