// Automated audit of generated dist/ pages and client source files.
// Checks: broken relative links, HTML basics (title/lang/main/skip-link),
// forbidden DOM sinks (innerHTML/outerHTML/document.write), landing isolation,
// security headers, and localized-page markers.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

function walk(dir, filter, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, filter, acc)
    else if (filter(full)) acc.push(full)
  }
  return acc
}

export function auditPages(root = '.') {
  const baseDir = resolve(root)
  const distDir = join(baseDir, 'dist')
  const errors = []
  const warnings = []

  // 1. Check all dist/**/index.html pages
  const htmlFiles = walk(distDir, (p) => p.endsWith('.html'))
  const adminLeakRe = /Guida admin|Revisione|Proposte|Scorecard|bozz|polyglotta-editor|<script[^>]*id="data"/i
  const skipLinkRe = /class="[^"]*skip-link[^"]*"/i

  const unlocalizedPages = []
  for (const file of htmlFiles) {
    const rel = file.slice(distDir.length + 1).replace(/\\/g, '/')
    const html = readFileSync(file, 'utf8')
    if (/<meta[^>]+http-equiv="refresh"/i.test(html)) continue

    if (!/<html\b[^>]*\blang="[^"]+"/i.test(html)) {
      errors.push({ type: 'missing-lang', file: rel })
    }
    if (!/<title>[^<]+<\/title>/i.test(html)) {
      errors.push({ type: 'missing-title', file: rel })
    }
    if (!/<main\b/i.test(html)) {
      warnings.push({ type: 'missing-main', file: rel })
    }
    if (!skipLinkRe.test(html)) {
      warnings.push({ type: 'missing-skip-link', file: rel })
    }

    // Landing isolation check
    if (rel === 'index.html' && adminLeakRe.test(html)) {
      errors.push({ type: 'landing-admin-leak', file: rel })
    }

    // Check localized-page marker on standard static pages
    const isStandardStatic = /^(project|resources|rules|governance|api|anki-guide|mission|contribute|account|dashboard|staff|leaderboard|roadmap|licenses|downloads|accessibility)\/index\.html$/.test(rel)
    if (isStandardStatic && !/data-localized-page|data-mission|class="[^"]*dl-hero/.test(html)) {
      unlocalizedPages.push(rel)
    }

    // Check relative internal href/src links (ignore inline <script> / <style> contents)
    const markupOnly = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '')
    const refRe = /\b(?:href|src)="([^"]+)"/gi
    let m
    while ((m = refRe.exec(markupOnly)) !== null) {
      const raw = m[1]
      if (!raw || raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://') ||
          raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('data:') ||
          raw.startsWith('javascript:') || raw.startsWith('blob:') || raw.includes('${')) continue
      // Skip JS template literals or relative dynamic links starting with ../en/ etc. containing query only
      const clean = raw.split('#')[0].split('?')[0]
      if (!clean) continue
      const target = clean.startsWith('/') ? join(distDir, clean.slice(1)) : resolve(dirname(file), clean)
      if (!target.startsWith(distDir)) continue
      const ok = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')))
      if (!ok) {
        errors.push({ type: 'broken-link', file: rel, target: raw })
      }
    }
  }

  for (const rel of unlocalizedPages) {
    warnings.push({ type: 'unlocalized-page', file: rel })
  }

  // 2. Check forbidden DOM sinks in client & admin source directories
  const sinkDirs = ['scripts/ui', 'scripts/studio', 'scripts/landing', 'apps/admin/src']
  const sinkRe = /\.\s*(?:innerHTML|outerHTML)\s*=|document\.write\s*\(/
  for (const dir of sinkDirs) {
    const files = walk(join(baseDir, dir), (p) => /\.(js|mjs|ts|mts)$/.test(p) && !p.includes('.test.'))
    for (const file of files) {
      const rel = file.slice(baseDir.length + 1).replace(/\\/g, '/')
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      lines.forEach((line, idx) => {
        const trimmed = line.trim()
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return
        if (sinkRe.test(line)) {
          errors.push({ type: 'forbidden-dom-sink', file: `${rel}:${idx + 1}`, target: trimmed.slice(0, 80) })
        }
      })
    }
  }

  // 3. Check dist/_headers security baseline
  const headersPath = join(distDir, '_headers')
  if (!existsSync(headersPath)) {
    warnings.push({ type: 'missing-headers-file', file: 'dist/_headers' })
  } else {
    const headers = readFileSync(headersPath, 'utf8')
    const requiredHeaders = [
      'X-Content-Type-Options',
      'Referrer-Policy',
      'X-Frame-Options',
      'Content-Security-Policy',
    ]
    for (const h of requiredHeaders) {
      if (!new RegExp(h, 'i').test(headers)) {
        warnings.push({ type: 'missing-security-header', file: 'dist/_headers', target: h })
      }
    }
  }

  return {
    pagesScanned: htmlFiles.length,
    errors,
    warnings,
    unlocalizedPages,
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = auditPages('.')
  console.log(`Page audit scanned ${report.pagesScanned} HTML pages.`)
  console.log(`Errors: ${report.errors.length} | Warnings: ${report.warnings.length}`)
  if (report.errors.length) {
    console.log('\nErrors:')
    for (const e of report.errors.slice(0, 50)) {
      console.log(`  [${e.type}] ${e.file}${e.target ? ' -> ' + e.target : ''}`)
    }
  }
  if (report.warnings.length) {
    console.log('\nWarnings:')
    for (const w of report.warnings.slice(0, 50)) {
      console.log(`  [${w.type}] ${w.file}${w.target ? ' -> ' + w.target : ''}`)
    }
  }
  if (report.errors.length) process.exit(1)
}
