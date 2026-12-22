# Poliglotta — Piano 2: Sito pubblico

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un sito Astro funzionante in locale che pubblica la teoria, fa fare i test nelle quattro modalità, mostra il report per concetto e gestisce il progresso con il save code.

**Architecture:** Astro a output statico. La teoria è HTML generato a build time (zero JavaScript). Il quiz è un'isola in TypeScript vanilla — nessun framework UI — che riusa `@poliglotta/core` per composizione, correzione e report. Le domande arrivano come file `.pack` binari scaricati solo quando servono. Il progresso vive in `localStorage`, nello stesso identico formato del save code, così non esistono due rappresentazioni che possono divergere.

**Tech Stack:** Astro 5, TypeScript vanilla per le isole, `@astrojs/markdown-remark` per la teoria, `qrcode-generator` per il QR. Deploy come asset statici su Worker Cloudflare, come in `sito-personale`.

## Global Constraints

- **Nessun framework UI.** Le isole sono TypeScript che tocca il DOM. React o Preact costerebbero più di quanto rendano per queste schermate.
- **`packages/core` resta puro**: il vincolo è verificato da `packages/core/test/portabilita.test.ts` e non si allenta.
- **Il sito non conosce le soluzioni in chiaro**: le legge solo smascherandole da `sol`, esattamente come farebbe un curioso — la differenza è che lui deve saperlo fare.
- **Una sola implementazione del caricamento contenuti**, condivisa fra validatore e sito.
- **Un solo formato del progresso**: quello che sta in `localStorage` è la stessa stringa del save code.
- Le pagine di sola teoria devono uscire con **zero JavaScript**.
- Commit alla fine di ogni task, in italiano, all'imperativo.

## Struttura dei file

```
packages/
├── content/                    NUOVO — il caricatore, estratto da validate
│   ├── package.json
│   └── src/
│       ├── index.ts
│       └── load.ts             caricaLingua, ora restituisce anche il corpo Markdown
├── core/src/
│   ├── types.ts                + CatalogoComponibile, CatalogoPiazzabile
│   ├── compose.ts              accetta domande mascherate, non solo complete
│   ├── placement.ts            idem
│   └── mastery.ts              chiede solo ciò che gli serve
└── validate/                   importa @poliglotta/content invece del proprio load

apps/site/
├── package.json
├── astro.config.mjs
├── wrangler.toml
├── tsconfig.json
├── scripts/genera-pack.ts      da content/ a public/packs/
├── src/
│   ├── layouts/Base.astro
│   ├── pages/
│   │   ├── index.astro                 home
│   │   ├── import.astro                importa un save code dal frammento
│   │   └── en/
│   │       ├── index.astro             mappa grammaticale
│   │       ├── progresso.astro         report e save code
│   │       ├── test.astro              il quiz
│   │       └── [slug].astro            teoria di un item
│   ├── isole/
│   │   ├── quiz.ts                     macchina a stati del test
│   │   ├── rendi-domanda.ts            i tre tipi di domanda nel DOM
│   │   ├── rendi-report.ts             l'esito
│   │   ├── progresso.ts                localStorage + save code
│   │   └── pacchetti.ts                scarica e decodifica i .pack
│   └── stili/globale.css
└── public/packs/               generati, non versionati
```

Le isole sono file piccoli con una responsabilità ciascuna: `quiz.ts` decide *cosa* mostrare, `rendi-domanda.ts` sa *come* disegnarlo, `progresso.ts` non sa nulla del DOM.

---

### Task 1: Le funzioni di core accettano domande senza soluzione

Il client non ha mai le domande complete: dai `.pack` arrivano mascherate. Ma per comporre un test servono solo `id`, `difficulty`, `tests` e `status` — la soluzione non c'entra. Oggi le firme chiedono `Catalogo`, che contiene `Domanda` complete, e questo impedirebbe al sito di riusare `componiTest`.

**Files:**
- Modify: `packages/core/src/types.ts`, `packages/core/src/compose.ts`, `packages/core/src/placement.ts`, `packages/core/src/mastery.ts`
- Test: `packages/core/test/compose.test.ts` (aggiunta)

**Interfaces:**
- Produces:
  - `interface DomandaComponibile { id: IdDomanda; difficulty: number; tests: string; status: 'draft' | 'reviewed' }`
  - `interface CatalogoComponibile<Q extends DomandaComponibile> { items: Map<Slug, Item>; pools: Map<Slug, { questions: Q[] }> }`
  - `interface CatalogoPiazzabile<Q extends DomandaComponibile> extends CatalogoComponibile<Q> { lingua: { levels: { values: Livello[] } } }`
  - `componiTest<Q extends DomandaComponibile>(cat: CatalogoComponibile<Q>, req: RichiestaTest): Array<{ slug: Slug; domanda: Q }>`
  - `costruisciReport(cat: { items: Map<Slug, Item> }, p: Progresso, opzioni?: OpzioniReport): Report`

`Catalogo` resta com'è e continua a soddisfare entrambe le interfacce per struttura: nessun chiamante esistente cambia.

- [ ] **Step 1: Scrivere il test che fallisce**

In coda a `packages/core/test/compose.test.ts`:
```ts
describe('componiTest con domande mascherate', () => {
  it('compone un test partendo da quello che il client ha davvero', async () => {
    const { scriviPack, leggiPack } = await import('../src/pack.ts')
    const mascherati = new Map<string, { questions: Awaited<ReturnType<typeof leggiPack>>['questions'] }>()
    for (const [slug, pool] of pools) {
      mascherati.set(slug, { questions: (await leggiPack(await scriviPack(pool))).questions })
    }

    const t = componiTest({ items, pools: mascherati }, { modo: 'fixed', lunghezza: 10, seme: 's' })

    expect(t).toHaveLength(10)
    // Le domande sono quelle mascherate: hanno `sol`, non `answer`.
    expect(t[0]!.domanda).toHaveProperty('sol')
    expect(t[0]!.domanda).not.toHaveProperty('answer')
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run compose`
Expected: FAIL — il tipo non combacia e `sol` non esiste sul risultato.

- [ ] **Step 3: Implementare**

In `packages/core/src/types.ts`, aggiungere in fondo:
```ts
/** Il minimo che serve per comporre un test: la soluzione non c'entra. */
export interface DomandaComponibile {
  id: IdDomanda
  difficulty: number
  tests: string
  status: 'draft' | 'reviewed'
}

export interface CatalogoComponibile<Q extends DomandaComponibile> {
  items: Map<Slug, Item>
  pools: Map<Slug, { questions: Q[] }>
}

export interface CatalogoPiazzabile<Q extends DomandaComponibile>
  extends CatalogoComponibile<Q> {
  lingua: { levels: { values: Livello[] } }
}
```

In `compose.ts`, sostituire le firme:
```ts
export interface DomandaComposta<Q extends DomandaComponibile = Domanda> {
  slug: Slug
  domanda: Q
}

function itemNellAmbito(cat: CatalogoComponibile<never>, ambito: RichiestaTest['ambito']): Slug[]
```
→ cambiare il parametro in `cat: { items: Map<Slug, Item> }` e:
```ts
export function componiTest<Q extends DomandaComponibile>(
  cat: CatalogoComponibile<Q>,
  req: RichiestaTest,
): Array<DomandaComposta<Q>> {
```
Il corpo resta identico: usa solo `id`, `difficulty`, `tests`, `status`.

In `placement.ts`, le tre firme diventano generiche su `Q` con `CatalogoPiazzabile<Q>`.

In `mastery.ts`, `costruisciReport` prende `cat: { items: Map<Slug, Item> }` invece di `Catalogo`.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test && npm run typecheck`
Expected: PASS, nessun errore di tipo, nessun test esistente modificato.

- [ ] **Step 5: Commit**

```bash
git add packages/core
git commit -m "Permette di comporre i test dalle sole domande mascherate"
```

---

### Task 2: Estrarre il caricatore dei contenuti in un pacchetto proprio

Il sito e il validatore devono leggere `content/` **allo stesso modo**: due caricatori diverrebbero due interpretazioni diverse degli stessi file. Oggi il caricatore vive dentro `validate`, che il sito non ha motivo di importare.

**Files:**
- Create: `packages/content/package.json`, `packages/content/tsconfig.json`, `packages/content/src/index.ts`, `packages/content/src/load.ts`
- Delete: `packages/validate/src/load.ts`
- Modify: `packages/validate/src/cli.ts`, `packages/validate/package.json`, `packages/validate/test/end-to-end.test.ts`
- Test: `packages/content/test/load.test.ts`

**Interfaces:**
- Produces:
  - `interface ItemCaricato extends Item { corpo: string }` — il Markdown dopo il frontmatter
  - `caricaLingua(radice: string, codice: string): Promise<{ catalogo?: CatalogoCaricato; segnalazioni: Segnalazione[] }>`
  - `interface CatalogoCaricato extends Omit<Catalogo, 'items'> { items: Map<Slug, ItemCaricato> }`
  - `elencaLingue(radice: string): Promise<string[]>`
- Consumes: `@poliglotta/core`, `@poliglotta/schema`, `yaml`

`Segnalazione` si sposta qui da `validate/src/report.ts`, perché il caricamento può segnalare errori e il sito deve poterli leggere senza dipendere dal validatore.

- [ ] **Step 1: Scrivere il test che fallisce**

`packages/content/test/load.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { caricaLingua, elencaLingue } from '../src/index.ts'

describe('caricaLingua', () => {
  it('elenca le lingue disponibili', async () => {
    expect(await elencaLingue('content')).toContain('en')
  })

  it('restituisce il corpo Markdown insieme al frontmatter', async () => {
    const { catalogo } = await caricaLingua('content', 'en')
    const item = catalogo!.items.get('present-perfect-vs-past-simple')!
    expect(item.title).toBe('Present perfect vs past simple')
    expect(item.corpo).toMatch(/rapporto col/)
    expect(item.corpo).not.toMatch(/^---/)
  })

  it('non riporta errori sui contenuti veri', async () => {
    const { segnalazioni } = await caricaLingua('content', 'en')
    expect(segnalazioni.filter(s => s.gravita === 'errore')).toEqual([])
  })

  it('segnala un file senza frontmatter invece di lanciare', async () => {
    const { segnalazioni } = await caricaLingua('packages/content/test/fixtures/rotto', 'en')
    expect(segnalazioni.some(s => s.gravita === 'errore')).toBe(true)
  })
})
```

Creare anche la fixture `packages/content/test/fixtures/rotto/en/` con `language.yaml` valido, `ids.log` vuoto, `questions/` vuota e `taxonomy/senza-frontmatter.md` contenente solo `# ciao`.

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run load`
Expected: FAIL — il pacchetto non esiste.

- [ ] **Step 3: Implementare**

`packages/content/package.json`:
```json
{
  "name": "@poliglotta/content",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "dependencies": {
    "@poliglotta/core": "*",
    "@poliglotta/schema": "*",
    "yaml": "^2.8.0"
  }
}
```

`packages/content/tsconfig.json`: come quello di `validate` (`types: ["node"]`).

`packages/content/src/load.ts`: il contenuto di `packages/validate/src/load.ts`, con tre modifiche:
1. `Segnalazione`, `errore` e `avviso` sono definiti qui (spostati da `validate/src/report.ts`, che li ri-esporta per non rompere i controlli);
2. `frontmatter()` restituisce `{ dati, corpo }` invece del solo frontmatter;
3. l'item caricato porta `corpo`.

```ts
function frontmatter(testo: string): { dati: unknown; corpo: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(testo)
  if (!m) throw new SyntaxError('manca il frontmatter YAML fra --- e ---')
  return { dati: parse(m[1]!), corpo: testo.slice(m[0].length).trim() }
}
```

E nel ciclo sui file della tassonomia:
```ts
const { dati, corpo } = frontmatter(await readFile(percorso, 'utf8'))
const parsed = SchemaItem.safeParse(dati)
if (!parsed.success) { /* invariato */ }
items.set(parsed.data.slug, { ...(parsed.data as Item), corpo })
```

Aggiungere:
```ts
export async function elencaLingue(radice: string): Promise<string[]> {
  const voci = await readdir(radice, { withFileTypes: true })
  return voci.filter(v => v.isDirectory()).map(v => v.name).sort()
}
```

`packages/content/src/index.ts`:
```ts
export * from './load.ts'
```

`packages/validate/src/report.ts`: togliere le definizioni di `Segnalazione`/`errore`/`avviso` e sostituirle con
```ts
export { avviso, errore, type Segnalazione } from '@poliglotta/content'
```
lasciando `stampa` dov'è.

`packages/validate/src/cli.ts`: importare `caricaLingua` e `elencaLingue` da `@poliglotta/content`, ed eliminare `packages/validate/src/load.ts`.

Aggiungere `@poliglotta/content` alle dipendenze di `validate`, il path in `tsconfig.base.json`, e `tsc -p packages/content` alla catena di `typecheck`.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm install && npm test && npm run typecheck && npm run validate`
Expected: PASS su tutto; il validatore continua a comportarsi identico.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Estrae il caricatore dei contenuti in un pacchetto condiviso"
```

---

### Task 3: Impalcatura Astro e generazione dei pack

**Files:**
- Create: `apps/site/package.json`, `apps/site/astro.config.mjs`, `apps/site/tsconfig.json`, `apps/site/wrangler.toml`
- Create: `apps/site/scripts/genera-pack.ts`
- Test: `apps/site/test/genera-pack.test.ts`

**Interfaces:**
- Produces:
  - `public/packs/<lingua>/index.json` — `{ lingua, items: [{ slug, title, level, category, concepts, prerequisites, domande }] }`, solo item `reviewed`
  - `public/packs/<lingua>/<slug>.pack` — binario, solo domande `reviewed`
  - `generaPack(radiceContenuti: string, destinazione: string): Promise<{ lingue: number; items: number; domande: number }>`

L'indice è leggero apposta: il client lo scarica sempre, i `.pack` solo quando il test li richiede. È ciò che permette all'impianto di reggere quando gli item saranno oltre il migliaio.

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/genera-pack.test.ts`:
```ts
import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { leggiPack } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'

let dest: string

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('generaPack', () => {
  it("scrive un indice con i metadati degli item pubblicati", async () => {
    const indice = JSON.parse(await readFile(join(dest, 'en/index.json'), 'utf8'))
    expect(indice.lingua.code).toBe('en')
    const slugs = indice.items.map((i: { slug: string }) => i.slug)
    expect(slugs).toContain('present-perfect-vs-past-simple')
  })

  it("l'indice non contiene domande, solo quante ce ne sono", async () => {
    const indice = JSON.parse(await readFile(join(dest, 'en/index.json'), 'utf8'))
    expect(JSON.stringify(indice)).not.toMatch(/three times/)
    expect(indice.items[0].domande).toBeGreaterThan(0)
  })

  it('scrive un pack per item, leggibile da core', async () => {
    const dati = await readFile(join(dest, 'en/past-simple.pack'))
    const pack = await leggiPack(new Uint8Array(dati))
    expect(pack.item).toBe('past-simple')
    expect(pack.questions.length).toBeGreaterThan(0)
    expect(pack.questions[0]).toHaveProperty('sol')
  })

  it('nei pack non compare nessuna risposta in chiaro', async () => {
    const dati = await readFile(join(dest, 'en/present-perfect-vs-past-simple.pack'))
    expect(new TextDecoder().decode(dati)).not.toMatch(/participio passato/)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run genera-pack`
Expected: FAIL — lo script non esiste.

- [ ] **Step 3: Implementare**

`apps/site/package.json`:
```json
{
  "name": "@poliglotta/site",
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "node scripts/genera-pack.ts && astro dev",
    "build": "node ../../packages/validate/src/cli.ts ../../content && node scripts/genera-pack.ts && astro build",
    "preview": "astro preview"
  },
  "dependencies": {
    "@poliglotta/content": "*",
    "@poliglotta/core": "*",
    "@astrojs/markdown-remark": "^6.0.0",
    "astro": "^5.0.0",
    "qrcode-generator": "^1.4.4"
  }
}
```

La build **valida prima di costruire**: contenuti incoerenti non arrivano mai in produzione.

`apps/site/astro.config.mjs`:
```js
import { defineConfig } from 'astro/config'

export default defineConfig({
  output: 'static',
  build: { format: 'directory' },
})
```

`apps/site/scripts/genera-pack.ts`:
```ts
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { scriviPack } from '@poliglotta/core'
import { caricaLingua, elencaLingue } from '@poliglotta/content'

export async function generaPack(radiceContenuti: string, destinazione: string) {
  await rm(destinazione, { recursive: true, force: true })
  let items = 0
  let domande = 0
  const lingue = await elencaLingue(radiceContenuti)

  for (const codice of lingue) {
    const { catalogo, segnalazioni } = await caricaLingua(radiceContenuti, codice)
    const errori = segnalazioni.filter(s => s.gravita === 'errore')
    if (!catalogo || errori.length > 0) {
      throw new Error(`contenuti non validi per "${codice}":\n${errori.map(e => `  ${e.dove}: ${e.messaggio}`).join('\n')}`)
    }

    const cartella = join(destinazione, codice)
    await mkdir(cartella, { recursive: true })

    const indice = { lingua: catalogo.lingua, items: [] as unknown[] }

    for (const [slug, item] of catalogo.items) {
      if (item.status !== 'reviewed') continue
      const pool = catalogo.pools.get(slug)
      const pubblicabili = pool?.questions.filter(q => q.status === 'reviewed') ?? []

      indice.items.push({
        slug, title: item.title, level: item.level, category: item.category,
        concepts: item.concepts, prerequisites: item.prerequisites,
        domande: pubblicabili.length,
      })
      items++
      domande += pubblicabili.length

      if (pool) {
        await writeFile(join(cartella, `${slug}.pack`), await scriviPack(pool))
      }
    }

    await writeFile(join(cartella, 'index.json'), JSON.stringify(indice))
  }

  return { lingue: lingue.length, items, domande }
}

// Eseguito direttamente: scrive dentro public/ del sito.
if (import.meta.filename === process.argv[1]) {
  const esito = await generaPack('../../content', 'public/packs')
  console.log(`pack generati: ${esito.items} item, ${esito.domande} domande, ${esito.lingue} lingua/e`)
}
```

`apps/site/wrangler.toml`:
```toml
name = "poliglotta-sito"
compatibility_date = "2026-08-11"
workers_dev = true

[assets]
directory = "dist"
not_found_handling = "404-page"
```

`apps/site/tsconfig.json`: estende `astro/tsconfigs/strict` più i `paths` verso i pacchetti.

Aggiungere `public/packs/` e `apps/site/dist/`, `apps/site/.astro/` al `.gitignore`.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm install && npx vitest run genera-pack`
Expected: PASS, 4 test.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Aggiunge l'impalcatura Astro e la generazione dei pack"
```

---

### Task 4: Progresso locale e save code

Lo stato dello studente sta in `localStorage` **nella stessa stringa** che esce come save code: un solo formato, nessuna possibilità che le due rappresentazioni divergano.

**Files:**
- Create: `apps/site/src/isole/progresso.ts`
- Test: `apps/site/test/progresso.test.ts`

**Interfaces:**
- Produces:
  - `const CHIAVE = 'poliglotta:progresso'`
  - `caricaProgresso(lingua, slugPerId, storage?): Promise<Progresso>` — progresso vuoto se manca o è illeggibile
  - `salvaProgresso(p, idPerSlug, storage?): Promise<string>` — restituisce il save code scritto
  - `registraRisposta(p, slug, idDomanda, corretta): Progresso` — pura, non tocca lo storage
  - `ordinaleDi(idDomanda: string): number`
  - `domandeViste(p: Progresso): Set<number>` per item — helper per `escludi`

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/progresso.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { caricaProgresso, salvaProgresso, registraRisposta, ordinaleDi, CHIAVE } from '../src/isole/progresso.ts'
import type { Progresso } from '@poliglotta/core'

const idPerSlug = new Map([['a', 1], ['b', 2]])
const slugPerId = new Map([[1, 'a'], [2, 'b']])

function finto(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: k => void m.delete(k),
    clear: () => m.clear(),
    key: i => [...m.keys()][i] ?? null,
    get length() { return m.size },
  } as Storage
}

describe('progresso', () => {
  it('parte vuoto quando lo storage è vuoto', async () => {
    const p = await caricaProgresso('en', slugPerId, finto())
    expect(p.items.size).toBe(0)
    expect(p.lingua).toBe('en')
  })

  it('fa il giro completo salvataggio → caricamento', async () => {
    const s = finto()
    let p: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    p = registraRisposta(p, 'a', 'a-0003', true)
    p = registraRisposta(p, 'a', 'a-0004', false)
    await salvaProgresso(p, idPerSlug, s)

    const tornato = await caricaProgresso('en', slugPerId, s)
    expect(tornato.items.get('a')).toEqual({ seen: 2, correct: 1, seenQuestions: [3, 4] })
  })

  it('quello che salva è un save code valido', async () => {
    const s = finto()
    await salvaProgresso({ lingua: 'en', items: new Map([['a', { seen: 1, correct: 1, seenQuestions: [1] }]]), sconosciuti: [] }, idPerSlug, s)
    expect(s.getItem(`${CHIAVE}:en`)).toMatch(/^PGL1\./)
  })

  it('non conta due volte la stessa domanda vista', async () => {
    let p: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    p = registraRisposta(p, 'a', 'a-0003', true)
    p = registraRisposta(p, 'a', 'a-0003', false)
    expect(p.items.get('a')!.seenQuestions).toEqual([3])
    expect(p.items.get('a')!.seen).toBe(2)
    expect(p.items.get('a')!.correct).toBe(1)
  })

  it('riparte da zero se lo storage contiene spazzatura, senza lanciare', async () => {
    const s = finto()
    s.setItem(`${CHIAVE}:en`, 'non-un-codice')
    const p = await caricaProgresso('en', slugPerId, s)
    expect(p.items.size).toBe(0)
  })

  it('estrae l\'ordinale dal suffisso dell\'id', () => {
    expect(ordinaleDi('ppvps-0007')).toBe(7)
    expect(ordinaleDi('pastsimple-0123')).toBe(123)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run progresso`
Expected: FAIL — il file non esiste.

- [ ] **Step 3: Implementare**

`apps/site/src/isole/progresso.ts`:
```ts
import { codificaProgresso, decodificaProgresso, type Progresso } from '@poliglotta/core'

export const CHIAVE = 'poliglotta:progresso'

const magazzino = (s?: Storage): Storage => s ?? globalThis.localStorage

export const ordinaleDi = (idDomanda: string): number =>
  Number.parseInt(idDomanda.slice(idDomanda.lastIndexOf('-') + 1), 10)

export async function caricaProgresso(
  lingua: string,
  slugPerId: Map<number, string>,
  storage?: Storage,
): Promise<Progresso> {
  const vuoto: Progresso = { lingua, items: new Map(), sconosciuti: [] }
  const codice = magazzino(storage).getItem(`${CHIAVE}:${lingua}`)
  if (!codice) return vuoto
  try {
    return await decodificaProgresso(codice, slugPerId)
  } catch {
    // Storage manomesso o formato di una versione futura: si riparte da zero
    // invece di lasciare l'utente con una pagina rotta.
    return vuoto
  }
}

export async function salvaProgresso(
  p: Progresso,
  idPerSlug: Map<string, number>,
  storage?: Storage,
): Promise<string> {
  const codice = await codificaProgresso(p, idPerSlug)
  magazzino(storage).setItem(`${CHIAVE}:${p.lingua}`, codice)
  return codice
}

/** Pura: restituisce un nuovo progresso, non tocca lo storage. */
export function registraRisposta(
  p: Progresso,
  slug: string,
  idDomanda: string,
  corretta: boolean,
): Progresso {
  const precedente = p.items.get(slug) ?? { seen: 0, correct: 0, seenQuestions: [] }
  const ordinale = ordinaleDi(idDomanda)
  const items = new Map(p.items)
  items.set(slug, {
    seen: precedente.seen + 1,
    correct: precedente.correct + (corretta ? 1 : 0),
    seenQuestions: precedente.seenQuestions.includes(ordinale)
      ? precedente.seenQuestions
      : [...precedente.seenQuestions, ordinale].sort((a, b) => a - b),
  })
  return { ...p, items }
}

/** Gli id delle domande già incontrate, nel formato che vuole `componiTest`. */
export function domandeViste(p: Progresso): Set<string> {
  const out = new Set<string>()
  for (const [slug, stato] of p.items) {
    for (const o of stato.seenQuestions) {
      out.add(`${slug}:${o}`)
    }
  }
  return out
}
```

> Nota: `domandeViste` restituisce chiavi `slug:ordinale`, non id di domanda, perché il progresso non conserva i prefissi. Chi la usa converte confrontando con gli id del pool — vedi Task 6.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run progresso`
Expected: PASS, 6 test.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src/isole/progresso.ts apps/site/test/progresso.test.ts
git commit -m "Salva il progresso in localStorage nel formato del save code"
```

---

### Task 5: Scaricare e decodificare i pack

**Files:**
- Create: `apps/site/src/isole/pacchetti.ts`
- Test: `apps/site/test/pacchetti.test.ts`

**Interfaces:**
- Produces:
  - `interface VoceIndice { slug: string; title: string; level: string; category: string; concepts: string[]; prerequisites: string[]; domande: number }`
  - `caricaIndice(lingua: string, fetch?: typeof globalThis.fetch): Promise<{ lingua: PacchettoLingua; items: VoceIndice[] }>`
  - `caricaPacchetti(lingua: string, slugs: string[], fetch?): Promise<Map<string, { questions: DomandaMascherata[] }>>` — con cache in memoria, un `fetch` per slug al massimo
  - `costruisciCatalogoClient(indice, pacchetti): CatalogoPiazzabile<DomandaMascherata>`

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/pacchetti.test.ts`:
```ts
import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { componiTest } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'
import { caricaIndice, caricaPacchetti, costruisciCatalogoClient } from '../src/isole/pacchetti.ts'

let dest: string
let chiamate = 0

/** fetch finto che serve i file generati da disco. */
const fetchFinto = (async (url: string | URL) => {
  chiamate++
  const percorso = join(dest, String(url).replace('/packs/', ''))
  const dati = await readFile(percorso)
  return new Response(new Uint8Array(dati))
}) as unknown as typeof globalThis.fetch

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('pacchetti', () => {
  it("carica l'indice", async () => {
    const indice = await caricaIndice('en', fetchFinto)
    expect(indice.items.length).toBeGreaterThanOrEqual(2)
    expect(indice.lingua.levels.values).toContain('B1')
  })

  it('scarica un pack per slug e lo riusa dalla cache', async () => {
    chiamate = 0
    await caricaPacchetti('en', ['past-simple'], fetchFinto)
    await caricaPacchetti('en', ['past-simple'], fetchFinto)
    expect(chiamate).toBe(1)
  })

  it('col catalogo del client si compone un test vero', async () => {
    const indice = await caricaIndice('en', fetchFinto)
    const slugs = indice.items.map(i => i.slug)
    const pacchetti = await caricaPacchetti('en', slugs, fetchFinto)
    const cat = costruisciCatalogoClient(indice, pacchetti)

    const t = componiTest(cat, { modo: 'fixed', lunghezza: 5, seme: 'x' })
    expect(t).toHaveLength(5)
    expect(t[0]!.domanda).toHaveProperty('sol')
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run pacchetti`
Expected: FAIL — il file non esiste.

- [ ] **Step 3: Implementare**

`apps/site/src/isole/pacchetti.ts`:
```ts
import { leggiPack, type CatalogoPiazzabile, type DomandaMascherata, type Item, type PacchettoLingua } from '@poliglotta/core'

export interface VoceIndice {
  slug: string
  title: string
  level: string
  category: string
  concepts: string[]
  prerequisites: string[]
  domande: number
}

export interface Indice {
  lingua: PacchettoLingua
  items: VoceIndice[]
}

const cache = new Map<string, { questions: DomandaMascherata[] }>()

export async function caricaIndice(lingua: string, f = globalThis.fetch): Promise<Indice> {
  const risposta = await f(`/packs/${lingua}/index.json`)
  return await risposta.json() as Indice
}

export async function caricaPacchetti(
  lingua: string,
  slugs: string[],
  f = globalThis.fetch,
): Promise<Map<string, { questions: DomandaMascherata[] }>> {
  const out = new Map<string, { questions: DomandaMascherata[] }>()
  await Promise.all(slugs.map(async slug => {
    const chiave = `${lingua}/${slug}`
    let pack = cache.get(chiave)
    if (!pack) {
      const risposta = await f(`/packs/${lingua}/${slug}.pack`)
      const letto = await leggiPack(new Uint8Array(await risposta.arrayBuffer()))
      pack = { questions: letto.questions }
      cache.set(chiave, pack)
    }
    out.set(slug, pack)
  }))
  return out
}

/**
 * Il catalogo che il client può costruire: gli item con i loro metadati, e le
 * domande così come le ha, cioè con la soluzione ancora mascherata.
 */
export function costruisciCatalogoClient(
  indice: Indice,
  pacchetti: Map<string, { questions: DomandaMascherata[] }>,
): CatalogoPiazzabile<DomandaMascherata> {
  const items = new Map<string, Item>()
  for (const v of indice.items) {
    items.set(v.slug, {
      slug: v.slug, title: v.title, category: v.category, level: v.level,
      prerequisites: v.prerequisites, concepts: v.concepts,
      common_errors: [], status: 'reviewed',
    })
  }
  return { lingua: indice.lingua, items, pools: pacchetti }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run pacchetti`
Expected: PASS, 3 test.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src/isole/pacchetti.ts apps/site/test/pacchetti.test.ts
git commit -m "Scarica i pack solo quando servono, con cache in memoria"
```

---

### Task 6: La macchina a stati del quiz

Il cuore dell'isola, e l'unico pezzo con logica vera. **Non tocca il DOM**: prende una richiesta, tiene lo stato, risponde a `rispondi()` e `avanti()`. Questo lo rende testabile senza browser.

**Files:**
- Create: `apps/site/src/isole/quiz.ts`
- Test: `apps/site/test/quiz.test.ts`

**Interfaces:**
- Produces:
  - `interface ConfigQuiz { lingua: string; modo: 'placement' | 'fixed' | 'drill' | 'review'; livello?: string; categoria?: string; items?: string[]; lunghezza: number; seme: string }`
  - `interface StatoQuiz { indice: number; totale: number; corrente?: { slug: string; domanda: DomandaMascherata }; ultimoEsito?: Esito & { rispostaData: string | number }; finito: boolean; giuste: number }`
  - `class Quiz { static async avvia(cfg, indice, pacchetti, progresso): Promise<Quiz>; get stato(): StatoQuiz; rispondi(r: string | number): Esito; avanti(): void; get progresso(): Progresso }`

Il quiz aggiorna il progresso in memoria a ogni risposta; chi lo usa decide quando persisterlo.

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/quiz.test.ts`:
```ts
import { describe, it, expect, beforeAll } from 'vitest'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { smaschera } from '@poliglotta/core'
import { generaPack } from '../scripts/genera-pack.ts'
import { caricaIndice, caricaPacchetti } from '../src/isole/pacchetti.ts'
import { Quiz } from '../src/isole/quiz.ts'

let dest: string
const fetchFinto = (async (url: string | URL) =>
  new Response(new Uint8Array(await readFile(join(dest, String(url).replace('/packs/', '')))))
) as unknown as typeof globalThis.fetch

async function nuovoQuiz(lunghezza = 4) {
  const indice = await caricaIndice('en', fetchFinto)
  const pacchetti = await caricaPacchetti('en', indice.items.map(i => i.slug), fetchFinto)
  return Quiz.avvia(
    { lingua: 'en', modo: 'fixed', lunghezza, seme: 'test' },
    indice, pacchetti,
    { lingua: 'en', items: new Map(), sconosciuti: [] },
  )
}

/** La risposta giusta, ricavata smascherando la soluzione. */
function rispostaGiusta(q: { id: string; sol: string }): string | number {
  const sol = smaschera(q.id, q.sol)
  if (sol.type === 'mcq') return sol.answer
  if (sol.type === 'gap') return sol.accept[0]!
  return `${sol.wrong_token}:${sol.accept[0]!}`
}

beforeAll(async () => {
  dest = await mkdtemp(join(tmpdir(), 'poliglotta-'))
  await generaPack('content', dest)
})

describe('Quiz', () => {
  it('parte dalla prima domanda', async () => {
    const q = await nuovoQuiz()
    expect(q.stato.indice).toBe(0)
    expect(q.stato.totale).toBe(4)
    expect(q.stato.corrente).toBeDefined()
    expect(q.stato.finito).toBe(false)
  })

  it('riconosce la risposta giusta e la conta', async () => {
    const q = await nuovoQuiz()
    const esito = q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
    expect(esito.corretto).toBe(true)
    expect(q.stato.giuste).toBe(1)
  })

  it('sulla risposta sbagliata restituisce spiegazione e motivo del distrattore', async () => {
    const q = await nuovoQuiz()
    const domanda = q.stato.corrente!.domanda
    const sol = smaschera(domanda.id, domanda.sol)
    const sbagliata = sol.type === 'mcq' ? (sol.answer + 1) % 2 : 'zzz'
    const esito = q.rispondi(sbagliata)
    expect(esito.corretto).toBe(false)
    expect(esito.spiegazione.length).toBeGreaterThan(0)
    expect(q.stato.giuste).toBe(0)
  })

  it('arriva in fondo e si dichiara finito', async () => {
    const q = await nuovoQuiz(3)
    for (let i = 0; i < 3; i++) {
      q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
      q.avanti()
    }
    expect(q.stato.finito).toBe(true)
    expect(q.stato.corrente).toBeUndefined()
    expect(q.stato.giuste).toBe(3)
  })

  it('accumula il progresso mentre si risponde', async () => {
    const q = await nuovoQuiz(3)
    for (let i = 0; i < 3; i++) {
      q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
      q.avanti()
    }
    const totaleViste = [...q.progresso.items.values()].reduce((s, x) => s + x.seen, 0)
    expect(totaleViste).toBe(3)
  })

  it('non permette di rispondere due volte alla stessa domanda', async () => {
    const q = await nuovoQuiz()
    q.rispondi(rispostaGiusta(q.stato.corrente!.domanda))
    expect(() => q.rispondi(0)).toThrow(/già risposto/)
  })

  it('non consegna domande già viste quando può evitarlo', async () => {
    const indice = await caricaIndice('en', fetchFinto)
    const pacchetti = await caricaPacchetti('en', indice.items.map(i => i.slug), fetchFinto)
    const q1 = await Quiz.avvia({ lingua: 'en', modo: 'fixed', lunghezza: 3, seme: 'a' }, indice, pacchetti, { lingua: 'en', items: new Map(), sconosciuti: [] })
    for (let i = 0; i < 3; i++) { q1.rispondi(rispostaGiusta(q1.stato.corrente!.domanda)); q1.avanti() }

    const q2 = await Quiz.avvia({ lingua: 'en', modo: 'fixed', lunghezza: 3, seme: 'b' }, indice, pacchetti, q1.progresso)
    const primi = new Set<string>()
    let s = q2.stato
    while (!s.finito) { primi.add(s.corrente!.domanda.id); q2.rispondi(0); q2.avanti(); s = q2.stato }
    expect(primi.size).toBe(3)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run quiz`
Expected: FAIL — il file non esiste.

- [ ] **Step 3: Implementare**

`apps/site/src/isole/quiz.ts`:
```ts
import {
  componiTest, correggi, smaschera,
  type DomandaComposta, type DomandaMascherata, type Esito, type Progresso,
} from '@poliglotta/core'
import { costruisciCatalogoClient, type Indice } from './pacchetti.ts'
import { ordinaleDi, registraRisposta } from './progresso.ts'

export interface ConfigQuiz {
  lingua: string
  modo: 'placement' | 'fixed' | 'drill' | 'review'
  livello?: string
  categoria?: string
  items?: string[]
  lunghezza: number
  seme: string
}

export interface StatoQuiz {
  indice: number
  totale: number
  corrente?: { slug: string; domanda: DomandaMascherata }
  ultimoEsito?: Esito & { rispostaData: string | number }
  finito: boolean
  giuste: number
}

export class Quiz {
  #domande: Array<DomandaComposta<DomandaMascherata>>
  #regole
  #indice = 0
  #giuste = 0
  #esito?: Esito & { rispostaData: string | number }
  #progresso: Progresso

  private constructor(domande: Array<DomandaComposta<DomandaMascherata>>, regole: Indice['lingua']['normalization'], progresso: Progresso) {
    this.#domande = domande
    this.#regole = regole
    this.#progresso = progresso
  }

  static async avvia(
    cfg: ConfigQuiz,
    indice: Indice,
    pacchetti: Map<string, { questions: DomandaMascherata[] }>,
    progresso: Progresso,
  ): Promise<Quiz> {
    const cat = costruisciCatalogoClient(indice, pacchetti)

    // Il progresso conserva gli ordinali, non gli id: si ricostruiscono
    // confrontandoli con le domande effettivamente presenti nei pack.
    const escludi = new Set<string>()
    for (const [slug, stato] of progresso.items) {
      const viste = new Set(stato.seenQuestions)
      for (const q of pacchetti.get(slug)?.questions ?? []) {
        if (viste.has(ordinaleDi(q.id))) escludi.add(q.id)
      }
    }

    const domande = componiTest(cat, {
      modo: cfg.modo === 'placement' ? 'fixed' : cfg.modo,
      lunghezza: cfg.lunghezza,
      seme: cfg.seme,
      ambito: {
        ...(cfg.livello ? { livello: cfg.livello } : {}),
        ...(cfg.categoria ? { categoria: cfg.categoria } : {}),
        ...(cfg.items ? { items: cfg.items } : {}),
      },
      escludi,
    })

    return new Quiz(domande, indice.lingua.normalization, progresso)
  }

  get stato(): StatoQuiz {
    const corrente = this.#domande[this.#indice]
    return {
      indice: this.#indice,
      totale: this.#domande.length,
      ...(corrente ? { corrente } : {}),
      ...(this.#esito ? { ultimoEsito: this.#esito } : {}),
      finito: this.#indice >= this.#domande.length,
      giuste: this.#giuste,
    }
  }

  get progresso(): Progresso {
    return this.#progresso
  }

  rispondi(risposta: string | number): Esito {
    if (this.#esito) throw new Error('hai già risposto a questa domanda')
    const corrente = this.#domande[this.#indice]
    if (!corrente) throw new Error('il test è finito')

    const sol = smaschera(corrente.domanda.id, corrente.domanda.sol)
    const esito = correggi(corrente.domanda, sol, risposta, this.#regole)

    if (esito.corretto) this.#giuste++
    this.#esito = { ...esito, rispostaData: risposta }
    this.#progresso = registraRisposta(this.#progresso, corrente.slug, corrente.domanda.id, esito.corretto)
    return esito
  }

  avanti(): void {
    if (!this.#esito) return
    this.#esito = undefined
    this.#indice++
  }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run quiz`
Expected: PASS, 7 test.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src/isole/quiz.ts apps/site/test/quiz.test.ts
git commit -m "Aggiunge la macchina a stati del quiz, indipendente dal DOM"
```

---

### Task 7: Le pagine statiche

**Files:**
- Create: `apps/site/src/layouts/Base.astro`, `apps/site/src/stili/globale.css`
- Create: `apps/site/src/pages/index.astro`, `apps/site/src/pages/en/index.astro`, `apps/site/src/pages/en/[slug].astro`
- Test: `apps/site/test/build.test.ts`

**Interfaces:**
- Consumes: `caricaLingua` da `@poliglotta/content`, `createMarkdownProcessor` da `@astrojs/markdown-remark`
- Produces: pagine HTML statiche. `[slug].astro` usa `getStaticPaths` e pubblica **solo** gli item `reviewed`.

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/build.test.ts`:
```ts
import { describe, it, expect, beforeAll } from 'vitest'
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { promisify } from 'node:util'

const esegui = promisify(execFile)

beforeAll(async () => {
  await esegui('npm', ['run', 'build'], { cwd: 'apps/site', timeout: 180_000 })
}, 200_000)

describe('build del sito', () => {
  it('genera la pagina di teoria di un item', async () => {
    const html = await readFile('apps/site/dist/en/present-perfect-vs-past-simple/index.html', 'utf8')
    expect(html).toContain('Present perfect vs past simple')
    expect(html).toMatch(/rapporto col <strong>presente<\/strong>|<h1|<p>/)
  })

  it('la pagina di teoria non spedisce JavaScript', async () => {
    const html = await readFile('apps/site/dist/en/past-simple/index.html', 'utf8')
    expect(html).not.toMatch(/<script(?![^>]*type="application\/ld\+json")/)
  })

  it('non pubblica le risposte nella pagina di teoria', async () => {
    const html = await readFile('apps/site/dist/en/past-simple/index.html', 'utf8')
    expect(html).not.toContain('pastsimple-0001')
  })

  it('genera la mappa grammaticale con tutti gli item', async () => {
    const html = await readFile('apps/site/dist/en/index.html', 'utf8')
    expect(html).toContain('Past simple')
    expect(html).toContain('Present perfect vs past simple')
  })

  it('copia i pack fra gli asset pubblicati', async () => {
    const file = await readdir('apps/site/dist/packs/en')
    expect(file).toContain('index.json')
    expect(file).toContain('past-simple.pack')
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run build`
Expected: FAIL — le pagine non esistono.

- [ ] **Step 3: Implementare**

`apps/site/src/layouts/Base.astro`:
```astro
---
import '../stili/globale.css'
interface Props { titolo: string; descrizione?: string }
const { titolo, descrizione } = Astro.props
---
<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{titolo} — Poliglotta</title>
    {descrizione && <meta name="description" content={descrizione} />}
  </head>
  <body>
    <header><a href="/">Poliglotta</a></header>
    <main><slot /></main>
  </body>
</html>
```

`apps/site/src/pages/en/[slug].astro`:
```astro
---
import { createMarkdownProcessor } from '@astrojs/markdown-remark'
import { caricaLingua } from '@poliglotta/content'
import Base from '../../layouts/Base.astro'

export async function getStaticPaths() {
  const { catalogo } = await caricaLingua('../../content', 'en')
  const processore = await createMarkdownProcessor({})

  const pagine = []
  for (const [slug, item] of catalogo!.items) {
    if (item.status !== 'reviewed') continue      // le bozze non escono
    const { code } = await processore.render(item.corpo)
    const domande = (catalogo!.pools.get(slug)?.questions ?? [])
      .filter(q => q.status === 'reviewed').length
    pagine.push({ params: { slug }, props: { item, html: code, domande } })
  }
  return pagine
}

const { item, html, domande } = Astro.props
---
<Base titolo={item.title}>
  <article>
    <p class="briciole"><a href="/en/">Mappa grammaticale</a> › {item.category}</p>
    <h1>{item.title}</h1>
    <p class="livello">{item.level}</p>
    <div set:html={html} />

    {item.common_errors.length > 0 && (
      <section class="errori">
        <h2>Errori frequenti</h2>
        <ul>{item.common_errors.map(e => (
          <li><s>{e.wrong}</s> → <strong>{e.right}</strong></li>
        ))}</ul>
      </section>
    )}

    {domande > 0 && (
      <p><a class="pulsante" href={`/en/test/?modo=drill&items=${item.slug}&n=10`}>
        Esercitati su questo ({domande} domande)
      </a></p>
    )}
  </article>
</Base>
```

`apps/site/src/pages/en/index.astro`: carica il catalogo, raggruppa per `category`, ordina per livello secondo `lingua.levels.values`, ed elenca gli item `reviewed` con link alla pagina e conteggio domande.

`apps/site/src/pages/index.astro`: home con i tre punti d'ingresso — piazzamento, mappa, progresso.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run build`
Expected: PASS, 5 test.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src apps/site/test/build.test.ts
git commit -m "Aggiunge le pagine di teoria e la mappa grammaticale"
```

---

### Task 8: L'interfaccia del test

**Files:**
- Create: `apps/site/src/isole/rendi-domanda.ts`, `apps/site/src/isole/rendi-report.ts`, `apps/site/src/pages/en/test.astro`
- Test: `apps/site/test/rendi-domanda.test.ts` (con `happy-dom`)

**Interfaces:**
- Produces:
  - `rendiDomanda(host: HTMLElement, d: DomandaMascherata, alRispondere: (r: string | number) => void): void`
  - `rendiEsito(host: HTMLElement, d: DomandaMascherata, esito: Esito): void`
  - `rendiReport(host: HTMLElement, report: Report, riepilogo: { giuste: number; totale: number }): void`

Ogni tipo di domanda ha il suo comando: la scelta multipla dei pulsanti, il completamento un campo di testo, l'`error-id` una frase con i token cliccabili più un campo per la correzione.

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/rendi-domanda.test.ts` (`// @vitest-environment happy-dom` in cima):
```ts
// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest'
import { rendiDomanda, rendiEsito } from '../src/isole/rendi-domanda.ts'
import type { DomandaMascherata } from '@poliglotta/core'

const scelta = { id: 'x-0001', type: 'mcq', difficulty: 2, tests: 't', prompt: 'I ___ it.', options: ['saw', 'have seen'], status: 'reviewed', reviewed_by: [], sol: '' } as unknown as DomandaMascherata

describe('rendiDomanda', () => {
  it('per la scelta multipla disegna un pulsante per opzione', () => {
    const host = document.createElement('div')
    rendiDomanda(host, scelta, () => {})
    expect(host.querySelectorAll('button[data-opzione]')).toHaveLength(2)
    expect(host.textContent).toContain('I ___ it.')
  })

  it("segnala l'indice scelto quando si clicca", () => {
    const host = document.createElement('div')
    const spia = vi.fn()
    rendiDomanda(host, scelta, spia)
    host.querySelectorAll<HTMLButtonElement>('button[data-opzione]')[1]!.click()
    expect(spia).toHaveBeenCalledWith(1)
  })

  it('per il completamento disegna un campo di testo', () => {
    const host = document.createElement('div')
    const gap = { ...scelta, type: 'gap', options: undefined } as unknown as DomandaMascherata
    rendiDomanda(host, gap, () => {})
    expect(host.querySelector('input[type="text"]')).not.toBeNull()
  })

  it("per l'error-id rende cliccabile ogni parola", () => {
    const host = document.createElement('div')
    const err = { ...scelta, type: 'error-id', prompt: 'I have saw it', options: undefined } as unknown as DomandaMascherata
    rendiDomanda(host, err, () => {})
    expect(host.querySelectorAll('button[data-token]')).toHaveLength(4)
  })

  it("l'esito mostra la spiegazione e, se c'è, il motivo del distrattore", () => {
    const host = document.createElement('div')
    rendiEsito(host, scelta, { corretto: false, attese: ['have seen'], spiegazione: 'perché sì', motivoDistrattore: 'confonde X' })
    expect(host.textContent).toContain('perché sì')
    expect(host.textContent).toContain('confonde X')
    expect(host.textContent).toContain('have seen')
  })
})
```

Aggiungere `happy-dom` alle devDependencies della radice.

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run rendi-domanda`
Expected: FAIL — il file non esiste.

- [ ] **Step 3: Implementare**

`rendi-domanda.ts` costruisce i nodi con `document.createElement` e `textContent` — **mai `innerHTML` con dati delle domande**, che altrimenti sarebbe un'iniezione di HTML da contenuto generato.

`test.astro` legge i parametri dalla query string, carica indice e pack, avvia il `Quiz` e collega i tre renderer. Alla fine del test salva il progresso e mostra il report.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run rendi-domanda`
Expected: PASS, 5 test.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src apps/site/test/rendi-domanda.test.ts package.json
git commit -m "Aggiunge l'interfaccia del test e la resa dei tre tipi di domanda"
```

---

### Task 9: Progresso, save code e importazione

**Files:**
- Create: `apps/site/src/isole/qr.ts`, `apps/site/src/pages/en/progresso.astro`, `apps/site/src/pages/import.astro`
- Test: `apps/site/test/qr.test.ts`

**Interfaces:**
- Produces:
  - `svgQr(testo: string): string` — SVG inline, nessuna richiesta di rete
  - `/en/progresso/` — report, copia negli appunti, download `.pgl`, QR
  - `/import` — legge `location.hash`, valida, chiede conferma, salva

Il QR contiene `https://<origine>/import#<codice>`: il frammento **non viene mai inviato al server** né finisce nei log.

- [ ] **Step 1: Scrivere il test che fallisce**

`apps/site/test/qr.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { svgQr } from '../src/isole/qr.ts'

describe('svgQr', () => {
  it('produce un SVG autonomo', () => {
    const svg = svgQr('https://esempio.it/import#PGL1.abc')
    expect(svg).toMatch(/^<svg/)
    expect(svg).toContain('viewBox')
    expect(svg).not.toMatch(/https?:\/\/[^"]*\.(png|js)/)
  })

  it('regge un save code realistico di 200-400 caratteri', () => {
    const codice = 'PGL1.' + 'aB3-_'.repeat(70)
    expect(() => svgQr(`https://esempio.it/import#${codice}`)).not.toThrow()
  })

  it('cambia disegno se cambia il contenuto', () => {
    expect(svgQr('uno')).not.toBe(svgQr('due'))
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run qr`
Expected: FAIL — il file non esiste.

- [ ] **Step 3: Implementare**

`apps/site/src/isole/qr.ts`:
```ts
import qrcode from 'qrcode-generator'

/** SVG inline: nessuna immagine da scaricare, funziona anche offline. */
export function svgQr(testo: string, margine = 2): string {
  const qr = qrcode(0, 'L')          // versione automatica, correzione bassa:
  qr.addData(testo)                  // il codice è lungo e non si sporca
  qr.make()

  const n = qr.getModuleCount()
  const lato = n + margine * 2
  let percorso = ''
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) percorso += `M${c + margine} ${r + margine}h1v1h-1z`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lato} ${lato}" shape-rendering="crispEdges" role="img" aria-label="Codice QR del progresso"><rect width="${lato}" height="${lato}" fill="#fff"/><path d="${percorso}" fill="#000"/></svg>`
}
```

`progresso.astro`: carica indice e progresso, costruisce il report con `costruisciReport`, mostra forti/deboli/da studiare con i link agli item, e sotto il save code con i tre modi di portarselo via.

`import.astro`: legge `location.hash`, prova a decodificarlo, mostra un riepilogo di **quanti item e quante domande** stanno per essere importati, e salva solo dopo conferma esplicita — sovrascrivere il progresso di qualcuno senza chiedere sarebbe una perdita di dati.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run qr && npm test`
Expected: PASS su tutto.

- [ ] **Step 5: Commit**

```bash
git add apps/site/src apps/site/test/qr.test.ts
git commit -m "Aggiunge la pagina del progresso con save code, QR e importazione"
```

---

### Task 10: Avvio locale e documentazione

**Files:**
- Create: `run_all.sh`
- Modify: `README.md`, `package.json` (script `dev`)

- [ ] **Step 1: Scrivere lo script**

`run_all.sh`:
```bash
#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo " Poliglotta — sito pubblico su http://localhost:4321"
echo " CTRL+C per fermare."
echo "=================================================="

cleanup() { local pids; pids=$(jobs -p); [ -n "$pids" ] && kill $pids 2>/dev/null; exit 0; }
trap cleanup SIGINT SIGTERM EXIT

npm run dev --workspace @poliglotta/site &
wait
```

- [ ] **Step 2: Verificare a mano che il sito giri**

```bash
chmod +x run_all.sh && ./run_all.sh
```
Aprire `http://localhost:4321`, e controllare: la mappa elenca i due item; la pagina di teoria si legge; un drill parte, corregge e mostra la spiegazione; il progresso compare in `/en/progresso/`; il QR si vede; aprendo il link `/import#…` in una finestra anonima il progresso si trasferisce.

- [ ] **Step 3: Aggiornare il README**

Aggiungere la sezione "Far girare il sito" con `./run_all.sh`, e aggiornare il conteggio dei test.

- [ ] **Step 4: Verifica finale**

Run: `npm test && npm run typecheck && npm run validate && npm run build --workspace @poliglotta/site`
Expected: tutto verde.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Aggiunge l'avvio locale e aggiorna la documentazione"
```

---

## Autoverifica del piano

**Copertura dello spec.** §4 (sito come asset statici) → Task 3, 10; §6.2 teoria in Markdown → Task 7; §6.4 pubblica solo `reviewed` → Task 3 (pack e indice), Task 7 (`getStaticPaths`); §8 quattro modalità → Task 6; §8 report → Task 9; §9 save code con copia, file e QR → Task 9; §10 pack offuscati e sharding per item → Task 3, 5.

Restano fuori: §11 pannello admin e §12 coda segnalazioni (piano 3); §13 pipeline di generazione e `wordlist.tsv` (piano 4). Il pulsante «segnala un errore» arriva col piano 3, perché senza la coda in D1 non avrebbe dove scrivere.

**Coerenza dei nomi.** `Indice` e `VoceIndice` sono definiti in `pacchetti.ts` e usati da `quiz.ts` e dalle pagine. `Quiz.avvia` riceve `(cfg, indice, pacchetti, progresso)` nello stesso ordine in tutti i test. `ordinaleDi` è definito in `progresso.ts` e riusato da `quiz.ts`. `DomandaMascherata` e `CatalogoPiazzabile` vengono da `@poliglotta/core`.

**Rischi noti.**
1. `@astrojs/markdown-remark` va installato esplicitamente: è una dipendenza di Astro, ma appoggiarsi a una transitiva è fragile.
2. Il test della build (Task 7) esegue una build vera: è lento (decine di secondi) e ha un timeout esplicito.
3. `componiTest` in modalità `placement` viene chiamato blocco per blocco; il Task 6 lo tratta come `fixed` e la logica adattiva vera resta in `placement.ts`, che la pagina userà quando `modo=placement`.
