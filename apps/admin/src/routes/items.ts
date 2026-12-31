import type { ContentStorage } from '../backend/storage.ts'
import type { UserRole } from '../lib/http.ts'
import { computeRevisionHash, extractBaseRevision, recordRevision, stripBaseRevision } from './revisions.ts'

type ItemActor = { id: string; ruolo: string; ruoli?: UserRole[] }

type ContentKind = 'item' | 'question'

const KIND_CONFIG = {
  item: {
    notFound: 'Item non trovato',
    conflict: 'Conflitto di revisione: il contenuto è stato modificato nel frattempo',
    read: (storage: ContentStorage, slug: string) => storage.leggiItem(slug),
    write: (storage: ContentStorage, slug: string, payload: unknown) => storage.salvaItem(slug, payload),
  },
  question: {
    notFound: 'Pool domande non trovato',
    conflict: 'Conflitto di revisione: il pool domande è stato modificato nel frattempo',
    read: (storage: ContentStorage, slug: string) => storage.leggiPool(slug),
    write: (storage: ContentStorage, slug: string, payload: unknown) => storage.salvaPool(slug, payload),
  },
} as const

async function getContentRecord(kind: ContentKind, slug: string, storage: ContentStorage): Promise<Response> {
  const cfg = KIND_CONFIG[kind]
  const data = await cfg.read(storage, slug)
  if (!data) return new Response(JSON.stringify({ error: cfg.notFound }), { status: 404 })
  const revisionHash = await computeRevisionHash(data)
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json', ETag: `"${revisionHash}"` },
  })
}

async function saveContentRecord(
  kind: ContentKind,
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: ItemActor,
): Promise<Response> {
  const cfg = KIND_CONFIG[kind]
  const rawBody = await req.json()
  const baseRevision = extractBaseRevision(req, rawBody)
  const payload = stripBaseRevision(rawBody)

  const isAdmin = (utente.ruoli ?? [utente.ruolo]).includes('admin')
  if (!isAdmin) {
    // Every editor needs independent review, including legacy trusted and multi-role accounts.
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const proposal = await db
      .prepare(
        `INSERT INTO proposte (id,user_id,item_slug,tipo,payload,status,created_at)
       SELECT ?,id,?,?,?,?,? FROM utenti WHERE id=?
         AND (ruolo='editor' OR EXISTS (SELECT 1 FROM user_roles WHERE user_id=utenti.id AND role='editor'))
         AND id NOT IN (SELECT editor FROM suspended_editors) RETURNING id`,
      )
      .bind(id, slug, kind, JSON.stringify(payload), 'pending', now, utente.id)
      .first()
    if (!proposal) return Response.json({ error: 'Editor non attivo' }, { status: 403 })

    return new Response(
      JSON.stringify({ success: true, proposta: id, message: 'Modifica inviata alla coda delle proposte' }),
      { status: 202 },
    )
  }

  const current = await cfg.read(storage, slug)
  const prevPayload = current !== null && current !== undefined ? JSON.stringify(current) : null
  const currentHash = await computeRevisionHash(current)
  if (baseRevision && baseRevision !== currentHash) {
    return Response.json(
      {
        error: cfg.conflict,
        conflict: true,
        base_revision: baseRevision,
        current_revision: currentHash,
        current: current ?? null,
        proposed: payload,
      },
      { status: 409 },
    )
  }

  await cfg.write(storage, slug, payload)
  const nextPayload = JSON.stringify(payload)
  const nextHash = await computeRevisionHash(nextPayload)
  const revisionId = await recordRevision(db, {
    item_slug: slug,
    tipo: kind,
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

export const handleGetItem = (slug: string, storage: ContentStorage): Promise<Response> =>
  getContentRecord('item', slug, storage)

export const handleSalvaItem = (
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: ItemActor,
): Promise<Response> => saveContentRecord('item', slug, req, storage, db, utente)

export const handleGetQuestions = (slug: string, storage: ContentStorage): Promise<Response> =>
  getContentRecord('question', slug, storage)

export const handleSalvaQuestions = (
  slug: string,
  req: Request,
  storage: ContentStorage,
  db: D1Database,
  utente: ItemActor,
): Promise<Response> => saveContentRecord('question', slug, req, storage, db, utente)
