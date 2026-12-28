import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'

const TEMPLATE_DIR = '.github/ISSUE_TEMPLATE'
const FORM_FILES = [
  'bug_report.yml',
  'linguistic_erratum.yml',
  'source_citation.yml',
  'new_language.yml',
]
const VALID_FIELD_TYPES = new Set(['markdown', 'textarea', 'input', 'dropdown', 'checkboxes'])

describe('GitHub issue and PR templates', () => {
  it('validates ISSUE_TEMPLATE/config.yml', () => {
    const cfg = parseYaml(readFileSync(`${TEMPLATE_DIR}/config.yml`, 'utf8'))
    expect(cfg.blank_issues_enabled).toBe(false)
    expect(Array.isArray(cfg.contact_links)).toBe(true)
    expect(cfg.contact_links.length).toBeGreaterThanOrEqual(3)
    for (const link of cfg.contact_links) {
      expect(typeof link.name).toBe('string')
      expect(link.url).toMatch(/^https:\/\/github\.com\/vesta-learning\/poliglotta\//)
      expect(typeof link.about).toBe('string')
    }
  })

  it('validates all four GitHub issue form YAMLs', () => {
    for (const file of FORM_FILES) {
      const full = `${TEMPLATE_DIR}/${file}`
      expect(existsSync(full), `missing ${full}`).toBe(true)
      const doc = parseYaml(readFileSync(full, 'utf8'))
      expect(typeof doc.name).toBe('string')
      expect(doc.name.trim().length).toBeGreaterThan(0)
      expect(typeof doc.description).toBe('string')
      expect(Array.isArray(doc.body)).toBe(true)
      expect(doc.body.length).toBeGreaterThanOrEqual(4)
      for (const field of doc.body) {
        expect(VALID_FIELD_TYPES.has(field.type), `${file}: invalid type ${field.type}`).toBe(true)
        expect(field.attributes && typeof field.attributes === 'object').toBe(true)
      }
    }
  })

  it('ensures PR template links CONTRIBUTING, EDITORIAL_STANDARD, and audit:public', () => {
    const pr = readFileSync('.github/pull_request_template.md', 'utf8')
    expect(pr).toContain('CONTRIBUTING.md')
    expect(pr).toContain('EDITORIAL_STANDARD.md')
    expect(pr).toContain('npm run audit:public')
    expect(pr).toContain('npm run tracker:sync')
    expect(pr).toContain('npm run verify')
  })
})

describe('docs/CONTINUITY_HANDBOOK.md integrity', () => {
  it('covers DNS, Cloudflare, GitHub, D1 recovery, secret rotation, and handover with valid repo links', () => {
    const text = readFileSync('docs/CONTINUITY_HANDBOOK.md', 'utf8')
    for (const keyword of ['DNS', 'Cloudflare', 'D1', 'GitHub', 'Rotation Cadence', 'Handover', 'Cold-Start']) {
      expect(text).toContain(keyword)
    }
    expect(text).not.toMatch(/\/home\/[a-z0-9_-]+\//i)
    expect(text).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/)

    // Every relative markdown link must resolve to an existing file in the repo
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!)
    expect(links.length).toBeGreaterThanOrEqual(10)
    for (const href of links) {
      if (/^https?:\/\//.test(href) || href.startsWith('#')) continue
      const target = resolve('docs', href.split('#')[0]!)
      expect(existsSync(target), `broken link in CONTINUITY_HANDBOOK.md: ${href}`).toBe(true)
    }
  })
})
