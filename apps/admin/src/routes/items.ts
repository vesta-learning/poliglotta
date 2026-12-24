import type { ContentStorage } from '../backend/storage.ts'
import { computeRevisionHash, extractBaseRevision, recordRevision, stripBaseRevision } from './revisions.ts'

export async function handleGetItem(slug: string, storage: ContentStorage): Promise<Response> {
  const data = await storage.leggiItem(slug)
  if (!data) return new Response(JSON.stringify({ error: 'Item non trovato' }), { status: 404 })
  const revisionHash = await computeRevisionHash(data)
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json', ETag: `"${revisionHash}"` },
  })
}

export async function handleSalvaItem(
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: any,
): Promise<Response> {
  const rawBody = await req.json()
  const baseRevision = extractBaseRevision(req, rawBody)
  const payload = stripBaseRevision(rawBody)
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
  const currentHash = await computeRevisionHash(current)
  if (baseRevision && baseRevision !== currentHash) {
    return Response.json(
      {
        error: 'Conflitto di revisione: il contenuto è stato modificato nel frattempo',
        conflict: true,
        base_revision: baseRevision,
        current_revision: currentHash,
        current: current ?? null,
        proposed: payload,
      },
      { status: 409 },
    )
  }
  await storage.salvaItem(slug, payload)
  const nextPayload = JSON.stringify(payload)
  const nextHash = await computeRevisionHash(nextPayload)
  const revisionId = await recordRevision(db, {
    item_slug: slug,
    tipo: 'item',
    author_id: utente.id,
    approved_by: utente.id,
    proposal_id: null,
    prev_payload: prevPayload,
    next_payload: nextPayload,
  })
  return new Response(JSON.stringify({ success: true, revision_id: revisionId, revision_hash: nextHash }), {
    headers: { 'Content-Type': 'application/json', ETag: `"${nextHash}"` },
  })
}

export async function handleGetQuestions(slug: string, storage: ContentStorage): Promise<Response> {
  const data = await storage.leggiPool(slug)
  if (!data) return new Response(JSON.stringify({ error: 'Pool domande non trovato' }), { status: 404 })
  const revisionHash = await computeRevisionHash(data)
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json', ETag: `"${revisionHash}"` },
  })
}

export async function handleSalvaQuestions(
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: any,
): Promise<Response> {
  const rawBody = await req.json()
  const baseRevision = extractBaseRevision(req, rawBody)
  const payload = stripBaseRevision(rawBody)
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
  const currentHash = await computeRevisionHash(current)
  if (baseRevision && baseRevision !== currentHash) {
    return Response.json(
      {
        error: 'Conflitto di revisione: il pool domande è stato modificato nel frattempo',
        conflict: true,
        base_revision: baseRevision,
        current_revision: currentHash,
        current: current ?? null,
        proposed: payload,
      },
      { status: 409 },
    )
  }
  await storage.salvaPool(slug, payload)
  const nextPayload = JSON.stringify(payload)
  const nextHash = await computeRevisionHash(nextPayload)
  const revisionId = await recordRevision(db, {
    item_slug: slug,
    tipo: 'question',
    author_id: utente.id,
    approved_by: utente.id,
    proposal_id: null,
    prev_payload: prevPayload,
    next_payload: nextPayload,
  })
  return new Response(JSON.stringify({ success: true, revision_id: revisionId, revision_hash: nextHash }), {
    headers: { 'Content-Type': 'application/json', ETag: `"${nextHash}"` },
  })
}
