const DEFAULT_SCOPES = ['reports:read', 'records:read', 'reviews:read', 'reviews:write']
const VALID_OPINIONS = new Set(['support', 'oppose', 'uncertain'])

export interface AgentIdentity {
  id: string
  name: string
  scopes: string[]
}

export interface SessionUser {
  id: string
  email: string
  ruolo: 'student' | 'contributor' | 'moderator' | 'teacher' | 'editor' | 'admin'
  trusted: boolean
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return toHex(new Uint8Array(digest))
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

function hasScope(agent: AgentIdentity, scope: string): boolean {
  return agent.scopes.includes(scope)
}

export async function authenticateAgent(req: Request, db: D1Database): Promise<AgentIdentity | null> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null
  const raw = authHeader.slice(7).trim()
  if (!raw.startsWith('pg_agent_')) return null
  const hash = await sha256Hex(raw)
  const row = await db
    .prepare('SELECT id, name, scopes FROM agent_tokens WHERE token_hash = ? AND revoked_at IS NULL')
    .bind(hash)
    .first<{ id: string; name: string; scopes: string }>()
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    scopes: row.scopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  }
}

export function handleAgentManifest(agent: AgentIdentity): Response {
  return Response.json({
    agent: { id: agent.id, name: agent.name, scopes: agent.scopes },
    role: 'advisory-reviewer',
    restrictions: [
      'Cannot approve or publish content',
      'Cannot delete records or manage user accounts',
    ],
    tools: [
      { method: 'GET', path: '/api/agent/manifest', description: 'Machine-readable tool specification & restrictions' },
      { method: 'GET', path: '/api/agent/reports?status=open', description: 'List open or resolved student reports' },
      { method: 'GET', path: '/api/agent/reviews?record_id=...', description: 'List submitted advisory reviews' },
      {
        method: 'POST',
        path: '/api/agent/reviews',
        body: { record_id: 'string', opinion: 'support | oppose | uncertain', reason: 'string (1..2000 chars)' },
        description: 'Submit an advisory review (non-binding, never auto-publishes)',
      },
    ],
  })
}

export async function handleAgentReports(
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'reports:read')) {
    return Response.json({ error: 'Scope reports:read richiesto' }, { status: 403 })
  }
  const url = new URL(req.url)
  const statusParam = url.searchParams.get('status') || 'open'
  const status = statusParam === 'resolved' ? 'resolved' : statusParam === 'all' ? 'all' : 'open'
  const result =
    status === 'all'
      ? await db
          .prepare('SELECT id, domanda_id, messaggio, status, created_at FROM segnalazioni ORDER BY created_at DESC LIMIT 100')
          .all()
      : await db
          .prepare('SELECT id, domanda_id, messaggio, status, created_at FROM segnalazioni WHERE status = ? ORDER BY created_at DESC LIMIT 100')
          .bind(status)
          .all()
  return Response.json({ reports: result.results })
}

export async function handleAgentListReviews(
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'reviews:read') && !hasScope(agent, 'reviews:write')) {
    return Response.json({ error: 'Scope reviews:read richiesto' }, { status: 403 })
  }
  const url = new URL(req.url)
  const recordId = url.searchParams.get('record_id')?.trim()
  const result = recordId
    ? await db
        .prepare(
          'SELECT r.id, r.agent_id, t.name AS agent_name, r.record_id, r.opinion, r.reason, r.created_at ' +
            'FROM agent_reviews r JOIN agent_tokens t ON r.agent_id = t.id WHERE r.record_id = ? ORDER BY r.created_at DESC LIMIT 100',
        )
        .bind(recordId)
        .all()
    : await db
        .prepare(
          'SELECT r.id, r.agent_id, t.name AS agent_name, r.record_id, r.opinion, r.reason, r.created_at ' +
            'FROM agent_reviews r JOIN agent_tokens t ON r.agent_id = t.id ORDER BY r.created_at DESC LIMIT 100',
        )
        .all()
  return Response.json({ reviews: result.results })
}

export async function handleAgentCreateReview(
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'reviews:write')) {
    return Response.json({ error: 'Scope reviews:write richiesto' }, { status: 403 })
  }
  let body: { record_id?: unknown; opinion?: unknown; reason?: unknown }
  try {
    body = (await req.json()) as { record_id?: unknown; opinion?: unknown; reason?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const recordId = typeof body.record_id === 'string' ? body.record_id.trim() : ''
  const opinion = typeof body.opinion === 'string' ? body.opinion.trim() : ''
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!recordId || recordId.length > 200) {
    return Response.json({ error: 'record_id non valido' }, { status: 400 })
  }
  if (!VALID_OPINIONS.has(opinion)) {
    return Response.json({ error: 'opinion deve essere support, oppose o uncertain' }, { status: 400 })
  }
  if (!reason || reason.length > 2000) {
    return Response.json({ error: 'reason deve avere tra 1 e 2000 caratteri' }, { status: 400 })
  }
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  await db
    .prepare(
      'INSERT INTO agent_reviews (id, agent_id, record_id, opinion, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(id, agent.id, recordId, opinion, reason, createdAt)
    .run()
  return Response.json(
    {
      review: {
        id,
        agent_id: agent.id,
        agent_name: agent.name,
        record_id: recordId,
        opinion,
        reason,
        created_at: createdAt,
      },
    },
    { status: 201 },
  )
}

export async function handleAdminListAgentTokens(
  db: D1Database,
  utente: SessionUser,
): Promise<Response> {
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  const result = await db
    .prepare(
      'SELECT id, name, scopes, created_by, created_at, revoked_at FROM agent_tokens ORDER BY created_at DESC',
    )
    .all()
  return Response.json({ tokens: result.results })
}

export async function handleAdminCreateAgentToken(
  req: Request,
  db: D1Database,
  utente: SessionUser,
): Promise<Response> {
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  let body: { name?: unknown; scopes?: unknown }
  try {
    body = (await req.json()) as { name?: unknown; scopes?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 80) {
    return Response.json({ error: 'name richiesto (1..80 caratteri)' }, { status: 400 })
  }
  const scopesList = Array.isArray(body.scopes)
    ? body.scopes.filter((s): s is string => typeof s === 'string' && DEFAULT_SCOPES.includes(s))
    : DEFAULT_SCOPES
  const finalScopes = scopesList.length ? Array.from(new Set(scopesList)) : DEFAULT_SCOPES
  const id = crypto.randomUUID()
  const token = `pg_agent_${randomHex(32)}`
  const tokenHash = await sha256Hex(token)
  const createdAt = new Date().toISOString()
  await db
    .prepare(
      'INSERT INTO agent_tokens (id, name, token_hash, scopes, created_by, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    )
    .bind(id, name, tokenHash, finalScopes.join(','), utente.id, createdAt)
    .run()
  return Response.json({ id, name, token, scopes: finalScopes, created_at: createdAt }, { status: 201 })
}

export async function handleAdminRevokeAgentToken(
  id: string,
  db: D1Database,
  utente: SessionUser,
): Promise<Response> {
  if (utente.ruolo !== 'admin') {
    return Response.json({ error: 'Permessi admin richiesti' }, { status: 403 })
  }
  const revokedAt = new Date().toISOString()
  const res = await db
    .prepare('UPDATE agent_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
    .bind(revokedAt, id)
    .run()
  if (!res.meta?.changes) {
    return Response.json({ error: 'Token non trovato o già revocato' }, { status: 404 })
  }
  return Response.json({ revoked: id, revoked_at: revokedAt })
}
