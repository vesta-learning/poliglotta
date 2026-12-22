export function simulation({ add, button, main, view, review, byId }) {
  view('Segnalazioni di prova')
  add(main, 'p', 'Simulazione SQLite su questo computer. Nessuna modifica al corso o a Cloudflare.')
  const record = add(add(main, 'label', 'ID della voce'), 'input')
  record.value = 'subject-pronouns-exam-2'
  const text = add(add(main, 'label', 'Segnalazione'), 'textarea')
  text.maxLength = 1000
  const message = add(main, 'p')
  message.role = 'status'
  button(main, 'Registra segnalazione', () => load({ record: record.value, text: text.value }), 'primary')
  const list = add(main, 'div')
  async function load(data) {
    try {
      const res = await fetch('/reports', data ? { method: 'POST', body: JSON.stringify(data) } : {})
      if (!res.ok) {
        message.textContent =
          res.status === 401 ? 'Accesso scaduto. Riapri la console.' : 'Verifica ID, testo e stato corrente.'
        return
      }
      const { reports, events } = await res.json()
      if (data?.text) text.value = ''
      message.textContent = reports.filter((x) => x.status === 'open').length + ' aperte su ' + reports.length
      list.replaceChildren()
      for (const row of reports) {
        const box = add(list, 'section')
        const open = row.status === 'open'
        add(box, 'small', row.domanda_id + ' · ' + (open ? 'Aperta' : 'Risolta'))
        add(box, 'p', row.messaggio)
        if (byId.has(row.domanda_id)) button(box, 'Apri in revisione', () => review(row.domanda_id))
        button(box, open ? 'Risolvi' : 'Riapri', () =>
          load({ id: row.id, status: open ? 'resolved' : 'open' }),
        )
      }
      add(list, 'h2', 'Ultime operazioni')
      for (const e of events)
        add(
          list,
          'p',
          e.at +
            ' UTC · ' +
            e.actor +
            ' · ' +
            reports.find((r) => r.id === e.report)?.domanda_id +
            ' · ' +
            e.status,
        )
    } catch {
      message.textContent = 'Database locale non raggiungibile.'
    }
  }
  load()
}
