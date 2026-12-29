// Serialized into the public roadmap. No data requested until the panel opens.
export function setupItemQueue(){
  const byId=id=>document.getElementById('item-'+id)
  const queue=byId('queue'),kind=byId('area'),query=byId('search')
  const results=byId('list'),count=byId('count'),feed=byId('feed')
  const prev=byId('prev'),next=byId('next')
  const labels={
    it:['Singole attività','Traduzioni','Quiz a due opzioni','Fonti'],en:['Individual tasks','Translations','Two-option quizzes','Sources'],
    fr:['Tâches individuelles','Traductions','Quiz à deux choix','Sources'],es:['Tareas individuales','Traducciones','Preguntas de dos opciones','Fuentes'],
    de:['Einzelaufgaben','Übersetzungen','Fragen mit zwei Optionen','Quellen'],pt:['Tarefas individuais','Traduções','Perguntas com duas opções','Fontes'],
    nl:['Losse taken','Vertalingen','Vragen met twee opties','Bronnen'],pl:['Pojedyncze zadania','Tłumaczenia','Pytania z dwiema opcjami','Źródła'],
    ru:['Отдельные задачи','Переводы','Вопросы с двумя вариантами','Источники'],tr:['Tekil görevler','Çeviriler','İki seçenekli sorular','Kaynaklar'],
    ar:['مهام فردية','الترجمات','أسئلة بخيارين','المصادر'],hi:['अलग-अलग कार्य','अनुवाद','दो विकल्प वाले प्रश्न','स्रोत'],
    ja:['個別のタスク','翻訳','二択問題','出典'],ko:['개별 작업','번역','양자택일 문제','출처'],zh:['单项任务','翻译','二选一题','来源']
  }
  let rows=[],offset=0,request=0,loaded='',words
  const size=12
  function show(){
    const terms=query.value.trim().toLowerCase().split(/\s+/)
    const matches=rows.filter(row=>terms.every(t=>row.index.includes(t)))
    const page=matches.slice(offset,offset+size)
    results.replaceChildren()
    for(const row of page){
      const card=document.createElement('article')
      card.className='rm-card'
      card.dir='ltr'
      const heading=document.createElement('strong')
      heading.textContent=[row.language.toUpperCase(),row.level,row.slug,row.locale,words[{todo:13,in_progress:14,blocked:15}[row.status]]].filter(Boolean).join(' · ')
      const file=document.createElement('p')
      file.textContent=row.file
      const cmd=document.createElement('code')
      cmd.textContent='npm run -s kanban -- '+row.id
      card.append(heading,file,cmd)
      results.append(card)
    }
    count.textContent=matches.length?(offset+1)+'–'+(offset+page.length)+' / '+matches.length:words[19]
    prev.disabled=!offset
    next.disabled=offset+size>=matches.length
  }
  async function load(){
    const key=kind.value
    if(loaded===key)return
    const seq=++request
    loaded=''
    rows=[]
    offset=0
    results.replaceChildren()
    prev.disabled=next.disabled=true
    feed.href=key+'.json'
    count.textContent='…'
    try {
      const response=await fetch(feed.href)
      if(!response.ok)throw Error()
      const data=await response.json()
      if(seq!==request)return
      rows=data.map(row=>({...row,index:Object.values(row).join(' ').toLowerCase()}))
      loaded=key
      show()
    } catch {
      if(seq===request)count.textContent='⚠ JSON ↓'
    }
  }
  if(queue&&queue.tagName==='DETAILS')queue.ontoggle=()=>{if(queue.open)load()}
  kind.onchange=()=>{query.value='';load()}
  query.oninput=()=>{offset=0;if(loaded)show()}
  prev.onclick=()=>{offset=Math.max(0,offset-size);show()}
  next.onclick=()=>{offset+=size;show()}
  let started=false
  return function localize(locale,copy){
    words=copy
    const text=labels[locale]
    byId('label').textContent=text[0]
    Array.from(kind.options).forEach((opt,i)=>{opt.textContent=text[i+1]+' ('+opt.dataset.total+')'})
    query.placeholder=words[12]
    query.setAttribute('aria-label',words[12])
    prev.setAttribute('aria-label',words[18])
    next.setAttribute('aria-label',words[17])
    if(!started){started=true;if(typeof fetch==='function'&&location.protocol!=='file:')load()}
    else if(loaded)show()
  }
}
