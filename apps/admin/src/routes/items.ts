import type { ContentStorage } from '../backend/storage.ts'
import { recordRevision } from './revisions.ts'

export async function handleGetItem(slug: string, storage: ContentStorage): Promise<Response> {
  const data = await storage.leggiItem(slug)
  if (!data) return new Response(JSON.stringify({ error: 'Item non trovato' }), { status: 404 })
  return new Response(JSON.stringify(data))
}

export async function handleSalvaItem(
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: any,
): Promise<Response> {
  const payload = await req.json()
  if (utente.ruolo !== 'admin') {
    // Every editor needs independent review, including legacy trusted accounts.
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const proposal = await db
      .prepare(
        `INSERT INTO proposte (id,user_id,item_slug,tipo,payload,status,created_at)
       SELECT ?,id,?,?,?,?,? FROM utenti WHERE id=? AND ruolo='editor'
         AND id NOT IN (SELECT editor FROM suspended_editors) RETURNING id`,
      )
      .bind(id, slug, 'item', JSON.stringify(payload), 'pending', now, utente.id)
      .first()
    if (!proposal) return Response.json({ error: 'Editor non attivo' }, { status: 403 })

    return new Response(
      JSON.stringify({ success: true, proposta: id, message: 'Modifica inviata alla coda delle proposte' }),
      { status: 202 },
    )
  }

  const current = await storage.leggiItem(slug)
  const prevPayload = current !== null && current !== undefined ? JSON.stringify(current) : null
  await storage.salvaItem(slug, payload)
  const revisionId = await recordRevision(db, {
    item_slug: slug,
    tipo: 'item',
    author_id: utente.id,
    approved_by: utente.id,
    proposal_id: null,
    prev_payload: prevPayload,
    next_payload: JSON.stringify(payload),
  })
  return new Response(JSON.stringify({ success: true, revision_id: revisionId }))
}

export async function handleGetQuestions(slug: string, storage: ContentStorage): Promise<Response> {
  const data = await storage.leggiPool(slug)
  if (!data) return new Response(JSON.stringify({ error: 'Pool domande non trovato' }), { status: 404 })
  return new Response(JSON.stringify(data))
}

export async function handleSalvaQuestions(
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: any,
): Promise<Response> {
  const payload = await req.json()
  if (utente.ruolo !== 'admin') {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const proposal = await db
      .prepare(
        `INSERT INTO proposte (id,user_id,item_slug,tipo,payload,status,created_at)
       SELECT ?,id,?,?,?,?,? FROM utenti WHERE id=? AND ruolo='editor'
         AND id NOT IN (SELECT editor FROM suspended_editors) RETURNING id`,
      )
      .bind(id, slug, 'question', JSON.stringify(payload), 'pending', now, utente.id)
      .first()
    if (!proposal) return Response.json({ error: 'Editor non attivo' }, { status: 403 })

    return new Response(
      JSON.stringify({ success: true, proposta: id, message: 'Modifica inviata alla coda delle proposte' }),
      { status: 202 },
    )
  }

  const current = await storage.leggiPool(slug)
  const prevPayload = current !== null && current !== undefined ? JSON.stringify(current) : null
  await storage.salvaPool(slug, payload)
  const revisionId = await recordRevision(db, {
    item_slug: slug,
    tipo: 'question',
    author_id: utente.id,
    approved_by: utente.id,
    proposal_id: null,
    prev_payload: prevPayload,
    next_payload: JSON.stringify(payload),
  })
  return new Response(JSON.stringify({ success: true, revision_id: revisionId }))
}
