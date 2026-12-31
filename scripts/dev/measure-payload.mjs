#!/usr/bin/env node
// Measure raw and gzipped byte payload of built HTML pages in dist/.
// Zero external dependencies — uses only Node built-in modules.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')
const DIST_DIR = path.join(ROOT, 'dist')

const TARGET_PAGES = [
  'index.html',
  'en/index.html',
  'de/index.html',
  'en/a1/index.html',
  'en/a2/index.html',
  'en/b1/index.html',
  'en/b2/index.html',
  'en/c1/index.html',
  'en/c2/index.html',
  'de/a1/index.html',
  'roadmap/index.html',
  'anki-guide/index.html',
  'downloads/index.html',
  'mission/index.html',
  'licenses/index.html',
  'contribute/index.html',
  'api/index.html',
]

function formatKB(bytes) {
  return (bytes / 1024).toFixed(1)
}

function formatMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2)
}

const SOFT_GZIP_BUDGET_KB = 350

function parseBudgetKB(argv) {
  const flag = argv.find((arg) => arg.startsWith('--budget-kb='))
  if (!flag) return SOFT_GZIP_BUDGET_KB
  const val = Number(flag.slice('--budget-kb='.length))
  return Number.isFinite(val) && val > 0 ? val : SOFT_GZIP_BUDGET_KB
}

function main() {
  const jsonMode = process.argv.includes('--json')
  const budgetKB = parseBudgetKB(process.argv.slice(2))
  const budgetBytes = Math.round(budgetKB * 1024)
  const entries = []
  const missing = []
  const warnings = []
  let totalRawBytes = 0
  let totalGzipBytes = 0

  const shared = readdirSync(path.join(DIST_DIR,'assets')).filter(name=>/^studio(?:-client|-data|-vocabulary)?\.[a-f0-9]+\.(js|css)$/.test(name))
  for (const relPath of [...TARGET_PAGES,...shared.map(name=>'assets/'+name)]) {
    const fullPath = path.join(DIST_DIR, relPath)
    if (!existsSync(fullPath)) {
      missing.push(relPath)
      continue
    }
    const buf = readFileSync(fullPath)
    const rawBytes = buf.byteLength
    const gzipBytes = gzipSync(buf).byteLength
    totalRawBytes += rawBytes
    totalGzipBytes += gzipBytes
    entries.push({
      path: relPath,
      rawBytes,
      gzipBytes,
    })
    if (gzipBytes > budgetBytes) {
      warnings.push({
        path: relPath,
        gzipBytes,
        gzipKB: Number(formatKB(gzipBytes)),
        budgetKB,
      })
    }
  }

  const routes=[]
  for(const entry of entries.filter(x=>/^(en|de)\/[abc][12]\/index\.html$/.test(x.path))){
    const html=readFileSync(path.join(DIST_DIR,entry.path),'utf8')
    const assets=new Set([...html.matchAll(/(?:src|href)="\/(assets\/studio[\w.-]+\.(?:js|css))"/g)].map(m=>m[1]))
    const files=entries.filter(x=>assets.has(x.path))
    if(files.length!==3)throw Error('Missing Studio JS, data or CSS for '+entry.path)
    const data=files.find(x=>x.path.includes('studio-data.'))
    const json=readFileSync(path.join(DIST_DIR,data.path),'utf8')
    const explanations=[...json.matchAll(/"studio-explain-[\w.-]+\.json"/g)].map(m=>JSON.parse(m[0]))
    const maxLocaleBytes=Math.max(0,...explanations.map(file=>gzipSync(readFileSync(path.join(DIST_DIR,'assets',file))).byteLength))
    const initialBytes=entry.gzipBytes+files.reduce((sum,x)=>sum+x.gzipBytes,0)
    routes.push({path:entry.path,initialBytes,maxLocaleBytes,totalBytes:initialBytes+maxLocaleBytes})
  }
  for(const route of routes) {
    if(route.totalBytes > 450*1024)throw Error('Studio route exceeds 450 KiB gzip: '+route.path)
  }
  const top5 = [...entries]
    .sort((a, b) => b.rawBytes - a.rawBytes)
    .slice(0, 5)

  const report = {
    distDir: 'dist',
    routes,
    pagesMeasured: TARGET_PAGES.length-missing.length,
    pagesExpected: TARGET_PAGES.length,
    budgetKB,
    warnings,
    missing,
    totalRawBytes,
    totalGzipBytes,
    totalRawMB: Number(formatMB(totalRawBytes)),
    totalGzipMB: Number(formatMB(totalGzipBytes)),
    pages: entries,
    top5,
  }

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2))
    if (missing.length > 0) process.exitCode = 1
    return
  }

  if (entries.length === 0) {
    console.error('No built pages found in dist/. Run `npm run studio` first.')
    process.exitCode = 1
    return
  }

  const pathCol = Math.max(20, ...entries.map((e) => e.path.length))
  console.log(`\nBuilt Page Payload (${report.pagesMeasured}/${TARGET_PAGES.length} pages in dist/)`)
  console.log(`${'Page'.padEnd(pathCol)}  ${'Raw (KB)'.padStart(10)}  ${'Gzip (KB)'.padStart(10)}  ${'Ratio'.padStart(7)}`)
  console.log(`${'-'.repeat(pathCol)}  ${'-'.repeat(10)}  ${'-'.repeat(10)}  ${'-'.repeat(7)}`)
  for (const e of entries) {
    const ratio = e.rawBytes > 0 ? `${((e.gzipBytes / e.rawBytes) * 100).toFixed(1)}%` : '0.0%'
    console.log(`${e.path.padEnd(pathCol)}  ${formatKB(e.rawBytes).padStart(10)}  ${formatKB(e.gzipBytes).padStart(10)}  ${ratio.padStart(7)}`)
  }
  console.log(`${'-'.repeat(pathCol)}  ${'-'.repeat(10)}  ${'-'.repeat(10)}  ${'-'.repeat(7)}`)
  const totalRatio = totalRawBytes > 0 ? `${((totalGzipBytes / totalRawBytes) * 100).toFixed(1)}%` : '0.0%'
  console.log(
    `${'TOTAL'.padEnd(pathCol)}  ${`${formatMB(totalRawBytes)} MB`.padStart(10)}  ${`${formatMB(totalGzipBytes)} MB`.padStart(10)}  ${totalRatio.padStart(7)}`
  )

  console.log('\nTop 5 Largest Files (raw):')
  top5.forEach((e, idx) => {
    console.log(`  ${idx + 1}. ${e.path.padEnd(pathCol)}  ${formatKB(e.rawBytes).padStart(8)} KB raw  /  ${formatKB(e.gzipBytes).padStart(6)} KB gzip`)
  })

  console.log('Studio gzip estimate (HTML + client + level data + CSS + largest optional explanation file)')
  for(const route of routes)console.log(route.path,formatKB(route.initialBytes),'+',formatKB(route.maxLocaleBytes),'=',formatKB(route.totalBytes),'KiB')
  if (warnings.length > 0) {
    console.log(`\nSoft gzip budget warnings (> ${budgetKB} KB):`)
    for (const w of warnings) {
      const msg = `${w.path} is ${w.gzipKB} KB gzip (soft budget ${w.budgetKB} KB)`
      console.log(`  WARN: ${msg}`)
      if (process.env.GITHUB_ACTIONS) {
        console.log(`::warning file=dist/${w.path}::${msg}`)
      }
    }
  } else {
    console.log(`\nSoft gzip budget check OK (all individual files <= ${budgetKB} KB gzip).`)
  }

  if (missing.length > 0) {
    console.error(`\nMissing expected pages (${missing.length}): ${missing.join(', ')}`)
    process.exitCode = 1
  } else {
    console.log('')
  }
}

main()
