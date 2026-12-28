import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('account form validation, monochrome icons, and danger contrast', () => {
  it('uses var(--paper) for high-contrast danger button text in both light and dark themes', () => {
    const pageSrc = readFileSync('scripts/dev/account-page.mjs', 'utf8')
    expect(pageSrc).toContain('.ac-btn.is-danger { background: var(--bad); border-color: var(--bad); color: var(--paper); }')
    expect(pageSrc).toContain('.ac-btn.is-danger svg { color: var(--paper); }')
    expect(pageSrc).not.toMatch(/\.ac-btn\.is-danger\s*\{[^}]*color:\s*#fff/)
  })

  it('adds monochrome icons and live bindFormValidation guards across all account forms', () => {
    const src = readFileSync('scripts/ui/account-page-client.js', 'utf8')
    expect(src).toContain('function bindFormValidation(')
    expect(src).toContain('function makeIconBtn(')
    expect(src).toContain("makeIconBtn(disForm, 'shieldOff'")
    expect(src).toContain("makeIconBtn(pwForm, 'lock'")
    expect(src).toContain("makeIconBtn(unForm, 'at'")
    expect(src).toContain("makeIconBtn(recForm, 'refresh'")
    expect(src).toContain("makeIconBtn(tokForm, 'sparkles'")
    expect(src).toContain("makeIconBtn(delForm, 'trash'")
    expect(src).toContain("makeIconBtn(form, 'login'")
    expect(src).toContain("makeIconBtn(form, 'userPlus'")
    expect(src).toContain("makeIconBtn(form, 'key'")
    expect(src).toContain("makeIconBtn(verifyForm, 'check'")
    expect(src).not.toContain('innerHTML')
  })
})
