import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generaSalt, hashPassword, verificaPassword } from '../src/auth.ts'
import { FsBackend } from '../src/backend/storage.ts'

let tempDir: string

beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'poliglotta-admin-test-'))
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

describe('Auth (WebCrypto PBKDF2)', () => {
  it('genera salt e hash in modo deterministico a parità di salt', async () => {
    const salt = generaSalt()
    const hash1 = await hashPassword('segreto123', salt)
    const hash2 = await hashPassword('segreto123', salt)
    expect(hash1).toBe(hash2)
  })

  it('verifica correttamente la password corretta e rifiuta quella errata', async () => {
    const salt = generaSalt()
    const hash = await hashPassword('passwordSegreta', salt)
    expect(await verificaPassword('passwordSegreta', hash, salt)).toBe(true)
    expect(await verificaPassword('passwordSbagliata', hash, salt)).toBe(false)
  })
})

describe('FsBackend Storage', () => {
  it('scrive e legge item in locale', async () => {
    const fs = new FsBackend(tempDir)
    const itemData = { slug: 'past-simple', title: 'Past Simple', level: 'A2' }
    await fs.salvaItem('past-simple', itemData, 'en')
    const letto = await fs.leggiItem('past-simple', 'en')
    expect(letto).toEqual(itemData)
  })

  it('scrive e legge pool di domande in locale', async () => {
    const fs = new FsBackend(tempDir)
    const poolData = { item: 'past-simple', next_id: 2, questions: [{ id: 'ps-0001', type: 'mcq' }] }
    await fs.salvaPool('past-simple', poolData, 'en')
    const letto = await fs.leggiPool('past-simple', 'en')
    expect(letto).toEqual(poolData)
  })

  it('gestisce il registro degli id in modo append-only', async () => {
    const fs = new FsBackend(tempDir)
    const id1 = await fs.assegnaId('item-uno', 'en', 'test-user')
    expect(id1).toBe(1)
    const id2 = await fs.assegnaId('item-due', 'en', 'test-user')
    expect(id2).toBe(2)
  })
})

describe('Admin orientation', () => {
  it('redirects root / to /admin so Access guards the dashboard surface', async () => {
    const {default: worker} = await import('../src/index.ts')
    const response = await worker.fetch(new Request('https://local.test/'), {DB: {} as D1Database})
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe('/admin')
  })

  it('serves guidance without a session and avoids HTML injection sinks', async () => {
    const {default: worker} = await import('../src/index.ts')
    for (const p of ['/admin', '/admin/']) {
      const response = await worker.fetch(new Request(`https://local.test${p}`), {DB: {} as D1Database})
      expect(response.status).toBe(200)
      const page = await response.text()
      expect(page).toContain('Guida admin')
      expect(page).toContain('dist/index.html')
      expect(page).not.toContain('innerHTML')
    }
  })

  it('disables bootstrap without an explicitly configured secret', async () => {
    const {handleBootstrap} = await import('../src/routes/auth.ts')
    const request = new Request('https://local.test/', {method:'POST',body:'{}'})
    expect((await handleBootstrap(request,{DB:{} as D1Database})).status).toBe(403)
  })
})
