// Create or rotate two local demo accounts (student_demo and admin_demo) in privateDir/simulation.sqlite.
// Passwords are generated at runtime and printed to stdout only — never saved in tracked files.
// Usage: node scripts/dev/seed-local-users.mjs [--reset]
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomUUID, webcrypto } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { privateDir } from '../studio/private.mjs'

const RESET = process.argv.includes('--reset')

function randomHex(bytes) {
  return randomBytes(bytes).toString('hex')
}

function generateStrongPassword() {
  return 'Pg-' + randomBytes(12).toString('base64url')
}

async function hashPassword(password, saltHex) {
  const enc = new TextEncoder()
  const keyMaterial = await webcrypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const salt = new Uint8Array(saltHex.match(/.{1,2}/g).map((b) => Number.parseInt(b, 16)))
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256)
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('')
}

const accounts = [
  { username: 'student_demo', email: 'student_demo@example.org', ruolo: 'student', trusted: 0 },
  { username: 'admin_demo', email: 'admin_demo@example.org', ruolo: 'admin', trusted: 1 },
]

mkdirSync(privateDir, { recursive: true, mode: 0o700 })
const dbPath = join(privateDir, 'simulation.sqlite')
const db = new DatabaseSync(dbPath)
db.exec(readFileSync(new URL('../../apps/admin/schema.sql', import.meta.url), 'utf8'))

const now = new Date().toISOString()
console.log(`Seeded local demo accounts in ${dbPath}:\n`)

for (const acct of accounts) {
  const existing = db
    .prepare('SELECT u.id, u.email, u.ruolo FROM utenti u LEFT JOIN user_profiles p ON p.user_id = u.id WHERE LOWER(u.email) = ? OR LOWER(p.username) = ?')
    .get(acct.email, acct.username)

  if (existing && !RESET) {
    console.log(`  • ${acct.username} (${acct.ruolo}) — already exists (pass --reset to rotate password)`)
    continue
  }

  const password = generateStrongPassword()
  const salt = randomHex(16)
  const passwordHash = `${salt}:${await hashPassword(password, salt)}`

  if (existing) {
    db.prepare('UPDATE utenti SET password_hash = ?, ruolo = ?, trusted = ? WHERE id = ?').run(
      passwordHash,
      acct.ruolo,
      acct.trusted,
      existing.id,
    )
    db.prepare(
      'INSERT INTO user_profiles (user_id, username, public_profile, updated_at) VALUES (?, ?, 0, ?) ' +
        'ON CONFLICT(user_id) DO UPDATE SET username = excluded.username, updated_at = excluded.updated_at',
    ).run(existing.id, acct.username, now)
    console.log(`  • ${acct.username} (${acct.ruolo}) — password rotated`)
  } else {
    const id = randomUUID()
    db.prepare('INSERT INTO utenti (id, email, password_hash, ruolo, trusted, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      acct.email,
      passwordHash,
      acct.ruolo,
      acct.trusted,
      now,
    )
    db.prepare('INSERT INTO user_profiles (user_id, username, public_profile, updated_at) VALUES (?, ?, 0, ?)').run(
      id,
      acct.username,
      now,
    )
    db.prepare(
      'INSERT INTO user_reputation (user_id, credibility, xp, level, votes_aligned, votes_misaligned, teacher_agreements, updated_at) ' +
        'VALUES (?, 1.0, 0, 1, 0, 0, 0, ?)',
    ).run(id, now)
    console.log(`  • ${acct.username} (${acct.ruolo}) — created`)
  }
  console.log(`      username: ${acct.username}`)
  console.log(`      email:    ${acct.email}`)
  console.log(`      password: ${password}\n`)
}

db.close()
console.log('Done. Sign in at http://127.0.0.1:4173/ (or inspect users at http://127.0.0.1:8791/#users).')
