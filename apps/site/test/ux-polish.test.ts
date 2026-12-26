// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

// Load zero-export ux-polish.js once so globalThis.poliglottaInstallUxPolish is available.
const uxPolishSource = readFileSync('scripts/ui/ux-polish.js', 'utf8')

function installFresh(lang = 'it') {
  document.documentElement.lang = lang
  document.body.replaceChildren()
  delete (window as unknown as Record<string, unknown>).__pgUxPolishInstalled
  ;(window as unknown as Record<string, unknown>).__pgTipDelay = 0
  // Evaluate script freshly in current happy-dom realm
  // eslint-disable-next-line no-new-func
  new Function(uxPolishSource)()
}

describe('ux-polish custom validation & tooltips', () => {
  beforeAll(() => {
    installFresh('it')
  })

  beforeEach(() => {
    document.body.replaceChildren()
  })

  it('replaces native invalid popovers with localized .pg-validation-tip and clears on input', async () => {
    const form = document.createElement('form')
    const input = document.createElement('input')
    input.type = 'text'
    input.required = true
    form.appendChild(input)
    document.body.appendChild(form)

    const ev = new Event('invalid', { bubbles: false, cancelable: true })
    input.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)

    await Promise.resolve()

    const tip = document.querySelector('.pg-validation-tip')
    expect(tip).not.toBeNull()
    expect(tip?.getAttribute('role')).toBe('alert')
    expect(tip?.textContent).toBe('Compila questo campo.')
    expect(input.classList.contains('pg-field-invalid')).toBe(true)
    expect(input.getAttribute('aria-invalid')).toBe('true')

    input.value = 'alice'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(document.querySelector('.pg-validation-tip')).toBeNull()
    expect(input.classList.contains('pg-field-invalid')).toBe(false)
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  it('promotes native title attributes into integrated .pg-tooltip and hides on Escape', () => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.title = 'Apri menu tema'
    document.body.appendChild(btn)

    btn.dispatchEvent(new Event('pointerover', { bubbles: true }))
    expect(btn.hasAttribute('title')).toBe(false)
    expect(btn.getAttribute('data-pg-tip')).toBe('Apri menu tema')
    expect(btn.getAttribute('aria-label')).toBe('Apri menu tema')

    const tip = document.querySelector('.pg-tooltip')
    expect(tip).not.toBeNull()
    expect(tip?.getAttribute('role')).toBe('tooltip')
    expect(tip?.textContent).toBe('Apri menu tema')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(document.querySelector('.pg-tooltip')).toBeNull()
  })

  it('stays free of innerHTML and ES exports so it works inside inline script tags', () => {
    expect(uxPolishSource).not.toMatch(/innerHTML/)
    expect(uxPolishSource).not.toMatch(/\bexport\s+(default|const|function|let|var|\{)/)
  })
})
