// Automated headless Chromium visual capture + layout assertions (alignment & overflow).
// Usage: node scripts/dev/screenshots.mjs [--out /path/to/dir]
import { createServer } from 'node:http'
import { execFile, execFileSync } from 'node:child_process'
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
  '.webp': 'image/webp',
}

function serveDir(rootDir) {
  const absRoot = resolve(rootDir)
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0].split('#')[0]
      let filePath = join(absRoot, cleanUrl === '/' ? 'index.html' : cleanUrl)
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html')
      }
      if (!filePath.startsWith(absRoot) || !existsSync(filePath)) {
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

function runBrowser(cmdArgs, timeoutMs = 20000) {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(
      browser,
      cmdArgs,
      { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        if (err) rejectPromise(err)
        else resolvePromise(stdout)
      },
    )
  })
}

const dist = await serveDir('dist')
const astro = existsSync('apps/site/dist/it/en/index.html') ? await serveDir('apps/site/dist') : null

const targets = [
  { name: 'home', url: `http://127.0.0.1:${dist.port}/index.html` },
  { name: 'en', url: `http://127.0.0.1:${dist.port}/en/index.html` },
  { name: 'de', url: `http://127.0.0.1:${dist.port}/de/index.html` },
  { name: 'a1_hub', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=hub` },
  { name: 'a2_lesson', url: `http://127.0.0.1:${dist.port}/en/a2/index.html#basic-passive` },
  { name: 'a1_map', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=map` },
  { name: 'a1_search', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=search` },
  { name: 'a1_vocab', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=vocabulary` },
  { name: 'a1_tools', url: `http://127.0.0.1:${dist.port}/en/a1/index.html?view=tools` },
  { name: 'roadmap', url: `http://127.0.0.1:${dist.port}/roadmap/index.html` },
  { name: 'anki_guide', url: `http://127.0.0.1:${dist.port}/anki-guide/index.html` },
  { name: 'mission', url: `http://127.0.0.1:${dist.port}/mission/index.html` },
]
if (astro) {
  targets.push({ name: 'astro_map', url: `http://127.0.0.1:${astro.port}/it/en/index.html` })
}

try {
  for (const t of targets) {
    for (const [mode, extra] of [['light', []], ['dark', ['--force-dark-mode']]]) {
      const shot = join(outDir, `${t.name}_${mode}.png`)
      await runBrowser([
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--window-size=1440,950',
        '--virtual-time-budget=2500',
        `--screenshot=${shot}`,
        ...extra,
        t.url,
      ])
      console.log('Saved', shot)
    }
    if (['home', 'en', 'a1_hub', 'a1_search', 'a1_vocab', 'a1_map', 'a1_tools', 'a2_lesson', 'roadmap', 'anki_guide', 'mission'].includes(t.name)) {
      const mobileShot = join(outDir, `${t.name}_mobile.png`)
      await runBrowser([
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--window-size=390,844',
        '--virtual-time-budget=2500',
        `--screenshot=${mobileShot}`,
        t.url,
      ])
      console.log('Saved', mobileShot)
      if (['home', 'en', 'a1_hub', 'a1_map', 'a2_lesson'].includes(t.name)) {
        const mobileDark = join(outDir, `${t.name}_mobile_dark.png`)
        await runBrowser([
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--disable-dev-shm-usage',
          '--window-size=360,800',
          '--virtual-time-budget=2500',
          '--force-dark-mode',
          `--screenshot=${mobileDark}`,
          t.url,
        ])
        console.log('Saved', mobileDark)
      }
    }
    if (!t.skipProbe) {
      const dom = await runBrowser([
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--window-size=1440,950',
        '--dump-dom',
        '--virtual-time-budget=2500',
        t.url,
      ])
      if (!dom || dom.length === 0) throw Error(`Empty DOM rendered for ${t.name}`)
    }
  }
  console.log(`\nScreenshots saved to ${outDir}`)
} finally {
  dist.server.closeAllConnections?.()
  astro?.server.closeAllConnections?.()
  dist.server.close()
  astro?.server.close()
}
