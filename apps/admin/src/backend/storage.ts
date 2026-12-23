import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parse, stringify } from 'yaml'
import { aggiungiVoce, leggiRegistro, type VoceId } from '@poliglotta/core'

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

  private percorsoItem(slug: string, lingua: string): string {
    return join(this.radice, lingua, 'taxonomy', `${slug}.yaml`)
  }

  private percorsoPool(slug: string, lingua: string): string {
    return join(this.radice, lingua, 'questions', `${slug}.yaml`)
  }

  private percorsoIds(lingua: string): string {
    return join(this.radice, lingua, 'ids.log')
  }

  async leggiItem(slug: string, lingua = 'en'): Promise<any> {
    try {
      const p = this.percorsoItem(slug, lingua)
      return parse(await readFile(p, 'utf8'))
    } catch {
      return null
    }
  }

  async salvaItem(slug: string, data: any, lingua = 'en'): Promise<void> {
    const p = this.percorsoItem(slug, lingua)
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

  async leggiItem(slug: string, lingua = 'en'): Promise<any> {
    const res = await fetch(`https://raw.githubusercontent.com/${this.repo}/${this.branch}/content/${lingua}/taxonomy/${slug}.yaml`, {
      headers: { Authorization: `token ${this.token}` },
    })
    if (!res.ok) return null
    return parse(await res.text())
  }

  async salvaItem(slug: string, data: any, lingua = 'en'): Promise<void> {
    // API GitHub Contents PUT
    const path = `content/${lingua}/taxonomy/${slug}.yaml`
    await this.putFile(path, stringify(data), `Aggiorna item ${slug}`)
  }

  async leggiPool(slug: string, lingua = 'en'): Promise<any> {
    const res = await fetch(`https://raw.githubusercontent.com/${this.repo}/${this.branch}/content/${lingua}/questions/${slug}.yaml`, {
      headers: { Authorization: `token ${this.token}` },
    })
    if (!res.ok) return null
    return parse(await res.text())
  }

  async salvaPool(slug: string, data: any, lingua = 'en'): Promise<void> {
    const path = `content/${lingua}/questions/${slug}.yaml`
    await this.putFile(path, stringify(data), `Aggiorna pool ${slug}`)
  }

  async assegnaId(slug: string, lingua = 'en', autore = 'admin'): Promise<number> {
    const path = `content/${lingua}/ids.log`
    const res = await fetch(`https://raw.githubusercontent.com/${this.repo}/${this.branch}/${path}`, {
      headers: { Authorization: `token ${this.token}` },
    })
    const testo = res.ok ? await res.text() : ''
    const voci = testo.length ? leggiRegistro(testo) : []
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'assign', slug, at: oggi, by: autore })
    await this.putFile(path, testo + JSON.stringify(voce) + '\n', `Assegna ID a ${slug}`)
    return voce.id
  }

  async ritiraId(slug: string, lingua = 'en', autore = 'admin'): Promise<void> {
    const path = `content/${lingua}/ids.log`
    const res = await fetch(`https://raw.githubusercontent.com/${this.repo}/${this.branch}/${path}`, {
      headers: { Authorization: `token ${this.token}` },
    })
    const testo = res.ok ? await res.text() : ''
    const voci = testo.length ? leggiRegistro(testo) : []
    const oggi = new Date().toISOString().slice(0, 10)
    const voce = await aggiungiVoce(voci, { op: 'retire', slug, at: oggi, by: autore })
    await this.putFile(path, testo + JSON.stringify(voce) + '\n', `Ritira ID di ${slug}`)
  }

  private async putFile(path: string, content: string, message: string): Promise<void> {
    const url = `https://api.github.com/repos/${this.repo}/contents/${path}`
    const getRes = await fetch(url, { headers: { Authorization: `token ${this.token}`, 'User-Agent': 'PoliglottaAdmin' } })
    let sha: string | undefined
    if (getRes.ok) {
      const data = (await getRes.json()) as { sha: string }
      sha = data.sha
    }
    const b64 = Buffer.from(content).toString('base64')
    await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `token ${this.token}`, 'Content-Type': 'application/json', 'User-Agent': 'PoliglottaAdmin' },
      body: JSON.stringify({
        message,
        content: b64,
        branch: this.branch,
        ...(sha ? { sha } : {}),
      }),
    })
  }
}
