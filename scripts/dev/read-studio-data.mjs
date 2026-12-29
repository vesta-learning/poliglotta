import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// Read generated course assets as data, without executing the browser bundle.
export function readStudioData(sourcePath) {
  const html = readFileSync(sourcePath, 'utf8')
  const src = html.match(/<script id="pg-studio-data" src="((?:\/|(?:\.\.\/){2,3})assets\/studio-data\.[0-9a-f]{12}\.js)"/)?.[1]
  if (!src) throw Error('Missing course asset in '+sourcePath)
  const assetPath = src.startsWith('/assets/')
    ? resolve(dirname(sourcePath).replace(/\/[a-z]{2}\/(?:a1|a2|b1|b2|c1|c2)(?:\/(?:grammar|vocabulary|listening|assessments))?$/i,''), src.slice(1))
    : resolve(dirname(sourcePath), src)
  const code = readFileSync(assetPath,'utf8')
  const match = code.match(/^window\.__PG_STUDIO_DATA__=(.*);$/s)
  if (!match) throw Error('Invalid course asset in '+sourcePath)
  return JSON.parse(match[1])
}
