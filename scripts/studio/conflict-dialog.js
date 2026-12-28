import { trapFocus } from '../ui/dom.js'

const text = {
  it: ['Modifiche concorrenti', 'La versione sul server è cambiata. La tua proposta resta conservata qui e nelle versioni locali.', 'Versione sul server', 'La tua proposta', 'Aggiorna confronto', 'Salva la mia versione', 'Chiudi e conserva la proposta', 'Operazione non riuscita. Riprova.'],
  en: ['Concurrent changes', 'The server version changed. Your proposal is preserved here and in local versions.', 'Server version', 'Your proposal', 'Refresh comparison', 'Save my version', 'Close and keep proposal', 'Operation failed. Try again.'],
  es: ['Cambios simultáneos', 'La versión del servidor ha cambiado. Tu propuesta se conserva aquí y en las versiones locales.', 'Versión del servidor', 'Tu propuesta', 'Actualizar comparación', 'Guardar mi versión', 'Cerrar y conservar propuesta', 'La operación falló. Inténtalo de nuevo.'],
}
const otherLocales = {
de: 'Gleichzeitige Änderungen|Die Serverversion wurde geändert. Dein Vorschlag bleibt hier und in den lokalen Versionen erhalten.|Serverversion|Dein Vorschlag|Vergleich aktualisieren|Meine Version speichern|Schließen und Vorschlag behalten|Vorgang fehlgeschlagen. Erneut versuchen.',
fr: 'Modifications simultanées|La version du serveur a changé. Votre proposition reste ici et dans les versions locales.|Version du serveur|Votre proposition|Actualiser la comparaison|Enregistrer ma version|Fermer et conserver la proposition|Échec de l’opération. Réessayez.',
pt: 'Alterações simultâneas|A versão do servidor mudou. A tua proposta fica guardada aqui e nas versões locais.|Versão do servidor|A tua proposta|Atualizar comparação|Guardar a minha versão|Fechar e manter proposta|A operação falhou. Tenta novamente.',
nl: 'Gelijktijdige wijzigingen|De serverversie is gewijzigd. Je voorstel blijft hier en in de lokale versies bewaard.|Serverversie|Jouw voorstel|Vergelijking vernieuwen|Mijn versie opslaan|Sluiten en voorstel bewaren|De bewerking is mislukt. Probeer opnieuw.',
pl: 'Równoczesne zmiany|Wersja na serwerze uległa zmianie. Twoja propozycja pozostaje tutaj i w lokalnych wersjach.|Wersja na serwerze|Twoja propozycja|Odśwież porównanie|Zapisz moją wersję|Zamknij i zachowaj propozycję|Operacja nie powiodła się. Spróbuj ponownie.',
ru: 'Одновременные изменения|Версия на сервере изменилась. Ваш вариант сохранён здесь и в локальных версиях.|Версия на сервере|Ваш вариант|Обновить сравнение|Сохранить мой вариант|Закрыть и сохранить предложение|Операция не выполнена. Повторите попытку.',
tr: 'Eşzamanlı değişiklikler|Sunucu sürümü değişti. Öneriniz burada ve yerel sürümlerde korunur.|Sunucu sürümü|Öneriniz|Karşılaştırmayı yenile|Sürümümü kaydet|Kapat ve öneriyi koru|İşlem başarısız oldu. Tekrar deneyin.',
ar: 'تغييرات متزامنة|تغير إصدار الخادم. يبقى اقتراحك محفوظًا هنا وفي الإصدارات المحلية.|إصدار الخادم|اقتراحك|تحديث المقارنة|حفظ إصداري|إغلاق والاحتفاظ بالاقتراح|فشلت العملية. حاول مجددًا.',
hi: 'एक साथ किए गए बदलाव|सर्वर का संस्करण बदल गया है। आपका प्रस्ताव यहाँ और स्थानीय संस्करणों में सुरक्षित है।|सर्वर संस्करण|आपका प्रस्ताव|तुलना अपडेट करें|मेरा संस्करण सहेजें|बंद करें और प्रस्ताव रखें|कार्रवाई विफल रही। फिर कोशिश करें।',
ja: '同時編集による変更|サーバーの版が変更されました。提案はここおよびローカルの版に保持されています。|サーバーの版|あなたの提案|比較を更新|自分の版を保存|閉じて提案を保持|処理に失敗しました。再試行してください。',
ko: '동시 변경 사항|서버 버전이 변경되었습니다. 제안은 여기와 로컬 버전에 보존됩니다.|서버 버전|내 제안|비교 새로 고침|내 버전 저장|닫고 제안 유지|작업에 실패했습니다. 다시 시도하세요.',
zh: '并发修改|服务器版本已更改。你的提案保留在此处及本地版本中。|服务器版本|你的提案|刷新对比|保存我的版本|关闭并保留提案|操作失败，请重试。',
}
for (const [locale, row] of Object.entries(otherLocales)) text[locale] = row.split('|')
let dialogSequence = 0

function readBaseline(next, primaryKey, fallbackKey) {
  return next?.[primaryKey] ?? next?.[fallbackKey]
}

function openConflictDialog({
  data,
  payload,
  locale = 'en',
  refresh,
  retry,
  primaryKey,
  fallbackKey,
  parent = document.body,
}) {
  const labels = text[locale] || text.en
  const previous = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'revision-conflict-dialog'
  dialog.lang = locale
  dialog.dir = locale === 'ar' ? 'rtl' : 'ltr'
  const add = (tag, value, target = dialog) => {
    const node = document.createElement(tag)
    node.textContent = value
    target.append(node)
    return node
  }
  const heading = add('h2', labels[0])
  heading.id = 'revision-conflict-heading-' + (++dialogSequence)
  dialog.setAttribute('aria-labelledby', heading.id)
  const description = add('p', labels[1])
  description.id = heading.id + '-description'
  dialog.setAttribute('aria-describedby', description.id)
  const grid = add('div', '')
  grid.className = 'revision-conflict-columns'
  const currentColumn = add('section', '', grid)
  add('h3', labels[2], currentColumn)
  const current = add('pre', '', currentColumn)
  const proposedColumn = add('section', '', grid)
  add('h3', labels[3], proposedColumn)
  add('pre', JSON.stringify(payload, null, 2), proposedColumn)
  const status = add('p', '')
  status.setAttribute('role', 'status')
  const actions = add('div', '')
  actions.className = 'revision-conflict-actions'
  let baseline = readBaseline(data, primaryKey, fallbackKey)
  function display(next) {
    baseline = readBaseline(next, primaryKey, fallbackKey)
    current.textContent = JSON.stringify(next?.current ?? null, null, 2)
  }
  display(data)
  const controls = []
  async function run(action) {
    controls.forEach(button => { button.disabled = true })
    status.textContent = ''
    try { await action() }
    catch { status.textContent = labels[7] }
    finally { controls.forEach(button => { button.disabled = false }) }
  }
  function button(label, action) {
    const node = add('button', label, actions)
    node.type = 'button'
    node.className = 'portal-btn-secondary'
    node.onclick = action
    controls.push(node)
    return node
  }
  button(labels[4], () => run(async () => display(await refresh())))
  button(labels[5], () => run(async () => {
    if (typeof baseline !== 'string' || !baseline) throw new Error('Missing conflict baseline')
    const result = await retry(baseline)
    if (result.ok) dialog.close()
    else if (result.status === 409) display(result.data)
    else throw new Error('Retry failed')
  }))
  button(labels[6], () => dialog.close())
  const releaseTrap = trapFocus(dialog, previous)
  dialog.addEventListener('close', () => { releaseTrap(); dialog.remove() })
  parent.append(dialog)
  dialog.showModal()
  heading.tabIndex = -1
  heading.focus({ preventScroll: true })
  dialog.scrollTop = 0
  return dialog
}

/** Local review verdict conflict dialog (`current_verdict_id` / `base_verdict_id`). */
export function showVerdictConflict(options) {
  return openConflictDialog({
    ...options,
    primaryKey: 'current_verdict_id',
    fallbackKey: 'base_verdict_id',
  })
}

/** Cloud D1 content revision conflict dialog (`current_revision` / `base_revision`). */
export function showContentConflict(options) {
  return openConflictDialog({
    ...options,
    primaryKey: 'current_revision',
    fallbackKey: 'base_revision',
  })
}

function stripEtag(header) {
  if (!header) return null
  return header.trim().replace(/^W\//i, '').replace(/^"|"$/g, '').trim() || null
}

/**
 * Saves an item or question pool against D1 `/api/items/:slug` or `/api/questions/:slug`
 * using optimistic concurrency (`base_revision` + `If-Match`). On HTTP 409, surfaces both
 * remote and proposed payloads through `onConflict` (defaults to `showContentConflict`).
 */
export async function saveCloudContentWithConflict({
  origin,
  token,
  kind = 'item',
  slug,
  payload,
  baseRevision,
  locale = 'en',
  fetchImpl = fetch,
  onConflict = showContentConflict,
  onResolved = undefined,
}) {
  const segment = kind === 'question' ? 'questions' : 'items'
  const url = `${origin.replace(/\/$/, '')}/api/${segment}/${encodeURIComponent(slug)}`
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {}

  const send = async (revision) => {
    const body = revision ? { ...payload, base_revision: revision } : payload
    const headers = {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(revision ? { 'If-Match': `"${revision}"` } : {}),
    }
    const res = await fetchImpl(url, { method: 'PUT', headers, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    const etag = stripEtag(res.headers?.get?.('ETag'))
    const result = { ok: res.ok, status: res.status, data, etag }
    if (res.ok && typeof onResolved === 'function') {
      onResolved(etag || data?.revision_hash || null)
    }
    return result
  }

  const refresh = async () => {
    const res = await fetchImpl(url, { method: 'GET', headers: authHeaders })
    const current = await res.json().catch(() => null)
    return {
      current_revision: stripEtag(res.headers?.get?.('ETag')) || 'empty',
      current,
    }
  }

  const result = await send(baseRevision)
  if (result.status === 409 && typeof onConflict === 'function') {
    onConflict({
      data: result.data,
      payload,
      locale,
      refresh,
      retry: (nextRevision) => send(nextRevision),
    })
  }
  return result
}

/**
 * Stateful cloud D1 content revision tracker pairing `GET` ETag capture with
 * `PUT` optimistic concurrency (`base_revision` + `If-Match`) and conflict recovery.
 */
export function createCloudContentSync({
  getOrigin = () => String(''),
  getToken = () => String(''),
  getLocale = () => String('en'),
  fetchImpl = fetch,
  onConflict = showContentConflict,
} = {}) {
  const revisions = new Map()
  const cacheKey = (kind, slug) => `${kind === 'question' ? 'question' : 'item'}:${slug}`
  const remember = (kind, slug, tag) => {
    if (typeof tag === 'string' && tag) revisions.set(cacheKey(kind, slug), tag)
  }

  return {
    getRevision(kind = 'item', slug) {
      return revisions.get(cacheKey(kind, slug)) ?? null
    },
    async capture(kind = 'item', slug) {
      const origin = getOrigin()
      const token = getToken()
      if (!origin || !token || !slug) return null
      const segment = kind === 'question' ? 'questions' : 'items'
      const url = `${origin.replace(/\/$/, '')}/api/${segment}/${encodeURIComponent(slug)}`
      try {
        const res = await fetchImpl(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok) return null
        const tag = stripEtag(res.headers?.get?.('ETag'))
        if (tag) remember(kind, slug, tag)
        return tag
      } catch {
        return null
      }
    },
    async save(kind = 'item', slug, payload) {
      const origin = getOrigin()
      const token = getToken()
      if (!origin || !token || !slug) return { ok: false, status: 0, skipped: true }
      return saveCloudContentWithConflict({
        origin,
        token,
        kind,
        slug,
        payload,
        baseRevision: revisions.get(cacheKey(kind, slug)) || undefined,
        locale: getLocale(),
        fetchImpl,
        onConflict,
        onResolved: (tag) => remember(kind, slug, tag),
      })
    },
  }
}
