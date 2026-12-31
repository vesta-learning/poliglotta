// Node-only build helper for loading shared Poliglotta UI stylesheets and emitting hashed assets.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SHARED_UI_CSS_FILES } from './html.mjs'
import { FOOTER_CSS } from './footer-css.mjs'

export async function readSharedUiCss(root = '.') {
  const parts = await Promise.all(SHARED_UI_CSS_FILES.map((file) => readFile(join(root, file), 'utf8')))
  return [...parts, FOOTER_CSS].join('\n')
}

export async function emitHashedAsset(baseDir, prefix, content, ext = 'js') {
  const assetsDir = join(baseDir, 'dist', 'assets')
  await mkdir(assetsDir, { recursive: true })
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 12)
  const fileName = `${prefix}.${hash}.${ext}`
  const target = join(assetsDir, fileName)
  const tmp = `${target}.${process.pid}.tmp`
  await writeFile(tmp, content)
  await rename(tmp, target)
  return fileName
}
