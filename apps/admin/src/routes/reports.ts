import { hasRole } from '../lib/http.ts'

export async function handleCreaSegnalazione(
  req: Request,
  db: D1Database,
  utente?: { id?: string } | null,
): Promise<Response> {
  if (!utente?.id) {
    return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
  }
  let body: { domandaId?: unknown; messaggio?: unknown }
  try {
    body = (await req.json()) as { domandaId?: unknown; messaggio?: unknown }
  } catch {
    return Response.json({ error: 'JSON non valido' }, { status: 400 })
  }
  const domandaId = typeof body?.domandaId === 'string' ? body.domandaId.trim() : ''
  const messaggio = typeof body?.messaggio === 'string' ? body.messaggio.trim() : ''
  if (!domandaId || domandaId.length > 200 || !messaggio || messaggio.length > 2200) {
    return new Response(JSON.stringify({ error: 'domandaId e messaggio richiesti' }), { status: 400 })
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  await db.batch([
    db.prepare('INSERT INTO segnalazioni (id, domanda_id, messaggio, status, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, domandaId, messaggio, 'open', now),
    db.prepare('INSERT INTO report_authors (report_id, user_id) VALUES (?, ?)').bind(id, utente.id),
  ])

  return new Response(JSON.stringify({ success: true, id }))
}

export async function handleListSegnalazioni(db: D1Database, utente: any): Promise<Response> {
  if (!utente) {
    return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
  }

  if (!hasRole(utente, new Set(['admin', 'moderator', 'teacher', 'editor'])))
    return Response.json({error:'Ruolo di revisione richiesto'},{status:403})
  const { results } = await db
    .prepare(
      `SELECT s.*, a.user_id, up.username
       FROM segnalazioni s
       LEFT JOIN report_authors a ON a.report_id = s.id
       LEFT JOIN user_profiles up ON up.user_id = a.user_id
       ORDER BY s.created_at DESC`,
    )
    .all()
  return new Response(JSON.stringify({ segnalazioni: results ?? [] }))
}

export async function handleRisolviSegnalazione(
  id: string,
  db: D1Database,
  utente: any,
  req?: Request,
): Promise<Response> {
  if (!utente) {
    return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
  }

  if (!hasRole(utente, new Set(['admin', 'moderator'])))
    return Response.json({error:'Ruolo di moderazione richiesto'},{status:403})
  let nextStatus = 'resolved'
  if (req) {
    try {
      const body = (await req.json()) as { status?: unknown }
      if (body?.status === 'open' || body?.status === 'resolved') nextStatus = body.status
    } catch {
      // Allow empty POST body to default to 'resolved' for backwards compatibility.
    }
  }
  const result = await db.prepare('UPDATE segnalazioni SET status = ? WHERE id = ?').bind(nextStatus, id).run()
  if (!result.meta.changes) {
    return Response.json({ error: 'Segnalazione non trovata' }, { status: 404 })
  }
  return new Response(JSON.stringify({ success: true, status: nextStatus }))
}

export async function handleEliminaSegnalazione(id: string, db: D1Database, utente: any): Promise<Response> {
  if (!utente) {
    return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
  }
  if (!hasRole(utente, new Set(['admin', 'moderator']))) {
    return Response.json({ error: 'Ruolo di moderazione richiesto' }, { status: 403 })
  }
  const result = await db.prepare('DELETE FROM segnalazioni WHERE id = ?').bind(id).run()
  if (!result.meta.changes) {
    return Response.json({ error: 'Segnalazione non trovata' }, { status: 404 })
  }
  return Response.json({ deleted: true, id })
}
