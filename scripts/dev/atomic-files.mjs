// Publish each generated file only after every replacement has been built.
// Each rename is atomic; the group is not a filesystem-wide transaction.
import { existsSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export function replaceGeneratedFiles(targets, build) {
  const nonce = randomUUID()
  const temporary = targets.map(target => target + '.' + nonce + '.tmp')
  try {
    build(temporary)
    for (let index = 0; index < targets.length; index++) {
      renameSync(temporary[index], targets[index])
    }
  } finally {
    for (const file of temporary) {
      for (const candidate of [file, file + '-journal']) {
        if (existsSync(candidate)) rmSync(candidate)
      }
    }
  }
}
