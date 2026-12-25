import { buildSiteFooterLinks, renderFooterHtml } from '../../../scripts/ui/html.mjs'
import { assignedRoles } from './lib/http.ts'
import {editorial,translate} from './routes/translations.ts'
import {listEditors,changeEditor} from './routes/editors.ts'
import {checkRateLimit,rateLimitResponse} from './rate-limit.ts'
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
import { handleCreaSegnalazione, handleListSegnalazioni, handleRisolviSegnalazione } from './routes/reports.ts'
import { handleListRevisions, handleRollbackByAuthor, handleRollbackRevision } from './routes/revisions.ts'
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
  handleCastVote,
  handleGetMyLedger,
  handleGetMyReputation,
  handlePriorityQueue,
  handleTeacherVerdict,
  handleReviewConfidence,
} from './routes/reputation.ts'
import {
  handleAdminDeleteUser,
  handleAdminGetUserActivity,
  handleAdminListUsers,
  handleAdminSetUserRole,
  handleCreateContributorTranslatorToken,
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

async function autentica(req: Request, db: D1Database) {
  const authHeader = req.headers.get('Authorization')
  const cookieHeader = req.headers.get('Cookie')
  let token: string | null = null

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim()
  } else if (cookieHeader) {
    const match = cookieHeader.match(/session=([^;]+)/)
    if (match) token = match[1]!
  }

  if (!token) return null

  const row = await db.prepare(
    'SELECT u.id, u.email, u.ruolo, u.trusted, s.expires_at FROM sessioni s JOIN utenti u ON s.user_id = u.id WHERE s.token = ? AND u.id NOT IN (SELECT editor FROM suspended_editors)',
  ).bind(token).first<{
    id: string
    email: string
    ruolo: UserRole
    trusted: number
    expires_at: string
  }>()

  if (!row || !(Date.parse(row.expires_at)>Date.now())) return null
  return { id: row.id, email: row.email, ruolo: row.ruolo, ruoli: await assignedRoles(db, row), trusted: Boolean(row.trusted) }
}

type Runtime = Env & { GITHUB_TOKEN?: string; GITHUB_REPO?: string; STORAGE?: ContentStorage; RATE_LIMIT_MAX?: string }
export default {
  async fetch(req: Request, env: Runtime): Promise<Response> {
    const response = await dispatch(req,env)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('Referrer-Policy', 'no-referrer')
    const origin = req.headers.get('Origin')
    if(origin && (/^https:\/\/(www\.)?poliglotta\.org$/.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(origin))) {
      response.headers.set('Access-Control-Allow-Origin',origin)
      response.headers.append('Vary','Origin')
    }
    return response
  }
}
async function dispatch(req: Request, env: Runtime): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname
    const method = req.method

    // CORS preflight
    if (method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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
      // Strictly-scoped advisory-only LLM Reviewer API (never authenticates as a human session).
      if (path.startsWith('/api/agent/')) {
        const agent = await authenticateAgent(req, env.DB)
        if (!agent) return Response.json({ error: 'Token agente non valido' }, { status: 401 })
        if(path === '/api/agent/translations') return translate(req,env.DB,agent)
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

      const utente = await autentica(req, env.DB)
      if(path.startsWith('/api/editorial')) return utente ? editorial(req,env.DB,utente) : Response.json({error:'Login richiesto'},{status:401})
      if (path.startsWith('/api/admin/agent-tokens')) {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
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
      if(path.startsWith('/api/editors')){
        if(!utente)return Response.json({error:'Autenticazione richiesta'},{status:401})
        if(path==='/api/editors'&&method==='GET')return await listEditors(env.DB,utente)
        const match=path.match(/^\/api\/editors\/([a-z0-9-]+)$/)
        if(match&&method==='POST')return await changeEditor(env.DB,utente,match[1]!,req)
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
      if(path==='/api/auth/logout' && method==='POST'){
        const auth=req.headers.get('Authorization')
        if(!utente||!auth?.startsWith('Bearer '))return Response.json({error:'Accesso richiesto'},{status:401})
        await env.DB.prepare('DELETE FROM sessioni WHERE token=? AND user_id=?').bind(auth.slice(7).trim(),utente.id).run()
        return Response.json({ok:true})
      }
      if (path === '/api/auth/login' && method === 'POST') {
        const rl = await checkRateLimit(env.DB, 'login', req, 40, 15 * 60_000, env.RATE_LIMIT_MAX)
        if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
        return await handleLogin(req, env)
      }
      if (path === '/api/leaderboard' && method === 'GET') {
        return await handleLeaderboard(env.DB, url.searchParams.get('course'))
      }
      if (path === '/api/me' && method === 'GET') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        return await handleGetMe(env.DB, utente)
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
          const rl = await checkRateLimit(env.DB, 'contrib-submit', req, 60, 15 * 60_000, env.RATE_LIMIT_MAX)
          if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
          return await handleContribSubmit(req, env.DB, contribActor)
        }
        if (path === '/api/contrib/submissions' && method === 'GET') {
          return await handleListContribSubmissions(req, env.DB, contribActor)
        }
        const contribVoteMatch = path.match(/^\/api\/contrib\/submissions\/([a-z0-9-]+)\/vote$/)
        if (contribVoteMatch && method === 'POST') {
          return await handleVoteContribSubmission(contribVoteMatch[1]!, req, env.DB, contribActor)
        }
        const contribDecideMatch = path.match(/^\/api\/contrib\/submissions\/([a-z0-9-]+)\/decision$/)
        if (contribDecideMatch && method === 'POST') {
          if (!utente) return Response.json({ error: 'Per decidere serve una sessione docente/moderatore/admin' }, { status: 401 })
          return await handleDecideContribSubmission(contribDecideMatch[1]!, req, env.DB, utente)
        }
        return Response.json({ error: 'Endpoint contrib non trovato' }, { status: 404 })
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
      const userDeleteMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)$/)
      if (userDeleteMatch && method === 'DELETE') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        return await handleAdminDeleteUser(userDeleteMatch[1]!, env.DB, utente)
      }
      const userRoleMatch = path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/role$/)
      if (userRoleMatch && method === 'POST') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        return await handleAdminSetUserRole(userRoleMatch[1]!, req, env.DB, utente)
      }
      if (path === '/api/auth/invite' && method === 'POST') {
        if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
        return await handleCreaInvito(req, env, utente)
      }
      if (path === '/api/auth/register-invite' && method === 'POST') {
        return await handleRiscattaInvito(req, env)
      }

      // API Items e Domande
      const itemMatch = path.match(/^\/api\/items\/([a-z0-9-]+)$/)
      if (itemMatch) {
        if(!utente)return Response.json({error:'Autenticazione richiesta'},{status:401})
        const slug = itemMatch[1]!
        if (method === 'GET') return await handleGetItem(slug, storage)
        if (method === 'PUT') {
          if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
          return await handleSalvaItem(slug, req, storage, env.DB, utente)
        }
      }

      const qMatch = path.match(/^\/api\/questions\/([a-z0-9-]+)$/)
      if (qMatch) {
        if(!utente)return Response.json({error:'Autenticazione richiesta'},{status:401})
        const slug = qMatch[1]!
        if (method === 'GET') return await handleGetQuestions(slug, storage)
        if (method === 'PUT') {
          if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
          return await handleSalvaQuestions(slug, req, storage, env.DB, utente)
        }
      }

      // API Proposte
      if (path === '/api/proposals' && method === 'GET') {
        if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
        return await handleListProposals(env.DB, utente)
      }
      const propApproveMatch = path.match(/^\/api\/proposals\/([a-z0-9-]+)\/approve$/)
      if (propApproveMatch && method === 'POST') {
        if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
        return await handleApproveProposal(propApproveMatch[1]!, env.DB, storage, utente)
      }
      const propRejectMatch = path.match(/^\/api\/proposals\/([a-z0-9-]+)\/reject$/)
      if (propRejectMatch && method === 'POST') {
        if (!utente) return new Response(JSON.stringify({ error: 'Autenticazione richiesta' }), { status: 401 })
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
        return await handleRollbackByAuthor(revAuthorRollbackMatch[1]!, req, env.DB, storage, utente)
      }
      const revRollbackMatch = path.match(/^\/api\/revisions\/([a-zA-Z0-9_-]+)\/rollback$/)
      if (revRollbackMatch && method === 'POST') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        return await handleRollbackRevision(revRollbackMatch[1]!, req, env.DB, storage, utente)
      }

      // API Segnalazioni
      if (path === '/api/reports' && method === 'POST') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        const rl = await checkRateLimit(env.DB, 'reports', req, 40, 15 * 60_000, env.RATE_LIMIT_MAX)
        if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec)
        return await handleCreaSegnalazione(req, env.DB)
      }
      if (path === '/api/reports' && method === 'GET') {
        return await handleListSegnalazioni(env.DB, utente)
      }
      const reportResolveMatch = path.match(/^\/api\/reports\/([a-z0-9-]+)\/resolve$/)
      if (reportResolveMatch && method === 'POST') {
        return await handleRisolviSegnalazione(reportResolveMatch[1]!, env.DB, utente)
      }

      // API Voti, Reputazione e Revisione linguistica
      if (path === '/api/votes' && method === 'POST') {
        if (!utente) return Response.json({ error: 'Autenticazione richiesta' }, { status: 401 })
        return await handleCastVote(req, env.DB, utente)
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
        return await handleTeacherVerdict(req, env.DB, utente)
      }

      // Redirect root to /admin so Cloudflare Zero Trust Access guards the entire dashboard surface
      if (path === '/') {
        return new Response(null, { status: 302, headers: { Location: '/admin' } })
      }

      // Dashboard Admin completa
      if (path === '/admin' || path === '/admin/') {
        const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <title>Poliglotta Admin</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect x='2' y='2' width='60' height='60' rx='14' fill='%23152c53'/%3E%3Cpath d='M40 50v10l5-3.4L50 60V50z' fill='%23c85a3b'/%3E%3Crect x='11' y='9' width='42' height='44' rx='6' fill='%23fbf9f1'/%3E%3Cpath fill='%23ad371e' d='M29 21c-5.5 0-9.5 3.6-9.5 8.5 0 4.8 4 8.5 9.5 8.5h1.5V21H29z'/%3E%3Crect x='30.5' y='21' width='4.5' height='27' rx='1.5' fill='%23152c53'/%3E%3Crect x='38' y='21' width='4.5' height='27' rx='1.5' fill='%23152c53'/%3E%3Crect x='29' y='21' width='14.5' height='4.2' rx='1.5' fill='%23152c53'/%3E%3C/svg%3E">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    :root {
      --bg: #111827;
      --card: #1f2937;
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --text: #f3f4f6;
      --muted: #9ca3af;
      --border: #374151;
      --success: #10b981;
      --danger: #ef4444;
    }
    body { overflow-wrap: anywhere; font-family: system-ui, -apple-system, sans-serif; margin: 0; background: var(--bg); color: var(--text); padding: 1.5rem; }
    h1, h2, h3 { color: var(--text); margin-top: 0; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding-bottom: 1rem; margin-bottom: 1.5rem; }
    .back-to-study { display: inline-flex; gap: .35rem; align-items: center; color: var(--text); text-decoration: none; }
    .back-to-study svg { width: 1rem; height: 1rem; }
    .role-select { display: flex; flex-wrap: wrap; gap: .35rem; border: 0; padding: 0; margin: 0; min-inline-size: 0; }
    .role-select legend { color: var(--muted); font-size: .8rem; margin-block-end: .35rem; }
    .role-chip { position: relative; display: inline-flex; align-items: center; padding: .3rem .6rem; border: 1px solid var(--border); border-radius: 999px; margin: 0; cursor: pointer; }
    .role-chip input { position: absolute; inline-size: 1px; block-size: 1px; margin: 0; opacity: 0; }
    .role-chip:has(input:checked) { background: color-mix(in srgb, var(--accent) 18%, var(--card)); color: var(--text); border-color: var(--accent); }
    .role-chip:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    .site-footer { border-top: 1px solid var(--border); margin-block-start: 1.5rem; padding-block: 1.25rem; }
    .footer-links { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .75rem 1.85rem; }
    .footer-link { color: var(--muted); display: inline-flex; align-items: center; gap: .45rem; font-size: .9rem; text-decoration: none; }
    .footer-link:hover { text-decoration: underline; }
    .footer-link svg, .footer-avatar { width: 1.1rem; height: 1.1rem; }
    .footer-avatar { border-radius: 50%; }
    .badge { background: var(--accent); color: #fff; padding: 0.2rem 0.5rem; border-radius: 4px; font-size: 0.75rem; }
    .nav-tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.5rem; border-bottom: 1px solid var(--border); }
    .tab { padding: 0.6rem 1.2rem; background: transparent; border: none; color: var(--muted); cursor: pointer; font-weight: 600; border-bottom: 2px solid transparent; }
    .tab.active { color: var(--accent); border-bottom-color: var(--accent); }
    .card { background: var(--card); padding: 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; border: 1px solid var(--border); }
    label { display: block; margin-top: 0.75rem; color: var(--muted); font-size: 0.875rem; }
    input, select, textarea, button { padding: 0.6rem; margin-top: 0.3rem; font: inherit; border-radius: 6px; box-sizing: border-box; }
    input, select, textarea { background: var(--bg); border: 1px solid var(--border); color: #fff; width: 100%; }
    button { max-width: 100%; overflow-wrap: anywhere; background: var(--accent); color: #fff; border: none; font-weight: 600; cursor: pointer; transition: background 0.15s; }
    button:hover { background: var(--accent-hover); }
    button.btn-danger { background: var(--danger); }
    button.btn-success { background: var(--success); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%,300px), 1fr)); gap: 1.5rem; }
    .review-level-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; margin-block:1rem; }
    .review-level-card { display:grid; gap:.5rem; text-align:start; background:var(--card); border:1px solid var(--border); padding:1rem; margin:0; color:var(--text); font-weight:normal; }
    .review-level-card[aria-pressed="true"] { border-color:var(--accent); }
    .review-level-card:disabled { opacity:.65; cursor:default; }
    .review-level-card progress { inline-size:100%; accent-color:var(--accent); }
    .review-level-card progress.confidence { accent-color:var(--success); }
    @media (max-width:44rem) { .review-level-grid { grid-template-columns:minmax(0,1fr); } }
    .hidden, [hidden] { display: none !important; }
    pre { background: var(--bg); padding: 1rem; border-radius: 6px; overflow-x: auto; color: #a5f3fc; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Poliglotta <span class="badge">Admin</span></h1>
      <small style="color: var(--muted)">Pannello di controllo e gestione contenuti</small>
    </div>
    <div><a class="back-to-study" href="https://poliglotta.org/"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m7-7-7 7 7 7"/></svg>Torna allo studio</a><div id="user-info" aria-live="polite"></div></div>
  </header>

  <div class="nav-tabs">
    <button class="tab" data-tab="tab-guida">Guida admin</button>
    <button class="tab active" data-tab="tab-login">Accesso</button>
    <button class="tab" data-tab="tab-traduzioni">Redazione e traduzioni</button>
    <button class="tab" data-tab="tab-proposte">Proposte</button>
    <button class="tab" data-tab="tab-revisioni">Revisioni &amp; Rollback</button>
    <button class="tab" data-tab="tab-revisione-prof">Revisione linguistica</button>
    <button class="tab" data-tab="tab-segnalazioni">Segnalazioni</button>
    <button class="tab" data-tab="tab-editor">Collaboratori</button>
    <button class="tab" data-tab="tab-users">Utenti &amp; Ruoli</button>
    <button class="tab" data-tab="tab-inviti">Inviti</button>
  </div>

  <div id="tab-guida" class="tab-content hidden">
    <article class="card" style="max-width:65ch;line-height:1.6">
      <h2>Da dove cominciare</h2>
      <p>Per lo studio locale usa dist/index.html. Per la revisione avvia ./0_start.sh e apri Redazione. Apri il lotto del capitolo assegnato, scegli Modifica e premi Salva revisione. In Cronologia scegli Scarica proposta per la redazione. In Redazione e traduzioni scegli il JSON e la lingua della spiegazione. L’approvazione abilita la traduzione e lascia il corso pubblicato invariato.</p>
      <h3>Accesso</h3>
      <p>Usa solo dati di prova in locale. Il bootstrap inizializza il primo amministratore di un ambiente vuoto. Non serve per studiare o per esaminare le bozze.</p>
      <h3>Proposte</h3>
      <p>Prima di approvare confronta testo precedente, soluzione, alternative e spiegazione. L’approvazione del Worker può scrivere nei contenuti configurati. Un parere nella copia locale non produce questa modifica. Se non hai esaminato la differenza, lascia in sospeso.</p>
      <h3>Segnalazioni</h3>
      <p>Riproduci il problema con lo stesso quesito e la stessa lingua. Fai verificare la correzione a un secondo lettore, poi chiudi la segnalazione. Chiuderla da sola non cambia la domanda.</p>
      <h3>Inviti</h3>
      <p>Il revisore linguistico valuta la correttezza. Il curatore della comunità gestisce anche le segnalazioni. Il redattore propone testi. L’amministratore gestisce i ruoli e decide sulle proposte altrui. Le autorizzazioni non sono ancora limitate per corso.</p>
    </article>
  </div>

  <div id="tab-login" class="tab-content">
    <div class="grid">
      <div class="card">
        <h2>Accedi</h2>
        <form id="form-login">
          <label>Email o Username: <input type="text" id="login-email" value="admin@poliglotta.local" required></label>
          <label>Password: <input type="password" id="login-password" required></label>
          <p><button type="submit">Entra</button></p>
        </form>
        <div id="status-login"></div>
      </div>
      <div class="card">
        <h2>Inizializza Admin (Bootstrap)</h2>
        <form id="form-bootstrap">
          <label>Password Segreta Bootstrap: <input type="password" id="boot-password" required></label>
          <p><button type="submit">Esegui Bootstrap</button></p>
        </form>
        <div id="status-bootstrap"></div>
      </div>
    </div>
  </div>

  <div id="tab-traduzioni" class="tab-content hidden">
    <h2>Correzioni e traduzioni</h2>
    <p>Esporta una versione dall’editor. Scegli la lingua del testo corretto. Dopo l’approvazione di un altro responsabile, l’agente riceverà la spiegazione e il contesto dell’esercizio. La pubblicazione resta manuale.</p>
    <label>Versione JSON <input type="file" id="editorial-file" accept=".json"></label>
    <label>Lingua di partenza <select id="editorial-source"><option value="it">🇮🇹 Italiano · Italian</option><option value="en">🇬🇧 English</option><option value="es">🇪🇸 Español · Spanish</option></select></label>
    <button id="editorial-send">Proponi correzione</button>
    <button id="editorial-refresh">Aggiorna elenco</button>
    <details><summary>Traduzioni dell’interfaccia</summary>
      <div id="ui-suggestions"></div>
    </details>
    <p id="editorial-status" role="status"></p>
    <details id="translator-keys" hidden>
      <summary>Agenti di traduzione</summary>
      <label>Nome agente <input id="translator-name" placeholder="traduttore-01"></label>
      <button id="translator-create">Crea token limitato</button>
      <label>Token disponibile una sola volta. Copialo nel gestore dei segreti prima di chiudere.
        <input id="translator-key" type="password" readonly autocomplete="off" onclick="this.select()">
      </label>
      <div id="translator-list"></div>
    </details>
    <div id="editorial-list"></div>
  </div>
  <div id="tab-proposte"  class="tab-content hidden">
    <div class="card">
      <h2>Coda Proposte da Revisionare</h2>
      <button id="btn-carica-proposte">Aggiorna Elenco</button>
      <div id="lista-proposte" style="margin-top: 1rem"></div>
    </div>
  </div>

  <div id="tab-revisioni" class="tab-content hidden">
    <div class="card">
      <h2>Revisioni &amp; Rollback</h2>
      <p>Storico delle modifiche approvate e salvate. Puoi annullare una singola modifica o tutte le modifiche di un autore.</p>
      <button id="btn-carica-revisioni">Aggiorna Revisioni</button>
      <p role="status" id="status-revisioni"></p>
      <div id="lista-revisioni" style="margin-top: 1rem"></div>
    </div>
  </div>

  <div id="tab-revisione-prof" class="tab-content hidden">
    <div class="card">
      <h2>Revisione linguistica</h2>
      <p>La copertura conta le schede pubblicate con almeno un verdetto. La confidenza ponderata media comprende anche le schede senza evidenza (50%).</p>
      <label>Corso <select id="queue-course"><option value="">Tutte le lingue</option><option value="en">🇬🇧 English</option><option value="de">🇩🇪 Deutsch · German</option></select></label>
      <div id="review-level-grid" class="review-level-grid" aria-label="Copertura e confidenza dei livelli CEFR"></div>
      <p id="review-level-status" role="status"></p>
      <h3>Coda prioritaria</h3>
      <label>Livello <select id="queue-level"><option value="">Tutti i livelli</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option><option>C2</option><option value="unknown">Livello sconosciuto</option></select></label>
      <p>La coda mostra fino a 50 elementi con voti o verdetti, ordinati per priorità. Le metriche della coda si riferiscono agli elementi visualizzati.</p>
      <p id="queue-metrics" role="status"></p>
      <details><summary>Classifica pubblica</summary><p>Per corso contano i contributi approvati. La classifica generale include anche gli XP.</p><ol id="ranking"></ol></details>
      <button id="btn-carica-queue">Aggiorna Coda</button> <button id="export-queue" disabled>Esporta priorità per la console locale</button>
      <p role="status" id="status-queue"></p>
      <div id="lista-queue" style="margin-top: 1rem"></div>
    </div>
  </div>

  <div id="tab-segnalazioni" class="tab-content hidden">
    <div class="card">
      <h2>Segnalazioni Errori degli Studenti</h2>
      <button id="btn-carica-segnalazioni">Aggiorna Elenco</button>
      <div id="lista-segnalazioni" style="margin-top: 1rem"></div>
    </div>
  </div>

  <div id="tab-editor" class="tab-content hidden">
    <div class="card">
      <h2>Collaboratori</h2>
      <p>Identifica l’editor con l’ID riportato nella proposta. La sospensione chiude le sessioni e blocca le proposte pendenti. La riattivazione non riapre le vecchie proposte.</p>
      <button id="load-editors">Aggiorna collaboratori</button>
      <p role="status" id="editor-status"></p>
      <div id="editors"></div>
      <h3>Ultime 50 decisioni</h3>
      <div id="events"></div>
    </div>
  </div>
  <div id="tab-users" class="tab-content hidden">
    <div class="card">
      <h2>Utenti &amp; Ruoli</h2>
      <p>Cerca un utente per username o email e assegna il ruolo appropriato.</p>
      <label>Cerca: <input type="text" id="users-search" placeholder="username o email"></label>
      <p><button id="btn-carica-users">Aggiorna Elenco</button></p>
      <p role="status" id="status-users"></p>
      <div id="lista-users" style="margin-top: 1rem"></div>
    </div>
  </div>
  <div id="tab-inviti" class="tab-content hidden">
    <div class="card">
      <h2>Crea Invito Editor</h2>
      <form id="form-invito">
        <label>Ruolo: 
          <select id="invito-ruolo">
            <option value="editor">Editor</option>

          </select>
        </label>
        <p><button type="submit">Genera Codice Invito</button></p>
      </form>
      <div id="status-invito"></div>
    </div>
  </div>

  <script>
    let tokenSalvato = location.hash==='#desk' ? '' : localStorage.getItem('admin_token') || '';
    const roleNames={admin:'Amministratore',teacher:'Revisore linguistico',moderator:'Curatore della comunità',editor:'Redattore',student:'Studente',contributor:'Collaboratore'};

    function cambiaTab(tabId) {
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabId));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('hidden', c.id !== tabId));
    }

    document.querySelectorAll('.tab').forEach(t => {
      t.addEventListener('click', () => {
        cambiaTab(t.dataset.tab);
        if(t.dataset.tab === 'tab-revisione-prof') {
          caricaLivelliRevisione();
          caricaCodaRevisione();
        }
      });
    });

    document.getElementById('form-login').onsubmit = async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok) {
        tokenSalvato = data.token;
        localStorage.setItem('admin_token', tokenSalvato);
        await enterDesk();
        document.getElementById('status-login').textContent = '✅ Autenticato come ' + data.user.email + ' (' + data.user.ruolo + ')';

      } else {
        document.getElementById('status-login').textContent = '❌ Errore: ' + data.error;
      }
    };

    document.getElementById('form-bootstrap').onsubmit = async (e) => {
      e.preventDefault();
      const password = document.getElementById('boot-password').value;
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      document.getElementById('status-bootstrap').textContent = res.ok ? '✅ Account admin attivato!' : '❌ ' + data.error;
    };

    function element(parent, tag, text, action, css) {
      const node = document.createElement(tag);
      node.textContent = text;
      if (action) node.onclick = action;
      if (css) node.className = css;
      parent.append(node);
      return node;
    }

    let actor = null;
    const queueBox = document.getElementById('editorial-list');
    const statusBox = document.getElementById('editorial-status');
    async function editorialCall(path, body) {
      const res = await fetch('/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {Authorization:'Bearer '+tokenSalvato,'Content-Type':'application/json'},
        body:body ? JSON.stringify(body) : undefined
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || 'Operazione non riuscita');
      return result;
    }
    function access(roles) {
      const has = role => roles.includes(role);
      const common = ['tab-login','tab-guida'];
      if (['teacher','editor'].some(has)) common.push('tab-traduzioni');
      if (['teacher','editor'].some(has)) common.push('tab-revisione-prof');
      if (has('moderator')) common.push('tab-segnalazioni','tab-users');
      document.querySelectorAll('.tab').forEach(t=>{ t.hidden=!has('admin')&&!common.includes(t.dataset.tab); });
      document.getElementById('translator-keys').hidden=!has('admin');
    }
    async function enterDesk() {
      try {
        actor=(await editorialCall('me')).user;
        access(actor.ruoli || [actor.ruolo]);
        const identity=document.getElementById('user-info');
        identity.textContent=(actor.username||'')+' · '+(actor.ruoli || [actor.ruolo]).map(role => roleNames[role]).join(', ')+' ';
        element(identity,'button','Esci',async()=>{
          try{ await editorialCall('auth/logout',{}); }
          finally{
            if(localStorage.getItem('admin_token')===tokenSalvato)localStorage.removeItem('admin_token');
            tokenSalvato='';
            location.replace('/admin');
          }
        });
        if(['admin','teacher','editor'].some(role => (actor.ruoli || [actor.ruolo]).includes(role))){
          cambiaTab('tab-traduzioni');
          await reloadChanges();
        }else if((actor.ruoli || [actor.ruolo]).includes('moderator')) cambiaTab('tab-users');
        else cambiaTab('tab-login');
      }catch(err){access(''); cambiaTab('tab-login');}
    }
    access('');
    if (location.hash==='#desk' && window.opener) {
      const parentWindow=window.opener;
      function handoff(event){
        if(!['https://poliglotta.org','https://www.poliglotta.org'].includes(event.origin) ||
            event.source!==parentWindow || event.data?.type!=='desk-session' || !event.data.token)return;
        window.removeEventListener('message',handoff);
        tokenSalvato=event.data.token;
        window.opener=null;
        enterDesk();
      }
      window.addEventListener('message',handoff);
      for(const origin of ['https://poliglotta.org','https://www.poliglotta.org'])
        parentWindow.postMessage('desk-ready',origin);
    }else if(tokenSalvato)enterDesk();
    async function loadSuggestions(){
      const box = document.getElementById('ui-suggestions');
      box.replaceChildren();
      try {
        for(const status of ['pending','crowd_ready']){
          const {submissions} = await editorialCall('contrib/submissions?course=ui&status='+status);
          for(const row of submissions){
            const card = element(box,'article','');
            element(card,'strong',row.target_id+' · '+row.source_locale+' → '+row.target_locale);
            element(card,'p',row.fields.source);
            element(card,'p',row.fields.text).dir='auto';
            element(card,'small',(row.author_username || '')+' · '+row.license+(row.ai_assisted?' · AI '+(row.tool_name||''):''));
            if(actor.id===row.user_id) continue;
            for(const decision of ['approved','rejected']){
              const label = decision==='approved'?'Approva':'Respingi';
              element(card,'button',label,async()=>{
                if(!confirm(label+'?'))return;
                try{
                  await editorialCall('contrib/submissions/'+row.id+'/decision',{decision});
                  await loadSuggestions();
                }catch(err){statusBox.textContent=err.message;}
              });
            }
          }
        }
        if(!box.childElementCount)box.textContent='Nessuna proposta in attesa.';
      } catch(err){box.textContent=err.message;}
    }
    async function reloadChanges(){
      await loadSuggestions();
      try{
        const {changes,drafts}=await editorialCall('editorial');
        queueBox.replaceChildren();
        statusBox.textContent=changes.length+' correzioni · '+drafts.length+' traduzioni';
        for(const row of changes){
          const box=element(queueBox,'section','',null,'card');
          function show(item,kind){
            const source=kind==='source';
            const group=element(box,'details','');
            const state={pending:'Da verificare',approved:'Approvata',rejected:'Respinta'}[item.status];
            element(group,'summary',(source?item.record_id+' · '+item.source_locale+' · '+item.revision:'Traduzione · '+item.locale)+' · '+state);
            if(source){
              element(group,'p',item.reason);
              for(const [key,value] of Object.entries(JSON.parse(item.content))){
                element(group,'strong',key);
                element(group,'pre',value).style.whiteSpace='pre-wrap';
              }
            }else element(group,'pre',item.content).style.whiteSpace='pre-wrap';
            if((actor.ruoli || [actor.ruolo]).includes('admin')&&(!source||actor.id!==item.author)&&item.status!=='rejected'){
              for(const status of ['approved','rejected']){
                if(item.status==='approved'&&(!source||status==='approved'))continue;
                const label=status==='approved'?(source?'Accetta e invia in traduzione':'Accetta traduzione'):item.status==='approved'?'Ritira dalla coda':'Respingi';
                element(group,'button',label,async()=>{
                  if(!confirm(label+'?'))return;
                  try{await editorialCall('editorial/decision',{id:item.id,kind,status});await reloadChanges();}
                  catch(err){statusBox.textContent=err.message;}
                });
              }
            }
            if(item.status==='approved')element(group,'button','Esporta JSON',()=>{
              const a=document.createElement('a');
              a.href=URL.createObjectURL(new Blob([JSON.stringify(item,null,2)],{type:'application/json'}));
              a.download=item.record_id+'-'+(item.locale||item.source_locale)+'.json';
              a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
            });
          }
          show(row,'source');
          for(const d of drafts)if(d.change_id===row.id)show(d,'translation');
        }
      }catch(err){statusBox.textContent=err.message;}
    }
    document.getElementById('editorial-refresh').onclick=reloadChanges;
    document.getElementById('editorial-send').onclick=async()=>{
      try{
        const file=document.getElementById('editorial-file').files[0];
        if(!file||file.size>100000)throw Error('Scegli una versione JSON fino a 100 kB.');
        const doc=JSON.parse(await file.text());
        if(doc.format!=='poliglotta-content-change-1')throw Error('Esporta una singola versione dalla cronologia.');
        await editorialCall('editorial',{...doc,source:document.getElementById('editorial-source').value});
        await reloadChanges();
      }catch(err){statusBox.textContent=err.message;}
    };
    const credentials=document.getElementById('translator-keys');
    async function listAgents(){
      const rows=document.getElementById('translator-list');
      rows.replaceChildren();
      try{
        for(const key of (await editorialCall('admin/agent-tokens')).tokens){
          if(key.revoked_at)continue;
          const line=element(rows,'p',key.name+' · '+key.scopes+' ');
          element(line,'button','Revoca',async()=>{
            if(!confirm('Revocare '+key.name+'?'))return;
            await editorialCall('admin/agent-tokens/'+key.id+'/revoke',{});
            await listAgents();
          });
        }
      }catch(err){statusBox.textContent=err.message;}
    }
    credentials.ontoggle=()=>{if(credentials.open)listAgents();else document.getElementById('translator-key').value='';};
    document.getElementById('translator-create').onclick=async()=>{
      try{
        const name=document.getElementById('translator-name').value.trim();
        if(!name)return;
        const key=await editorialCall('admin/agent-tokens',{name,scopes:['translations:read','translations:write']});
        document.getElementById('translator-key').value=key.token;
        await listAgents();
      }catch(err){statusBox.textContent=err.message;}
    };

    async function loadEditors(){
      const status=document.getElementById('editor-status');
      const list=document.getElementById('editors');
      const log=document.getElementById('events');
      list.replaceChildren();
      log.replaceChildren();
      const res=await fetch('/api/editors',{headers:{Authorization:'Bearer '+tokenSalvato}});
      const data=await res.json();
      if(!res.ok){status.textContent=data.error;return;}
      status.textContent=data.editors.length+' editor';
      for(const editor of data.editors){
        const card=element(list,'section','',null,'card');
        element(card,'strong',editor.id+' · '+(editor.suspended?'Sospeso':'Attivo'));
        element(card,'p',editor.pending+' proposte pendenti, di cui '+editor.held+' bloccate');
        const reason=element(card,'textarea','');
        reason.maxLength=500;
        reason.placeholder='Motivo della decisione, senza dati personali';
        reason.setAttribute('aria-label','Motivo per '+editor.id);
        const label=editor.suspended?'Riattiva':'Sospendi';
        element(card,'button',label,async()=>{
          if(!reason.value.trim()){status.textContent='Inserisci un motivo.';reason.focus();return;}
          if(!confirm(label+' editor '+editor.id+'?'))return;
          const result=await fetch('/api/editors/'+editor.id,{
            method:'POST',headers:{Authorization:'Bearer '+tokenSalvato,'Content-Type':'application/json'},
            body:JSON.stringify({action:editor.suspended?'reinstate':'suspend',reason:reason.value})
          });
          if(!result.ok){status.textContent=(await result.json()).error;return;}
          await loadEditors();
          await caricaProposte();
        });
      }
      for(const row of data.events){
        element(log,'p',row.created_at+' · '+row.actor+' · '+(row.action==='suspend'?'sospensione':'riattivazione')+' · '+row.editor+' · '+row.reason);
      }
    }
    document.getElementById('load-editors').onclick=loadEditors;

    async function caricaProposte() {
      const res = await fetch('/api/proposals', { headers: { Authorization: 'Bearer ' + tokenSalvato } });
      const data = await res.json();
      const cont = document.getElementById('lista-proposte');
      if (!res.ok) { cont.textContent = 'Errore: ' + (data.error || 'Non autorizzato'); return; }
      if (!data.proposte || data.proposte.length === 0) { cont.textContent = 'Nessuna proposta in attesa.'; return; }
      cont.replaceChildren();
      for (const p of data.proposte) {
        const card = element(cont, 'div', '', null, 'card');
        element(card, 'strong', p.item_slug + ' (' + p.tipo + ') — ' + p.user_id);
        element(card, 'pre', p.payload);
        if(p.held) element(card,'p','Bloccata al momento della sospensione. Occorre una nuova proposta.');
        else element(card, 'button', 'Approva', () => accettaProposta(p.id), 'btn-success');
        element(card, 'button', 'Rifiuta', () => rifiutaProposta(p.id), 'btn-danger');
      }
    }

    async function accettaProposta(id) {
      await fetch('/api/proposals/' + id + '/approve', { method: 'POST', headers: { Authorization: 'Bearer ' + tokenSalvato } });
      caricaProposte();
    }
    async function rifiutaProposta(id) {
      await fetch('/api/proposals/' + id + '/reject', { method: 'POST', headers: { Authorization: 'Bearer ' + tokenSalvato } });
      caricaProposte();
    }

    document.getElementById('btn-carica-proposte').onclick = caricaProposte;

    async function caricaRevisioni() {
      const status = document.getElementById('status-revisioni');
      const cont = document.getElementById('lista-revisioni');
      cont.replaceChildren();
      const res = await fetch('/api/revisions', { headers: { Authorization: 'Bearer ' + tokenSalvato } });
      const data = await res.json();
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Non autorizzato'); return; }
      const revisions = data.revisions || [];
      status.textContent = revisions.length + ' revisioni';
      if (revisions.length === 0) { cont.textContent = 'Nessuna revisione registrata.'; return; }
      for (const r of revisions) {
        const card = element(cont, 'div', '', null, 'card');
        element(card, 'strong', r.item_slug + ' (' + r.tipo + ') · ' + (r.reverted_at ? 'Annullata' : 'Attiva'));
        element(card, 'p', 'Autore: ' + r.author_id + ' · Approvata da: ' + r.approved_by + ' · ' + r.created_at);
        if (r.reverted_at) {
          element(card, 'p', 'Annullata il ' + r.reverted_at + ' da ' + r.reverted_by + ' (' + (r.revert_reason || '') + ')');
        } else {
          element(card, 'button', 'Annulla modifica', () => annullaRevisione(r.id), 'btn-danger');
          element(card, 'button', 'Annulla tutto di questo autore', () => annullaRevisioniAutore(r.author_id), 'btn-danger');
        }
      }
    }

    async function annullaRevisione(id) {
      if (!confirm('Annullare questa modifica?')) return;
      const status = document.getElementById('status-revisioni');
      const res = await fetch('/api/revisions/' + id + '/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenSalvato },
        body: JSON.stringify({ reason: 'Rollback manuale' })
      });
      const data = await res.json();
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Operazione non riuscita'); return; }
      await caricaRevisioni();
    }

    async function annullaRevisioniAutore(authorId) {
      if (!confirm('Annullare tutte le modifiche attive di ' + authorId + '?')) return;
      const status = document.getElementById('status-revisioni');
      const res = await fetch('/api/revisions/author/' + authorId + '/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenSalvato },
        body: JSON.stringify({ reason: 'Rollback di massa per autore' })
      });
      const data = await res.json();
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Operazione non riuscita'); return; }
      await caricaRevisioni();
    }

    document.getElementById('btn-carica-revisioni').onclick = caricaRevisioni;

    async function inviaVerdetto(recordId, verdict, note, editedPayload) {
      const status = document.getElementById('status-queue');
      const payload = { record_id: recordId, verdict: verdict };
      if (note && note.trim()) payload.note = note.trim();
      if (editedPayload !== undefined && editedPayload.trim()) payload.edited_payload = editedPayload.trim();
      const res = await fetch('/api/review/verdict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenSalvato },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Operazione non riuscita'); return; }
      status.textContent = 'Verdetto registrato per ' + data.record_id + ' (' + data.verdict + ') · Votanti aggiornati: ' + data.settled_voters;
      await Promise.all([caricaCodaRevisione(),caricaLivelliRevisione()]);
    }

    async function rankings() {
      const field = document.getElementById('queue-course');
      const list = document.getElementById('ranking');
      list.replaceChildren();
      const course = field.value;
      const data = await (await fetch('/api/leaderboard?course=' + course)).json();
      if (course !== field.value) return;
      for (const user of data.leaderboard || []) element(list,'li',user.username + ' · ' + user.contributions + ' contributi' + (course ? '' : ' · ' + user.reputation.xp + ' XP'));
      if (!list.children.length) list.textContent = 'Nessun contributo pubblico';
    }
    document.getElementById('queue-course').onchange = () => { rankings(); caricaLivelliRevisione(); caricaCodaRevisione(); };
    document.getElementById('ranking').parentElement.ontoggle = rankings;
    const levelField = document.getElementById('queue-level');
    function updateReviewLevelSelection() {
      document.querySelectorAll('#review-level-grid button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.level===levelField.value)));
    }
    levelField.onchange = () => { updateReviewLevelSelection(); caricaCodaRevisione(); };
    let queueGeneration = 0;
    let levelGeneration = 0;
    let reviewIndex;
    async function queueLevelIndex() {
      if (!reviewIndex) {
        const response = await fetch('https://poliglotta.org/downloads/review-index.json', {credentials:'omit'});
        if (!response.ok) throw Error('Indice dei livelli non disponibile');
        reviewIndex = await response.json();
      }
      return reviewIndex;
    }
    async function caricaLivelliRevisione() {
      const generation = ++levelGeneration;
      const grid = document.getElementById('review-level-grid');
      const status = document.getElementById('review-level-status');
      const course = document.getElementById('queue-course').value;
      grid.replaceChildren();
      status.textContent = 'Caricamento dei livelli…';
      let index;
      try { index = await queueLevelIndex(); }
      catch {
        if (generation === levelGeneration) status.textContent = 'Indice dei livelli non disponibile';
        return;
      }
      if (generation !== levelGeneration) return;
      status.textContent = '';
      const catalog = Object.entries(index).filter(([id]) => !course || (course === 'de') === id.startsWith('de-'));
      async function renderLevel(level) {
        const ids = catalog.filter(([,assigned]) => assigned === level).map(([id]) => id);
        const card = element(grid,'button','',() => {
          levelField.value = level;
          updateReviewLevelSelection();
          caricaCodaRevisione();
        },'review-level-card');
        card.dataset.level = level;
        card.disabled = !ids.length;
        card.setAttribute('aria-pressed',String(level===levelField.value));
        element(card,'strong',level);
        const coverage = element(card,'span','Copertura revisione');
        const meter = element(card,'progress','');
        meter.max = 100;
        meter.setAttribute('aria-label','Copertura revisione '+level);
        const confidence = element(card,'span','Confidenza ponderata');
        const confidenceMeter = element(card,'progress','',null,'confidence');
        confidenceMeter.max = 100;
        confidenceMeter.setAttribute('aria-label','Confidenza ponderata '+level);
        if (!ids.length) {
          coverage.textContent += ' · 0 / 0';
          confidence.textContent += ' · —';
          meter.hidden = confidenceMeter.hidden = true;
          return;
        }
        try {
          const items = [];
          for (let offset=0;offset<ids.length;offset+=100) {
            if (generation !== levelGeneration) return;
            const batch = ids.slice(offset,offset+100);
            const params = new URLSearchParams(batch.map(id=>['record_id',id]));
            const response = await fetch('/api/review/verdict?'+params,{headers:{Authorization:'Bearer '+tokenSalvato}});
            if (!response.ok) throw Error('Confidenza non disponibile');
            const result = await response.json();
            if (!Array.isArray(result.items)||result.items.length!==batch.length) throw Error('Dati incompleti');
            items.push(...result.items);
          }
          if (generation !== levelGeneration) return;
          const covered = items.filter(item=>Number(item.correct_verdicts)+Number(item.wrong_verdicts)>0).length;
          meter.value = Math.round(1000*covered/ids.length)/10;
          coverage.textContent += ' · '+covered+' / '+ids.length+' ('+meter.value+'%)';
          confidenceMeter.value = Math.round(items.reduce((sum,item)=>sum+Number(item.reliability_score),0)/ids.length);
          confidence.textContent += ' · '+confidenceMeter.value+'%';
        } catch {
          coverage.textContent += ' · Non disponibile';
          confidence.textContent += ' · Non disponibile';
          meter.hidden = confidenceMeter.hidden = true;
        }
      }
      await Promise.all(['A1','A2','B1','B2','C1','C2'].map(renderLevel));
    }
    async function caricaCodaRevisione() {
      const status = document.getElementById('status-queue');
      const cont = document.getElementById('lista-queue');
      const metrics = document.getElementById('queue-metrics');
      const generation = ++queueGeneration;
      cont.replaceChildren();
      metrics.textContent = '';
      status.textContent = 'Caricamento…';
      const download = document.getElementById('export-queue');
      download.disabled = true;
      const scope = '?course=' + document.getElementById('queue-course').value;
      const res = await fetch('/api/review/queue' + scope, { headers: { Authorization: 'Bearer ' + tokenSalvato } });
      const data = await res.json();
      if (generation !== queueGeneration) return;
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Non autorizzato'); return; }
      const level = document.getElementById('queue-level').value;
      let index;
      if (level) {
        try { index = await queueLevelIndex(); }
        catch {
          if (generation === queueGeneration) status.textContent = 'Indice dei livelli non disponibile. Seleziona tutti i livelli per vedere la coda.';
          return;
        }
      }
      if (generation !== queueGeneration) return;
      const queue = (data.queue || []).filter(item => {
        if (!level) return true;
        const assigned = Object.hasOwn(index, item.record_id) ? index[item.record_id] : 'unknown';
        return assigned === level;
      });
      download.disabled = !queue.length;
      download.onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify({queue})], {type:'application/json'}));
        a.download = 'priority.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
      status.textContent = queue.length + ' elementi visualizzati su ' + (data.queue || []).length + ' in coda';
      if (queue.length === 0) { cont.textContent = 'Nessun elemento con voti o verdetti in questa selezione.'; return; }
      const covered = queue.filter(item => Number(item.correct_verdicts) + Number(item.wrong_verdicts) > 0).length;
      const confidence = Math.round(queue.reduce((sum,item) => sum + Number(item.reliability_score),0) / queue.length);
      metrics.textContent = 'Copertura revisione della coda: ' + covered + ' / ' + queue.length + ' (' + Math.round(1000 * covered / queue.length)/10 + '%) · Confidenza ponderata media: ' + confidence + '%';
      for (const item of queue) {
        const card = element(cont, 'section', '', null, 'card');
        element(card, 'strong', item.record_id + ' · Priorità: ' + item.priority_score);
        element(card, 'p', 'Voti negativi: ' + item.bad_votes + ' · Voti positivi: ' + item.good_votes + ' · Verdetti: ' + item.verdicts_count + ' · Ultimo voto: ' + (item.latest_vote_at || '—'));
        const noteInput = element(card, 'textarea', '');
        noteInput.placeholder = 'Nota del docente (facoltativa)';
        noteInput.setAttribute('aria-label', 'Nota per ' + item.record_id);
        const editWrap = element(card, 'div', '', null, 'hidden');
        const editInput = element(editWrap, 'textarea', '');
        editInput.placeholder = 'Contenuto corretto (JSON o testo)';
        editInput.setAttribute('aria-label', 'Modifica per ' + item.record_id);
        element(editWrap, 'button', 'Salva modifica', () => inviaVerdetto(item.record_id, 'edited', noteInput.value, editInput.value), 'btn-success');
        const actions = element(card, 'div', '');
        element(actions, 'button', 'Conferma: è giusto', () => inviaVerdetto(item.record_id, 'correct', noteInput.value), 'btn-success');
        element(actions, 'button', 'È sbagliato', () => inviaVerdetto(item.record_id, 'wrong', noteInput.value), 'btn-danger');
        element(actions, 'button', 'Modifica', () => editWrap.classList.toggle('hidden'));
      }
    }
    document.getElementById('btn-carica-queue').onclick = () => { caricaLivelliRevisione(); caricaCodaRevisione(); };

    async function caricaSegnalazioni() {
      const res = await fetch('/api/reports', { headers: { Authorization: 'Bearer ' + tokenSalvato } });
      const data = await res.json();
      const cont = document.getElementById('lista-segnalazioni');
      if (!res.ok) { cont.textContent = 'Errore: ' + (data.error || 'Non autorizzato'); return; }
      if (!data.segnalazioni || data.segnalazioni.length === 0) { cont.textContent = 'Nessuna segnalazione presente.'; return; }
      cont.replaceChildren();
      for (const s of data.segnalazioni) {
        const card = element(cont, 'div', '', null, 'card');
        element(card, 'strong', 'Domanda ' + s.domanda_id + ' · ' + s.status);
        element(card, 'p', s.messaggio);
        if (s.status === 'open' && (actor.ruoli || [actor.ruolo]).includes('admin')) element(card, 'button', 'Segna come risolto', () => risolviSegnalazione(s.id), 'btn-success');
      }
    }

    async function risolviSegnalazione(id) {
      await fetch('/api/reports/' + id + '/resolve', { method: 'POST', headers: { Authorization: 'Bearer ' + tokenSalvato } });
      caricaSegnalazioni();
    }
    document.getElementById('btn-carica-segnalazioni').onclick = caricaSegnalazioni;

    const ALL_ROLES = ['student', 'contributor', 'moderator', 'teacher', 'editor', 'admin'];

    async function caricaUtenti() {
      const status = document.getElementById('status-users');
      const cont = document.getElementById('lista-users');
      const q = document.getElementById('users-search').value.trim();
      cont.replaceChildren();
      const query = q ? '?q=' + encodeURIComponent(q) : '';
      const res = await fetch('/api/admin/users' + query, { headers: { Authorization: 'Bearer ' + tokenSalvato } });
      const data = await res.json();
      if (!res.ok) { status.textContent = 'Errore: ' + (data.error || 'Non autorizzato'); return; }
      const users = data.users || [];
      status.textContent = users.length + ' utenti';
      if (users.length === 0) { cont.textContent = 'Nessun utente trovato.'; return; }
      for (const u of users) {
        const card = element(cont, 'section', '', null, 'card');
        element(card, 'strong', (u.username || '—') + ' · ' + u.email);
        element(card, 'p', 'Ruolo attuale: ' + (u.ruoli || [u.ruolo]).map(role => roleNames[role]).join(', ') + ' · Profilo pubblico: ' + (u.public_profile ? 'sì' : 'no'));
        if (!(actor.ruoli || [actor.ruolo]).includes('admin')) continue;
        const field = element(card, 'fieldset', '', null, 'role-select');
        element(field, 'legend', 'Ruoli per ' + u.email);
        const icons = {admin:'♜', moderator:'⚑', teacher:'◇', editor:'✎', contributor:'☆', student:'▤'};
        const roleInputs = [];
        for (const r of ALL_ROLES) {
          const label = element(field, 'label', '', null, 'role-chip');
          const input = element(label, 'input', '');
          input.type = 'checkbox';
          input.value = r;
          input.checked = (u.ruoli || [u.ruolo]).includes(r);
          roleInputs.push(input);
          element(label, 'span', icons[r] + ' ' + roleNames[r]);
        }
        element(card, 'button', 'Salva ruoli', async () => {
          const saveRes = await fetch('/api/admin/users/' + encodeURIComponent(u.id) + '/role', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenSalvato },
            body: JSON.stringify({ ruoli: roleInputs.filter(input => input.checked).map(input => input.value) })
          });
          const saveData = await saveRes.json();
          if (!saveRes.ok) { status.textContent = 'Errore: ' + (saveData.error || 'Operazione non riuscita'); return; }
          status.textContent = 'Ruolo aggiornato per ' + u.email + ': ' + saveData.ruolo;
          await caricaUtenti();
        });
      }
    }
    document.getElementById('btn-carica-users').onclick = caricaUtenti;

    document.getElementById('form-invito').onsubmit = async (e) => {
      e.preventDefault();
      const ruolo = document.getElementById('invito-ruolo').value;
      const res = await fetch('/api/auth/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenSalvato },
        body: JSON.stringify({ ruolo })
      });
      const data = await res.json();
      document.getElementById('status-invito').textContent = res.ok ? '✅ Codice Invito: ' + data.code : '❌ Errore: ' + data.error;
    };
  </script>
${renderFooterHtml({links:buildSiteFooterLinks('https://poliglotta.org')})}
</body>
</html>`
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      }

      return new Response(JSON.stringify({ error: 'Endpoint non trovato' }), { status: 404 })
    } catch {
      return Response.json({error:'Operazione non riuscita'},{status:500})
    }
}
