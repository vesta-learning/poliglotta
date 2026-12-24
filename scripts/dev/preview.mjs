// Local HTTP preview server for dist/ using real ISO 639-1 URLs (no file:// storage isolation).
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const port = Number(process.env.PORT || 4173)
const root = resolve('dist')
const mime = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

const server = createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0].split('#')[0]
  let filePath = join(root, cleanUrl === '/' ? 'index.html' : cleanUrl)
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    if (!cleanUrl.endsWith('/')) {
      res.writeHead(301, { Location: cleanUrl + '/' })
      res.end()
      return
    }
    filePath = join(filePath, 'index.html')
  }
  if (!filePath.startsWith(root) || !existsSync(filePath)) {
    const spaMatch = cleanUrl.match(/^\/([a-z]{2})\/(a1|a2|b1|b2|c1|c2)\//i)
    const fallback = spaMatch ? join(root, spaMatch[1].toLowerCase(), spaMatch[2].toLowerCase(), 'index.html') : ''
    if (fallback && fallback.startsWith(root) && existsSync(fallback)) {
      res.setHeader('Content-Type', mime['.html'])
      res.setHeader('Cache-Control', 'no-store')
      res.end(readFileSync(fallback))
      return
    }
    res.statusCode = 404
    res.end('Not found')
    return
  }
  res.setHeader('Content-Type', mime[extname(filePath)] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-store')
  res.end(readFileSync(filePath))
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPorta ${port} già occupata (preview già avviata?).`)
    console.error(`Usa un'altra porta: PORT=${port + 1} ./0_start.sh --home\n`)
    process.exit(1)
  }
  throw err
})

server.listen(port, '127.0.0.1', () => {
  console.log(`home: http://127.0.0.1:${port}/`)
})
