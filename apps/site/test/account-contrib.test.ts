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
})
