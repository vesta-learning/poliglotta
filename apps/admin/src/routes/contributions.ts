import { assignedRoles, hasRole, roleVoteWeight } from '../lib/http.ts'
// Open community & AI/LLM contribution pipeline with personal tokens (pg_pat_*),
// CC BY 4.0 provenance checks, weighted crowd voting, Elo updates, and teacher-anchored chain propagation.
import {
  CONTRIB_SCHEMA_SPEC,
  DEFAULT_ELO,
  SUPPORTED_CONTRIB_LOCALES,
  computeCrowdConsensus,
  computeEloDelta,
  eloVoteWeight,
  verifyContributionSubmission,
  type TrustAnchor,
} from '@poliglotta/core'
import {
  forbidden,
  jsonError,
  randomHex,
  readJsonObject,
  readJsonValue,
  REVIEWER_ROLES,
  sha256Hex,
  type AuthUser,
} from '../lib/http.ts'
import { applyReputationEvent, ensureReputation, ensureUserElo, propagateTrustChain } from './reputation.ts'

export interface ContribActor {
  user: AuthUser
  tokenId: string | null
}

const DEFAULT_CONTRIB_SCOPES = ['contrib:read', 'contrib:write', 'votes:write']

export async function handleCreatePersonalContribToken(
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const body = (await readJsonObject(req)) ?? {}
  const rawName = typeof body.name === 'string' ? body.name.trim() : ''
  const name = (rawName || `llm-${utente.id.slice(0, 8)}`).slice(0, 60)
  const id = crypto.randomUUID()
  const token = `pg_pat_${randomHex(32)}`
  const tokenHash = await sha256Hex(token)
  const createdAt = new Date().toISOString()

  await db
    .prepare(
      `INSERT INTO contributor_tokens (id, user_id, name, token_hash, scopes, created_at, last_used_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
    )
    .bind(id, utente.id, name, tokenHash, DEFAULT_CONTRIB_SCOPES.join(','), createdAt)
    .run()

  return Response.json(
    {
      id,
      name,
      token,
      scopes: DEFAULT_CONTRIB_SCOPES,
      created_at: createdAt,
      quickstart: {
        guide: '/api/contrib/guide',
        tasks: '/api/contrib/tasks?locale=es',
        submit: '/api/contrib/submit',
        auth_header: 'Authorization: Bearer <pg_pat_token>',
      },
    },
    { status: 201 },
  )
}

export async function handleListPersonalContribTokens(
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const { results } = await db
    .prepare(
      `SELECT id, name, scopes, created_at, last_used_at, revoked_at
       FROM contributor_tokens
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .bind(utente.id)
    .all()
  return Response.json({ tokens: results ?? [] })
}

export async function handleRevokePersonalContribToken(
  id: string,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  const now = new Date().toISOString()
  const res = await db
    .prepare(
      `UPDATE contributor_tokens SET revoked_at = ?
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
    )
    .bind(now, id, utente.id)
    .run()
  if (!res.meta?.changes) {
    return jsonError('Token non trovato o già revocato', 404)
  }
  return Response.json({ revoked: id, revoked_at: now })
}

export async function authenticateContribActor(
  req: Request,
  db: D1Database,
  sessionUser: AuthUser | null,
): Promise<ContribActor | null> {
  if (sessionUser) return { user: sessionUser, tokenId: null }
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return null
  const raw = auth.slice(7).trim()
  if (!raw.startsWith('pg_pat_')) return null
  const hash = await sha256Hex(raw)
  const row = await db
    .prepare(
      `SELECT t.id AS token_id, t.last_used_at, u.id, u.email, u.ruolo, u.trusted
       FROM contributor_tokens t
       JOIN utenti u ON u.id = t.user_id
       WHERE t.token_hash = ? AND t.revoked_at IS NULL
         AND u.id NOT IN (SELECT editor FROM suspended_editors)`,
    )
    .bind(hash)
    .first<{ token_id: string; last_used_at: string | null; id: string; email: string; ruolo: AuthUser['ruolo']; trusted: number }>()
  if (!row) return null
  // The account panel only needs approximate activity. Avoid a D1 write per API request.
  const now = new Date()
  const cutoff = new Date(now.getTime() - 60_000).toISOString()
  if (!row.last_used_at || row.last_used_at < cutoff) {
    await db.prepare(`UPDATE contributor_tokens SET last_used_at = ?
      WHERE id = ? AND revoked_at IS NULL AND (last_used_at IS NULL OR last_used_at < ?)`)
      .bind(now.toISOString(), row.token_id, cutoff).run()
  }
  return {
    user: { id: row.id, email: row.email, ruolo: row.ruolo, ruoli: await assignedRoles(db, row), trusted: Boolean(row.trusted) },
    tokenId: row.token_id,
  }
}

export function handleContribGuide(req: Request): Response {
  const origin = new URL(req.url).origin
  return Response.json({
    service: 'Poliglotta Open Contribution & AI Pipeline',
    origin,
    philosophy:
      'Anyone can contribute (wisdom of the crowds). Contributions require CC BY 4.0 provenance checks and stay attributed to the user account. Weighted community votes rank quality; teachers/professors provide ground-truth verdicts that calibrate Elo, credibility, and 2-hop peer trust chains.',
    auth: {
      register: { method: 'POST', path: '/api/auth/register', body: { username: 'string', password: 'string' } },
      login: { method: 'POST', path: '/api/auth/login', body: { identifier: 'username', password: 'string' } },
      personal_token: {
        method: 'POST',
        path: '/api/me/contrib-token',
        note: 'Available to any registered user (including student). Issues a pg_pat_* Bearer token strictly scoped to contributions and peer votes.',
      },
      cli_helper: 'POLIGLOTTA_TOKEN=pg_pat_... node scripts/dev/translation-agent.mjs tasks --locale es',
    },
    endpoints: [
      { method: 'GET', path: '/api/contrib/guide', auth: 'public', description: 'This machine-readable guide and CC BY 4.0 schema.' },
      { method: 'GET', path: '/api/contrib/tasks?locale=&course=&level=&kind=&limit=', auth: 'Bearer (session or pg_pat_*)', description: 'Fetch open translation/authoring jobs.' },
      { method: 'POST', path: '/api/contrib/submit', auth: 'Bearer (session or pg_pat_*)', description: 'Submit one object or { items: [...] } (max 25). Every item passes CC BY 4.0 & safety validation.' },
      { method: 'GET', path: '/api/contrib/submissions?status=&locale=&course=&mine=1', auth: 'Bearer (session or pg_pat_*)', description: 'List submitted contributions with crowd reliability scores.' },
      { method: 'POST', path: '/api/contrib/submissions/:id/vote', auth: 'Bearer (session or pg_pat_*)', body: { vote: 'approve | reject', reason: 'optional string' }, description: 'Cast a weighted peer vote (no self-voting).' },
      { method: 'POST', path: '/api/contrib/submissions/:id/decision', auth: 'teacher | editor | admin', body: { decision: 'approved | rejected', note: 'optional string' }, description: 'Professor ground-truth verdict settling author, peer voters, Elo, and 2-hop trust chain.' },
    ],
    scoring: {
      elo_start: DEFAULT_ELO,
      credibility_range: [0.4, 3.0],
      vote_weight: 'credibility * clamp(0.65 + (elo - 800)/1000, 0.5, 1.8) clamped to [0.3, 4.5]',
      chain_propagation: 'Up to 2 hops from teacher-settled anchors across historical co-vote agreements (idempotent ledger).',
    },
    schema: CONTRIB_SCHEMA_SPEC,
  })
}

export async function handleContribTasks(req: Request, db: D1Database): Promise<Response> {
  const url = new URL(req.url)
  const reqLocale = (url.searchParams.get('locale') || '').trim().toLowerCase()
  const reqCourse = (url.searchParams.get('course') || '').trim().toLowerCase()
  const reqLevel = (url.searchParams.get('level') || '').trim().toUpperCase()
  const reqKind = (url.searchParams.get('kind') || '').trim().toLowerCase()
  const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 20))

  if (reqLocale && !(SUPPORTED_CONTRIB_LOCALES as readonly string[]).includes(reqLocale)) {
    return jsonError('Lingua non supportata')
  }

  const tasks: Array<Record<string, unknown>> = []

  if (!reqKind || reqKind === 'translation') {
    const { results } = await db
      .prepare(
        `SELECT c.id, c.record_id, c.revision, c.source_locale, c.content,
           (SELECT GROUP_CONCAT(DISTINCT target_locale) FROM community_contributions cc
            WHERE cc.target_id = c.record_id AND cc.status IN ('pending', 'crowd_ready', 'approved')) AS pending_locales
         FROM editorial_changes c
         WHERE c.status = 'approved'
         ORDER BY c.rowid DESC
         LIMIT 40`,
      )
      .all<{ id: string; record_id: string; revision: string; source_locale: string; content: string; pending_locales: string | null }>()

    for (const row of results ?? []) {
      const course = row.record_id.startsWith('de-') ? 'de' : 'en'
      if (reqCourse && course !== reqCourse) continue
      const existing = new Set((row.pending_locales || '').split(',').filter(Boolean))
      const missing = SUPPORTED_CONTRIB_LOCALES.filter((l) => l !== row.source_locale && !existing.has(l))
      const targets = reqLocale ? (missing.includes(reqLocale as typeof SUPPORTED_CONTRIB_LOCALES[number]) ? [reqLocale] : []) : missing
      if (!targets.length) continue
      const values = JSON.parse(row.content) as Record<string, string>
      tasks.push({
        task_id: `tr:${row.record_id}`,
        kind: 'translation',
        course,
        level: reqLevel || 'A1',
        target_id: row.record_id,
        source_locale: row.source_locale,
        target_locales: targets,
        source_text: values[row.source_locale] || '',
        context: {
          prompt: values.prompt ?? null,
          answer: values.answer ?? null,
          example: values.example ?? null,
        },
        required_license: 'CC-BY-4.0',
      })
      if (tasks.length >= limit) break
    }
  }

  return Response.json({
    tasks,
    schema_hint: {
      submit_to: '/api/contrib/submit',
      accepted_output_licenses: CONTRIB_SCHEMA_SPEC.accepted_output_licenses,
      compatible_source_licenses: CONTRIB_SCHEMA_SPEC.compatible_source_licenses,
    },
  })
}

export async function handleContribSubmit(
  req: Request,
  db: D1Database,
  actor: ContribActor,
): Promise<Response> {
  const raw = await readJsonValue(req, 500_000)
  if (raw === undefined) {
    return jsonError('JSON non valido o troppo grande (max 500 KB)')
  }
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).items)
      ? ((raw as Record<string, unknown>).items as unknown[])
      : [raw]

  if (items.length === 0) return jsonError('Nessun contributo da inviare')
  if (items.length > CONTRIB_SCHEMA_SPEC.max_batch_size) {
    return jsonError(`Massimo ${CONTRIB_SCHEMA_SPEC.max_batch_size} contributi per batch`)
  }

  const submitted: Array<{ id: string; target_id: string; kind: string; target_locale: string; warnings: string[] }> = []
  const skipped: Array<{ target_id: string; target_locale: string; reason: string }> = []
  const rejected: Array<{ index: number; target_id: string | null; errors: string[] }> = []
  const now = new Date().toISOString()

  for (let i = 0; i < items.length; i++) {
    const check = verifyContributionSubmission(items[i])
    if (!check.ok) {
      const targetId =
        items[i] && typeof items[i] === 'object' && typeof (items[i] as Record<string, unknown>).target_id === 'string'
          ? String((items[i] as Record<string, unknown>).target_id)
          : null
      rejected.push({ index: i, target_id: targetId, errors: check.errors })
      continue
    }
    const n = check.normalized
    if (n.course === 'ui' && (n.kind !== 'translation' || !n.target_id.startsWith('ui.') || !n.fields.source || !n.fields.text)) {
      rejected.push({ index: i, target_id: n.target_id, errors: ['UI translations require a ui.* key, fields.source and fields.text.'] })
      continue
    }
    const dup = await db
      .prepare(
        `SELECT id FROM community_contributions
         WHERE user_id = ? AND kind = ? AND target_id = ? AND target_locale = ? AND status IN ('pending', 'crowd_ready')
         LIMIT 1`,
      )
      .bind(actor.user.id, n.kind, n.target_id, n.target_locale)
      .first<{ id: string }>()
    if (dup) {
      skipped.push({ target_id: n.target_id, target_locale: n.target_locale, reason: 'Contributo già in coda' })
      continue
    }

    const id = crypto.randomUUID()
    await db
      .prepare(
        `INSERT INTO community_contributions
           (id, user_id, token_id, kind, course, level, target_id, source_locale, target_locale,
            payload_json, license, provenance_json, cc_status, ai_assisted, tool_name,
            status, crowd_score, votes_up, votes_down, reviewed_by, review_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?, 'pending', 0.0, 0, 0, NULL, NULL, ?, ?)`,
      )
      .bind(
        id,
        actor.user.id,
        actor.tokenId,
        n.kind,
        n.course,
        n.level,
        n.target_id,
        n.source_locale,
        n.target_locale,
        JSON.stringify(n.fields),
        n.license,
        JSON.stringify(n.provenance),
        n.provenance.ai_assisted ? 1 : 0,
        n.provenance.tool_name ?? null,
        now,
        now,
      )
      .run()

    submitted.push({
      id,
      target_id: n.target_id,
      kind: n.kind,
      target_locale: n.target_locale,
      warnings: check.warnings,
    })
  }

  const status = submitted.length > 0 ? 201 : rejected.length > 0 ? 400 : 200
  return Response.json(
    {
      attributed_to: actor.user.id,
      submitted_count: submitted.length,
      skipped_count: skipped.length,
      rejected_count: rejected.length,
      submitted,
      skipped,
      rejected,
    },
    { status },
  )
}

export async function handleListContribSubmissions(
  req: Request,
  db: D1Database,
  actor: ContribActor,
): Promise<Response> {
  const url = new URL(req.url)
  const statusFilter = (url.searchParams.get('status') || '').trim()
  const localeFilter = (url.searchParams.get('locale') || '').trim().toLowerCase()
  const courseFilter = (url.searchParams.get('course') || '').trim().toLowerCase()
  const mineOnly = url.searchParams.get('mine') === '1'
  const limit = Math.trunc(Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50)))
  // Explicit cursor mode keeps exports independent of changes to crowd scores.
  const cursor = url.searchParams.get('after')
  if (cursor && !/^[a-zA-Z0-9_-]{1,128}$/.test(cursor)) return jsonError('Cursore non valido')

  const clauses: string[] = []
  const params: (string | number)[] = []
  if (cursor) {
    clauses.push('c.id > ?')
    params.push(cursor)
  }
  if (statusFilter) {
    clauses.push('c.status = ?')
    params.push(statusFilter)
  }
  if (localeFilter) {
    clauses.push('c.target_locale = ?')
    params.push(localeFilter)
  }
  if (courseFilter) {
    clauses.push('c.course = ?')
    params.push(courseFilter)
  }
  if (mineOnly) {
    clauses.push('c.user_id = ?')
    params.push(actor.user.id)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''

  const { results } = await db
    .prepare(
      `SELECT c.*, p.username AS author_username,
              COALESCE(r.credibility, 1.0) AS author_credibility,
              COALESCE(e.rating, ?) AS author_elo,
              COALESCE((SELECT SUM(weight) FROM contribution_votes v WHERE v.contribution_id = c.id AND v.vote = 'approve'), 0) AS good_weight,
              COALESCE((SELECT SUM(weight) FROM contribution_votes v WHERE v.contribution_id = c.id AND v.vote = 'reject'), 0) AS bad_weight
       FROM community_contributions c
       LEFT JOIN user_profiles p ON p.user_id = c.user_id
       LEFT JOIN user_reputation r ON r.user_id = c.user_id
       LEFT JOIN user_elo e ON e.user_id = c.user_id
       ${where}
       ORDER BY ${cursor === null ? 'c.crowd_score DESC, c.created_at DESC, c.id' : 'c.id'}
       LIMIT ?`,
    )
    .bind(DEFAULT_ELO, ...params, limit)
    .all<Record<string, unknown>>()

  const submissions = (results ?? []).map((row) => {
    const votesUp = Number(row.votes_up) || 0
    const votesDown = Number(row.votes_down) || 0
    const status = String(row.status)
    const consensus = computeCrowdConsensus({
      goodWeight: Number(row.good_weight) || 0,
      badWeight: Number(row.bad_weight) || 0,
      goodVotes: votesUp,
      badVotes: votesDown,
      teacherApprove: status === 'approved' ? 1 : 0,
      teacherReject: status === 'rejected' ? 1 : 0,
    })
    return {
      id: row.id,
      user_id: row.user_id,
      author_username: row.author_username ?? null,
      author_elo: Math.round(Number(row.author_elo) || DEFAULT_ELO),
      author_credibility: Number(row.author_credibility) || 1.0,
      kind: row.kind,
      course: row.course,
      level: row.level,
      target_id: row.target_id,
      source_locale: row.source_locale,
      target_locale: row.target_locale,
      fields: JSON.parse(String(row.payload_json || '{}')),
      license: row.license,
      provenance: JSON.parse(String(row.provenance_json || '{}')),
      cc_status: row.cc_status,
      ai_assisted: Boolean(row.ai_assisted),
      tool_name: row.tool_name ?? null,
      status,
      crowd_score: Number(row.crowd_score) || 0,
      votes_up: votesUp,
      votes_down: votesDown,
      crowd_consensus: consensus,
      reviewed_by: row.reviewed_by ?? null,
      review_note: row.review_note ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }
  })

  if (cursor !== null) {
    return Response.json({ submissions, next_cursor: submissions.length === limit ? submissions.at(-1)?.id : null })
  }
  return Response.json({ submissions })
}

export async function handleVoteContribSubmission(
  id: string,
  req: Request,
  db: D1Database,
  actor: ContribActor,
): Promise<Response> {
  const body = await readJsonObject(req)
  const vote = typeof body?.vote === 'string' ? body.vote.trim().toLowerCase() : ''
  if (vote !== 'approve' && vote !== 'reject') {
    return jsonError("vote deve essere 'approve' o 'reject'")
  }
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 400) : null

  const row = await db
    .prepare('SELECT id, user_id, status FROM community_contributions WHERE id = ?')
    .bind(id)
    .first<{ id: string; user_id: string; status: string }>()
  if (!row) return jsonError('Contributo non trovato', 404)
  if (row.user_id === actor.user.id) return forbidden('Non puoi votare il tuo stesso contributo')
  if (row.status === 'approved' || row.status === 'rejected') {
    return jsonError('Contributo già deciso da un revisore', 409)
  }

  const [rep, elo] = await Promise.all([ensureReputation(db, actor.user.id), ensureUserElo(db, actor.user.id)])
  const weight = Math.max(eloVoteWeight(elo.rating, rep.credibility), roleVoteWeight(actor.user))
  const now = new Date().toISOString()

  await db
    .prepare(
      `INSERT INTO contribution_votes (id, contribution_id, user_id, vote, weight, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(contribution_id, user_id) DO UPDATE SET
         vote = excluded.vote, weight = excluded.weight, reason = excluded.reason, created_at = excluded.created_at`,
    )
    .bind(crypto.randomUUID(), id, actor.user.id, vote, weight, reason || null, now)
    .run()

  const tallies = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN vote = 'approve' THEN 1 ELSE 0 END) AS votes_up,
         SUM(CASE WHEN vote = 'reject' THEN 1 ELSE 0 END) AS votes_down,
         COALESCE(SUM(CASE WHEN vote = 'approve' THEN weight ELSE 0 END), 0) AS good_weight,
         COALESCE(SUM(CASE WHEN vote = 'reject' THEN weight ELSE 0 END), 0) AS bad_weight
       FROM contribution_votes
       WHERE contribution_id = ?`,
    )
    .bind(id)
    .first<{ votes_up: number; votes_down: number; good_weight: number; bad_weight: number }>()

  const votesUp = Number(tallies?.votes_up) || 0
  const votesDown = Number(tallies?.votes_down) || 0
  const goodWeight = Number(tallies?.good_weight) || 0
  const badWeight = Number(tallies?.bad_weight) || 0
  const crowdScore = Math.round((goodWeight - badWeight) * 100) / 100
  const consensus = computeCrowdConsensus({ goodWeight, badWeight, goodVotes: votesUp, badVotes: votesDown })
  const nextStatus = consensus.quorumMet && consensus.status === 'crowd_likely_good' ? 'crowd_ready' : 'pending'

  await db
    .prepare(
      `UPDATE community_contributions
       SET status = ?, crowd_score = ?, votes_up = ?, votes_down = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(nextStatus, crowdScore, votesUp, votesDown, now, id)
    .run()

  return Response.json({
    id,
    vote,
    weight,
    status: nextStatus,
    crowd_score: crowdScore,
    votes_up: votesUp,
    votes_down: votesDown,
    crowd_consensus: consensus,
  })
}

export async function handleDecideContribSubmission(
  id: string,
  req: Request,
  db: D1Database,
  utente: AuthUser,
): Promise<Response> {
  if (!hasRole(utente, REVIEWER_ROLES)) {
    return forbidden('Permessi docente/redattore/admin richiesti')
  }
  const body = await readJsonObject(req)
  const decision = typeof body?.decision === 'string' ? body.decision.trim().toLowerCase() : ''
  if (decision !== 'approved' && decision !== 'rejected') {
    return jsonError("decision deve essere 'approved' o 'rejected'")
  }
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : null

  const row = await db
    .prepare('SELECT id, user_id, target_id, status FROM community_contributions WHERE id = ?')
    .bind(id)
    .first<{ id: string; user_id: string; target_id: string; status: string }>()
  if (!row) return jsonError('Contributo non trovato', 404)
  if (row.user_id === utente.id) return forbidden('Serve un altro revisore per approvare il proprio contributo')

  const now = new Date().toISOString()
  const upd = await db
    .prepare(
      `UPDATE community_contributions
       SET status = ?, reviewed_by = ?, review_note = ?, updated_at = ?
       WHERE id = ? AND status IN ('pending', 'crowd_ready')`,
    )
    .bind(decision, utente.id, note || null, now, id)
    .run()
  if (!upd.meta?.changes) {
    return jsonError('Contributo già deciso da un revisore', 409)
  }

  const approved = decision === 'approved'
  const anchors: TrustAnchor[] = []

  // Settle author
  const authorElo = await ensureUserElo(db, row.user_id)
  const authorEloDelta = computeEloDelta(authorElo.rating, DEFAULT_ELO, approved ? 1 : 0, authorElo.matches)
  await applyReputationEvent(db, {
    userId: row.user_id,
    kind: approved ? 'contrib_approved' : 'contrib_rejected',
    sourceId: id,
    recordId: row.target_id,
    xpDelta: approved ? 35 : 0,
    credibilityDelta: approved ? 0.10 : -0.06,
    eloDelta: authorEloDelta,
    depth: 0,
    matchOutcome: approved ? 'win' : 'loss',
    teacherAgreementsDelta: approved ? 1 : 0,
    note: approved ? 'Contributo CC BY 4.0 approvato dal docente' : 'Contributo rifiutato dal docente',
    createdAt: now,
  })
  anchors.push({ userId: row.user_id, direction: approved ? 1 : -1 })

  // Settle all peer voters (depth 0)
  const { results: votes } = await db
    .prepare('SELECT user_id, vote FROM contribution_votes WHERE contribution_id = ?')
    .bind(id)
    .all<{ user_id: string; vote: 'approve' | 'reject' }>()
  const voterList = (votes ?? []).filter(v => v.user_id !== utente.id)

  for (const v of voterList) {
    const aligned = (approved && v.vote === 'approve') || (!approved && v.vote === 'reject')
    const voterElo = await ensureUserElo(db, v.user_id)
    const eloDelta = computeEloDelta(voterElo.rating, DEFAULT_ELO, aligned ? 1 : 0, voterElo.matches)
    await applyReputationEvent(db, {
      userId: v.user_id,
      kind: 'contrib_vote_settled',
      sourceId: id,
      recordId: row.target_id,
      xpDelta: aligned ? 20 : 0,
      credibilityDelta: aligned ? 0.08 : -0.07,
      eloDelta,
      depth: 0,
      matchOutcome: aligned ? 'win' : 'loss',
      votesAlignedDelta: aligned ? 1 : 0,
      votesMisalignedDelta: aligned ? 0 : 1,
      note: aligned ? 'Voto community confermato dal docente' : 'Voto community smentito dal docente',
      createdAt: now,
    })
    anchors.push({ userId: v.user_id, direction: aligned ? 1 : -1 })
  }

  // Propagate 2-hop trust chain to peers who historically agreed with these anchors
  const chainedUpdates = await propagateTrustChain(db, {
    sourceId: `contrib:${id}`,
    recordId: row.target_id,
    anchors,
    excludeContributionId: id,
    excludeUserId: utente.id,
  })

  return Response.json({
    id,
    decision,
    author_settlement: {
      user_id: row.user_id,
      xp_delta: approved ? 35 : 0,
      credibility_delta: approved ? 0.10 : -0.06,
      elo_delta: authorEloDelta,
    },
    settled_voters: voterList.length,
    chained_updates: chainedUpdates,
  })
}
