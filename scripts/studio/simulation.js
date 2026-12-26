function iconBtn(parent, paths, label, onClick, cls = '', tooltip = '') {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = cls ? `portal-icon-btn ${cls}` : 'portal-icon-btn'
  if (tooltip) b.title = tooltip
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.9')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'portal-action-icon')
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path')
    p.setAttribute('d', d)
    svg.append(p)
  }
  const span = document.createElement('span')
  span.textContent = label
  b.append(svg, span)
  b.onclick = onClick
  parent.append(b)
  return b
}

export function simulation({add,button,main,view,review,byId,openCounts,score,de,t}) {
  view('')
  const head=add(main,'div','','portal-page-head')
  const titleWrap=add(head,'div','','portal-page-title')
  const h=add(titleWrap,'h1',t('Segnalazioni','Reports','Avisos')+' · '+(de?'Deutsch':'English'))
  h.tabIndex=-1
  h.focus({preventScroll:true})
  const toggleBtn=button(head,t('+ Nuova segnalazione','+ New report','+ Nuevo aviso'),()=>{
    const open=formPanel.hidden
    formPanel.hidden=!open
    toggleBtn.setAttribute('aria-expanded',String(open))
    if(open)search.focus()
  },'primary')
  toggleBtn.setAttribute('aria-expanded','false')

  const formPanel=add(main,'section','','portal-panel')
  formPanel.hidden=true
  add(formPanel,'h2',t('Nuova segnalazione','New report','Nuevo aviso'),'portal-panel-title')
  const formGrid=add(formPanel,'div','','portal-form-grid')
  const search=add(formGrid,'input')
  search.type='search'
  search.placeholder=t('Cerca per frase o ID…','Find by text or ID…','Buscar por frase o ID…')
  search.setAttribute('aria-label',search.placeholder)
  const record=add(formGrid,'select')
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
  const text=add(formPanel,'textarea')
  text.rows=3
  text.placeholder=t('Quale passaggio è poco chiaro? Come lo correggeresti?','Which part is unclear? How would you change it?','¿Qué parte no queda clara? ¿Cómo la corregirías?')
  text.maxLength=1000
  const formActs=add(formPanel,'div','','portal-panel-actions')
  button(formActs,t('Annulla','Cancel','Cancelar'),()=>{
    formPanel.hidden=true
    toggleBtn.setAttribute('aria-expanded','false')
  },'portal-btn-secondary')
  button(formActs,t('Invia segnalazione','Save report','Guardar aviso'),()=>load({record:record.value,text:text.value}),'primary')

  const toolbar=add(main,'div','','portal-toolbar')
  const segGroup=add(toolbar,'div','','portal-segmented')
  segGroup.setAttribute('role','group')
  segGroup.setAttribute('aria-label',t('Filtra per stato','Filter by status','Filtrar por estado'))
  let activeFilter='open'
  const filterBtns=[]
  for(const [val,lbl] of [['open',t('Aperte','Open','Abiertos')],['resolved',t('Risolte','Resolved','Resueltos')],['all',t('Tutte','All','Todos')]]){
    const b=button(segGroup,lbl,()=>{
      activeFilter=val
      for(const x of filterBtns)x.setAttribute('aria-pressed',String(x.dataset.filter===val))
      load()
    },'portal-seg-btn')
    b.dataset.filter=val
    b.setAttribute('aria-pressed',String(val===activeFilter))
    filterBtns.push(b)
  }
  const message=add(toolbar,'span','','portal-count-pill')
  message.role='status'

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
      if(data?.text){
        formPanel.hidden=true
        toggleBtn.setAttribute('aria-expanded','false')
        text.value=''
      }
      const openCount=reports.filter((x) => x.status === 'open').length
      message.textContent = openCount + t(' aperte · ',' open · ',' abiertos · ') + reports.length + t(' totali',' total',' totales')
      list.replaceChildren()
      for (const row of reports) {
        if(activeFilter!=='all'&&row.status!==activeFilter)continue
        const box = add(list, 'section','','portal-item-card')
        const r=byId.get(row.domanda_id)
        const open = row.status === 'open'
        const meta=add(box,'div','','portal-item-meta')
        const lvlPill=add(meta,'span',r.level,'portal-level-pill')
        lvlPill.dataset.level=r.level
        add(meta,'span',r.type,'review-pill')
        add(meta,'span',t('Priorità ','Priority ','Prioridad ')+rank(row),'review-pill')
        add(meta,'span',open ? t('Aperta','Open','Abierto') : t('Risolta','Resolved','Resuelto'),'review-pill review-pill-verdict '+(open?'is-warn':'is-good'))
        add(box,'h3',r.prompt,'portal-item-title')
        add(box,'small',row.domanda_id,'portal-item-id')
        const rawSnippet=String(r.it||r.en||'').replace(/\s+/g,' ').trim()
        if(rawSnippet||r.answer){
          const ctxBox=add(box,'div','','report-context-snippet')
          const ctxHead=add(ctxBox,'div','','report-context-head')
          add(ctxHead,'span',t('Passaggio segnalato','Flagged passage','Pasaje señalado'),'report-context-label')
          if(r.answer)add(ctxHead,'code',String(r.answer),'report-context-answer')
          if(rawSnippet){
            const excerpt=rawSnippet.length>220?rawSnippet.slice(0,219).trimEnd()+'…':rawSnippet
            add(ctxBox,'p',excerpt,'report-context-text')
          }
        }
        add(box,'p',row.messaggio,'portal-item-note')
        const actions=add(box,'div','','portal-item-actions')
        iconBtn(
          actions,
          ['M12 20h9','M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z'],
          t('Apri in revisione','Review card','Revisar ficha'),
          () => review(row.domanda_id),
          'primary',
          t('Apri questa voce nell’editor per ispezionarla o correggerla','Open this record in the editor to inspect or fix it','Abre esta ficha en el editor'),
        )
        iconBtn(
          actions,
          open
            ? ['M22 11.08V12a10 10 0 1 1-5.93-9.14','m9 11 3 3L22 4']
            : ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8','M3 3v5h5'],
          open ? t('Risolvi','Resolve','Resolver') : t('Riapri','Reopen','Reabrir'),
          () => load({ id: row.id, status: open ? 'resolved' : 'open' }),
          'portal-btn-secondary',
          open
            ? t('Segna come risolta senza modificare il testo pubblicato','Mark resolved without altering published content','Marcar como resuelto')
            : t('Riapri questa segnalazione','Reopen this report','Reabrir este aviso'),
        )
        iconBtn(
          actions,
          ['M3 6h18','M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6','M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
          t('Elimina','Delete','Eliminar'),
          async () => {
            if (!confirm(t('Eliminare definitivamente questa segnalazione?','Delete this report permanently?','¿Eliminar este aviso definitivamente?'))) return
            try {
              const delRes = await fetch('/reports/' + encodeURIComponent(row.id), { method: 'DELETE' })
              if (delRes.ok) load()
              else message.textContent = t('Eliminazione non riuscita.','Delete failed.','Error al eliminar.')
            } catch {
              message.textContent = t('Database locale non raggiungibile.','Local database unreachable.','Base de datos local inaccesible.')
            }
          },
          'portal-btn-danger-ghost',
          t('Elimina definitivamente segnalazioni errate o duplicate','Permanently delete invalid or duplicate reports','Eliminar avisos duplicados o erróneos'),
        )
      }
      if(!list.childElementCount){
        add(list,'div',t('Nessuna segnalazione in questa vista.','No reports in this view.','No hay avisos en esta vista.'),'portal-empty')
      }
    } catch {
      message.textContent = 'Database locale non raggiungibile.'
    }
  }
  load()
}
