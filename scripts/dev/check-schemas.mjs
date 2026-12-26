// Zero-dependency validator for versioned JSON Schemas and source datasets.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const errors = []
const schemasDir = 'schemas'

if (!existsSync(schemasDir)) {
  errors.push('Missing schemas/ directory')
} else {
  const schemaFiles = readdirSync(schemasDir).filter((f) => f.endsWith('.schema.json')).sort()
  if (schemaFiles.length < 3) {
    errors.push(`Expected at least 3 schema files in schemas/, found ${schemaFiles.length}`)
  }
  for (const file of schemaFiles) {
    const full = join(schemasDir, file)
    try {
      const doc = JSON.parse(readFileSync(full, 'utf8'))
      for (const field of ['$schema', '$id', 'title', 'type']) {
        if (typeof doc[field] !== 'string' || !doc[field].trim()) {
          errors.push(`${full}: missing non-empty "${field}"`)
        }
      }
    } catch (err) {
      errors.push(`${full}: invalid JSON (${err.message})`)
    }
  }
}

const sourcesDir = 'sources'
const courseDirs = existsSync(sourcesDir)
  ? readdirSync(sourcesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name))
      .map((d) => d.name)
      .sort()
  : []

const nonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0
let levelModulesChecked = 0
let assessmentBanksChecked = 0

for (const course of courseDirs) {
  const lmPath = join(sourcesDir, course, 'level-modules.json')
  if (existsSync(lmPath)) {
    levelModulesChecked++
    try {
      const doc = JSON.parse(readFileSync(lmPath, 'utf8'))
      if (doc.schema_version !== 1) errors.push(`${lmPath}: schema_version must be 1`)
      if (!doc.vocabulary || typeof doc.vocabulary !== 'object' || Array.isArray(doc.vocabulary)) {
        errors.push(`${lmPath}: vocabulary must be an object`)
      } else {
        const seenIds = new Set()
        for (const [lvl, list] of Object.entries(doc.vocabulary)) {
          if (!Array.isArray(list)) {
            errors.push(`${lmPath}: vocabulary.${lvl} must be an array`)
            continue
          }
          for (const entry of list) {
            if (!entry || typeof entry !== 'object') {
              errors.push(`${lmPath}: vocabulary.${lvl} contains non-object entry`)
              continue
            }
            for (const key of ['id', 'word', 'pos', 'it', 'en', 'example']) {
              if (!nonEmptyString(entry[key])) {
                errors.push(`${lmPath}: vocabulary.${lvl} (${entry.id || '?'}) missing "${key}"`)
              }
            }
            if (nonEmptyString(entry.id)) {
              if (seenIds.has(entry.id)) errors.push(`${lmPath}: duplicate vocabulary id "${entry.id}"`)
              seenIds.add(entry.id)
            }
          }
        }
      }
      if (!doc.listening || typeof doc.listening !== 'object' || Array.isArray(doc.listening)) {
        errors.push(`${lmPath}: listening must be an object`)
      } else {
        const seenIds = new Set()
        for (const [lvl, list] of Object.entries(doc.listening)) {
          if (!Array.isArray(list)) {
            errors.push(`${lmPath}: listening.${lvl} must be an array`)
            continue
          }
          for (const entry of list) {
            if (!entry || typeof entry !== 'object') {
              errors.push(`${lmPath}: listening.${lvl} contains non-object entry`)
              continue
            }
            for (const key of ['id', 'title', 'url', 'it', 'en']) {
              if (!nonEmptyString(entry[key])) {
                errors.push(`${lmPath}: listening.${lvl} (${entry.id || '?'}) missing "${key}"`)
              }
            }
            if (nonEmptyString(entry.url) && !entry.url.startsWith('https://')) {
              errors.push(`${lmPath}: listening.${lvl} (${entry.id || '?'}) URL must start with https://`)
            }
            if (nonEmptyString(entry.id)) {
              if (seenIds.has(entry.id)) errors.push(`${lmPath}: duplicate listening id "${entry.id}"`)
              seenIds.add(entry.id)
            }
          }
        }
      }
    } catch (err) {
      errors.push(`${lmPath}: invalid JSON (${err.message})`)
    }
  }

  const assessDir = join(sourcesDir, course, 'assessments')
  if (existsSync(assessDir)) {
    for (const file of readdirSync(assessDir).filter((f) => f.endsWith('.json')).sort()) {
      assessmentBanksChecked++
      const full = join(assessDir, file)
      try {
        const doc = JSON.parse(readFileSync(full, 'utf8'))
        if (doc.schema_version !== 1) errors.push(`${full}: schema_version must be 1`)
        for (const key of ['source', 'license']) {
          if (!nonEmptyString(doc[key])) errors.push(`${full}: missing non-empty "${key}"`)
        }
        if (!Array.isArray(doc.items)) errors.push(`${full}: items must be an array`)
      } catch (err) {
        errors.push(`${full}: invalid JSON (${err.message})`)
      }
    }
  }
}

if (errors.length) {
  console.error('Schema check failed:')
  for (const err of errors) console.error('  -', err)
  process.exit(1)
}

console.log(
  `OK — schemas valid (${levelModulesChecked} level-modules file(s), ${assessmentBanksChecked} assessment bank file(s)).`,
)
