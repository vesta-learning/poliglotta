export async function handleCreaSegnalazione(req: Request, db: D1Database): Promise<Response> {
  const { domandaId, messaggio } = (await req.json()) as { domandaId?: string; messaggio?: string }
  if (typeof domandaId !== 'string' || !domandaId.trim() || domandaId.length > 200 ||
      typeof messaggio !== 'string' || !messaggio.trim() || messaggio.length > 2200) {
    return new Response(JSON.stringify({ error: 'domandaId e messaggio richiesti' }), { status: 400 })
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  await db.prepare(
    'INSERT INTO segnalazioni (id, domanda_id, messaggio, status, created_at) VALUES (?, ?, ?, ?, ?)',
  ).bind(id, domandaId, messaggio, 'open', now).run()

  return new Response(JSON.stringify({ success: true, id }))
}

export async function handleListSegnalazioni(db: D1Database, utente: any): Promise<Response> {
  if (!utente) {
    return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
  }

  if (!['admin','moderator','teacher','editor'].includes(utente.ruolo))
    return Response.json({error:'Ruolo di revisione richiesto'},{status:403})
  const { results } = await db.prepare('SELECT * FROM segnalazioni ORDER BY created_at DESC').all()
  return new Response(JSON.stringify({ segnalazioni: results ?? [] }))
}

export async function handleRisolviSegnalazione(id: string, db: D1Database, utente: any): Promise<Response> {
  if (!utente) {
    return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
  }

  if (!['admin','moderator'].includes(utente.ruolo))
    return Response.json({error:'Ruolo di moderazione richiesto'},{status:403})
  await db.prepare('UPDATE segnalazioni SET status = ? WHERE id = ?').bind('resolved', id).run()
  return new Response(JSON.stringify({ success: true, status: 'resolved' }))
}
