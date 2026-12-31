import {expect, test} from 'vitest'
import {createTestDb, createWorkerCaller} from './helpers.ts'
import {checkRateLimit} from '../src/rate-limit.ts'

test('an atomic window admits two concurrent requests and never trusts a forwarded IP', async()=>{
  const {sql,DB}=createTestDb()
  try {
    const results=await Promise.all(Array.from({length:10},(_,i)=>
      checkRateLimit(DB,'test',new Request('https://example.org',{headers:{'X-Forwarded-For':String(i)}}),2,60000)))
    expect(results.filter(x=>x.allowed)).toHaveLength(2)
    expect(sql.prepare('SELECT key FROM rate_limits').get()?.key).toMatch(/^test:[0-9a-f]{64}$/)
    sql.exec('UPDATE rate_limits SET reset_at=0')
    expect((await checkRateLimit(DB,'test',new Request('https://example.org'),2,60000)).allowed).toBe(true)
    sql.exec('DROP TABLE rate_limits')
    await expect(checkRateLimit(DB,'test',new Request('https://example.org'),2,60000)).rejects.toThrow()
  } finally {sql.close()}
})

test('only one simultaneous recovery can rotate the same code and use its new session',async()=>{
  const {sql,DB}=createTestDb()
  const call=createWorkerCaller(DB)
  try {
    const username='recovery_race'
    const account=await (await call('/api/auth/register',{body:{username,password:'initial-password-1'}})).json() as {recovery_code:string}
    const results=await Promise.all([1,2].map(n=>call('/api/auth/recover',{body:{
      username,recovery_code:account.recovery_code,new_password:'rotated-password-'+n,
    }})))
    expect(results.map(x=>x.status).sort()).toEqual([200,401])
    const {token}=await results.find(x=>x.ok)!.json() as {token:string}
    expect((await call('/api/me',{token})).status).toBe(200)
    expect(sql.prepare('SELECT count(*) AS n FROM sessioni').get()?.n).toBe(1)
  } finally {sql.close()}
})

test('real progress counts valid IDs only and separates public reputation from leagues and study XP',async()=>{
  const {sql,DB}=createTestDb()
  const call=createWorkerCaller(DB)
  try {
    const {token}=await (await call('/api/auth/register',{body:{username:'score_case',password:'initial-password-1'}})).json() as {token:string}
    sql.exec('UPDATE user_profiles SET public_profile=1')
    const progress={'polyglotta.studio.a1.v1':JSON.stringify({
      scores:{'be-positive':'5 / 5','be-negative':'6 / 5','duration':'5 / 5',invented:'1 / 1'},
      tests:{Presentarsi:'4 / 5',Oggetti:'1 / 2',final:'10 / 10',extra:'5 / 5'},
      testHistory:{Presentarsi:[{score:'10 / 10'}]},
    })}
    expect((await call('/api/me/progress',{token,method:'PUT',body:{payload:{progress}}})).ok).toBe(true)
    expect((await call('/api/reputation/me',{token})).ok).toBe(true)
    const row=sql.prepare('SELECT study_xp,completed_json FROM user_xp_snapshots').get()
    expect(row?.study_xp).toBe(65)
    expect(JSON.parse(String(row?.completed_json)).leaguePoints).toBe(16)
    sql.exec('UPDATE user_reputation SET xp=xp+1250')
    expect(await (await call('/api/leaderboard')).json()).toMatchObject({leaderboard:[{reputation:{xp:1250}}]})
    expect(await (await call('/api/leagues/stats')).json()).toMatchObject({total:1,tiers:[1,0,0,0,0]})
    expect((await call('/api/me/progress',{token,method:'DELETE'})).ok).toBe(true)
    expect((await call('/api/reputation/me',{token})).ok).toBe(true)
    expect(sql.prepare('SELECT xp FROM user_reputation').get()?.xp).toBe(1250)
  } finally {sql.close()}
})
