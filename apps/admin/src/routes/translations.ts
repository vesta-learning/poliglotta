import { hasRole } from '../lib/http.ts'
import type {AgentIdentity, SessionUser} from './agent.ts'
import {clampCredibility, computeLevel, ensureReputation} from './reputation.ts'
import {forbidden, jsonError as fail, readJsonObject, REVIEWER_ROLES, SUPPORTED_LOCALES} from '../lib/http.ts'

const TRANSLATION_XP_REWARD = 25
const TRANSLATION_CRED_REWARD = 0.02

const locales: readonly string[] = SUPPORTED_LOCALES
const valid = (value: unknown, max = 12000): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max

async function body(req: Request): Promise<Record<string, any>> {
  return (await readJsonObject(req, 100_000)) ?? {}
}

export async function editorial(req: Request, db: D1Database, user: SessionUser) {
  if(!hasRole(user, REVIEWER_ROLES)) return forbidden()
  const admin = hasRole(user, 'admin')
  const path = new URL(req.url).pathname
  if(req.method === 'GET' && path === '/api/editorial') {
    const changes = await db.prepare(`SELECT * FROM editorial_changes WHERE ? OR author=?
      ORDER BY created_at DESC, rowid DESC`).bind(Number(admin),user.id).all()
    const drafts = await db.prepare(`SELECT t.*,c.record_id,c.revision,c.source_locale
      FROM translation_drafts t JOIN editorial_changes c ON c.id=t.change_id
      WHERE c.status='approved' AND (? OR c.author=?) ORDER BY t.rowid DESC`).bind(Number(admin),user.id).all()
    return Response.json({ changes: changes.results, drafts: drafts.results })
  }
  if(req.method !== 'POST') return fail('Metodo non valido',405)
  const data = await body(req)
  if(path === '/api/editorial') {
    const {record,revision,values,reason,source} = data
    const keys = ['it','en','es','prompt','answer','alternative','example','target']
    if(!valid(record,200)||!/^[a-z0-9_-]+$/i.test(record)||!valid(revision,16)||
       !/^[a-f0-9]{16}$/.test(revision)||!valid(reason,300)||!['it','en','es'].includes(source)||
       !valid(values?.[source])||!Object.entries(values).every(([k,v])=>keys.includes(k)&&valid(v)))
      return fail('Controlla versione, motivo e lingua della spiegazione.')
    const id = crypto.randomUUID()
    await db.prepare(`INSERT INTO editorial_changes(id,author,record_id,revision,source_locale,content,reason)
      VALUES (?,?,?,?,?,?,?)`).bind(id,user.id,record,revision,source,JSON.stringify(values),reason).run()
    return Response.json({id}, {status:201})
  }
  if(!admin) return forbidden()
  if(path !== '/api/editorial/decision'||!valid(data.id,64)||
      !['approved','rejected'].includes(data.status)||!['source','translation'].includes(data.kind))
    return fail('Decisione non valida')
  const source = data.kind === 'source'
  const table = source ? 'editorial_changes' : 'translation_drafts'
  const guard = source ? `author<>? AND (status='pending' OR (status='approved' AND ?='rejected'))
    AND (?='rejected' OR NOT EXISTS (SELECT 1 FROM editorial_changes c WHERE c.status='approved'
       AND c.record_id=editorial_changes.record_id AND c.source_locale=editorial_changes.source_locale))`
    : `status='pending' AND change_id IN (SELECT id FROM editorial_changes WHERE status='approved')
       AND NOT EXISTS (SELECT 1 FROM agent_tokens t WHERE t.id=translation_drafts.agent_id AND t.created_by=?)`
  const result = await db.prepare(`UPDATE ${table} SET status=?,reviewed_by=? WHERE id=? AND ${guard}`)
    .bind(data.status,user.id,data.id,...(source ? [user.id,data.status,data.status] : [user.id])).run()
  if(!result.meta.changes) {
    return fail('Serve un altro amministratore, oppure esiste già una versione approvata. Aggiorna la coda.',409)
  }
  if(!source && data.status === 'approved') {
    const owner = await db.prepare(`SELECT t.created_by FROM translation_drafts d
      JOIN agent_tokens t ON t.id = d.agent_id WHERE d.id = ?`)
      .bind(data.id).first<{created_by:string}>()
    if(owner?.created_by) {
      const rep = await ensureReputation(db, owner.created_by)
      const nextXp = (Number(rep.xp) || 0) + TRANSLATION_XP_REWARD
      const nextCred = clampCredibility(Number(rep.credibility) + TRANSLATION_CRED_REWARD)
      const tier = computeLevel(nextXp, nextCred)
      const now = new Date().toISOString()
      await db.prepare(`UPDATE user_reputation SET credibility=?, xp=?, level=?, teacher_agreements=teacher_agreements+1, updated_at=? WHERE user_id=?`)
        .bind(nextCred, nextXp, tier.level, now, owner.created_by).run()
      return Response.json({ok:true, rewarded_user_id:owner.created_by, xp_awarded:TRANSLATION_XP_REWARD})
    }
  }
  return Response.json({ok:true})
}

export async function translate(req: Request, db: D1Database, agent: AgentIdentity) {
  const path = new URL(req.url).pathname
  if(req.method === 'GET' && path === '/api/agent/translations') {
    if(!agent.scopes.includes('translations:read')) return forbidden()
    const requestedLocale = (new URL(req.url).searchParams.get('locale') || '').trim().toLowerCase()
    if(requestedLocale && !locales.includes(requestedLocale)) return fail('Lingua non supportata')
    const {results} = await db.prepare(`SELECT c.id,c.record_id,c.revision,c.source_locale,c.content,
      (SELECT group_concat(locale) FROM translation_drafts t WHERE t.change_id=c.id AND t.status!='rejected') AS done
      FROM editorial_changes c WHERE c.status='approved' ORDER BY c.rowid`)
      .all<{id:string;record_id:string;revision:string;source_locale:string;content:string;done:string|null}>()
    const jobs = []
    for(const {done,content,...row} of results ?? []){
      const values = JSON.parse(content)
      const missing = locales.filter(x=>x!==row.source_locale&&!done?.split(',').includes(x))
      const targets = requestedLocale ? (missing.includes(requestedLocale) ? [requestedLocale] : []) : missing
      if(targets.length) jobs.push({...row, targets, text:values[row.source_locale],
        context:{prompt:values.prompt,answer:values.answer,alternative:values.alternative,target:values.target,example:values.example}})
      if(jobs.length>=20)break
    }
    return Response.json({jobs})
  }
  if(req.method !== 'POST'||path !== '/api/agent/translations')return fail('Metodo non valido',405)
  if(!agent.scopes.includes('translations:write'))return forbidden()
  const {id,locale,text,revision} = await body(req)
  if(!valid(id,64)||!valid(revision,16)||!locales.includes(locale)||!valid(text))return fail('Bozza non valida')
  const result = await db.prepare(`INSERT OR IGNORE INTO translation_drafts(id,change_id,locale,agent_id,content)
    SELECT ?,id,?,?,? FROM editorial_changes WHERE id=? AND revision=? AND status='approved' AND source_locale<>?`)
    .bind(crypto.randomUUID(),locale,agent.id,text,id,revision,locale).run()
  return result.meta.changes ? Response.json({status:'pending'},{status:201}) :
    fail('Versione superata, lingua sorgente o traduzione già presente',409)
}
