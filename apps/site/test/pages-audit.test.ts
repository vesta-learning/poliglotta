import { describe, expect, it } from 'vitest'
import { auditPages } from '../../../scripts/dev/audit-pages.mjs'

describe('generated pages and DOM safety audit', () => {
  it('passes with zero forbidden DOM sinks, broken links, or landing admin leaks', () => {
    const report = auditPages('.')
    expect(report.pagesScanned).toBeGreaterThan(20)
    expect(report.errors).toEqual([])
  })
})
