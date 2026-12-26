import { hasRole, revokeUserApiTokens, type AuthUser } from '../lib/http.ts'

type Actor = Pick<AuthUser, 'id' | 'ruolo'> & { ruoli?: string[] }

export async function listEditors(db: D1Database, user: Actor) {
  if (!hasRole(user as AuthUser, 'admin')) return Response.json({ error: 'Solo amministratori' }, { status: 403 })
  const { results } = await db
    .prepare(
      `
    SELECT u.id, s.editor IS NOT NULL AS suspended,
      (SELECT count(*) FROM proposte p WHERE p.user_id=u.id AND p.status='pending') AS pending,
      (SELECT count(*) FROM proposte p JOIN held_proposals h ON h.proposal=p.id
       WHERE p.user_id=u.id AND p.status='pending') AS held
    FROM utenti u LEFT JOIN suspended_editors s ON s.editor=u.id
    WHERE (u.ruolo='editor' OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id AND ur.role='editor')) ORDER BY u.id
  `,
    )
    .all()
  const history = await db
    .prepare(
      `
    SELECT sequence,actor,editor,action,reason,created_at FROM editor_events
    ORDER BY sequence DESC LIMIT 50
  `,
    )
    .all()
  return Response.json(
    { editors: results, events: history.results },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function changeEditor(db: D1Database, user: Actor, id: string, req: Request) {
  if (!hasRole(user as AuthUser, 'admin') || user.id === id)
    return Response.json({ error: 'Accesso negato' }, { status: 403 })
  const data = (await req.json().catch(() => null)) as { action?: unknown; reason?: unknown } | null
  const reason = typeof data?.reason === 'string' ? data.reason.trim() : ''
  if (!reason || reason.length > 500 || (data?.action !== 'suspend' && data?.action !== 'reinstate')) {
    return Response.json({ error: 'Specificare azione e motivo da 1 a 500 caratteri' }, { status: 400 })
  }
  // Check both roles and current state in the same statement as the event.
  // The SQL trigger applies the suspension within this transaction.
  const event = await db
    .prepare(
      `
    INSERT INTO editor_events(actor,editor,action,reason,created_at)
    SELECT a.id,u.id,?,?,? FROM utenti a CROSS JOIN utenti u
    LEFT JOIN suspended_editors s ON s.editor=u.id
    WHERE a.id=? AND a.ruolo='admin' AND u.id=? AND (u.ruolo='editor' OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id AND ur.role='editor'))
      AND (s.editor IS NOT NULL)=?
    RETURNING sequence,editor,action
  `,
    )
    .bind(data.action, reason, new Date().toISOString(), user.id, id, Number(data.action === 'reinstate'))
    .first()
  if (!event) return Response.json({ error: 'Editor assente o stato già cambiato' }, { status: 409 })
  if (data.action === 'suspend') {
    await revokeUserApiTokens(db, id, { agent: true, contributor: true, adminElevation: true })
  }
  return Response.json(event)
}
