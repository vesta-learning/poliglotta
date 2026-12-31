import { requireAdminZeroTrust } from './access.ts'
import { hashSessionToken, isHashedSessionToken } from './crypto.ts'
import { assignedRoles } from './lib/http.ts'
import { editorial, translate } from './routes/translations.ts'
import { listEditors, changeEditor } from './routes/editors.ts'
import { checkRateLimit, rateLimitResponse } from './rate-limit.ts'
import {
  authenticateAgent,
  handleAdminCreateAgentToken,
  handleAdminListAgentTokens,
  handleAdminRevokeAgentToken,
  handleAgentCreateReview,
  handleAgentGrantBonus,
  handleAgentListReviews,
  handleAgentListUsers,
  handleAgentManifest,
  handleAgentPromoteUser,
  handleAgentReports,
  handleAgentRollbackRevision,
  handleAgentUserActivity,
} from './routes/agent.ts'
import { FsBackend, GitHubBackend, type ContentStorage } from './backend/storage.ts'
import { handleBootstrap, handleCreaInvito, handleLogin, handleRiscattaInvito, type Env } from './routes/auth.ts'
import { handleGetItem, handleGetQuestions, handleSalvaItem, handleSalvaQuestions } from './routes/items.ts'
import { handleApproveProposal, handleListProposals, handleRejectProposal } from './routes/proposals.ts'
import { handleCreaSegnalazione, handleEliminaSegnalazione, handleListSegnalazioni, handleRisolviSegnalazione } from './routes/reports.ts'
import { handleListRevisions, handleRollbackByAuthor, handleRollbackRevision } from './routes/revisions.ts'
import {
  handleAdminElevateComplete,
  handleAdminElevateExchange,
  handleAdminElevateStart,
  handleChangePassword,
  handleChangeUsername,
  handleDeleteMyAccount,
  handleLogoutAll,
  handleRotateRecoveryCode,
  handleTotpDisable,
  handleTotpSetup,
  handleTotpVerify,
} from './routes/security.ts'
import {
  authenticateContribActor,
  handleContribGuide,
  handleContribSubmit,
  handleContribTasks,
  handleCreatePersonalContribToken,
  handleDecideContribSubmission,
  handleListContribSubmissions,
  handleListPersonalContribTokens,
  handleRevokePersonalContribToken,
  handleVoteContribSubmission,
} from './routes/contributions.ts'
import {
  handleAdminRecomputeXp,
  handleCastVote,
  handleDeleteVote,
  handleGetMyLedger,
  handleGetMyReputation,
  handleGetMyVotes,
  handlePriorityQueue,
  handleTeacherVerdict,
  handleReviewConfidence,
} from './routes/reputation.ts'
import {
  handleAdminDeleteUser,
  handleAdminDeleteUserProgress,
  handleAdminGetUserActivity,
  handleAdminListUsers,
  handleAdminSetUserRole,
  handleCreateContributorTranslatorToken,
  handleDeleteProgress,
  handleGetMe,
  handleGetProgress,
  handleLeaderboard,
  handleRecoverAccount,
  handleRegister,
  handleSaveProgress,
  handleUpdateProfile,
  type UserRole,
} from './routes/users.ts'

export type { Env }

function ottieniStorage(env: Env & { GITHUB_TOKEN?: string; GITHUB_REPO?: string; STORAGE?: ContentStorage }): ContentStorage {
  if (env.STORAGE) return env.STORAGE
  if (env.GITHUB_TOKEN && env.GITHUB_REPO) {
    return new GitHubBackend(env.GITHUB_REPO, env.GITHUB_TOKEN)
  }
  return new FsBackend()
}

function isAllowedOrigin(origin: string): boolean {
  return /^https:\/\/(www\.)?poliglotta\.org$/.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(origin)
}

async function autentica(req: Request, db: D1Database) {
  const authHeader = req.headers.get('Authorization')
  const cookieHeader = req.headers.get('Cookie')
  let token: string | null = null
  let authMethod: 'bearer' | 'cookie' | null = null

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim()
    authMethod = 'bearer'
  } else if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)session=([^;]+)/)
    if (match) {
      token = match[1]!.trim()
      authMethod = 'cookie'
    }
  }

  if (!token || !authMethod || isHashedSessionToken(token)) return null

  const hashed = await hashSessionToken(token)
  const row = await db.prepare(
    'SELECT s.token AS stored_token, u.id, u.email, u.ruolo, u.trusted, s.expires_at FROM sessioni s JOIN utenti u ON s.user_id = u.id WHERE s.token IN (?, ?) AND u.id NOT IN (SELECT editor FROM suspended_editors)',
  ).bind(hashed, token).first<{
    stored_token: string
    id: string
    email: string
    ruolo: UserRole
    trusted: number
    expires_at: string
  }>()

  if (!row || !(Date.parse(row.expires_at) > Date.now())) return null
  return {
    sessionToken: row.stored_token,
    authMethod,
    user: {
      id: row.id,
      email: row.email,
      ruolo: row.ruolo,
      ruoli: await assignedRoles(db, row),
      trusted: Boolean(row.trusted),
    },
  }
}

type Runtime = Env & { GITHUB_TOKEN?: string; GITHUB_REPO?: string; STORAGE?: ContentStorage; RATE_LIMIT_MAX?: string }

export default {
  async fetch(req: Request, env: Runtime): Promise<Response> {
    const requestId = crypto.randomUUID().slice(0, 12)
    const response = await dispatch(req, env, requestId)
    const path = new URL(req.url).pathname
    response.headers.set('X-Request-Id', requestId)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('X-Frame-Options', 'DENY')
    response.headers.set('Referrer-Policy', 'no-referrer')
    if (path.startsWith('/api/') && !response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'no-store')
    }
    const origin = req.headers.get('Origin')
    if (origin && isAllowedOrigin(origin)) {
      response.headers.set('Access-Control-Allow-Origin', origin)
      response.headers.append('Vary', 'Origin')
    }
    return response
  },
}

async function dispatch(req: Request, env: Runtime, requestId: string): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname
  const method = req.method

  // CORS preflight
  if (method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cf-Access-Jwt-Assertion',
        'Access-Control-Max-Age': '86400',
      },
    })
  }

  if (path === '/api/health' && method === 'GET') {
    try {
      await env.DB.prepare('SELECT 1 AS ok').first()
      return Response.json({ ok: true, service: 'poliglotta-admin', db: 'ok' })
    } catch {
      return Response.json({ ok: false, service: 'poliglotta-admin', db: 'error' }, { status: 503 })
    }
  }

  const storage = ottieniStorage(env)
  try {
    // Scope-based LLM Reviewer API (never authenticates as a human session).
    if (path.startsWith('/api/agent/')) {
      const agent = await authenticateAgent(req, env.DB)
      if (!agent) return Response.json({ error: 'Token agente non valido' }, { status: 401 })
      if (method === 'POST') {
        const rl = await checkRateLimit(env.DB, 'agent-write', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, agent.id)
        if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      }
      if (path === '/api/agent/translations') return translate(req, env.DB, agent)
      if (path === '/api/agent/manifest' && method === 'GET') {
        return handleAgentManifest(agent)
      }
      if (path === '/api/agent/reports' && method === 'GET') {
        return await handleAgentReports(req, env.DB, agent)
      }
      if (path === '/api/agent/reviews' && method === 'GET') {
        return await handleAgentListReviews(req, env.DB, agent)
      }
      if (path === '/api/agent/reviews' && method === 'POST') {
        return await handleAgentCreateReview(req, env.DB, agent)
      }
      if (path === '/api/agent/users' && method === 'GET') {
        return await handleAgentListUsers(req, env.DB, agent)
      }
      const agentActivityMatch = path.match(/^\/api\/agent\/users\/([^/]+)\/activity$/)
      if (agentActivityMatch && method === 'GET') {
        return await handleAgentUserActivity(decodeURIComponent(agentActivityMatch[1]!), env.DB, agent)
      }
      const agentPromoteMatch = path.match(/^\/api\/agent\/users\/([^/]+)\/promote$/)
      if (agentPromoteMatch && method === 'POST') {
        return await handleAgentPromoteUser(decodeURIComponent(agentPromoteMatch[1]!), req, env.DB, agent)
      }
      const agentBonusMatch = path.match(/^\/api\/agent\/users\/([^/]+)\/bonus$/)
      if (agentBonusMatch && method === 'POST') {
        return await handleAgentGrantBonus(decodeURIComponent(agentBonusMatch[1]!), req, env.DB, agent)
      }
      const agentRollbackMatch = path.match(/^\/api\/agent\/revisions\/([^/]+)\/rollback$/)
      if (agentRollbackMatch && method === 'POST') {
        return await handleAgentRollbackRevision(decodeURIComponent(agentRollbackMatch[1]!), req, env.DB, storage, agent)
      }
      return Response.json({ error: 'Endpoint agente non trovato' }, { status: 404 })
    }

    // Cloudflare Zero Trust Access elevation callback (protected by Access on this path only).
    if (path === '/api/auth/admin-elevate' && method === 'GET') {
      const rl = await checkRateLimit(env.DB, 'admin-elevate', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleAdminElevateComplete(req, env)
    }
    if ((path === '/api/auth/admin-elevate/exchange' || path === '/api/auth/zt-exchange') && method === 'POST') {
      const rl = await checkRateLimit(env.DB, 'admin-elevate-exchange', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleAdminElevateExchange(req, env)
    }

    const auth = await autentica(req, env.DB)
    const utente = auth?.user ?? null
    const sessionToken = auth?.sessionToken ?? null

    // CSRF guard: block cross-origin state-changing requests authenticated solely via cookie.
    if (
      auth?.authMethod === 'cookie' &&
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')
    ) {
      const origin = req.headers.get('Origin')
      if (origin && origin !== url.origin && !isAllowedOrigin(origin)) {
        return Response.json({ error: 'Origine non autorizzata' }, { status: 403 })
      }
    }

    if (path.startsWith('/api/editorial')) {
      if (!utente) return Response.json({ error: 'Login richiesto' }, { status: 401 })
      if (path === '/api/editorial/decision' && method === 'POST') {
        const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
        if (gate) return gate
      }
      return editorial(req, env.DB, utente)
    }
    if (path.startsWith('/api/admin/agent-tokens')) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      if (path === '/api/admin/agent-tokens' && method === 'GET') {
        return await handleAdminListAgentTokens(env.DB, utente)
      }
      if (path === '/api/admin/agent-tokens' && method === 'POST') {
        return await handleAdminCreateAgentToken(req, env.DB, utente)
      }
      const revokeMatch = path.match(/^\/api\/admin\/agent-tokens\/([a-z0-9-]+)\/revoke$/)
      if (revokeMatch && method === 'POST') {
        return await handleAdminRevokeAgentToken(revokeMatch[1]!, env.DB, utente)
      }
      return Response.json({ error: 'Endpoint non trovato' }, { status: 404 })
    }
    if (path.startsWith('/api/editors')) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      if (path === '/api/editors' && method === 'GET') return await listEditors(env.DB, utente)
      const match = path.match(/^\/api\/editors\/([a-z0-9-]+)$/)
      if (match && method === 'POST') {
        const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
        if (gate) return gate
        return await changeEditor(env.DB, utente, match[1]!, req)
      }
    }
    if (path === '/api/auth/bootstrap' && method === 'POST') {
      return await handleBootstrap(req, env)
    }
    if (path === '/api/auth/register' && method === 'POST') {
      const rl = await checkRateLimit(env.DB, 'register', req, 30, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleRegister(req, env)
    }
    if (path === '/api/auth/recover' && method === 'POST') {
      const rl = await checkRateLimit(env.DB, 'recover', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleRecoverAccount(req, env)
    }
    if (path === '/api/auth/logout' && method === 'POST') {
      if (!utente || !sessionToken) return Response.json({ error: 'Accesso richiesto' }, { status: 401 })
      await env.DB.prepare('DELETE FROM sessioni WHERE token=? AND user_id=?').bind(sessionToken, utente.id).run()
      return Response.json({ ok: true })
    }
    if (path === '/api/auth/logout-all' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'logout-all', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleLogoutAll(env.DB, utente)
    }
    if ((path === '/api/auth/admin-elevate/start' || path === '/api/auth/zt-start') && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'admin-elevate-start', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleAdminElevateStart(req, env, utente, sessionToken)
    }
    if (path === '/api/auth/login' && method === 'POST') {
      const rl = await checkRateLimit(env.DB, 'login', req, 40, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleLogin(req, env)
    }
    if (path === '/api/leaderboard' && method === 'GET') {
      return await handleLeaderboard(env.DB, url.searchParams.get('course'))
    }
    if (path === '/api/leagues/stats' && method === 'GET') {
      const ttlMs = 86_400_000
      const now = Date.now()
      const cached = await env.DB.prepare(
        'SELECT counts_json, total_users, updated_at FROM league_stats_cache WHERE id = 1',
      ).first<{ counts_json: string; total_users: number; updated_at: string }>()
      if (cached && Array.isArray(JSON.parse(cached.counts_json)?.tiers) && Number.isFinite(Date.parse(cached.updated_at)) && now - Date.parse(cached.updated_at) < ttlMs) {
        return Response.json({
          tiers: JSON.parse(cached.counts_json).tiers,
          total: cached.total_users,
          updated_at: cached.updated_at,
        })
      }
      const { results } = await env.DB.prepare(
        `SELECT MIN(4, MAX(0, CAST(json_extract(completed_json,'$.leaguePoints') / 125 AS INTEGER))) AS tier,
                COUNT(*) AS n FROM user_xp_snapshots
           WHERE json_type(completed_json,'$.leaguePoints')='integer'
             AND user_id NOT IN (SELECT editor FROM suspended_editors) GROUP BY tier`,
      ).all<{ tier: number; n: number }>()
      const tiers = [0, 0, 0, 0, 0]
      for (const row of results ?? []) tiers[row.tier] = row.n
      const total = tiers.reduce((a, b) => a + b, 0)
      const updatedAt = new Date(now).toISOString()
      await env.DB.prepare(
        `INSERT INTO league_stats_cache (id, counts_json, total_users, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET counts_json = excluded.counts_json, total_users = excluded.total_users, updated_at = excluded.updated_at`,
      ).bind(JSON.stringify({tiers}), total, updatedAt).run()
      return Response.json({ tiers, total, updated_at: updatedAt })
    }
    if (path === '/api/me' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleGetMe(env.DB, utente, env, sessionToken)
    }
    if (path === '/api/me' && method === 'DELETE') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'me-delete', req, 15, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleDeleteMyAccount(req, env.DB, utente, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/delete' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'me-delete', req, 15, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleDeleteMyAccount(req, env.DB, utente, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/password' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'me-password', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleChangePassword(req, env.DB, utente, sessionToken, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/username' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'me-username', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleChangeUsername(req, env.DB, utente, sessionToken, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/recovery-code' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'me-recovery', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleRotateRecoveryCode(req, env.DB, utente, sessionToken, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/totp/setup' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'totp-setup', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleTotpSetup(req, env.DB, utente, sessionToken, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/totp/verify' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'totp-verify', req, 25, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleTotpVerify(req, env.DB, utente, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/totp/disable' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'totp-disable', req, 20, 15 * 60_000, env.RATE_LIMIT_MAX)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleTotpDisable(req, env.DB, utente, sessionToken, env.TOTP_ENCRYPTION_KEY)
    }
    if (path === '/api/me/profile' && (method === 'PUT' || method === 'POST')) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleUpdateProfile(req, env.DB, utente)
    }
    if (path === '/api/me/progress' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleGetProgress(env.DB, utente)
    }
    if (path === '/api/me/progress' && (method === 'PUT' || method === 'POST')) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleSaveProgress(req, env.DB, utente)
    }
    if (path === '/api/me/progress' && method === 'DELETE') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleDeleteProgress(env.DB, utente)
    }
    if (path === '/api/me/translator-token' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleCreateContributorTranslatorToken(req, env.DB, utente)
    }
    // Personal LLM/Codex contributor tokens (open to all registered users, including student)
    if (path === '/api/me/contrib-token' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleCreatePersonalContribToken(req, env.DB, utente)
    }
    if (path === '/api/me/contrib-tokens' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleListPersonalContribTokens(env.DB, utente)
    }
    const contribRevokeMatch = path.match(/^\/api\/me\/contrib-tokens\/([a-z0-9-]+)\/revoke$/)
    if (contribRevokeMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleRevokePersonalContribToken(contribRevokeMatch[1]!, env.DB, utente)
    }
    // Open Community & AI Contribution Pipeline (/api/contrib/*)
    if (path === '/api/contrib/guide' && method === 'GET') {
      return handleContribGuide(req)
    }
    if (path.startsWith('/api/contrib/')) {
      const contribActor = await authenticateContribActor(req, env.DB, utente)
      if (!contribActor) return Response.json({ error: 'Autenticazione richiesta (sessione o token pg_pat_*)' }, { status: 401 })
      if (path === '/api/contrib/tasks' && method === 'GET') {
        return await handleContribTasks(req, env.DB)
      }
      if (path === '/api/contrib/submit' && method === 'POST') {
        const rl = await checkRateLimit(env.DB, 'contrib-submit', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, contribActor.user.id)
        if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
        return await handleContribSubmit(req, env.DB, contribActor)
      }
      if (path === '/api/contrib/submissions' && method === 'GET') {
        return await handleListContribSubmissions(req, env.DB, contribActor)
      }
      const contribVoteMatch = path.match(/^\/api\/contrib\/submissions\/([a-z0-9-]+)\/vote$/)
      if (contribVoteMatch && method === 'POST') {
        const rl = await checkRateLimit(env.DB, 'contrib-vote', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, contribActor.user.id)
        if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
        return await handleVoteContribSubmission(contribVoteMatch[1]!, req, env.DB, contribActor)
      }
      const contribDecideMatch = path.match(/^\/api\/contrib\/submissions\/([a-z0-9-]+)\/decision$/)
      if (contribDecideMatch && method === 'POST') {
        if (!utente) return Response.json({ error: 'Per decidere serve una sessione docente/redattore/admin' }, { status: 401 })
        return await handleDecideContribSubmission(contribDecideMatch[1]!, req, env.DB, utente)
      }
      return Response.json({ error: 'Endpoint contrib non trovato' }, { status: 404 })
    }
    if (path === '/api/admin/recompute-xp' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleAdminRecomputeXp(req, env.DB, utente)
    }
    if (path === '/api/admin/users' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleAdminListUsers(req, env.DB, utente)
    }
    const userActivityMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/activity$/)
    if (userActivityMatch && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleAdminGetUserActivity(userActivityMatch[1]!, env.DB, utente)
    }
    const userProgressDeleteMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/progress$/)
    if (userProgressDeleteMatch && method === 'DELETE') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleAdminDeleteUserProgress(userProgressDeleteMatch[1]!, env.DB, utente)
    }
    const userDeleteMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)$/)
    if (userDeleteMatch && method === 'DELETE') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleAdminDeleteUser(userDeleteMatch[1]!, env.DB, utente)
    }
    const userRoleMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/role$/)
    if (userRoleMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleAdminSetUserRole(userRoleMatch[1]!, req, env.DB, utente)
    }
    if (path === '/api/auth/invite' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleCreaInvito(req, env, utente)
    }
    if (path === '/api/auth/register-invite' && method === 'POST') {
      return await handleRiscattaInvito(req, env)
    }

    // API Items e Domande
    const itemMatch = path.match(/^\/api\/items\/([a-z0-9-]+)$/)
    if (itemMatch) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const slug = itemMatch[1]!
      if (method === 'GET') return await handleGetItem(slug, storage)
      if (method === 'PUT') {
        const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
        if (gate) return gate
        return await handleSalvaItem(slug, req, storage, env.DB, utente)
      }
    }

    const qMatch = path.match(/^\/api\/questions\/([a-z0-9-]+)$/)
    if (qMatch) {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const slug = qMatch[1]!
      if (method === 'GET') return await handleGetQuestions(slug, storage)
      if (method === 'PUT') {
        const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
        if (gate) return gate
        return await handleSalvaQuestions(slug, req, storage, env.DB, utente)
      }
    }

    // API Proposte
    if (path === '/api/proposals' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleListProposals(env.DB, utente)
    }
    const propApproveMatch = path.match(/^\/api\/proposals\/([a-z0-9-]+)\/approve$/)
    if (propApproveMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleApproveProposal(propApproveMatch[1]!, env.DB, storage, utente)
    }
    const propRejectMatch = path.match(/^\/api\/proposals\/([a-z0-9-]+)\/reject$/)
    if (propRejectMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleRejectProposal(propRejectMatch[1]!, env.DB, utente)
    }

    // API Revisioni e Rollback
    if (path === '/api/revisions' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleListRevisions(req, env.DB, utente)
    }
    const revAuthorRollbackMatch = path.match(/^\/api\/revisions\/author\/([a-zA-Z0-9_-]+)\/rollback$/)
    if (revAuthorRollbackMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleRollbackByAuthor(revAuthorRollbackMatch[1]!, req, env.DB, storage, utente)
    }
    const revRollbackMatch = path.match(/^\/api\/revisions\/([a-zA-Z0-9_-]+)\/rollback$/)
    if (revRollbackMatch && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const gate = await requireAdminZeroTrust(req, env, utente, sessionToken)
      if (gate) return gate
      return await handleRollbackRevision(revRollbackMatch[1]!, req, env.DB, storage, utente)
    }

    // API Segnalazioni
    if (path === '/api/reports' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'reports', req, 40, 15 * 60_000, env.RATE_LIMIT_MAX, utente.id)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleCreaSegnalazione(req, env.DB, utente)
    }
    if (path === '/api/reports' && method === 'GET') {
      return await handleListSegnalazioni(env.DB, utente)
    }
    const reportResolveMatch = path.match(/^\/api\/reports\/([a-z0-9-]+)\/resolve$/)
    if (reportResolveMatch && method === 'POST') {
      return await handleRisolviSegnalazione(reportResolveMatch[1]!, env.DB, utente, req)
    }
    const reportDelMatch = path.match(/^\/api\/reports\/([a-z0-9-]+)$/)
    if (reportDelMatch && method === 'DELETE') {
      return await handleEliminaSegnalazione(reportDelMatch[1]!, env.DB, utente)
    }

    // API Voti, Reputazione e Revisione linguistica
    if (path === '/api/votes' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'votes', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, utente.id)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleCastVote(req, env.DB, utente)
    }
    if (path === '/api/votes' && method === 'DELETE') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'votes', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, utente.id)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleDeleteVote(req, env.DB, utente)
    }
    if (path === '/api/votes/me' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleGetMyVotes(env.DB, utente)
    }
    if (path === '/api/reputation/me' && method === 'GET') {
      const repActor = await authenticateContribActor(req, env.DB, utente)
      if (!repActor) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleGetMyReputation(env.DB, repActor.user)
    }
    if (path === '/api/reputation/ledger' && method === 'GET') {
      const repActor = await authenticateContribActor(req, env.DB, utente)
      if (!repActor) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleGetMyLedger(env.DB, repActor.user)
    }
    if (path === '/api/review/queue' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handlePriorityQueue(req, env.DB, utente)
    }
    if (path === '/api/review/verdict' && method === 'GET') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      return await handleReviewConfidence(req, env.DB, utente)
    }
    if (path === '/api/review/verdict' && method === 'POST') {
      if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
      const rl = await checkRateLimit(env.DB, 'review-verdict', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX, utente.id)
      if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
      return await handleTeacherVerdict(req, env.DB, utente)
    }

    // Unified single-domain UX: redirect legacy Worker HTML dashboard routes to poliglotta.org/dashboard/.
    if (path === '/' || path === '/admin' || path === '/admin/') {
      const siteOrigin = (env.SITE_ORIGIN || 'https://poliglotta.org').replace(/\/+$/, '')
      return new Response(null, { status: 302, headers: { Location: `${siteOrigin}/dashboard/` } })
    }

    return Response.json({ error: 'Endpoint non trovato' }, { status: 404 })
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        request_id: requestId,
        method,
        path,
        error: err instanceof Error ? err.message : String(err),
      }),
    )
    return Response.json({ error: 'Operazione non riuscita', request_id: requestId }, { status: 500 })
  }
}
