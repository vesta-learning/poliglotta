export function simulation({add,button,main,view,review,byId,openCounts,score,de,t}) {
  view('')
  const head=add(main,'div','','portal-page-head')
  const titleWrap=add(head,'div','','portal-page-title')
  const h=add(titleWrap,'h1',t('Segnalazioni','Reports','Avisos')+' · '+(de?'Deutsch':'English'))
  h.tabIndex=-1
  h.focus({preventScroll:true})
  add(titleWrap,'p',t('Verifica il problema e risolvi: il corso resta invariato.','Review the card first. Resolving leaves the course unchanged.','Revisa la ficha primero. El curso no cambia.'),'portal-page-sub')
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
        button(actions, t('Apri in revisione','Review card','Revisar ficha'), () => review(row.domanda_id),'primary')
        button(actions, open ? t('Risolvi','Resolve','Resolver') : t('Riapri','Reopen','Reabrir'), () =>
          load({ id: row.id, status: open ? 'resolved' : 'open' }),'portal-btn-secondary')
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
