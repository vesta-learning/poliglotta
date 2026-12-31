import type { ContentStorage } from '../backend/storage.ts'
import { clampCredibility, computeLevel, ensureReputation, formatReputation } from './reputation.ts'
import { handleRollbackRevision } from './revisions.ts'
import { randomHex, sha256Hex, type UserRole } from '../lib/http.ts'
import { fetchUserActivityBundle, fetchUsersWithReputation } from '../lib/user-queries.ts'

export { sha256Hex }

const DEFAULT_SCOPES = ['reports:read', 'records:read', 'reviews:read', 'reviews:write']
const ALLOWED_SCOPES = [...DEFAULT_SCOPES, 'translations:read', 'translations:write', 'moderation:read', 'moderation:write']
const PROMOTABLE_ROLES = new Set(['student', 'contributor', 'moderator', 'editor'])
const VALID_OPINIONS = new Set(['support', 'oppose', 'uncertain'])

export interface AgentIdentity {
  id: string
  name: string
  scopes: string[]
}

export interface SessionUser {
  id: string
  email: string
  ruolo: UserRole
  trusted: boolean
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
    .prepare(
      `SELECT t.id, t.name, t.scopes, t.created_by
       FROM agent_tokens t
       LEFT JOIN utenti u ON u.id = t.created_by
       WHERE t.token_hash = ? AND t.revoked_at IS NULL
         AND (t.created_by IS NULL OR (u.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM suspended_editors s WHERE s.editor = u.id)))`,
    )
    .bind(hash)
    .first<{ id: string; name: string; scopes: string; created_by: string | null }>()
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
  const isModeration = hasScope(agent, 'moderation:read') || hasScope(agent, 'moderation:write')
  const role = isModeration
    ? 'moderation-agent'
    : hasScope(agent, 'translations:read')
      ? 'translation-agent'
      : 'advisory-reviewer'
  const restrictions = hasScope(agent, 'moderation:write')
    ? [
        'Cannot grant teacher or admin roles or modify accounts with either role',
        'Cannot manage admin tokens or delete records directly',
      ]
    : [
        'Cannot approve or publish content',
        'Cannot delete records or manage user accounts',
      ]
  return Response.json({
    agent: { id: agent.id, name: agent.name, scopes: agent.scopes },
    role,
    restrictions,
    tools: [
      ...(hasScope(agent,'translations:read')?[{method:'GET',path:'/api/agent/translations',description:'Approved explanations awaiting translation'}]:[]),
      ...(hasScope(agent,'translations:write')?[{method:'POST',path:'/api/agent/translations',description:'Submit a draft for human review'}]:[]),
      ...(hasScope(agent,'moderation:read')?[
        {method:'GET',path:'/api/agent/users?q=&role=',description:'List users with profile, role, suspension flag, and reputation'},
        {method:'GET',path:'/api/agent/users/:userId/activity',description:'Inspect a user’s revisions, verdicts, and editorial changes'},
      ]:[]),
      ...(hasScope(agent,'moderation:write')?[
        {method:'POST',path:'/api/agent/revisions/:id/rollback',body:{reason:'string'},description:'Revert a content revision with an audited agent reason'},
        {method:'POST',path:'/api/agent/users/:userId/promote',body:{role:'student|contributor|moderator|editor',trusted:'boolean',reason:'string'},description:'Promote/update a non-admin user role or trusted status'},
        {method:'POST',path:'/api/agent/users/:userId/bonus',body:{xp_delta:'integer (-500..1000)',credibility_delta:'number (-0.5..0.5)',reason:'string'},description:'Adjust a contributor’s XP and credibility score'},
      ]:[]),
      { method: 'GET', path: '/api/agent/manifest', description: 'Machine-readable tool specification & restrictions' },
      { method: 'GET', path: '/api/agent/reports?status=open', description: 'List open or resolved student reports' },
      { method: 'GET', path: '/api/agent/reviews?record_id=...', description: 'List submitted advisory reviews' },
      {
        method: 'POST',
        path: '/api/agent/reviews',
        body: { record_id: 'string', opinion: 'support | oppose | uncertain', reason: 'string (1..2000 chars)' },
        description: 'Submit an advisory review (non-binding, never auto-publishes)',
      },
    ].filter(tool=>{
      if(tool.path.includes('/reports'))return hasScope(agent,'reports:read')
      if(tool.path.includes('/reviews'))return hasScope(agent,'reviews:write')||(tool.method==='GET'&&hasScope(agent,'reviews:read'))
      return true
    }),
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
    ? body.scopes.filter((s): s is string => typeof s === 'string' && ALLOWED_SCOPES.includes(s))
    : DEFAULT_SCOPES
  if(body.scopes!==undefined&&(!Array.isArray(body.scopes)||!scopesList.length||scopesList.length!==body.scopes.length))return Response.json({error:'Permessi non validi'},{status:400})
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

export async function handleAgentListUsers(
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'moderation:read')) {
    return Response.json({ error: 'Scope moderation:read richiesto' }, { status: 403 })
  }
  const url = new URL(req.url)
  const q = (url.searchParams.get('q') || '').trim().toLowerCase()
  const role = (url.searchParams.get('role') || '').trim()
  const results = await fetchUsersWithReputation(db, { q, role, limit: 100 })
  const users = results.map((row) => ({
    id: row.id,
    email: row.email,
    username: row.username ?? null,
    ruolo: row.ruolo,
    trusted: Boolean(row.trusted),
    suspended: Boolean(row.suspended),
    created_at: row.created_at,
    reputation: formatReputation({
      credibility: Number(row.credibility),
      xp: Number(row.xp),
      votes_aligned: Number(row.votes_aligned),
      votes_misaligned: Number(row.votes_misaligned),
      teacher_agreements: Number(row.teacher_agreements),
    }),
  }))
  return Response.json({ users })
}

export async function handleAgentUserActivity(
  userId: string,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'moderation:read')) {
    return Response.json({ error: 'Scope moderation:read richiesto' }, { status: 403 })
  }
  const bundle = await fetchUserActivityBundle(db, userId)
  if (!bundle) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  const rep = await ensureReputation(db, userId)
  const { userRow, content_revisions, teacher_verdicts, editorial_changes } = bundle
  return Response.json({
    user: {
      id: userRow.id,
      email: userRow.email,
      username: userRow.username ?? null,
      ruolo: userRow.ruolo,
      trusted: Boolean(userRow.trusted),
      suspended: Boolean(userRow.suspended),
      created_at: userRow.created_at,
      reputation: formatReputation(rep),
    },
    content_revisions,
    teacher_verdicts,
    editorial_changes,
  })
}

export async function handleAgentRollbackRevision(
  revisionId: string,
  req: Request,
  db: D1Database,
  storage: ContentStorage,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'moderation:write')) {
    return Response.json({ error: 'Scope moderation:write richiesto' }, { status: 403 })
  }
  let body: { reason?: unknown } = {}
  try {
    const rawText = await req.text()
    if (rawText.trim()) body = JSON.parse(rawText) as { reason?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const rawReason = typeof body.reason === 'string' ? body.reason.trim() : ''
  const auditReason = `[agent:${agent.name}] ${rawReason || 'Rollback richiesto da agente'}`.slice(0, 500)
  const tokenRow = await db
    .prepare('SELECT created_by FROM agent_tokens WHERE id = ?')
    .bind(agent.id)
    .first<{ created_by: string }>()
  if (!tokenRow?.created_by) {
    return Response.json({ error: 'Creatore token agente non trovato' }, { status: 403 })
  }
  const wrappedReq = new Request(req.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: auditReason }),
  })
  return await handleRollbackRevision(revisionId, wrappedReq, db, storage, {
    id: tokenRow.created_by,
    ruolo: 'admin',
  })
}

// Recheck protected roles within the same transaction as the mutation.
function moderationEvent(db:D1Database, id:string, agent:AgentIdentity, userId:string,
  action:'role'|'bonus', details:object, reason:string) {
  return db.prepare(`INSERT INTO moderation_events (id,agent_id,subject_id,action,details,reason,created_at)
    SELECT ?,?,u.id,?,?,?,? FROM utenti u WHERE u.id=? AND u.ruolo NOT IN ('admin','teacher')
      AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id=u.id AND role IN ('admin','teacher'))
      AND EXISTS (SELECT 1 FROM agent_tokens WHERE id=? AND revoked_at IS NULL)`)
    .bind(id,agent.id,action,JSON.stringify(details),reason,new Date().toISOString(),userId,agent.id)
}

export async function handleAgentPromoteUser(
  userId: string,
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'moderation:write')) {
    return Response.json({ error: 'Scope moderation:write richiesto' }, { status: 403 })
  }
  let body: { role?: unknown; trusted?: unknown; reason?: unknown }
  try {
    body = (await req.json()) as { role?: unknown; trusted?: unknown; reason?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!reason || reason.length > 500) {
    return Response.json({ error: 'reason richiesto (1..500 caratteri)' }, { status: 400 })
  }
  const hasRole = body.role !== undefined
  const hasTrusted = body.trusted !== undefined
  if (!hasRole && !hasTrusted) {
    return Response.json({ error: 'Specifica role o trusted da aggiornare' }, { status: 400 })
  }
  const target = await db
    .prepare('SELECT id, email, ruolo, trusted FROM utenti WHERE id = ?')
    .bind(userId)
    .first<{ id: string; email: string; ruolo: string; trusted: number }>()
  if (!target) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  const hasAdminRow = await db
    .prepare("SELECT 1 FROM user_roles WHERE user_id = ? AND role IN ('admin','teacher') LIMIT 1")
    .bind(userId)
    .first()
  if (target.ruolo === 'admin' || target.ruolo === 'teacher' || hasAdminRow) {
    return Response.json({ error: 'Account protetto da modifiche tramite agente' }, { status: 403 })
  }
  let nextRole = target.ruolo
  if (hasRole) {
    if (body.role === 'admin' || body.role === 'teacher') {
      return Response.json({ error: 'Un agente non può promuovere utenti ad admin o teacher' }, { status: 403 })
    }
    if (typeof body.role !== 'string' || !PROMOTABLE_ROLES.has(body.role)) {
      return Response.json({ error: 'Ruolo non valido' }, { status: 400 })
    }
    nextRole = body.role
  }
  let nextTrusted = Boolean(target.trusted)
  if (hasTrusted) {
    if (typeof body.trusted !== 'boolean') {
      return Response.json({ error: 'trusted deve essere booleano' }, { status: 400 })
    }
    nextTrusted = body.trusted
  }
  const event=crypto.randomUUID()
  const [recorded]=await db.batch([
    moderationEvent(db,event,agent,userId,'role',{nextRole,nextTrusted},reason),
    db.prepare('UPDATE utenti SET ruolo=?, trusted=? WHERE id=? AND EXISTS (SELECT 1 FROM moderation_events WHERE id=?)')
      .bind(nextRole,nextTrusted?1:0,userId,event),
    ...(hasRole ? [db.prepare('DELETE FROM user_roles WHERE user_id=? AND EXISTS (SELECT 1 FROM moderation_events WHERE id=?)').bind(userId,event)] : []),
  ])
  if (!recorded?.meta.changes) return Response.json({error:'Ruolo o token cambiato'}, {status:409})
  return Response.json({
    user: { id: target.id, email: target.email, ruolo: nextRole, trusted: nextTrusted },
    reason,
    acted_by_agent: agent.name,
  })
}

export async function handleAgentGrantBonus(
  userId: string,
  req: Request,
  db: D1Database,
  agent: AgentIdentity,
): Promise<Response> {
  if (!hasScope(agent, 'moderation:write')) {
    return Response.json({ error: 'Scope moderation:write richiesto' }, { status: 403 })
  }
  let body: { xp_delta?: unknown; credibility_delta?: unknown; reason?: unknown }
  try {
    body = (await req.json()) as { xp_delta?: unknown; credibility_delta?: unknown; reason?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (!reason || reason.length > 500) {
    return Response.json({ error: 'reason richiesto (1..500 caratteri)' }, { status: 400 })
  }
  const xpDelta = body.xp_delta === undefined ? 0 : body.xp_delta
  const credDelta = body.credibility_delta === undefined ? 0 : body.credibility_delta
  if (typeof xpDelta !== 'number' || !Number.isInteger(xpDelta) || xpDelta < -500 || xpDelta > 1000) {
    return Response.json({ error: 'xp_delta deve essere un intero tra -500 e 1000' }, { status: 400 })
  }
  if (typeof credDelta !== 'number' || !Number.isFinite(credDelta) || credDelta < -0.5 || credDelta > 0.5) {
    return Response.json({ error: 'credibility_delta deve essere compreso tra -0.5 e 0.5' }, { status: 400 })
  }
  if (xpDelta === 0 && credDelta === 0) {
    return Response.json({ error: 'Specifica un xp_delta o credibility_delta diverso da 0' }, { status: 400 })
  }
  const exists = await db.prepare('SELECT id, ruolo FROM utenti WHERE id = ?').bind(userId).first<{ id: string; ruolo: string }>()
  if (!exists) {
    return Response.json({ error: 'Utente non trovato' }, { status: 404 })
  }
  const hasAdminRow = await db
    .prepare("SELECT 1 FROM user_roles WHERE user_id = ? AND role IN ('admin','teacher') LIMIT 1")
    .bind(userId)
    .first()
  if (exists.ruolo === 'admin' || exists.ruolo === 'teacher' || hasAdminRow) {
    return Response.json({ error: 'Account protetto da modifiche tramite agente' }, { status: 403 })
  }
  const current = await ensureReputation(db, userId)
  const nextXp = Math.max(0, Math.floor((Number(current.xp) || 0) + xpDelta))
  const nextCred = clampCredibility(Number(current.credibility) + credDelta)
  const tier = computeLevel(nextXp, nextCred)
  const now = new Date().toISOString()
  const event=crypto.randomUUID()
  const [recorded]=await db.batch([
    moderationEvent(db,event,agent,userId,'bonus',{xpDelta,credDelta},reason),
    db.prepare(`UPDATE user_reputation SET credibility=?,xp=?,level=?,updated_at=?
      WHERE user_id=? AND EXISTS (SELECT 1 FROM moderation_events WHERE id=?)`)
      .bind(nextCred,nextXp,tier.level,now,userId,event),
  ])
  if (!recorded?.meta.changes) return Response.json({error:'Ruolo o token cambiato'}, {status:409})
  return Response.json({
    user_id: userId,
    reputation: formatReputation({
      credibility: nextCred,
      xp: nextXp,
      votes_aligned: Number(current.votes_aligned) || 0,
      votes_misaligned: Number(current.votes_misaligned) || 0,
      teacher_agreements: Number(current.teacher_agreements) || 0,
    }),
    reason,
    acted_by_agent: agent.name,
  })
}
