import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { privateDir } from './private.mjs'
import { LOGO_INNER } from '../ui/brand.mjs'
import worker from '../../apps/admin/src/index.ts'

function createD1Adapter(sql) {
  return {
    prepare(query) {
      const stmt = sql.prepare(query)
      let args = []
      return {
        bind(...values) {
          args = values
          return this
        },
        async first() {
          return stmt.get(...args) ?? null
        },
        async all() {
          return { results: stmt.all(...args) }
        },
        run() {
          return { meta: stmt.run(...args) }
        },
      }
    },
    async batch(statements) {
      sql.exec('BEGIN')
      try {
        const results = statements.map((s) => s.run())
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
}
import {
  generateBase32Secret,
  generatePassword,
  hashPassword,
  otpauthUri,
  verifyPassword,
  verifyTotp,
} from './totp.mjs'

const secret = () => randomBytes(32).toString('base64url')
const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex')

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8')
  const bb = Buffer.from(String(b || ''), 'utf8')
  if (ba.length !== bb.length) return false
  return timingSafeEqual(ba, bb)
}

export function ensureAdminAccount(db, email, { reset = false } = {}) {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized || !normalized.includes('@')) return null
  const existing = db.prepare('SELECT email FROM admin_accounts WHERE email = ?').get(normalized)
  if (existing && !reset) return null
  const password = generatePassword(20)
  const totpSecret = generateBase32Secret(20)
  const passwordHash = hashPassword(password)
  const now = new Date().toISOString()
  db.prepare(
    'INSERT INTO admin_accounts(email, password_hash, totp_secret, created_at) VALUES (?,?,?,?) ' +
      'ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash, totp_secret=excluded.totp_secret, created_at=excluded.created_at',
  ).run(normalized, passwordHash, totpSecret, now)
  return { email: normalized, password, totpSecret, uri: otpauthUri({ email: normalized, secret: totpSecret }) }
}

export function createAgentToken(db, label = 'llm-reviewer', daysValid = 30) {
  const id = crypto.randomUUID()
  const rawToken = 'pg_agent_' + secret()
  const now = new Date()
  const expires = new Date(now.getTime() + daysValid * 86400 * 1000)
  db.prepare(
    'INSERT INTO local_agent_tokens(id, label, token_hash, role, revoked, created_at, expires_at) VALUES (?,?,?,?,0,?,?)',
  ).run(id, String(label).slice(0, 80), sha256(rawToken), 'reviewer', now.toISOString(), expires.toISOString())
  return { id, label: String(label).slice(0, 80), token: rawToken, expiresAt: expires.toISOString() }
}

export function revokeAgentToken(db, id) {
  return db.prepare('UPDATE local_agent_tokens SET revoked = 1 WHERE id = ?').run(String(id)).changes > 0
}

function loginPageHtml(tokensCss, shellCss, themeInit, errorMessage = '') {
  const errBlock = errorMessage
    ? `<p class="login-error" role="alert">${errorMessage.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</p>`
    : ''
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Admin · Poliglotta</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${tokensCss}\n${shellCss}
.login-shell{flex:1;display:grid;place-items:center;padding:2rem 1rem}
.login-card{width:100%;max-width:27rem;background:var(--panel);border:1px solid var(--rule);border-radius:.85rem;padding:2rem 2.2rem;box-shadow:0 16px 40px #0001}
.login-card h1{font:normal 2rem/1.15 var(--font-serif);margin:0 0 .35rem;color:var(--ink)}
.login-card p{margin:0 0 1.4rem;color:var(--muted);font-size:.95rem}
.login-card label{display:grid;gap:.35rem;margin-bottom:.95rem;font-size:.88rem;font-weight:550;color:var(--ink)}
.login-card input{font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-radius:.45rem;padding:.7rem .85rem;min-height:2.85rem;width:100%}
.login-card input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.login-card button[type=submit]{width:100%;min-height:2.9rem;margin-top:.5rem;font:600 .98rem var(--font-sans);color:var(--paper);background:var(--brand);border:1px solid var(--brand);border-radius:.45rem;cursor:pointer}
.login-card button[type=submit]:hover{filter:brightness(1.08)}
.login-error{background:color-mix(in srgb,var(--bad) 12%,transparent);border:1px solid var(--bad);color:var(--bad);border-radius:.45rem;padding:.6rem .85rem;font-size:.9rem;margin-bottom:1rem}
.login-alt{margin-top:1.25rem;padding-top:1rem;border-top:1px solid var(--rule)}
.login-alt summary{cursor:pointer;font-size:.88rem;color:var(--muted);font-weight:550}
.login-alt form{margin-top:.85rem}
</style>
<script>${themeInit}</script>
</head>
<body>
<header><span class="logo">${LOGO_INNER}</span><span class="crumb" aria-hidden="true">/</span><span class="crumb-current" aria-current="page">Admin</span></header>
<div class="login-shell">
  <div class="login-card">
    <h1>Accesso console</h1>
    <p>Ambiente locale protetto con password e verifica TOTP.</p>
    ${errBlock}
    <form method="post" action="/login">
      <label>Email<input required type="email" name="email" autocomplete="username" placeholder="admin@poliglotta.org"></label>
      <label>Password<input required type="password" name="password" autocomplete="current-password"></label>
      <label>Codice TOTP (6 cifre)<input required type="text" name="totp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000"></label>
      <button type="submit">Accedi</button>
    </form>
    <details class="login-alt">
      <summary>Oppure usa il codice monouso del terminale</summary>
      <form method="post" action="/login">
        <label>Codice monouso<input required type="password" name="code" autocomplete="off"></label>
        <button type="submit">Accedi con codice</button>
      </form>
    </details>
  </div>
</div>
</body>
</html>`
}

export function studioServer(
  dir = privateDir,
  dbFile = join(dir, 'simulation.sqlite'),
  options = {},
) {
  const db = new DatabaseSync(dbFile)
  db.exec(readFileSync(new URL('../../apps/admin/schema.sql', import.meta.url), 'utf8'))
  db.exec(`CREATE TABLE IF NOT EXISTS simulation_events(
    seq INTEGER PRIMARY KEY, report TEXT NOT NULL, actor TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS admin_accounts(
    email TEXT PRIMARY KEY, password_hash TEXT NOT NULL, totp_secret TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS local_agent_tokens(
    id TEXT PRIMARY KEY, label TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, role TEXT NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS local_agent_reviews(
    id TEXT PRIMARY KEY, record_id TEXT NOT NULL, agent_label TEXT NOT NULL,
    opinion TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TRIGGER IF NOT EXISTS simulation_history AFTER UPDATE OF status ON segnalazioni
  BEGIN
    INSERT INTO simulation_events(report,actor,status,at) VALUES (NEW.id,'admin',NEW.status,datetime('now'));
  END;`)

  const createdAccount = options.adminEmail
    ? ensureAdminAccount(db, options.adminEmail, { reset: Boolean(options.resetAdmin) })
    : null

  const faviconSvg = readFileSync(new URL('../../apps/site/public/favicon.svg', import.meta.url), 'utf8')
  const tokensCss = readFileSync(new URL('../ui/tokens.css', import.meta.url), 'utf8')
  const shellCss = readFileSync(new URL('../ui/shell.css', import.meta.url), 'utf8')
  const themeInit = readFileSync(new URL('../ui/theme-init.js', import.meta.url), 'utf8').trim()

  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const { packets, records, german } = JSON.parse(html.split('id="data">')[1].split('</script>')[0])
  records.push(...(german?.records ?? []))
  const recordsById = new Map(records.map((r) => [r.id, r]))
  const pages = new Set([
    ...packets.map((x) => '/review/' + x.id + '.html'),
    ...records.map((x) => '/en/' + x.level.toLowerCase() + '/index.html'),
  ])
  const ids = new Set(records.map((x) => x.id))
  const create = db.prepare("INSERT INTO segnalazioni VALUES (?,?,?,'open',datetime('now'))")
  if (!db.prepare('SELECT 1 FROM segnalazioni LIMIT 1').get()) {
    for (const [i, text] of [
      'Verificare il pronome riferito al cappotto',
      'Controllare le alternative al passato',
      'Rivedere il registro della riformulazione',
    ].entries()) {
      const id = ['subject-pronouns-exam-2', 'past-be-exam-2', 'integrated-rewrite-exam-2'][i]
      if (ids.has(id)) create.run(crypto.randomUUID(), id, text)
    }
  }

  function verifyAgentBearer(req) {
    const auth = req.headers.authorization || ''
    if (!auth.startsWith('Bearer ')) return null
    const raw = auth.slice(7).trim()
    if (!raw.startsWith('pg_agent_')) return null
    const hash = sha256(raw)
    const row = db
      .prepare('SELECT id, label, token_hash, role, revoked, expires_at FROM local_agent_tokens WHERE token_hash = ?')
      .get(hash)
    if (!row || row.revoked || !safeEqual(row.token_hash, hash)) return null
    if (!(Date.parse(row.expires_at) > Date.now())) return null
    return row
  }

  const d1 = createD1Adapter(db)
  const localAutoLogin = Boolean(options.localAutoLogin)
  let code = secret(),
    expires = Date.now() + 10 * 60000,
    session = null,
    sessionUser = localAutoLogin ? (options.adminEmail || 'local-admin') : null,
    until = 0

  const server = createServer(async (req, res) => {
    const origin = 'http://127.0.0.1:' + server.address().port
    const nonce = secret()
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://admin.poliglotta.org; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    }
    function send(status, text = '', type = 'text/plain') {
      res.writeHead(status, { ...headers, 'Content-Type': type + '; charset=utf-8' })
      res.end(text)
    }
    function page(body) {
      send(
        200,
        body.replaceAll('<script>', () => '<script nonce="' + nonce + '">'),
        'text/html',
      )
    }
    const json = (data, status = 200) => send(status, JSON.stringify(data), 'application/json')
    const redirect = () => {
      headers.Location = '/'
      send(303)
    }
    try {
      const parsedUrl = new URL(req.url || '/', origin)
      const path = parsedUrl.pathname
      // Local Cloudflare D1 simulator: delegate learner/account/sync/reputation API routes to apps/admin Worker.
      if (
        path.startsWith('/api/auth/') ||
        path === '/api/me' ||
        path.startsWith('/api/me/') ||
        path === '/api/leaderboard' ||
        path === '/api/reports' ||
        path === '/api/votes' ||
        path === '/api/reputation/me' ||
        path.startsWith('/api/review/')
      ) {
        const reqOrigin = req.headers.origin || ''
        const corsHeaders = {
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          ...( /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(reqOrigin)
            ? { 'Access-Control-Allow-Origin': reqOrigin, Vary: 'Origin' }
            : {}),
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(204, corsHeaders)
          res.end()
          return
        }
        const chunks = []
        let totalBytes = 0
        if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
          for await (const chunk of req) {
            totalBytes += chunk.length
            if (totalBytes > 600 * 1024) {
              res.writeHead(413, { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' })
              res.end(JSON.stringify({ error: 'Payload too large' }))
              return
            }
            chunks.push(chunk)
          }
        }
        const fwdHeaders = new Headers()
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === 'string') fwdHeaders.set(k, v)
        }
        const workerReq = new Request(origin + (req.url || path), {
          method: req.method,
          headers: fwdHeaders,
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        })
        const workerRes = await worker.fetch(workerReq, { DB: d1 })
        const outHeaders = {}
        workerRes.headers.forEach((v, k) => {
          outHeaders[k.toLowerCase()] = v
        })
        for (const [k, v] of Object.entries(corsHeaders)) {
          const lk = k.toLowerCase()
          if (!outHeaders[lk]) outHeaders[lk] = v
        }
        res.writeHead(workerRes.status, outHeaders)
        res.end(Buffer.from(await workerRes.arrayBuffer()))
        return
      }
      if (req.headers.host !== origin.slice(7) || !['GET', 'POST'].includes(req.method)) return send(403)
      const post = req.method === 'POST'
      if (path === '/favicon.svg' && !post) {
        return send(200, faviconSvg, 'image/svg+xml')
      }

      // Strictly-scoped Bearer-authenticated LLM Reviewer API (advisory-only).
      if (path.startsWith('/api/agent/')) {
        const agent = verifyAgentBearer(req)
        if (!agent) return json({ error: 'Valid Bearer agent token required' }, 401)
        if (path === '/api/agent/manifest' && !post) {
          return json({
            name: 'Poliglotta Advisory Reviewer API',
            version: '1.0',
            agent: { label: agent.label, role: agent.role },
            permissions: ['read:reports', 'read:records', 'read:reviews', 'write:advisory-reviews'],
            restrictions: ['cannot-approve', 'cannot-publish', 'cannot-manage-accounts', 'cannot-delete'],
            endpoints: [
              { method: 'GET', path: '/api/agent/reports?status=open', description: 'List student reports' },
              { method: 'GET', path: '/api/agent/records/:id', description: 'Inspect a lesson or question record' },
              { method: 'GET', path: '/api/agent/reviews', description: 'List submitted advisory reviews' },
              {
                method: 'POST',
                path: '/api/agent/reviews',
                body: { record_id: 'string', opinion: 'support | oppose | uncertain', reason: 'string (<=3000 chars)' },
                description: 'Submit an advisory review (never auto-publishes)',
              },
            ],
          })
        }
        if (path === '/api/agent/reports' && !post) {
          const status = parsedUrl.searchParams.get('status') || 'open'
          const rows =
            status === 'all'
              ? db.prepare('SELECT * FROM segnalazioni ORDER BY rowid DESC').all()
              : db
                  .prepare('SELECT * FROM segnalazioni WHERE status = ? ORDER BY rowid DESC')
                  .all(status === 'resolved' ? 'resolved' : 'open')
          return json({ reports: rows })
        }
        if (path.startsWith('/api/agent/records/') && !post) {
          const recordId = decodeURIComponent(path.slice('/api/agent/records/'.length))
          const rec = recordsById.get(recordId)
          if (!rec) return json({ error: 'Record not found' }, 404)
          return json({ record: rec })
        }
        if (path === '/api/agent/reviews') {
          if (!post) {
            return json({ reviews: db.prepare('SELECT * FROM local_agent_reviews ORDER BY rowid DESC LIMIT 100').all() })
          }
          let body = ''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            body += chunk
            if (body.length > 8000) return json({ error: 'Payload too large' }, 413)
          }
          const { record_id, opinion, reason } = JSON.parse(body || '{}')
          if (!ids.has(record_id)) return json({ error: 'Unknown record_id' }, 400)
          if (!['support', 'oppose', 'uncertain'].includes(opinion)) {
            return json({ error: 'opinion must be support, oppose, or uncertain' }, 400)
          }
          if (typeof reason !== 'string' || !reason.trim() || reason.length > 3000) {
            return json({ error: 'reason must be a non-empty string up to 3000 characters' }, 400)
          }
          const reviewId = crypto.randomUUID()
          const now = new Date().toISOString()
          db.prepare(
            'INSERT INTO local_agent_reviews(id, record_id, agent_label, opinion, reason, created_at) VALUES (?,?,?,?,?,?)',
          ).run(reviewId, record_id, agent.label, opinion, reason.trim(), now)
          return json({ id: reviewId, record_id, opinion, advisory: true, created_at: now }, 201)
        }
        return json({ error: 'Not found' }, 404)
      }

      let body = ''
      if (post) {
        if (req.headers.origin !== origin) return send(403)
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 8000) return send(413)
        }
      }
      if (path === '/login' && post) {
        const form = new URLSearchParams(body)
        const oneTime = form.get('code')
        if (oneTime !== null) {
          if (!code || Date.now() >= expires || !safeEqual(oneTime, code)) {
            return send(401, 'Codice errato o scaduto. Riavvia il server per rigenerarlo.')
          }
          code = null
          sessionUser = 'terminal'
        } else {
          const email = String(form.get('email') || '').trim().toLowerCase()
          const password = String(form.get('password') || '')
          const totp = String(form.get('totp') || '')
          const account = db
            .prepare('SELECT email, password_hash, totp_secret FROM admin_accounts WHERE email = ?')
            .get(email)
          if (!account || !verifyPassword(password, account.password_hash) || !verifyTotp(account.totp_secret, totp)) {
            return send(
              401,
              loginPageHtml(tokensCss, shellCss, themeInit, 'Email, password o codice TOTP non validi.')
                .replaceAll('<script>', () => '<script nonce="' + nonce + '">'),
              'text/html',
            )
          }
          sessionUser = account.email
        }
        session = secret()
        until = Date.now() + 3600000
        headers['Set-Cookie'] = 'pgstudio=' + session + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600'
        return redirect()
      }
      if (
        !localAutoLogin &&
        (!session ||
          Date.now() >= until ||
          !req.headers.cookie?.split(/;\s*/).includes('pgstudio=' + session))
      ) {
        if (path !== '/' || post) return send(401)
        return page(loginPageHtml(tokensCss, shellCss, themeInit))
      }
      if (post && path === '/logout') {
        session = null
        sessionUser = null
        headers['Set-Cookie'] = 'pgstudio=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'
        const homeUrl =
          process.env.HOME_URL ||
          'http://127.0.0.1:' + (process.env.PREVIEW_PORT || '4173') + '/'
        headers['Location'] = homeUrl
        return send(303)
      }
      if (path === '/verdicts' && post) {
        const parsed = JSON.parse(body || '{}')
        const recordId = typeof parsed.record_id === 'string' ? parsed.record_id.trim() : ''
        const verdict = typeof parsed.verdict === 'string' ? parsed.verdict.trim() : ''
        if (!ids.has(recordId) || !['correct', 'wrong', 'edited'].includes(verdict)) {
          return json({ error: 'Invalid record_id or verdict' }, 400)
        }
        const note = typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 2000) : null
        const editedRaw = parsed.edited_payload
        const editedPayload =
          editedRaw === undefined || editedRaw === null
            ? null
            : (typeof editedRaw === 'string' ? editedRaw : JSON.stringify(editedRaw)).slice(0, 20000)
        const verdictId = crypto.randomUUID()
        const now = new Date().toISOString()
        db.prepare(
          'INSERT INTO teacher_verdicts (id, record_id, teacher_id, verdict, edited_payload, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(verdictId, recordId, String(sessionUser || 'local-admin'), verdict, editedPayload, note || null, now)
        return json({ verdict_id: verdictId, record_id: recordId, verdict, created_at: now }, 201)
      }
      if (path === '/reports') {
        if (post) {
          const { id, text, record, status } = JSON.parse(body)
          if (text !== undefined) {
            if (!ids.has(record) || typeof text !== 'string' || !text.trim() || text.length > 1000)
              return send(400)
            create.run(crypto.randomUUID(), record, text.trim())
          } else if (
            !['open', 'resolved'].includes(status) ||
            typeof id !== 'string' ||
            !db.prepare('UPDATE segnalazioni SET status=? WHERE id=? AND status<>?').run(status, id, status)
              .changes
          )
            return send(409)
        }
        return json({
          user: sessionUser,
          reports: db.prepare('SELECT * FROM segnalazioni ORDER BY rowid DESC').all(),
          agentReviews: db.prepare('SELECT * FROM local_agent_reviews ORDER BY rowid DESC LIMIT 50').all(),
          events: db.prepare('SELECT * FROM simulation_events ORDER BY seq DESC LIMIT 50').all(),
        })
      }
      if (post) return send(404)
      if (path === '/' || path === '/index.html') return page(html)
      if (pages.has(path)) return page(readFileSync(join(dir, path), 'utf8'))
      return send(404)
    } catch {
      if (!res.headersSent) send(400, 'Operazione non riuscita')
    }
  })
  server.on('close', () => db.close())
  return { server, code, createdAccount, db }
}

if (import.meta.filename === process.argv[1]) {
  process.umask(0o077)
  const port = Number(process.env.PORT || 8791)
  const adminEmail = process.env.ADMIN_EMAIL || ''
  const resetAdmin = process.env.ADMIN_RESET === '1'
  const localAutoLogin = process.env.LOCAL_AUTO_LOGIN === '1'
  const { server, code, createdAccount } = studioServer(privateDir, join(privateDir, 'simulation.sqlite'), {
    adminEmail,
    resetAdmin,
    localAutoLogin,
  })
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nPorta ${port} già occupata (admin server già avviato?).`)
      console.error(`Chiudi l'istanza precedente oppure avvia su un'altra porta:`)
      console.error(`  PORT=${port + 1} ADMIN_EMAIL=${adminEmail || 'admin@example.org'} ./0_start.sh --admin\n`)
      process.exit(1)
    }
    throw err
  })
  server.listen(port, '127.0.0.1', () => {
    if (localAutoLogin) {
      console.log(`admin: http://127.0.0.1:${port}/`)
    } else {
      console.log(`Poliglotta Admin locale → http://127.0.0.1:${port}/`)
      if (createdAccount) {
        console.log('\nAccount admin creato (salva subito questi dati, non verranno più mostrati):')
        console.log('  Email:       ' + createdAccount.email)
        console.log('  Password:    ' + createdAccount.password)
        console.log('  TOTP secret: ' + createdAccount.totpSecret)
        console.log('  OTPAuth URI: ' + createdAccount.uri)
      } else if (adminEmail) {
        console.log('\nAccount admin esistente per ' + adminEmail + ' (usa ADMIN_RESET=1 per rigenerare credenziali e TOTP).')
      } else {
        console.log('\nPer configurare Email + Password + TOTP: ADMIN_EMAIL=admin@example.org ./0_start.sh --admin')
      }
      console.log('\nCodice monouso alternativo (valido 10 min):\n' + code)
    }
  })
}
