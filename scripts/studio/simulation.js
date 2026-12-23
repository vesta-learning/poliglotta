export function simulation({add,button,main,view,review,byId,openCounts,score,de,t}) {
  view(t('Segnalazioni','Reports','Avisos')+' · '+(de?'Deutsch':'English'))
  add(main,'p',t('Prova locale. Apri la scheda per verificare il problema. Risolvi chiude solo la segnalazione e lascia invariato il corso.','Local test. Review the card first. Resolving a report leaves the course unchanged.','Prueba local. Revisa la ficha antes de cerrar el aviso. El curso no cambia.'))
  const form=add(main,'details','','review-card')
  add(form,'summary',t('+ Nuova segnalazione','+ New report','+ Nuevo aviso'))
  const search=add(form,'input')
  search.placeholder=t('Cerca per frase o ID','Find by text or ID','Buscar por frase o ID')
  const record=add(form,'select')
  record.setAttribute('aria-label','Scheda')
  function find(){
    record.replaceChildren()
    const term=search.value.toLowerCase()
    for(const r of byId.values()){
      if((r.prompt+' '+r.id).toLowerCase().includes(term))
        add(record,'option',r.level+' · '+r.prompt+' · '+r.id).value=r.id
      if(record.length===50)break
    }
  }
  search.oninput=find
  find()
  const text=add(form,'textarea')
  text.placeholder=t('Quale passaggio è poco chiaro? Come lo correggeresti?','Which part is unclear? How would you change it?','¿Qué parte no queda clara? ¿Cómo la corregirías?')
  text.maxLength=1000
  button(form,t('Registra segnalazione','Save report','Guardar aviso'),()=>load({record:record.value,text:text.value}),'primary')
  const message=add(main,'p')
  message.role='status'
  const filter=add(main,'select')
  filter.setAttribute('aria-label','Stato')
  for(const name of [t('Aperte','Open','Abiertos'),t('Risolte','Resolved','Resueltos'),t('Tutte','All','Todos')])add(filter,'option',name)
  filter.onchange=()=>load()
  const list=add(main,'div','','report-list')
  async function load(data) {
    try {
      const res = await fetch('/reports', data ? { method: 'POST', body: JSON.stringify(data) } : {})
      if (!res.ok) {
        message.textContent =
          res.status === 401 ? 'Accesso scaduto. Riapri la console.' : 'Verifica ID, testo e stato corrente.'
        return
      }
      const reports=(await res.json()).reports.filter(x=>byId.has(x.domanda_id))
      openCounts.clear()
      for(const x of reports)if(x.status==='open')openCounts.set(x.domanda_id,(openCounts.get(x.domanda_id)||0)+1)
      const rank=x=>score(byId.get(x.domanda_id))
      reports.sort((a,b)=>rank(b)-rank(a))
      if(data?.text)form.open=false
      if (data?.text) text.value = ''
      message.textContent = reports.filter((x) => x.status === 'open').length + t(' aperte su ',' open out of ',' abiertos de ') + reports.length
      list.replaceChildren()
      for (const row of reports) {
        if(filter.selectedIndex<2&&row.status!==['open','resolved'][filter.selectedIndex])continue
        const box = add(list, 'section','','review-card')
        const r=byId.get(row.domanda_id)
        add(box,'small',r.level+' · '+r.type+t(' · Priorità ',' · Priority ',' · Prioridad ')+rank(row))
        add(box,'h3',r.prompt)
        const open = row.status === 'open'
        add(box, 'small', row.domanda_id + ' · ' + (open ? t('Aperta','Open','Abierto') : t('Risolta','Resolved','Resuelto')))
        add(box, 'p', row.messaggio)
        const actions=add(box,'div','','actions')
        button(actions, t('Apri in revisione','Review card','Revisar ficha'), () => review(row.domanda_id))
        button(actions, open ? t('Risolvi','Resolve','Resolver') : t('Riapri','Reopen','Reabrir'), () =>
          load({ id: row.id, status: open ? 'resolved' : 'open' }),
        )
      }
      if(!list.childElementCount)add(list,'p',t('Nessuna segnalazione in questa vista.','No reports in this view.','No hay avisos en esta vista.'))
    } catch {
      message.textContent = 'Database locale non raggiungibile.'
    }
  }
  load()
}
