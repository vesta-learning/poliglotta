// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const FORBIDDEN_LANDING_RE = /Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i

function readAccountSource(): string {
  const direct = resolve(process.cwd(), 'scripts/ui/account.js')
  const target = existsSync(direct) ? direct : resolve(process.cwd(), '../../scripts/ui/account.js')
  return readFileSync(target, 'utf8')
}

function mountAccountScript(fetchImpl: typeof fetch) {
  document.documentElement.lang = 'it'
  document.body.replaceChildren()
  const header = document.createElement('header')
  const controls = document.createElement('div')
  controls.className = 'header-controls'
  header.append(controls)
  document.body.append(header)

  // Ensure dialog showModal/close behave consistently in happy-dom
  if (typeof HTMLDialogElement !== 'undefined') {
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal() {
        this.open = true
      }
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close() {
        if (!this.open) return
        this.open = false
        this.dispatchEvent(new Event('close'))
      }
    }
  }

  vi.stubGlobal('fetch', fetchImpl)
  delete (window as unknown as Record<string, unknown>).__poliglottaAccountInit
  const src = readAccountSource()
  // Execute IIFE in current happy-dom window context
  new Function(src)()

  const trigger = document.querySelector('[data-account-trigger]') as HTMLButtonElement
  const dialog = document.querySelector('dialog.account-dialog') as HTMLDialogElement
  return { trigger, dialog }
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(String(key), String(value))
    },
  }
}

let storage = createMemoryStorage()

function seedSession(token = 'tok-test-123') {
  storage.setItem('polyglotta.apiOrigin', 'https://api.example.org')
  storage.setItem(
    'polyglotta.session.v1',
    JSON.stringify({
      token,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      user: { username: 'giulia_en', role: 'learner' },
    }),
  )
}

const sampleSubmissions = [
  {
    id: 'sub-101',
    target_id: 'en.a2.past-simple',
    course: 'en',
    level: 'A2',
    source_locale: 'it',
    target_locale: 'es',
    cc_status: 'verified',
    ai_assisted: true,
    tool_name: 'Codex',
    fields: { title: 'Pasado simple', explanation: 'Acciones terminadas.' },
  },
  {
    id: 'sub-102',
    target_id: 'de.a1.sein',
    course: 'de',
    level: 'A1',
    source_locale: 'it',
    target_locale: 'de',
    cc_status: 'needs_review',
    ai_assisted: false,
    fields: { sentence: 'Ich bin hier.' },
  },
]

describe('account.js focus restoration and learner crowd-vote UI', () => {
  beforeEach(() => {
    storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    storage.clear()
  })

  it('localizes registration errors, preserves input and dismisses the timed notice', async () => {
    vi.useFakeTimers()
    try {
      const languages = 'ar de en es fr hi it ja ko nl pl pt ru tr zh'.split(' ')
      const labels = new Set()
      for (const locale of languages) {
        storage.setItem('polyglotta.ui', locale)
        let code = 409
        const {dialog} = mountAccountScript(async () => new Response('{}', {status:code}))
        const open = (window as unknown as {poliglottaOpenAccount:(tab:string)=>void}).poliglottaOpenAccount
        open('register')
        const input = dialog.querySelector<HTMLInputElement>('[name=username]')!
        input.value = 'learner'
        const suggest = dialog.querySelector<HTMLButtonElement>('.account-pw-suggest')!
        labels.add(suggest.textContent)
        suggest.click()
        const form = dialog.querySelector('form')!
        const notice = dialog.querySelector<HTMLElement>('.account-status')!
        const submit = async () => {
          form.dispatchEvent(new Event('submit',{cancelable:true}))
          await vi.advanceTimersByTimeAsync(10)
          expect(notice.hidden).toBe(false)
          expect(notice.querySelector('.account-countdown')).not.toBeNull()
          return notice.textContent
        }
        const duplicate = await submit()
        code = 503
        expect(await submit()).not.toBe(duplicate)
        await vi.advanceTimersByTimeAsync(6000)
        expect(notice.hidden).toBe(true)
        expect(input.value).toBe('learner')
        dialog.close()
      }
      expect(labels.size).toBe(15)
    } finally {vi.useRealTimers()}
  })

  it('shows token activity and an environment variable instead of embedding credentials', async () => {
    seedSession()
    const {trigger,dialog} = mountAccountScript(async input => new Response(JSON.stringify(
      String(input).endsWith('/api/me/contrib-tokens') ? {tokens:[{name:'fixture',last_used_at:null}]} : {}
    )))
    trigger.click()
    const panel = Array.from(dialog.querySelectorAll('details')).find(el=>el.textContent?.includes('POLIGLOTTA_TOKEN'))!
    panel.open = true
    panel.dispatchEvent(new Event('toggle'))
    await vi.waitFor(()=>expect(panel.textContent).toContain('Ultimo utilizzo · Mai'))
    expect(panel.textContent).toContain('Authorization: Bearer ${POLIGLOTTA_TOKEN}')
  })

  it('derives learning grades and complete language badges from qualifying assessments', () => {
    seedSession()
    const version = JSON.stringify([{slug:'lesson',chapter:'chapter'}])
    const completed = {version,scores:{lesson:'19 / 20'},tests:{chapter:'19 / 20',final:'19 / 20'}}
    for (const level of ['a1','a2','b1','b2','c1','c2']) {
      storage.setItem('polyglotta.studio.'+level+'.v1',JSON.stringify(completed))
    }
    storage.setItem('polyglotta.studio.de.a1.v1',JSON.stringify({...completed,tests:{chapter:'19 / 20',final:'18 / 20'}}))
    const fetchMock=vi.fn(async () => Response.json({}))
    const {trigger,dialog}=mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()
    expect(dialog.textContent).toContain('102 punti')
    expect(dialog.textContent).toContain('🏅 inglese')
    expect(dialog.textContent).toContain('tedesco · 0 / 6')
  })

  it.each(['api', 'legacy', 'progress', 'encoded'])('restores %s cloud envelopes without replacing local study or session data', async (format) => {
    seedSession('restore-user')
    const existing = {'lesson-a':'10 / 10'}
    storage.setItem('polyglotta.studio.a1.v1', JSON.stringify(existing))
    storage.setItem('polyglotta.vocab.en.a1.v1', JSON.stringify({card:{known:false,dueAt:123,intervalDays:0}}))
    storage.setItem('polyglotta.listening.en.a1.v1', JSON.stringify({local:true}))
    const remote = {
      'polyglotta.studio.a1.v1': {remote:'8 / 10'},
      'polyglotta.studio.b1.v1': {scores:{remote:'10 / 10'}},
      'polyglotta.vocab.en.a1.v1': {card:true},
      'polyglotta.listening.en.a1.v1': {remote:true},
      'polyglotta.session.v1': {token:'untrusted'},
    }
    const payload = format === 'api' ? {payload:{progress:remote},updated_at:'2026-01-01'}
      : format === 'progress' ? {progress:remote}
      : format === 'encoded' ? {payload:JSON.stringify({progress:remote})} : remote
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      Response.json(String(input).endsWith('/api/me/progress') ? payload : {}))
    const {trigger,dialog} = mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()
    const pull = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Ripristina dal cloud')!
    pull.click()
    await vi.waitFor(() => expect(pull.disabled).toBe(false))
    expect(JSON.parse(storage.getItem('polyglotta.studio.b1.v1')!)).toEqual(remote['polyglotta.studio.b1.v1'])
    expect(JSON.parse(storage.getItem('polyglotta.studio.a1.v1')!)).toEqual(existing)
    expect(JSON.parse(storage.getItem('polyglotta.vocab.en.a1.v1')!)).toEqual({card:{known:false,dueAt:123,intervalDays:0}})
    expect(JSON.parse(storage.getItem('polyglotta.listening.en.a1.v1')!)).toEqual({local:true})
    expect(JSON.parse(storage.getItem('polyglotta.session.v1')!).token).toBe('restore-user')
  })

  it.each([200,401])('ignores a delayed cloud restore after switching accounts (%s)', async (status) => {
    seedSession('first-user')
    let finish!: (response: Response) => void
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      String(input).endsWith('/api/me/progress')
        ? new Promise<Response>(resolve => { finish = resolve })
        : Promise.resolve(Response.json({})))
    const {trigger,dialog} = mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()
    const pull = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Ripristina dal cloud')!
    pull.click()
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    seedSession('second-user')
    finish(Response.json({payload:{progress:{'polyglotta.studio.b1.v1':{scores:{private:'10 / 10'}}}}}, {status}))
    await vi.waitFor(() => expect(pull.disabled).toBe(false))
    expect(storage.getItem('polyglotta.studio.b1.v1')).toBeNull()
    expect(JSON.parse(storage.getItem('polyglotta.session.v1')!).token).toBe('second-user')
  })

  it.each([{payload:null},{payload:[]},{payload:{progress:[]}},{payload:'not-json'}])('ignores malformed or empty cloud envelopes: %j', async (payload) => {
    seedSession('restore-user')
    storage.setItem('polyglotta.studio.a1.v1', JSON.stringify({scores:{local:'10 / 10'}}))
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      Response.json(String(input).endsWith('/api/me/progress') ? payload : {}))
    const {trigger,dialog} = mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()
    const pull = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Ripristina dal cloud')!
    pull.click()
    await vi.waitFor(() => expect(pull.disabled).toBe(false))
    expect(JSON.parse(storage.getItem('polyglotta.studio.a1.v1')!)).toEqual({scores:{local:'10 / 10'}})
    expect(storage.getItem('payload')).toBeNull()
  })

  it('preserves local progress and surfaces a rejected cloud write', async () => {
    seedSession('stale-user')
    const key = 'polyglotta.studio.a1.v1'
    storage.setItem(key, JSON.stringify({scores:{local:'10 / 10'}}))
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).endsWith('/api/me/progress')) return Response.json({})
      if (init?.method === 'PUT') {
        expect(JSON.parse(String(init.body))).toEqual({
          updated_at: '2026-01-01T00:00:00.000Z',
          payload: {progress:{[key]:{scores:{local:'10 / 10'}}}},
        })
        return Response.json({error:'conflict'}, {status:409})
      }
      return Response.json({payload:{progress:{[key]:{scores:{local:'10 / 10'}}}},updated_at:'2026-01-01T00:00:00.000Z'})
    })
    const {trigger,dialog} = mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()
    const push = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'Sincronizza ora')!
    push.click()
    await vi.waitFor(() => expect(push.disabled).toBe(false))
    expect(dialog.textContent).toContain('I progressi cloud sono cambiati')
    expect(JSON.parse(storage.getItem(key)!)).toEqual({scores:{local:'10 / 10'}})
  })

  it('contains zero innerHTML usage in scripts/ui/account.js', () => {
    expect(readAccountSource()).not.toContain('innerHTML')
  })

  it('does not violate landing isolation forbidden words in scripts/ui/account.js', () => {
    expect(readAccountSource()).not.toMatch(FORBIDDEN_LANDING_RE)
  })

  it('restores focus to the opener element when the account dialog closes', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    const { dialog } = mountAccountScript(fetchMock as unknown as typeof fetch)

    const opener = document.createElement('button')
    opener.type = 'button'
    opener.textContent = 'External opener'
    document.body.append(opener)
    opener.focus()
    expect(document.activeElement).toBe(opener)

    const openFn = (window as unknown as { poliglottaOpenAccount: (tab?: string) => void }).poliglottaOpenAccount
    openFn('login')
    expect(dialog.open).toBe(true)

    const focusSpy = vi.spyOn(opener, 'focus')
    dialog.close()
    expect(dialog.open).toBe(false)
    expect(focusSpy).toHaveBeenCalledTimes(1)
  })

  it('fetches pending submissions on expanding Community votes and sends approve/reject vote POSTs', async () => {
    seedSession('tok-learner-abc')

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/reputation/me')) {
        return new Response(JSON.stringify({ level: 2, xp: 140 }), { status: 200 })
      }
      if (url.endsWith('/api/me')) {
        return new Response(
          JSON.stringify({ user: { ruolo: 'learner', public_profile: false, languages: { studying: [], known: [] } } }),
          { status: 200 },
        )
      }
      if (url.includes('/api/contrib/submissions?status=pending&limit=6')) {
        return new Response(JSON.stringify({ submissions: sampleSubmissions }), { status: 200 })
      }
      if (url.includes('/vote') && init?.method === 'POST') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response(JSON.stringify({}), { status: 200 })
    })

    const { trigger, dialog } = mountAccountScript(fetchMock as unknown as typeof fetch)
    trigger.click()

    const details = dialog.querySelector('details.account-section.account-crowd-box') as HTMLDetailsElement
    expect(details).not.toBeNull()
    expect(details.querySelector('summary')?.textContent).toBe('Voti comunità')

    details.open = true
    details.dispatchEvent(new Event('toggle'))

    await vi.waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) =>
        String(url) === 'https://api.example.org/api/contrib/submissions?status=pending&limit=6',
      )
      expect(call).toBeTruthy()
      const headers = (call?.[1]?.headers || {}) as Record<string, string>
      expect(headers.Authorization).toBe('Bearer tok-learner-abc')
      expect(details.textContent).toContain('en.a2.past-simple')
      expect(details.textContent).toContain('EN A2')
      expect(details.textContent).toContain('it → es')
      expect(details.textContent).toContain('CC BY 4.0 · Verificata')
      expect(details.textContent).toContain('AI · Codex')
      expect(details.textContent).toContain('Pasado simple')
      expect(details.textContent).toContain('Umano')
    })

    const buttons = Array.from(details.querySelectorAll('.account-crowd-list button')) as HTMLButtonElement[]
    const approveBtn = buttons.find((b) => b.textContent === '+1 Approva')!
    const rejectBtn = buttons.find((b) => b.textContent === '-1 Rifiuta')!
    expect(approveBtn).toBeTruthy()
    expect(rejectBtn).toBeTruthy()

    approveBtn.click()
    await vi.waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url) === 'https://api.example.org/api/contrib/submissions/sub-101/vote' &&
          init?.method === 'POST',
      )
      expect(postCall).toBeTruthy()
      expect(postCall?.[1]?.body).toBe(JSON.stringify({ vote: 'approve' }))
      expect(details.querySelector('[role="status"]')?.textContent).toContain('(+1)')
    })

    const refreshedButtons = Array.from(details.querySelectorAll('.account-crowd-list button')) as HTMLButtonElement[]
    const refreshedRejectBtn = refreshedButtons.find((b) => b.textContent === '-1 Rifiuta')!
    refreshedRejectBtn.click()
    await vi.waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url) === 'https://api.example.org/api/contrib/submissions/sub-101/vote' &&
          init?.method === 'POST' &&
          init?.body === JSON.stringify({ vote: 'reject' }),
      )
      expect(postCall).toBeTruthy()
      expect(details.querySelector('[role="status"]')?.textContent).toContain('(-1)')
    })
  })

  it('handles 401, 404, and network errors gracefully in Community votes', async () => {
    const scenarios = [
      {
        respond: () => Promise.resolve(new Response(JSON.stringify({}), { status: 401 })),
        expected: /Accesso richiesto/,
      },
      {
        respond: () => Promise.resolve(new Response(JSON.stringify({}), { status: 404 })),
        expected: /non disponibile/,
      },
      {
        respond: () => Promise.reject(new Error('network down')),
        expected: /non raggiungibile/,
      },
    ]

    for (const scenario of scenarios) {
      storage.clear()
      seedSession('tok-err')
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/contrib/submissions')) return scenario.respond()
        return new Response(JSON.stringify({ user: { ruolo: 'learner', languages: { studying: [], known: [] } } }), { status: 200 })
      })

      const { trigger, dialog } = mountAccountScript(fetchMock as unknown as typeof fetch)
      trigger.click()
      const details = dialog.querySelector('details.account-crowd-box') as HTMLDetailsElement
      details.open = true
      details.dispatchEvent(new Event('toggle'))

      await vi.waitFor(() => {
        expect(details.querySelector('[role="status"]')?.textContent).toMatch(scenario.expected)
      })
    }
  })

  it('defines ACCOUNT_I18N for all 15 UI locales with non-empty core keys', () => {
    const EXPECTED_LOCALES = [
      'en', 'it', 'fr', 'es', 'de', 'pt', 'nl', 'pl', 'ru', 'tr', 'ar', 'hi', 'ja', 'ko', 'zh',
    ]
    const REQUIRED_KEYS = [
      'titleGuest',
      'titleProfile',
      'close',
      'tabLogin',
      'tabRegister',
      'username',
      'password',
      'confirmPassword',
      'newPassword',
      'forgotPassword',
      'submitLogin',
      'submitRegister',
      'submitRecover',
      'recoveryHeading',
      'recoveryCode',
      'copy',
      'copied',
      'recoveryDone',
      'syncHeading',
      'syncNow',
      'syncRestore',
      'crowdHeading',
      'crowdRefresh',
      'crowdApprove',
      'crowdReject',
      'crowdEmpty',
      'signOut',
      'clearLocalOnSignOut',
    ]

    const src = readAccountSource()
    const match = src.match(/var ACCOUNT_I18N = (\{[\s\S]*?\n  \})\n\n  function msg\(/)
    expect(match).not.toBeNull()
    const table = new Function(`return (${match![1]})`)() as Record<string, Record<string, string>>

    expect(Object.keys(table).sort()).toEqual([...EXPECTED_LOCALES].sort())
    for (const locale of EXPECTED_LOCALES) {
      expect(table[locale], locale).toBeTruthy()
      for (const key of REQUIRED_KEYS) {
        const value = table[locale][key]
        expect(typeof value, `${locale}.${key}`).toBe('string')
        expect(value.trim().length, `${locale}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('sets dir="rtl" when polyglotta.ui is ar and renders localized chrome for RTL and LTR locales', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))

    // Arabic (RTL) guest view
    storage.setItem('polyglotta.ui', 'ar')
    const ar = mountAccountScript(fetchMock as unknown as typeof fetch)
    ar.trigger.click()
    expect(ar.dialog.dir).toBe('rtl')
    expect(ar.dialog.lang).toBe('ar')
    expect(ar.dialog.querySelector('#account-dialog-title')?.textContent).toBe('حساب Poliglotta')
    expect(ar.dialog.querySelector('.account-close')?.getAttribute('aria-label')).toBe('إغلاق')
    expect(ar.dialog.querySelector('.account-submit')?.textContent).toBe('تسجيل الدخول')

    // Arabic (RTL) signed-in view
    seedSession('tok-ar')
    ar.dialog.close()
    ar.trigger.click()
    expect(ar.dialog.dir).toBe('rtl')
    expect(ar.dialog.querySelector('#account-dialog-title')?.textContent).toBe('ملف الحساب')
    expect(ar.dialog.querySelector('details.account-crowd-box summary')?.textContent).toBe('تصويت المجتمع')
    expect(ar.dialog.querySelector('.account-signout')?.textContent).toBe('تسجيل الخروج')

    // French (LTR)
    storage.clear()
    storage.setItem('polyglotta.ui', 'fr')
    const fr = mountAccountScript(fetchMock as unknown as typeof fetch)
    fr.trigger.click()
    expect(fr.dialog.dir).toBe('ltr')
    expect(fr.dialog.lang).toBe('fr')
    expect(fr.dialog.querySelector('#account-dialog-title')?.textContent).toBe('Compte Poliglotta')
    expect(fr.dialog.querySelector('.account-close')?.getAttribute('aria-label')).toBe('Fermer')
  })

  it('preserves local progress on normal sign-out and clears only study keys when opted in', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    // Normal logout (checkbox unchecked): study progress remains intact
    seedSession('tok-keep')
    storage.setItem('polyglotta.ui', 'it')
    storage.setItem('polyglotta.reading.v1', '{"theme":"dark"}')
    storage.setItem('polyglotta.studio.a1.v1', '{"scores":{"a":1}}')
    storage.setItem('polyglotta.vocab.en.a1.v1', '{"w":true}')
    storage.setItem('polyglotta.listening.en.a1.v1', '{"l":true}')
    storage.setItem('polyglotta.placement', '{"level":"A1"}')
    storage.setItem('polyglotta.votes.v1', '{"x":5}')

    const keep = mountAccountScript(fetchMock as unknown as typeof fetch)
    keep.trigger.click()
    const keepCheck = keep.dialog.querySelector('.account-signout-clear input[type="checkbox"]') as HTMLInputElement
    expect(keepCheck).not.toBeNull()
    expect(keepCheck.checked).toBe(false)
    ;(keep.dialog.querySelector('.account-signout') as HTMLButtonElement).click()

    await vi.waitFor(() => {
      expect(storage.getItem('polyglotta.session.v1')).toBeNull()
    })
    expect(storage.getItem('polyglotta.studio.a1.v1')).toBe('{"scores":{"a":1}}')
    expect(storage.getItem('polyglotta.vocab.en.a1.v1')).toBe('{"w":true}')
    expect(storage.getItem('polyglotta.listening.en.a1.v1')).toBe('{"l":true}')
    expect(storage.getItem('polyglotta.placement')).toBe('{"level":"A1"}')
    expect(storage.getItem('polyglotta.votes.v1')).toBe('{"x":5}')
    expect(storage.getItem('polyglotta.ui')).toBe('it')
    expect(storage.getItem('polyglotta.reading.v1')).toBe('{"theme":"dark"}')

    // Opt-in shared-browser logout (checkbox checked): wipes study keys, preserves prefs
    seedSession('tok-wipe')
    const wipe = mountAccountScript(fetchMock as unknown as typeof fetch)
    wipe.trigger.click()
    const wipeCheck = wipe.dialog.querySelector('.account-signout-clear input[type="checkbox"]') as HTMLInputElement
    wipeCheck.checked = true
    ;(wipe.dialog.querySelector('.account-signout') as HTMLButtonElement).click()

    await vi.waitFor(() => {
      expect(storage.getItem('polyglotta.session.v1')).toBeNull()
    })
    expect(storage.getItem('polyglotta.studio.a1.v1')).toBeNull()
    expect(storage.getItem('polyglotta.vocab.en.a1.v1')).toBeNull()
    expect(storage.getItem('polyglotta.listening.en.a1.v1')).toBeNull()
    expect(storage.getItem('polyglotta.placement')).toBeNull()
    expect(storage.getItem('polyglotta.votes.v1')).toBeNull()
    expect(storage.getItem('polyglotta.ui')).toBe('it')
    expect(storage.getItem('polyglotta.reading.v1')).toBe('{"theme":"dark"}')
  })
})
