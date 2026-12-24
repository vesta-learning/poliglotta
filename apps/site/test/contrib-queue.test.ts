// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { renderContribQueue } from '../../../scripts/studio/contrib-queue.js'

function createHelpers() {
  const main = document.createElement('main')
  document.body.replaceChildren(main)

  function add(parent: Element, tag: string, text = '', cls = '') {
    const node = document.createElement(tag)
    if (text) node.textContent = text
    if (cls) node.className = cls
    parent.append(node)
    return node
  }

  function button(parent: Element, label: string, action: () => void, cls = '') {
    const b = add(parent, 'button', label, cls) as HTMLButtonElement
    b.type = 'button'
    b.onclick = action
    return b
  }

  function view(title: string) {
    main.replaceChildren()
    if (title) add(main, 'h1', title)
  }

  return { main, add, button, view }
}

const sampleSubmissions = [
  {
    id: 'sub-1',
    user_id: 'u-1',
    author_username: 'lucia_ai',
    author_elo: 1120,
    author_credibility: 1.45,
    kind: 'translation',
    course: 'en',
    level: 'A2',
    target_id: 'en.a2.past-simple',
    source_locale: 'it',
    target_locale: 'es',
    fields: {
      title: 'Pasado simple',
      explanation: 'Se usa para acciones terminadas en el pasado.',
    },
    license: 'CC BY 4.0',
    provenance: { source_type: 'original_llm_draft', source_license: 'CC BY 4.0' },
    cc_status: 'verified',
    ai_assisted: true,
    tool_name: 'Codex',
    status: 'crowd_ready',
    crowd_score: 2.75,
    votes_up: 3,
    votes_down: 0,
    crowd_consensus: { status: 'crowd_likely_good' },
    reviewed_by: null,
    review_note: null,
  },
  {
    id: 'sub-2',
    user_id: 'u-2',
    author_username: 'marco',
    author_elo: 980,
    author_credibility: 0.9,
    kind: 'example',
    course: 'de',
    level: 'B1',
    target_id: 'de.b1.passiv',
    source_locale: 'it',
    target_locale: 'de',
    fields: {
      sentence: 'Das Buch wird gelesen.',
    },
    license: 'CC BY 4.0',
    provenance: { source_type: 'user_note' },
    cc_status: 'needs_review',
    ai_assisted: false,
    tool_name: null,
    status: 'pending',
    crowd_score: 0.5,
    votes_up: 1,
    votes_down: 0,
    crowd_consensus: { status: 'pending' },
    reviewed_by: null,
    review_note: 'Controllare registro formale',
  },
  {
    id: 'sub-3',
    user_id: 'u-3',
    author_username: 'elena',
    author_elo: 1050,
    author_credibility: 1.15,
    kind: 'translation',
    course: 'en',
    level: 'A1',
    target_id: 'en.a1.be',
    source_locale: 'it',
    target_locale: 'fr',
    fields: { title: 'Le verbe être' },
    license: 'CC BY 4.0',
    provenance: {},
    cc_status: 'verified',
    ai_assisted: false,
    tool_name: null,
    status: 'approved',
    crowd_score: 3.1,
    votes_up: 4,
    votes_down: 0,
    crowd_consensus: { status: 'teacher_approved' },
    reviewed_by: 'prof-1',
    review_note: 'Ottima resa',
  },
]

describe('renderContribQueue', () => {
  it('contains zero innerHTML usage in scripts/studio/contrib-queue.js', () => {
    const direct = resolve(process.cwd(), 'scripts/studio/contrib-queue.js')
    const target = existsSync(direct) ? direct : resolve(process.cwd(), '../../scripts/studio/contrib-queue.js')
    const src = readFileSync(target, 'utf8')
    expect(src).not.toContain('innerHTML')
  })

  it('renders CC BY 4.0 badges, AI vs Human badge, Elo/credibility, crowd score, fields dl, and level data-level', async () => {
    const h = createHelpers()
    const api = vi.fn().mockResolvedValue({ ok: true, status: 200, data: { submissions: sampleSubmissions } })

    const handle = renderContribQueue({ ...h, api, user: { ruolo: 'teacher' } })
    await handle.ready

    expect(api).toHaveBeenCalledWith('/api/contrib/submissions?limit=50')
    expect(h.main.querySelector('.contrib-count-pill')?.textContent).toBe('3 contributi')

    const cards = h.main.querySelectorAll('.portal-item-card.contrib-card')
    expect(cards).toHaveLength(3)

    const first = cards[0]!
    expect(first.querySelector('.contrib-level-pill')?.getAttribute('data-level')).toBe('a2')
    const cc1 = first.querySelector('.contrib-badge-cc')!
    expect(cc1.classList.contains('is-good')).toBe(true)
    expect(cc1.textContent).toContain('CC BY 4.0')
    expect(cc1.textContent).toContain('original_llm_draft')
    expect(first.querySelector('.contrib-badge-ai')?.textContent).toBe('IA · Codex')
    expect(first.textContent).toContain('@lucia_ai · Elo 1120 · Cred. 1.45×')
    expect(first.textContent).toContain('Score 2.75 · +3 / -0')
    expect(first.querySelectorAll('dl.contrib-fields dt')[0]?.textContent).toBe('title')
    expect(first.querySelectorAll('dl.contrib-fields dd')[0]?.textContent).toBe('Pasado simple')

    const second = cards[1]!
    expect(second.querySelector('.contrib-level-pill')?.getAttribute('data-level')).toBe('b1')
    const cc2 = second.querySelector('.contrib-badge-cc')!
    expect(cc2.classList.contains('is-warn')).toBe(true)
    expect(second.querySelector('.contrib-badge-ai')?.textContent).toBe('Umano')
    expect(second.querySelector('.portal-item-note')?.textContent).toContain('Controllare registro formale')

    // Approved card hides vote and decision controls
    const third = cards[2]!
    expect(third.querySelector('.portal-item-actions')).toBeNull()
    expect(third.querySelector('.contrib-decision-bar')).toBeNull()
  })

  it('sends expected query params when status, course, or locale filters change and filters search client-side', async () => {
    const h = createHelpers()
    const api = vi.fn().mockResolvedValue({ ok: true, status: 200, data: { submissions: sampleSubmissions } })

    const handle = renderContribQueue({ ...h, api, user: { ruolo: 'admin' } })
    await handle.ready

    const selects = h.main.querySelectorAll('select')
    expect(selects).toHaveLength(3)
    const [statusSel, courseSel, localeSel] = selects

    statusSel!.value = 'crowd_ready'
    statusSel!.dispatchEvent(new Event('change'))
    await vi.waitFor(() => {
      expect(api).toHaveBeenCalledWith('/api/contrib/submissions?status=crowd_ready&limit=50')
    })

    courseSel!.value = 'de'
    courseSel!.dispatchEvent(new Event('change'))
    await vi.waitFor(() => {
      expect(api).toHaveBeenCalledWith('/api/contrib/submissions?status=crowd_ready&course=de&limit=50')
    })

    localeSel!.value = 'es'
    localeSel!.dispatchEvent(new Event('change'))
    await vi.waitFor(() => {
      expect(api).toHaveBeenCalledWith('/api/contrib/submissions?status=crowd_ready&course=de&locale=es&limit=50')
    })

    const callsBeforeSearch = api.mock.calls.length
    const search = h.main.querySelector('input[type="search"]') as HTMLInputElement
    search.value = 'acciones terminadas'
    search.dispatchEvent(new Event('input'))

    expect(api.mock.calls.length).toBe(callsBeforeSearch)
    expect(h.main.querySelectorAll('.contrib-card')).toHaveLength(1)
    expect(h.main.querySelector('.contrib-count-pill')?.textContent).toBe('1 contributo')
  })

  it('sends peer vote POST request and reloads the list', async () => {
    const h = createHelpers()
    const api = vi.fn(async (_url: string, opts?: RequestInit) => {
      if (opts?.method === 'POST') {
        return { ok: true, status: 200, data: { id: 'sub-1', vote: 'approve' } }
      }
      return { ok: true, status: 200, data: { submissions: [sampleSubmissions[0]] } }
    })

    const handle = renderContribQueue({ ...h, api, user: { ruolo: 'student' } })
    await handle.ready

    // Non-reviewer cannot see decision buttons
    expect(h.main.querySelector('.contrib-decision-bar')).toBeNull()

    const voteButtons = h.main.querySelectorAll('.portal-item-actions button')
    expect(voteButtons).toHaveLength(2)
    ;(voteButtons[0] as HTMLButtonElement).click()

    await vi.waitFor(() => {
      expect(api).toHaveBeenCalledWith('/api/contrib/submissions/sub-1/vote', {
        method: 'POST',
        body: JSON.stringify({ vote: 'approve' }),
      })
      expect(api).toHaveBeenCalledTimes(3)
    })
  })

  it('sends reviewer decision POST with optional note and shows settlement feedback', async () => {
    const h = createHelpers()
    const api = vi.fn(async (_url: string, opts?: RequestInit) => {
      if (opts?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          data: {
            id: 'sub-1',
            decision: 'approved',
            author_settlement: { user_id: 'u-1', xp_delta: 35, credibility_delta: 0.1, elo_delta: 18 },
            settled_voters: 3,
            chained_updates: [{ user_id: 'u-9' }, { user_id: 'u-10' }],
          },
        }
      }
      return { ok: true, status: 200, data: { submissions: [sampleSubmissions[0]] } }
    })

    const handle = renderContribQueue({ ...h, api, user: { ruolo: 'teacher' } })
    await handle.ready

    const noteInput = h.main.querySelector('.contrib-note-input') as HTMLInputElement
    noteInput.value = 'Traduzione chiara e conforme'
    const approveBtn = h.main.querySelector('.contrib-btn-approve') as HTMLButtonElement
    approveBtn.click()

    await vi.waitFor(() => {
      expect(api).toHaveBeenCalledWith('/api/contrib/submissions/sub-1/decision', {
        method: 'POST',
        body: JSON.stringify({ decision: 'approved', note: 'Traduzione chiara e conforme' }),
      })
      const statusText = h.main.querySelector('[role="status"]')?.textContent || ''
      expect(statusText).toContain('Elo +18')
      expect(statusText).toContain('3 voti regolati')
      expect(statusText).toContain('2')
    })
  })

  it('handles 401, 404, and network errors gracefully', async () => {
    for (const scenario of [
      { impl: () => Promise.resolve({ ok: false, status: 401, data: {} }), match: /Accesso richiesto/ },
      { impl: () => Promise.resolve({ ok: false, status: 404, data: {} }), match: /non disponibile/ },
      { impl: () => Promise.reject(new Error('offline')), match: /non raggiungibile/ },
    ]) {
      const h = createHelpers()
      const api = vi.fn().mockImplementation(scenario.impl)
      const handle = renderContribQueue({ ...h, api, user: { ruolo: 'admin' } })
      await handle.ready
      expect(h.main.querySelector('[role="status"]')?.textContent).toMatch(scenario.match)
      expect(h.main.querySelectorAll('.contrib-card')).toHaveLength(0)
    }
  })
})
