import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parse, stringify } from 'yaml'
import { aggiungiVoce, leggiRegistro, type VoceId } from '@poliglotta/core'

const SAFE_SEGMENT = /^[a-z0-9-]+$/i

function assertSafeSegment(value: string, label: string): string {
  if (typeof value !== 'string' || !SAFE_SEGMENT.test(value)) {
    throw new Error(`Invalid ${label}: ${value}`)
  }
  return value
}

export interface ContentStorage {
  leggiItem(slug: string, lingua?: string): Promise<any>
  salvaItem(slug: string, data: any, lingua?: string): Promise<void>
  leggiPool(slug: string, lingua?: string): Promise<any>
  salvaPool(slug: string, data: any, lingua?: string): Promise<void>
  assegnaId(slug: string, lingua?: string, autore?: string): Promise<number>
  ritiraId(slug: string, lingua?: string, autore?: string): Promise<void>
}

/**
 * Backend locale per sviluppo: legge e scrive direttamente su file di content/
 */
export class FsBackend implements ContentStorage {
  private radice: string
  constructor(radice: string = 'content') {
    this.radice = radice
  }

  private async trovaPercorsoItem(slug: string, lingua: string): Promise<string | null> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    const taxRoot = join(this.radice, safeLang, 'taxonomy')
    const flat = join(taxRoot, `${safeSlug}.yaml`)
    try {
      await readFile(flat, 'utf8')
      return flat
    } catch {}
    try {
      const entries = await readdir(taxRoot, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory() || !SAFE_SEGMENT.test(entry.name)) continue
        const candidate = join(taxRoot, entry.name, `${safeSlug}.yaml`)
        try {
          await readFile(candidate, 'utf8')
          return candidate
        } catch {}
      }
    } catch {}
    return null
  }

  private percorsoNuovoItem(slug: string, lingua: string, category?: string): string {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    const cat = typeof category === 'string' && SAFE_SEGMENT.test(category) ? category : 'foundations'
    return join(this.radice, safeLang, 'taxonomy', cat, `${safeSlug}.yaml`)
  }

  private percorsoPool(slug: string, lingua: string): string {
    return join(this.radice, assertSafeSegment(lingua, 'lingua'), 'questions', `${assertSafeSegment(slug, 'slug')}.yaml`)
  }

  private percorsoIds(lingua: string): string {
    return join(this.radice, assertSafeSegment(lingua, 'lingua'), 'ids.log')
  }

  async leggiItem(slug: string, lingua = 'en'): Promise<any> {
    try {
      const p = await this.trovaPercorsoItem(slug, lingua)
      if (!p) return null
      return parse(await readFile(p, 'utf8'))
    } catch {
      return null
    }
  }

  async salvaItem(slug: string, data: any, lingua = 'en'): Promise<void> {
    const existing = await this.trovaPercorsoItem(slug, lingua)
    const p = existing || this.percorsoNuovoItem(slug, lingua, data?.category)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, stringify(data), 'utf8')
  }

  async leggiPool(slug: string, lingua = 'en'): Promise<any> {
    try {
      const p = this.percorsoPool(slug, lingua)
      return parse(await readFile(p, 'utf8'))
    } catch {
      return null
    }
  }

  async salvaPool(slug: string, data: any, lingua = 'en'): Promise<void> {
    const p = this.percorsoPool(slug, lingua)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, stringify(data), 'utf8')
  }

  async assegnaId(slug: string, lingua = 'en', autore = 'admin'): Promise<number> {
    const p = this.percorsoIds(lingua)
    await mkdir(dirname(p), { recursive: true })
    let voci: VoceId[] = []
    try {
      voci = leggiRegistro(await readFile(p, 'utf8'))
    } catch {}
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'assign', slug, at: oggi, by: autore })
    const contenutoNuovo = (voci.length ? await readFile(p, 'utf8') : '') + JSON.stringify(voce) + '\n'
    await writeFile(p, contenutoNuovo, 'utf8')
    return voce.id
  }

  async ritiraId(slug: string, lingua = 'en', autore = 'admin'): Promise<void> {
    const p = this.percorsoIds(lingua)
    await mkdir(dirname(p), { recursive: true })
    let voci: VoceId[] = []
    try {
      voci = leggiRegistro(await readFile(p, 'utf8'))
    } catch {}
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'retire', slug, at: oggi, by: autore })
    const contenutoNuovo = (voci.length ? await readFile(p, 'utf8') : '') + JSON.stringify(voce) + '\n'
    await writeFile(p, contenutoNuovo, 'utf8')
  }
}

/**
 * Backend GitHub per produzione Cloudflare Workers
 */
export class GitHubBackend implements ContentStorage {
  private repo: string
  private token: string
  private branch: string
  constructor(
    repo: string, // e.g. "pierspad/polyglotta"
    token: string,
    branch: string = 'main',
  ) {
    this.repo = repo
    this.token = token
    this.branch = branch
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `token ${this.token}`,
      'User-Agent': 'PoliglottaAdmin',
      ...extra,
    }
  }

  private async fetchRaw(path: string): Promise<Response> {
    return fetch(`https://raw.githubusercontent.com/${this.repo}/${this.branch}/${path}`, {
      headers: this.headers(),
    })
  }

  private async resolveItemPath(slug: string, lingua: string, category?: string): Promise<string | null> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    if (typeof category === 'string' && SAFE_SEGMENT.test(category)) {
      return `content/${safeLang}/taxonomy/${category}/${safeSlug}.yaml`
    }
    const flatPath = `content/${safeLang}/taxonomy/${safeSlug}.yaml`
    const flatRes = await this.fetchRaw(flatPath)
    if (flatRes.ok) return flatPath

    const dirRes = await fetch(
      `https://api.github.com/repos/${this.repo}/contents/content/${safeLang}/taxonomy?ref=${encodeURIComponent(this.branch)}`,
      { headers: this.headers() },
    )
    if (!dirRes.ok) return null
    const entries = (await dirRes.json()) as Array<{ name?: string; type?: string }>
    if (!Array.isArray(entries)) return null
    for (const entry of entries) {
      if (entry?.type !== 'dir' || !entry.name || !SAFE_SEGMENT.test(entry.name)) continue
      const candidate = `content/${safeLang}/taxonomy/${entry.name}/${safeSlug}.yaml`
      const checkRes = await this.fetchRaw(candidate)
      if (checkRes.ok) return candidate
    }
    return null
  }

  async leggiItem(slug: string, lingua = 'en'): Promise<any> {
    const path = await this.resolveItemPath(slug, lingua)
    if (!path) return null
    const res = await this.fetchRaw(path)
    if (!res.ok) return null
    return parse(await res.text())
  }

  async salvaItem(slug: string, data: any, lingua = 'en'): Promise<void> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    const existing = await this.resolveItemPath(safeSlug, safeLang)
    const fallbackCat = typeof data?.category === 'string' && SAFE_SEGMENT.test(data.category) ? data.category : 'foundations'
    const path = existing || `content/${safeLang}/taxonomy/${fallbackCat}/${safeSlug}.yaml`
    await this.putFile(path, stringify(data), `Aggiorna item ${safeSlug}`)
  }

  async leggiPool(slug: string, lingua = 'en'): Promise<any> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    const res = await this.fetchRaw(`content/${safeLang}/questions/${safeSlug}.yaml`)
    if (!res.ok) return null
    return parse(await res.text())
  }

  async salvaPool(slug: string, data: any, lingua = 'en'): Promise<void> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const safeSlug = assertSafeSegment(slug, 'slug')
    const path = `content/${safeLang}/questions/${safeSlug}.yaml`
    await this.putFile(path, stringify(data), `Aggiorna pool ${safeSlug}`)
  }

  async assegnaId(slug: string, lingua = 'en', autore = 'admin'): Promise<number> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const path = `content/${safeLang}/ids.log`
    const res = await this.fetchRaw(path)
    const testo = res.ok ? await res.text() : ''
    const voci = testo.length ? leggiRegistro(testo) : []
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'assign', slug, at: oggi, by: autore })
    await this.putFile(path, testo + JSON.stringify(voce) + '\n', `Assegna ID a ${slug}`)
    return voce.id
  }

  async ritiraId(slug: string, lingua = 'en', autore = 'admin'): Promise<void> {
    const safeLang = assertSafeSegment(lingua, 'lingua')
    const path = `content/${safeLang}/ids.log`
    const res = await this.fetchRaw(path)
    const testo = res.ok ? await res.text() : ''
    const voci = testo.length ? leggiRegistro(testo) : []
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'retire', slug, at: oggi, by: autore })
    await this.putFile(path, testo + JSON.stringify(voce) + '\n', `Ritira ID di ${slug}`)
  }

  private async putFile(path: string, content: string, message: string): Promise<void> {
    const url = `https://api.github.com/repos/${this.repo}/contents/${path}`
    const getRes = await fetch(url, { headers: this.headers() })
    let sha: string | undefined
    if (getRes.ok) {
      const data = (await getRes.json()) as { sha: string }
      sha = data.sha
    }
    const b64 = Buffer.from(content).toString('base64')
    const putRes = await fetch(url, {
      method: 'PUT',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        message,
        content: b64,
        branch: this.branch,
        ...(sha ? { sha } : {}),
      }),
    })
    if (!putRes.ok) {
      const body = await putRes.text().catch(() => '')
      throw new Error(`GitHub PUT ${path} failed (${putRes.status}): ${body.slice(0, 300)}`)
    }
  }
}
