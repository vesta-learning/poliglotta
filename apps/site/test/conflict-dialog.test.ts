// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { saveCloudContentWithConflict, showContentConflict, showVerdictConflict } from '../../../scripts/studio/conflict-dialog.js'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'

afterEach(() => document.body.replaceChildren())
function mount(options = {}) {
  HTMLDialogElement.prototype.showModal = function() { this.open = true }
  HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new Event('close')) }
  const payload = {record_id:'sample', edited_payload:{it:'<img src=x onerror=alert(1)>'}}
  const retry = vi.fn().mockResolvedValue({ok:true,status:201})
  const refresh = vi.fn().mockResolvedValue({base_verdict_id:'fresh', current:{note:'fresh remote'}})
  const dialog = showVerdictConflict({
    payload, data:{current_verdict_id:'remote',current:{note:'remote'}},
    retry, refresh, ...options,
  })
  return {dialog,payload,retry,refresh,buttons:Array.from(dialog.querySelectorAll('button'))}
}

it('preserves both payloads as text and retries only after explicit user action', async () => {
  const {dialog,payload,retry,refresh,buttons} = mount()
  expect(dialog.querySelector('img')).toBeNull()
  expect(dialog.querySelectorAll('pre')[1].textContent).toContain(payload.edited_payload.it)
  expect(retry).not.toHaveBeenCalled()
  buttons[0].click()
  await vi.waitFor(() => expect(buttons[0].disabled).toBe(false))
  expect(refresh).toHaveBeenCalledOnce()
  expect(retry).not.toHaveBeenCalled()
  expect(dialog.querySelector('pre')!.textContent).toContain('fresh remote')
  buttons[1].click()
  await vi.waitFor(() => expect(retry).toHaveBeenCalledWith('fresh'))
  await vi.waitFor(() => expect(dialog.isConnected).toBe(false))
  expect(payload.edited_payload.it).toContain('<img')
})

it('requires a new explicit retry if the server changes again and retains failed proposals', async () => {
  const retry = vi.fn()
    .mockResolvedValueOnce({ok:false,status:409,data:{current_verdict_id:'again',current:{note:'again'}}})
    .mockRejectedValueOnce(new Error('offline'))
  const {dialog,buttons} = mount({retry})
  buttons[1].click()
  await vi.waitFor(() => expect(buttons[1].disabled).toBe(false))
  expect(retry).toHaveBeenCalledTimes(1)
  expect(dialog.querySelector('pre')!.textContent).toContain('again')
  buttons[1].click()
  await vi.waitFor(() => expect(dialog.querySelector('[role=status]')!.textContent).not.toBe(''))
  expect(retry).toHaveBeenLastCalledWith('again')
  expect(dialog.open).toBe(true)
  expect(dialog.querySelectorAll('pre')[1].textContent).toContain('<img')
})

it('provides dialog copy in every supported locale and handles RTL', () => {
  const titles = new Set()
  for (const locale of Object.keys(LANG_FLAGS)) {
    const {dialog,buttons} = mount({locale})
    titles.add(dialog.querySelector('h2')!.textContent)
    expect(dialog.dir).toBe(locale === 'ar' ? 'rtl' : 'ltr')
    expect(buttons.every(button => button.textContent.length > 0)).toBe(true)
    buttons[2].click()
    expect(dialog.isConnected).toBe(false)
  }
  expect(titles.size).toBe(15)
})

it('handles cloud D1 content 409 conflicts using base_revision, If-Match, and ETag refresh/retry', async () => {
  HTMLDialogElement.prototype.showModal = function() { this.open = true }
  HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new Event('close')) }
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = []
  const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>
    calls.push({ url, method: init.method || 'GET', headers, body: init.body as string | undefined })
    if (init.method === 'PUT' && headers['If-Match'] === '"rev-1"') {
      return new Response(
        JSON.stringify({
          conflict: true,
          base_revision: 'rev-1',
          current_revision: 'rev-2',
          current: { title: 'Remote v2' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (init.method === 'GET') {
      return new Response(JSON.stringify({ title: 'Remote v3' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: '"rev-3"' },
      })
    }
    return new Response(JSON.stringify({ success: true, revision_hash: 'rev-4' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ETag: '"rev-4"' },
    })
  })

  const res = await saveCloudContentWithConflict({
    origin: 'https://staff.poliglotta.org',
    token: 'tok-test',
    kind: 'question',
    slug: 'be-positive',
    payload: { title: 'Local draft' },
    baseRevision: 'rev-1',
    locale: 'it',
    fetchImpl: fetchImpl as unknown as typeof fetch,
  })
  expect(res.status).toBe(409)
  const dialog = document.querySelector('dialog.revision-conflict-dialog') as HTMLDialogElement
  expect(dialog).not.toBeNull()
  const buttons = Array.from(dialog.querySelectorAll('button'))
  // Refresh pulls latest ETag rev-3 from server
  buttons[0].click()
  await vi.waitFor(() => expect(dialog.querySelector('pre')!.textContent).toContain('Remote v3'))
  // Explicit retry sends base_revision rev-3 + If-Match "rev-3"
  buttons[1].click()
  await vi.waitFor(() => expect(dialog.isConnected).toBe(false))
  const retryCall = calls.at(-1)!
  expect(retryCall.url).toBe('https://staff.poliglotta.org/api/questions/be-positive')
  expect(retryCall.headers['If-Match']).toBe('"rev-3"')
  expect(JSON.parse(retryCall.body!).base_revision).toBe('rev-3')
})

it('showContentConflict keeps remote and proposed text safe without injecting HTML', () => {
  HTMLDialogElement.prototype.showModal = function() { this.open = true }
  HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new Event('close')) }
  const dialog = showContentConflict({
    data: { current_revision: 'abc', current: { rule: '<b>safe</b>' } },
    payload: { rule: '<script>alert(1)</script>' },
    refresh: vi.fn(),
    retry: vi.fn(),
  })
  expect(dialog.querySelector('script')).toBeNull()
  expect(dialog.querySelector('b')).toBeNull()
  expect(dialog.querySelectorAll('pre')[0].textContent).toContain('<b>safe</b>')
  expect(dialog.querySelectorAll('pre')[1].textContent).toContain('<script>')
})
