import type { ContentStorage } from '../backend/storage.ts'
import { forbidden, hasRole, jsonError } from '../lib/http.ts'
import { recordRevision } from './revisions.ts'

export async function handleListProposals(db: D1Database, utente: any): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return forbidden('Accesso negato')
  }

  const { results } = await db
    .prepare(
      'SELECT p.*, h.event AS held FROM proposte p LEFT JOIN held_proposals h ON h.proposal=p.id WHERE status=? ORDER BY created_at DESC',
    )
    .bind('pending')
    .all()
  return new Response(JSON.stringify({ proposte: results ?? [] }))
}

export async function handleApproveProposal(
  id: string,
  db: D1Database,
  storage: ContentStorage,
  utente: any,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return forbidden('Accesso negato')
  }

  const prop = await db
    .prepare(
      'SELECT p.*, h.event AS held FROM proposte p LEFT JOIN held_proposals h ON h.proposal=p.id WHERE p.id=?',
    )
    .bind(id)
    .first<{
      id: string
      user_id: string
      held: number | null
      item_slug: string
      tipo: 'item' | 'question'
      payload: string
      status: string
    }>()

  if (!prop || prop.status !== 'pending') {
    return jsonError('Proposta non trovata o già gestita', 400)
  }

  if (prop.user_id === utente.id || prop.held !== null) {
    return Response.json({ error: 'Proposta sospesa o propria' }, { status: 403 })
  }
  const claimed = await db
    .prepare("UPDATE proposte SET status = 'approved' WHERE id = ? AND status = 'pending' RETURNING id")
    .bind(id)
    .first()
  if (!claimed) {
    return Response.json({ error: 'Proposta assente o già gestita' }, { status: 409 })
  }

  const current =
    prop.tipo === 'item'
      ? await storage.leggiItem(prop.item_slug)
      : await storage.leggiPool(prop.item_slug)
  const prevPayload = current !== null && current !== undefined ? JSON.stringify(current) : null

  const parsedPayload = JSON.parse(prop.payload)
  try {
    if (prop.tipo === 'item') {
      await storage.salvaItem(prop.item_slug, parsedPayload)
    } else {
      await storage.salvaPool(prop.item_slug, parsedPayload)
    }
  } catch (err) {
    await db.prepare("UPDATE proposte SET status = 'pending' WHERE id = ? AND status = 'approved'").bind(id).run()
    throw err
  }

  const revisionId = await recordRevision(db, {
    item_slug: prop.item_slug,
    tipo: prop.tipo,
    author_id: prop.user_id,
    approved_by: utente.id,
    proposal_id: prop.id,
    prev_payload: prevPayload,
    next_payload: prop.payload,
  })
  return new Response(JSON.stringify({ success: true, status: 'approved', revision_id: revisionId }))
}

export async function handleRejectProposal(id: string, db: D1Database, utente: any): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return forbidden('Accesso negato')
  }

  const result = await db
    .prepare("UPDATE proposte SET status='rejected' WHERE id=? AND status='pending' RETURNING id")
    .bind(id)
    .first()
  if (!result) return Response.json({ error: 'Proposta assente o già gestita' }, { status: 409 })
  return new Response(JSON.stringify({ success: true, status: 'rejected' }))
}
