// Manage scoped advisory-only LLM reviewer tokens for the local admin server.
// Usage:
//   node scripts/studio/agent-token.mjs create [label] [days]
//   node scripts/studio/agent-token.mjs list
//   node scripts/studio/agent-token.mjs revoke <id>
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { privateDir } from './private.mjs'
import { createAgentToken, revokeAgentToken } from './admin-server.mjs'

mkdirSync(privateDir, { recursive: true, mode: 0o700 })
const dbFile = join(privateDir, 'simulation.sqlite')
const db = new DatabaseSync(dbFile)
db.exec(`CREATE TABLE IF NOT EXISTS local_agent_tokens(
  id TEXT PRIMARY KEY, label TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, role TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);`)

const [cmd = 'list', arg1, arg2] = process.argv.slice(2)
if (cmd === 'create') {
  const days = arg2 ? Number(arg2) : 30
  const result = createAgentToken(db, arg1 || 'llm-reviewer', Number.isFinite(days) && days > 0 ? days : 30)
  console.log('Agent token created (save now — only its SHA-256 hash is stored):')
  console.log(`  ID:         ${result.id}`)
  console.log(`  Label:      ${result.label}`)
  console.log(`  Expires:    ${result.expiresAt}`)
  console.log('\nAdd to your local .env.agent (gitignored):')
  console.log(`POLIGLOTTA_AGENT_URL=http://127.0.0.1:8791`)
  console.log(`POLIGLOTTA_AGENT_TOKEN=${result.token}`)
} else if (cmd === 'revoke') {
  if (!arg1) {
    console.error('Usage: node scripts/studio/agent-token.mjs revoke <id>')
    process.exit(1)
  }
  console.log(revokeAgentToken(db, arg1) ? `Revoked ${arg1}` : `Token not found: ${arg1}`)
} else {
  const rows = db.prepare('SELECT id, label, role, revoked, created_at, expires_at FROM local_agent_tokens ORDER BY created_at DESC').all()
  console.table(rows)
}
db.close()
