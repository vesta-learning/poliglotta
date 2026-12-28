import { DEFAULT_API_ORIGIN, STORAGE_KEYS, getApiOrigin, readCloudSession } from './storage.js'

const copy = {
  it:['Suggerisci una traduzione','Accedi dalla home','Traduzione originale','Invia','In attesa di revisione','Invio non riuscito','Chiudi'],
  en:['Suggest a translation','Sign in on the home page','Original translation','Send','Awaiting review','Submission failed','Close'],
  de:['Übersetzung vorschlagen','Auf der Startseite anmelden','Eigene Übersetzung','Senden','Prüfung ausstehend','Senden fehlgeschlagen','Schließen'],
  es:['Sugerir traducción','Iniciar sesión en la portada','Traducción original','Enviar','Pendiente de revisión','Error al enviar','Cerrar'],
  fr:['Proposer une traduction','Se connecter sur l’accueil','Traduction originale','Envoyer','En attente de validation','Échec de l’envoi','Fermer'],
  pt:['Sugerir tradução','Entrar na página inicial','Tradução original','Enviar','A aguardar revisão','Falha no envio','Fechar'],
  nl:['Vertaling voorstellen','Aanmelden op de startpagina','Eigen vertaling','Versturen','Wacht op beoordeling','Verzenden mislukt','Sluiten'],
  pl:['Zaproponuj tłumaczenie','Zaloguj się na stronie głównej','Własne tłumaczenie','Wyślij','Oczekuje na ocenę','Błąd wysyłania','Zamknij'],
  ru:['Предложить перевод','Войти на главной странице','Собственный перевод','Отправить','Ожидает проверки','Ошибка отправки','Закрыть'],
  tr:['Çeviri öner','Ana sayfadan giriş yap','Özgün çeviri','Gönder','İnceleme bekliyor','Gönderilemedi','Kapat'],
  ar:['اقترح ترجمة','سجّل الدخول من الصفحة الرئيسية','ترجمة أصلية','إرسال','بانتظار المراجعة','فشل الإرسال','إغلاق'],
  hi:['अनुवाद सुझाएँ','मुखपृष्ठ पर साइन इन करें','मौलिक अनुवाद','भेजें','समीक्षा लंबित','भेजा नहीं जा सका','बंद करें'],
  ja:['翻訳を提案','ホームでログイン','自作の翻訳','送信','確認待ち','送信失敗','閉じる'],
  ko:['번역 제안','홈에서 로그인','직접 번역','보내기','검토 대기 중','전송 실패','닫기'],
  zh:['建议翻译','在首页登录','原创翻译','提交','等待审核','提交失败','关闭'],
}

// Deterministic FNV-1a 32-bit hex digest for stale-source detection.
export function computeSourceHash(text) {
  const input = String(text ?? '')
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function isSuggestionStale(suggestion, currentSourceText) {
  if (currentSourceText === null || currentSourceText === undefined) return true
  if (!suggestion || typeof suggestion !== 'object') return true
  const currentHash = computeSourceHash(currentSourceText)
  const expectedHash = typeof suggestion.sourceHash === 'string'
    ? suggestion.sourceHash
    : (typeof suggestion.source_hash === 'string' ? suggestion.source_hash : null)
  if (expectedHash !== null) {
    return expectedHash.toLowerCase() !== currentHash
  }
  const originalSource = typeof suggestion.source === 'string'
    ? suggestion.source
    : (suggestion.fields && typeof suggestion.fields.source === 'string' ? suggestion.fields.source : null)
  if (originalSource !== null) {
    return computeSourceHash(originalSource) !== currentHash
  }
  return true
}

export const SUGGESTION_SCRIPT = `;(function(){
  const STORAGE_KEYS = ${JSON.stringify(STORAGE_KEYS)}
  const DEFAULT_API_ORIGIN = ${JSON.stringify(DEFAULT_API_ORIGIN)}
  const session = ${readCloudSession}
  const origin = ${getApiOrigin}
  const labels = ${JSON.stringify(copy)}
  document.addEventListener('click', function(event){
    const badge = event.target.closest('.dl-translation-missing,.rm-missing')
    if (!badge) return
    event.preventDefault()
    const locale = document.documentElement.lang
    const words = labels[locale]
    const task = badge.closest('.rm-card')
    const source = task ? task.querySelector('h3').textContent : badge.dataset.source
    const trigger = document.activeElement
    const dialog = document.createElement('dialog')
    dialog.className = 'translation-dialog'
    dialog.setAttribute('aria-label',words[0])
    function add(tag,text,parent=dialog){
      const el = document.createElement(tag)
      el.textContent = text
      parent.append(el)
      return el
    }
    add('h2',words[0]+' · '+locale.toUpperCase())
    add('p',source).lang = 'en'
    const login = () => { add('a',words[1]).href = document.querySelector('.logo').href }
    const user = session()
    if (!user) login()
    else {
      const form = add('form','')
      const input = add('textarea','',form)
      input.required = true
      input.maxLength = 4000
      input.setAttribute('aria-label',words[2])
      const label = add('label','',form)
      const consent = add('input','',label)
      consent.type = 'checkbox'
      consent.required = true
      label.append(' '+words[2]+' · CC BY 4.0')
      const tool = add('input','',form)
      tool.placeholder = 'AI / LLM'
      tool.setAttribute('aria-label',tool.placeholder)
      tool.maxLength = 80
      const submit = add('button',words[3],form)
      const status = add('p','')
      status.setAttribute('role','status')
      form.onsubmit = async function(e){
        e.preventDefault()
        if (!input.value.trim() || submit.disabled) return
        submit.disabled = true
        status.textContent = '…'
        try {
          const payload = {
            kind:'translation',course:'ui',level:'A1',
            target_id:task ? 'ui.roadmap.'+task.id : badge.dataset.target,
            source_locale:'en',target_locale:locale,license:'CC-BY-4.0',
            fields:{source,text:input.value.trim()},
            provenance:{original_work:true,ai_assisted:!!tool.value.trim(),tool_name:tool.value.trim(),attribution_note:'Poliglotta UI translation'}
          }
          const res = await fetch(origin()+'/api/contrib/submit',{
            method:'POST',headers:{Authorization:'Bearer '+user.token,'Content-Type':'application/json'},
            body:JSON.stringify(payload)
          })
          if(res.status===401){ login(); status.textContent=''; return }
          const result = await res.json()
          if(!res.ok || !(result.submitted_count || result.skipped?.length)) throw Error()
          form.remove()
          status.textContent = words[4]
        } catch { status.textContent = words[5]; submit.disabled = false }
      }
    }
    add('button',words[6]).onclick = () => dialog.close()
    dialog.addEventListener('keydown', function(ev){
      if (ev.key !== 'Tab') return
      const items = Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'))
      if (!items.length) { ev.preventDefault(); return }
      const first = items[0], last = items[items.length - 1]
      if (ev.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        ev.preventDefault(); last.focus()
      } else if (!ev.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        ev.preventDefault(); first.focus()
      }
    })
    dialog.onclose = () => { dialog.remove(); if (trigger && trigger.isConnected && trigger.focus) trigger.focus() }
    document.body.append(dialog)
    dialog.showModal()
  })
})()`
