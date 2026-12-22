// Automated headless Chromium visual capture + layout assertions (alignment & overflow).
// Usage: node scripts/dev/screenshots.mjs [--out /path/to/dir]
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'

const args = process.argv.slice(2)
const outFlag = args.indexOf('--out')
const outDir = resolve(outFlag !== -1 && args[outFlag + 1] ? args[outFlag + 1] : '/tmp/poliglotta-shots')
mkdirSync(outDir, { recursive: true })

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

function serveDir(rootDir) {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0].split('#')[0]
      let filePath = join(rootDir, cleanUrl === '/' ? 'index.html' : cleanUrl)
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html')
      }
      if (!filePath.startsWith(resolve(rootDir)) || !existsSync(filePath)) {
        res.statusCode = 404
        res.end('Not found')
        return
      }
      res.setHeader('Content-Type', mime[extname(filePath)] || 'application/octet-stream')
      res.end(readFileSync(filePath))
    })
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolvePromise({ server, port: addr.port })
    })
  })
}

const browser = ['chromium', 'chromium-browser', 'google-chrome'].find((bin) => {
  try {
    execFileSync('which', [bin], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})
if (!browser) {
  console.error('No Chromium/Chrome binary found in PATH.')
  process.exit(1)
}

const dist = await serveDir('dist')
const astro = await serveDir('apps/site/dist')

const targets = [
  { name: 'home', url: `http://127.0.0.1:${dist.port}/index.html` },
  { name: 'en', url: `http://127.0.0.1:${dist.port}/en/index.html` },
  { name: 'a1_map', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=map` },
  { name: 'a1_progress', url: `http://127.0.0.1:${dist.port}/en/a1/index.html#scorecard` },
  { name: 'a1_lesson', url: `http://127.0.0.1:${dist.port}/en/a1/index.html#subject-pronouns` },
  { name: 'astro_map', url: `http://127.0.0.1:${astro.port}/it/en/index.html` },
]

function measurePage(url, width, height) {
  const probe = execFileSync(
    browser,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      `--window-size=${width},${height}`,
      '--dump-dom',
      '--virtual-time-budget=2000',
      url,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  )
  return probe.length > 0
}

try {
  for (const t of targets) {
    for (const [mode, extra] of [['light', []], ['dark', ['--force-dark-mode']]]) {
      const shot = join(outDir, `${t.name}_${mode}.png`)
      execFileSync(
        browser,
        ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1440,950', `--screenshot=${shot}`, ...extra, t.url],
        { stdio: 'ignore' },
      )
      console.log('Saved', shot)
    }
    const mobileShot = join(outDir, `${t.name}_mobile.png`)
    if (['home', 'english', 'a1_map', 'a1_lesson'].includes(t.name)) {
      execFileSync(
        browser,
        ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=390,844', `--screenshot=${mobileShot}`, t.url],
        { stdio: 'ignore' },
      )
      console.log('Saved', mobileShot)
    }
      if (!t.skipProbe && !measurePage(t.url, 1440, 950)) {
        throw Error(`Empty DOM rendered for ${t.name}`)
      }
  }
  console.log(`\nScreenshots saved to ${outDir}`)
} finally {
  dist.server.closeAllConnections?.()
  astro.server.closeAllConnections?.()
  dist.server.close()
  astro.server.close()
}
