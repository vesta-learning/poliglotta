// Local HTTP preview server for dist/ using real ISO 639-1 URLs (no file:// storage isolation).
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const port = Number(process.env.PORT || 4173)
const root = resolve('dist')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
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
    res.statusCode = 404
    res.end('Not found')
    return
  }
  res.setHeader('Content-Type', mime[extname(filePath)] || 'application/octet-stream')
  res.end(readFileSync(filePath))
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPorta ${port} già occupata (preview già avviata?).`)
    console.error(`Usa un'altra porta: PORT=${port + 1} ./1_preview.sh\n`)
    process.exit(1)
  }
  throw err
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Poliglotta preview: http://127.0.0.1:${port}/`)
  console.log(`  Home:    http://127.0.0.1:${port}/`)
  console.log(`  English: http://127.0.0.1:${port}/en/`)
  console.log(`  A1:      http://127.0.0.1:${port}/en/a1/`)
})
