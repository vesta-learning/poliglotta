import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LANG_FLAGS } from '../../../scripts/ui/locales-meta.js'
import { PROJECT_I18N, RESOURCES_I18N, RULES_I18N } from '../../../scripts/dev/i18n/hub-i18n.mjs'
import { GOVERNANCE_I18N } from '../../../scripts/dev/i18n/governance-i18n.mjs'
import { TEACHERS_I18N } from '../../../scripts/dev/i18n/teachers-i18n.mjs'
import { API_I18N } from '../../../scripts/dev/i18n/api-i18n.mjs'
import { ANKI_GUIDE_I18N } from '../../../scripts/dev/i18n/anki-guide-i18n.mjs'
import { ACCESSIBILITY_COPY } from '../../../scripts/dev/i18n/accessibility-i18n.mjs'
import { LEVEL_HUB_STRINGS } from '../../../scripts/studio/level-hub-i18n.js'
import { PORTAL_STRINGS } from '../../../scripts/studio/portal-i18n.js'
import { STAFF_I18N } from '../../../scripts/ui/staff-i18n.js'
import { ACCOUNT_I18N } from '../../../scripts/ui/account-i18n.js'
import { LEADERBOARD_I18N } from '../../../scripts/ui/leaderboard-i18n.js'

const ALL_15 = Object.keys(LANG_FLAGS).sort()

function assertAll15LocalesAndParity(name: string, dict: Record<string, Record<string, unknown>>) {
  const locales = Object.keys(dict).sort()
  expect(locales, `${name} should contain all 15 UI locales`).toEqual(ALL_15)
  const baseKeys = Object.keys(dict.en || {}).sort()
  expect(baseKeys.length, `${name} should have non-empty keys`).toBeGreaterThan(0)
  for (const loc of ALL_15) {
    const keys = Object.keys(dict[loc] || {}).sort()
    expect(keys, `${name}.${loc} key parity`).toEqual(baseKeys)
    let nonEmpty = 0
    for (const k of baseKeys) {
      const val = dict[loc]![k]
      if (typeof val === 'string') {
        if (val.trim().length > 0) nonEmpty++
      } else if (val !== null && val !== undefined) {
        nonEmpty++
      }
    }
    expect(nonEmpty, `${name}.${loc} has translated entries`).toBeGreaterThan(0)
  }
}

describe('standard pages 15-locale coverage', () => {
  it('defines complete 15-locale dictionaries with key parity across all standard pages and modules', () => {
    assertAll15LocalesAndParity('PROJECT_I18N', PROJECT_I18N)
    assertAll15LocalesAndParity('RESOURCES_I18N', RESOURCES_I18N)
    assertAll15LocalesAndParity('RULES_I18N', RULES_I18N)
    assertAll15LocalesAndParity('GOVERNANCE_I18N', GOVERNANCE_I18N)
    assertAll15LocalesAndParity('TEACHERS_I18N', TEACHERS_I18N)
    assertAll15LocalesAndParity('API_I18N', API_I18N)
    assertAll15LocalesAndParity('ANKI_GUIDE_I18N', ANKI_GUIDE_I18N)
    assertAll15LocalesAndParity('ACCESSIBILITY_COPY', ACCESSIBILITY_COPY)
    assertAll15LocalesAndParity('LEVEL_HUB_STRINGS', LEVEL_HUB_STRINGS)
    assertAll15LocalesAndParity('PORTAL_STRINGS', PORTAL_STRINGS)
    assertAll15LocalesAndParity('STAFF_I18N', STAFF_I18N)
    assertAll15LocalesAndParity('ACCOUNT_I18N', ACCOUNT_I18N)
    assertAll15LocalesAndParity('LEADERBOARD_I18N', LEADERBOARD_I18N)
  })

  it('marks every standard static dist page as localized so no missing-translation badge renders', () => {
    const pages = [
      'dist/project/index.html',
      'dist/resources/index.html',
      'dist/rules/index.html',
      'dist/governance/index.html',
      'dist/teachers/index.html',
      'dist/api/index.html',
      'dist/anki-guide/index.html',
      'dist/accessibility/index.html',
      'dist/mission/index.html',
      'dist/contribute/index.html',
      'dist/account/index.html',
      'dist/dashboard/index.html',
      'dist/leaderboard/index.html',
      'dist/roadmap/index.html',
      'dist/downloads/index.html',
    ]
    for (const p of pages) {
      const html = readFileSync(p, 'utf8')
      expect(html, `${p} localized marker`).toMatch(/data-localized-page|data-mission|class="[^"]*dl-hero/)
    }
  })

  it('removes legacy IT/EN-only t(it, en) helpers from dashboard and account clients', () => {
    const staffClient = readFileSync('scripts/ui/staff-page-client.js', 'utf8')
    const accountClient = readFileSync('scripts/ui/account-page-client.js', 'utf8')
    expect(staffClient).not.toMatch(/const\s+t\s*=\s*\(\s*it\s*,\s*en\s*\)/)
    expect(accountClient).not.toMatch(/const\s+t\s*=\s*\(\s*it\s*,\s*en\s*\)/)
    expect(staffClient).toContain('STAFF_I18N')
    expect(accountClient).toContain('ACCOUNT_I18N')
  })
})
