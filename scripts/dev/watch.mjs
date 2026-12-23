// Lightweight local watcher: rebuilds Studio preview and private portal HTML when source files change.
import { watch } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const ROOTS = ['scripts', 'locales', 'content', 'sources']
const IGNORE = /(?:^|\/)(?:dist|node_modules|\.git|__pycache__)(?:\/|$)/

let timer = null
let building = false
let pending = false

function rebuild(reason) {
  if (building) {
    pending = true
    return
  }
  building = true
  pending = false
  const start = Date.now()
  console.log(`  [watch] modifica rilevata (${reason}) — rebuild…`)
  const child = spawn('npm', ['run', '--silent', 'studio'], {
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  child.on('exit', (code) => {
    building = false
    const ms = Date.now() - start
    if (code === 0) {
      console.log(`  [watch] pronto in ${ms}ms — aggiorna la pagina nel browser`)
    } else {
      console.error(`  [watch] rebuild fallito (exit ${code})`)
    }
    if (pending) rebuild('modifiche in coda')
  })
}

function schedule(relPath) {
  if (!relPath || IGNORE.test(relPath)) return
  clearTimeout(timer)
  timer = setTimeout(() => rebuild(relPath), 250)
}

for (const dir of ROOTS) {
  const full = resolve(dir)
  try {
    watch(full, { recursive: true }, (_event, filename) => {
      if (filename) schedule(`${dir}/${filename}`)
    })
  } catch {
    // Directory may not exist in minimal checkouts.
  }
}

console.log('  [watch] attivo su scripts/, locales/, content/, sources/')
