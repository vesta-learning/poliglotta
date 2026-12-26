// Node-only build helper for loading shared Poliglotta UI stylesheets.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SHARED_UI_CSS_FILES } from './html.mjs'
import { FOOTER_CSS } from './footer-css.mjs'

export async function readSharedUiCss(root = '.') {
  const parts = await Promise.all(SHARED_UI_CSS_FILES.map((file) => readFile(join(root, file), 'utf8')))
  return [...parts, FOOTER_CSS].join('\n')
}
