import { hasRole } from '../lib/http.ts'
import type { ContentStorage } from '../backend/storage.ts'
import { sha256Hex } from '../lib/http.ts'

export interface RecordRevisionInput {
  item_slug: string
  tipo: 'item' | 'question'
  author_id: string
  approved_by: string
  proposal_id?: string | null
  prev_payload: string | null
  next_payload: string
}

export interface ContentRevisionRow {
  id: string
  item_slug: string
  tipo: 'item' | 'question'
  author_id: string
  approved_by: string
  proposal_id: string | null
  prev_payload: string | null
  next_payload: string
  created_at: string
  reverted_at: string | null
  reverted_by: string | null
  revert_reason: string | null
}

async function readOptionalJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const text = await req.text()
    if (!text.trim()) return {}
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export async function computeRevisionHash(payload: unknown): Promise<string> {
  if (payload === null || payload === undefined) return 'empty'
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload)
  return sha256Hex(raw)
}

export function extractBaseRevision(req: Request, body: unknown): string | null {
  const ifMatch = req.headers.get('If-Match')
  if (ifMatch) {
    const cleaned = ifMatch.trim().replace(/^W\//i, '').replace(/^"|"$/g, '').trim()
    if (cleaned) return cleaned
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const candidate = (body as Record<string, unknown>).base_revision
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
  }
  return null
}

export function stripBaseRevision(body: unknown): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body) && 'base_revision' in body) {
    const copy = { ...(body as Record<string, unknown>) }
    delete copy.base_revision
    return copy
  }
  return body
}

export async function recordRevision(db: D1Database, input: RecordRevisionInput): Promise<string> {
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO content_revisions (
        id, item_slug, tipo, author_id, approved_by, proposal_id, prev_payload, next_payload, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.item_slug,
      input.tipo,
      input.author_id,
      input.approved_by,
      input.proposal_id ?? null,
      input.prev_payload ?? null,
      input.next_payload,
      createdAt,
    )
    .run()
  return id
}

export async function handleListRevisions(req: Request, db: D1Database, utente: any): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Accesso negato' }, { status: 403 })
  }

  const url = new URL(req.url)
  const author = url.searchParams.get('author')
  const slug = url.searchParams.get('slug')
  const active = url.searchParams.get('active')

  const clauses: string[] = []
  const params: string[] = []

  if (author) {
    clauses.push('author_id = ?')
    params.push(author)
  }
  if (slug) {
    clauses.push('item_slug = ?')
    params.push(slug)
  }
  if (active === '1') {
    clauses.push('reverted_at IS NULL')
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const query = `SELECT * FROM content_revisions ${where} ORDER BY created_at DESC, rowid DESC LIMIT 100`
  const stmt = db.prepare(query)
  const { results } = await (params.length > 0 ? stmt.bind(...params) : stmt).all<ContentRevisionRow>()

  return Response.json({ revisions: results ?? [] })
}

export async function handleRollbackRevision(
  id: string,
  req: Request,
  db: D1Database,
  storage: ContentStorage,
  utente: any,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Accesso negato' }, { status: 403 })
  }

  const rev = await db
    .prepare('SELECT * FROM content_revisions WHERE id = ?')
    .bind(id)
    .first<ContentRevisionRow>()

  if (!rev) {
    return Response.json({ error: 'Revisione non trovata' }, { status: 404 })
  }
  if (rev.reverted_at !== null) {
    return Response.json({ error: 'Revisione già annullata' }, { status: 409 })
  }

  const body = await readOptionalJson(req)
  const rawReason = typeof body.reason === 'string' ? body.reason.trim() : ''
  const reason = rawReason || 'Rollback manuale'

  const now = new Date().toISOString()
  const claimed = await db
    .prepare(
      'UPDATE content_revisions SET reverted_at = ?, reverted_by = ?, revert_reason = ? WHERE id = ? AND reverted_at IS NULL RETURNING id',
    )
    .bind(now, utente.id, reason, id)
    .first()
  if (!claimed) {
    return Response.json({ error: 'Revisione già annullata' }, { status: 409 })
  }

  const hasPrev = rev.prev_payload !== null
  if (hasPrev) {
    const parsedPrev = JSON.parse(rev.prev_payload!)
    try {
      if (rev.tipo === 'item') {
        await storage.salvaItem(rev.item_slug, parsedPrev)
      } else {
        await storage.salvaPool(rev.item_slug, parsedPrev)
      }
    } catch (err) {
      await db
        .prepare('UPDATE content_revisions SET reverted_at = NULL, reverted_by = NULL, revert_reason = NULL WHERE id = ?')
        .bind(id)
        .run()
      throw err
    }
  }

  return Response.json({
    reverted: id,
    item_slug: rev.item_slug,
    tipo: rev.tipo,
    restored: Boolean(rev.prev_payload),
    ...(hasPrev ? {} : { prev_payload_missing: true }),
  })
}

export async function handleRollbackByAuthor(
  authorId: string,
  req: Request,
  db: D1Database,
  storage: ContentStorage,
  utente: any,
): Promise<Response> {
  if (!hasRole(utente, 'admin')) {
    return Response.json({ error: 'Accesso negato' }, { status: 403 })
  }

  const body = await readOptionalJson(req)
  const since = typeof body.since === 'string' && body.since.trim() ? body.since.trim() : null
  const rawReason = typeof body.reason === 'string' ? body.reason.trim() : ''
  const reason = rawReason || 'Rollback di massa per autore'

  const query = since
    ? 'SELECT * FROM content_revisions WHERE author_id = ? AND reverted_at IS NULL AND created_at >= ? ORDER BY created_at DESC, rowid DESC'
    : 'SELECT * FROM content_revisions WHERE author_id = ? AND reverted_at IS NULL ORDER BY created_at DESC, rowid DESC'

  const stmt = db.prepare(query)
  const { results } = await (since ? stmt.bind(authorId, since) : stmt.bind(authorId)).all<ContentRevisionRow>()
  const revisions = results ?? []

  const now = new Date().toISOString()
  const revertedIds: string[] = []

  for (const rev of revisions) {
    const claimed = await db
      .prepare(
        'UPDATE content_revisions SET reverted_at = ?, reverted_by = ?, revert_reason = ? WHERE id = ? AND reverted_at IS NULL RETURNING id',
      )
      .bind(now, utente.id, reason, rev.id)
      .first()
    if (!claimed) continue
    if (rev.prev_payload !== null) {
      const parsedPrev = JSON.parse(rev.prev_payload)
      try {
        if (rev.tipo === 'item') {
          await storage.salvaItem(rev.item_slug, parsedPrev)
        } else {
          await storage.salvaPool(rev.item_slug, parsedPrev)
        }
      } catch (err) {
        await db
          .prepare('UPDATE content_revisions SET reverted_at = NULL, reverted_by = NULL, revert_reason = NULL WHERE id = ?')
          .bind(rev.id)
          .run()
        throw err
      }
    }
    revertedIds.push(rev.id)
  }

  return Response.json({
    author_id: authorId,
    reverted_count: revertedIds.length,
    reverted_ids: revertedIds,
  })
}
