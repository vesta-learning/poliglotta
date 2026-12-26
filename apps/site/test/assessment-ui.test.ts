// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { correggi } from '@poliglotta/core'
import {
  renderDidacticFeedback,
  renderInteractiveQuestion,
  renderProvenancePill,
  renderStatusPill,
} from '../../../scripts/studio/question-ui.js'
import { extractMarkdownSources, renderSourcesBlock } from '../../../scripts/studio/rich-content.js'
import { versionPanel } from '../../../scripts/studio/versions.js'

describe('provenance capsules and security invariants', () => {
  it('renders distinct Poliglotta and UniversalCEFR capsules with tooltips', () => {
    const pg = renderProvenancePill({ source: 'poliglotta', license: 'CC-BY-4.0' }, 'it')
    expect(pg.textContent).toBe('Poliglotta')
    expect(pg.classList.contains('provenance-pill--poliglotta')).toBe(true)
    expect(pg.title).toContain('CC BY 4.0')

    const uc = renderProvenancePill(
      { source: 'universalcefr', datasetId: 'UniversalCEFR/cefr_sp_en' },
      'en',
    )
    expect(uc.textContent).toBe('UniversalCEFR')
    expect(uc.classList.contains('provenance-pill--universalcefr')).toBe(true)
    expect(uc.title).toContain('UniversalCEFR/cefr_sp_en')
  })

  it('keeps question-ui.js and placement.js strictly free of innerHTML', () => {
    expect(readFileSync('scripts/studio/question-ui.js', 'utf8')).not.toMatch(/\binnerHTML\b/)
    expect(readFileSync('scripts/landing/placement.js', 'utf8')).not.toMatch(/\binnerHTML\b/)
  })
})

describe('multi-format interactive question controls', () => {
  it('supports click-to-place and remove in multi-gap word bank and grades via correggi', () => {
    const onSubmit = vi.fn()
    const host = document.createElement('div')
    const q = {
      id: 'mg-bank-test',
      type: 'multi-gap',
      mode: 'bank',
      prompt: 'I ___ Elena and these ___ my cousins.',
      blanks: [{ accept: ['am'] }, { accept: ['are'] }],
      bank: ['am', 'are', 'is'],
      provenance: { source: 'poliglotta', license: 'CC-BY-4.0' },
    }
    renderInteractiveQuestion(host, q, { lang: 'it', targetLang: 'en', onSubmit })

    const chips = [...host.querySelectorAll('.mg-chip')] as HTMLButtonElement[]
    const slots = [...host.querySelectorAll('.mg-drop-slot')] as HTMLButtonElement[]
    const check = host.querySelector('button.primary') as HTMLButtonElement
    expect(check.disabled).toBe(true)

    // Place "am" in slot 0, "is" in slot 1, remove slot 1, place "are" in slot 1
    chips[0]!.click()
    chips[2]!.click()
    expect(check.disabled).toBe(false)
    slots[1]!.click()
    expect(check.disabled).toBe(true)
    chips[1]!.click()
    expect(check.disabled).toBe(false)

    check.click()
    expect(onSubmit).toHaveBeenCalledWith(['am', 'are'])

    const grade = correggi(q as never, q as never, onSubmit.mock.calls[0]![0], ['case', 'apostrophes'])
    expect(grade.corretto).toBe(true)
    expect(grade.esitiSpazi).toEqual([true, true])
  })

  it('supports inline dropdowns in multi-gap select mode', () => {
    const onSubmit = vi.fn()
    const host = document.createElement('div')
    const q = {
      id: 'mg-sel-test',
      type: 'multi-gap',
      mode: 'select',
      prompt: 'How ___ chairs and how ___ milk?',
      blanks: [
        { accept: ['many'], options: ['many', 'much'] },
        { accept: ['much'], options: ['many', 'much'] },
      ],
      provenance: { source: 'universalcefr', datasetId: 'UniversalCEFR/cefr_sp_en' },
    }
    renderInteractiveQuestion(host, q, { lang: 'en', targetLang: 'en', onSubmit })
    expect(host.querySelector('.provenance-pill')?.textContent).toBe('UniversalCEFR')

    const selects = [...host.querySelectorAll('.mg-select')] as HTMLSelectElement[]
    expect(selects).toHaveLength(2)
    selects[0]!.value = 'many'
    selects[0]!.dispatchEvent(new Event('change'))
    selects[1]!.value = 'much'
    selects[1]!.dispatchEvent(new Event('change'))
    ;(host.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    expect(onSubmit).toHaveBeenCalledWith(['many', 'much'])
  })

  it('supports clickable token selection and correction submit in error-id', () => {
    const onSubmit = vi.fn()
    const host = document.createElement('div')
    const q = {
      id: 'err-test',
      type: 'error-id',
      prompt: 'My sister walk to school.',
      wrong_token: 2,
      accept: ['walks'],
      provenance: { source: 'poliglotta', license: 'CC-BY-4.0' },
    }
    renderInteractiveQuestion(host, q, { lang: 'en', targetLang: 'en', onSubmit })
    const tokens = [...host.querySelectorAll('.error-token-btn')] as HTMLButtonElement[]
    expect(tokens).toHaveLength(5)
    tokens[2]!.click()
    expect(tokens[2]!.classList.contains('is-selected')).toBe(true)

    const input = host.querySelector('.error-correction-input') as HTMLInputElement
    input.value = 'walks'
    input.dispatchEvent(new Event('input'))
    ;(host.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'))
    expect(onSubmit).toHaveBeenCalledWith('2:walks')
  })
})

describe('structured 4-step didactic feedback', () => {
  it('renders verdict, per-blank chips, model sentence, and 4 pedagogical blocks for new items', () => {
    const host = document.createElement('div')
    const q = {
      id: 'mg-fb',
      type: 'multi-gap',
      mode: 'bank',
      prompt: 'We ___ ready and he ___ here.',
      blanks: [{ accept: ['are'] }, { accept: ['is'] }],
      provenance: { source: 'poliglotta', license: 'CC-BY-4.0' },
      didactic: {
        it: {
          why: 'We richiede are, he richiede is.',
          contrast: '✗ we is → ✓ we are',
          rule: 'Accorda be con ogni soggetto.',
          tip: 'Controlla prima il soggetto vicino.',
        },
        en: {
          why: 'We takes are, he takes is.',
          contrast: '✗ we is → ✓ we are',
          rule: 'Match be with each subject.',
          tip: 'Check the nearest subject first.',
        },
      },
    }
    renderDidacticFeedback(
      host,
      q,
      { ok: false, value: ['is', 'is'], esitiSpazi: [false, true] },
      { lang: 'it', targetLang: 'en' },
    )
    expect(host.querySelector('.didactic-status-badge')?.textContent).toContain('Da rivedere')
    expect(host.querySelectorAll('.didactic-blank-chip')).toHaveLength(2)
    expect(host.querySelector('.didactic-why')?.textContent).toContain('We richiede are')
    expect(host.querySelector('.didactic-contrast')?.textContent).toContain('we is')
    expect(host.querySelector('.didactic-rule')?.textContent).toContain('Accorda be')
    expect(host.querySelector('.didactic-tip')?.textContent).toContain('Controlla prima')
    expect(host.querySelector('.provenance-pill')?.textContent).toBe('Poliglotta')
  })

  it('falls back gracefully for legacy explanation strings', () => {
    const host = document.createElement('div')
    const q = {
      id: 'legacy-1',
      type: 'mcq',
      prompt: 'The train ___ here.',
      options: ['is', 'are'],
      answer: 0,
      distractors: { '1': 'Are is plural.' },
      explanation: 'The train is here. — Singular subject takes is.',
    }
    renderDidacticFeedback(
      host,
      q,
      { ok: false, value: 1 },
      { lang: 'en', targetLang: 'en', lesson: { title: 'Present of be', corpo: 'Use am/is/are.\n\n> I am here.' } },
    )
    expect(host.querySelector('.didactic-model-sentence')?.textContent).toBe('The train is here.')
    expect(host.querySelector('.didactic-why')?.textContent).toContain('Singular subject takes is.')
    expect(host.querySelector('.didactic-contrast')?.textContent).toContain('Are is plural.')
    expect(host.querySelector('.didactic-rule')?.textContent).toContain('Use am/is/are.')
  })
})

describe('admin hub polish and conditional UniversalCEFR badge', () => {
  it('removes right arrows, descriptions, and centers uniform Admin Hub cards in portal.js and portal.css', () => {
    const portalJs = readFileSync('scripts/studio/portal.js', 'utf8')
    const portalCss = readFileSync('scripts/studio/portal.css', 'utf8')
    expect(portalJs).not.toContain('admin-hub-arrow')
    expect(portalCss).not.toContain('.admin-hub-arrow')
    expect(portalJs).not.toContain("add(card,'p',tile.desc)")
    expect(portalCss).toMatch(/\.admin-hub-card\s*\{[^}]*text-align:\s*center/s)
    expect(portalCss).toMatch(/\.admin-hub-card\s*\{[^}]*min-height:\s*7\.5rem/s)
    expect(portalCss).toMatch(/\.admin-hub-head\s*\{[^}]*justify-content:\s*center/s)
    expect(portalJs).toContain('portal-qstats-card')
    expect(portalJs).toContain('Non verificato (0 valutati)')
  })

  it('hides the UniversalCEFR provenance chip from learners when count is zero', () => {
    const hub = readFileSync('scripts/studio/level-hub.js', 'utf8')
    const placement = readFileSync('scripts/landing/placement.js', 'utf8')
    expect(hub).toContain('if (meta.universalcefrCount > 0)')
    expect(placement).toContain('if (totalUniversal > 0)')
  })

  it('renders localized single-word Draft/Sources/Verified status pills and Wikipedia-style Sources blocks', () => {
    const draft = renderStatusPill('draft', 0, 'it')
    expect(draft.textContent).toBe('Bozza')
    expect(draft.dataset.status).toBe('draft')
    expect(renderStatusPill('draft', 0, 'en').textContent).toBe('Draft')
    expect(renderStatusPill('draft', 0, 'de').textContent).toBe('Entwurf')
    expect(renderStatusPill('draft', 0, 'fr').textContent).toBe('Brouillon')
    expect(renderStatusPill('draft', 0, 'ja').textContent).toBe('下書き')

    const sourced = renderStatusPill('sourced', 2, 'it')
    expect(sourced.textContent).toContain('Fonti (2)')
    expect(sourced.dataset.status).toBe('sourced')

    const verified = renderStatusPill('reviewed', 1, 'en')
    expect(verified.textContent).toBe('Verified')
    expect(verified.dataset.status).toBe('verified')

    const md = 'Intro.\n\n## Fonti\n- [CEFR Companion Volume](https://www.coe.int/en/web/common-european-framework-reference-languages) — Level A1\n- [Unsafe](javascript:alert(1)) — drop url\n'
    const parsed = extractMarkdownSources(md)
    expect(parsed).toHaveLength(2)
    expect(parsed[0].url).toContain('coe.int')
    expect(parsed[1].url).toBe('')

    const host = document.createElement('div')
    renderSourcesBlock(host, { body: md, lang: 'it' })
    expect(host.querySelectorAll('.pg-sources-list li')).toHaveLength(2)
    expect(host.querySelectorAll('.pg-sources-list a')).toHaveLength(1)

    const emptyHost = document.createElement('div')
    const onPropose = vi.fn()
    renderSourcesBlock(emptyHost, { body: 'No sources here', lang: 'it', onPropose })
    expect(emptyHost.querySelector('.pg-sources-empty')?.textContent).toContain('Nessuna fonte verificata')
    ;(emptyHost.querySelector('.pg-sources-btn') as HTMLButtonElement)?.click()
    expect(onPropose).toHaveBeenCalledOnce()
  })

  it('mounts Wikipedia-style Markdown toolbar with live preview and Table/+Fonte insertion in versions.js', () => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    })
    const parent = document.createElement('div')
    const titleSlot = document.createElement('div')
    function add(host: HTMLElement, tag: string, text = '', cls = '') {
      const node = document.createElement(tag)
      node.textContent = text
      node.className = cls
      host.append(node)
      return node
    }
    versionPanel({
      parent,
      titleSlot,
      add,
      onSaveVersion: vi.fn(),
      ui: 'it',
      record: { id: 'wiki-test', revision: '1', type: 'Lezione', prompt: 'Titolo', it: 'Regola base.' },
      button(host: HTMLElement, text: string, action: () => void, cls: string) {
        const btn = add(host, 'button', text, cls)
        btn.onclick = action
        return btn
      },
      renderRichText: (host: HTMLElement, text: string) => {
        host.textContent = text
      },
    })
    const toolbar = parent.querySelector('.wiki-md-toolbar')
    expect(toolbar).not.toBeNull()
    const btns = [...parent.querySelectorAll<HTMLButtonElement>('.wiki-md-btn')]
    const tableBtn = btns.find((b) => b.textContent === 'Tabella')
    const sourceBtn = btns.find((b) => b.textContent === '+ Fonte')
    expect(tableBtn).toBeDefined()
    expect(sourceBtn).toBeDefined()
    tableBtn?.click()
    sourceBtn?.click()
    const mdInput = parent.querySelector<HTMLTextAreaElement>('.wiki-md-input')!
    const live = parent.querySelector('.wiki-md-preview')!
    expect(mdInput.value).toContain('| Forma | Esempio | Nota |')
    expect(mdInput.value).toContain('## Fonti')
    expect(live.textContent).toContain('| Forma | Esempio | Nota |')
    expect(live.textContent).toContain('## Fonti')
    vi.unstubAllGlobals()
  })
})
