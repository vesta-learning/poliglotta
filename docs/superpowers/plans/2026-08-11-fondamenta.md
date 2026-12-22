# Poliglotta — Piano 1: Fondamenta

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Costruire il monorepo, gli schemi dei dati, il registro append-only degli id, il validatore dei contenuti e la libreria `core` con tutta la logica pura (composizione dei test, correzione, padronanza, save code, pack offuscati).

**Architecture:** Monorepo npm workspaces. `packages/core` è TypeScript puro senza DOM né API Cloudflare, quindi gira identico in Node, nel browser e nei Worker; è importato dal sito, dal pannello e dal validatore. `packages/schema` contiene gli schemi Zod (forma dei dati); `packages/validate` è la CLI che verifica i riferimenti incrociati e le regole che Zod non può esprimere.

**Tech Stack:** TypeScript ESM, Node 26, vitest, Zod, yaml. Compressione con `CompressionStream('deflate-raw')` e hash con `crypto.subtle` — entrambi nativi in tutti e tre gli ambienti, zero dipendenze.

## Global Constraints

- **Node ≥ 20**, ESM ovunque (`"type": "module"`). Verificato in ambiente: Node 26.7.0, npm 12.0.2.
- **`packages/core` non importa nulla di specifico di una piattaforma**: niente `node:*`, niente DOM, niente API Cloudflare. Solo API web standard (`CompressionStream`, `crypto.subtle`, `TextEncoder`).
- **Nessuna dipendenza runtime in `core`.** Zod e yaml sono ammessi solo in `schema` e `validate`.
- **TDD**: ogni task scrive prima il test, lo esegue per vederlo fallire, poi implementa.
- **Commit alla fine di ogni task**, in italiano, all'imperativo (come in `sito-personale`).
- Gli id numerici degli item **non cambiano e non si riciclano mai**.
- Le domande hanno id nel formato `<prefisso>-<4 cifre>`, il contatore non torna mai indietro.

## Scostamenti dallo spec, e perché

Quattro dettagli implementativi decisi qui, che rendono lo spec più semplice senza cambiarne la sostanza:

1. **Niente CBOR per i pack.** JSON + `deflate-raw` ottiene già sia la compattezza sia l'illeggibilità. CBOR aggiungerebbe una dipendenza per un guadagno marginale.
2. **I pack sono file binari `.pack`**, non base64: si scaricano con `arrayBuffer()`. Il base64url resta solo per il save code, che dev'essere una stringa.
3. **Il mascheramento usa un keystream sincrono non crittografico** (FNV-1a + xorshift32) invece di SHA-256. Lo spec dichiara esplicitamente che è «un dosso, non una serratura»: una funzione sincrona tiene `core` più semplice e non promette una sicurezza che non c'è.
4. **Gli ordinali delle domande nel save code derivano dal suffisso numerico del loro id**, garantito stabile da un contatore `next_id` nel file del pool. Evita un secondo registro di id parallelo a `ids.log`.

## Struttura dei file

```
poliglotta/
├── package.json                  workspaces, script comuni
├── tsconfig.base.json
├── vitest.config.ts
├── packages/
│   ├── core/
│   │   ├── package.json
│   │   ├── src/
│   │   │   ├── types.ts          tipi condivisi, nessuna logica
│   │   │   ├── bytes.ts          varint, crc32, base64url, deflate
│   │   │   ├── rng.ts            PRNG deterministico da seme
│   │   │   ├── ids.ts            lettura e catena di ids.log
│   │   │   ├── savecode.ts       codifica e decodifica del progresso
│   │   │   ├── pack.ts           mascheramento e (de)serializzazione pack
│   │   │   ├── grade.ts          normalizzazione e correzione
│   │   │   ├── mastery.ts        padronanza, aggregazioni, suggerimenti
│   │   │   ├── compose.ts        composizione dei test
│   │   │   ├── placement.ts      logica adattiva a blocchi
│   │   │   └── index.ts          superficie pubblica
│   │   └── test/                 un file per modulo
│   ├── schema/
│   │   ├── package.json
│   │   └── src/index.ts          schemi Zod
│   └── validate/
│       ├── package.json
│       └── src/
│           ├── cli.ts            punto d'ingresso
│           ├── load.ts           lettura di content/ da disco
│           ├── checks/
│           │   ├── ids.ts        append-only, catena, unicità
│           │   ├── refs.ts       riferimenti incrociati
│           │   └── quality.ts    euristiche anti-fuffa
│           └── report.ts         formattazione degli esiti
└── content/en/                   dati di esempio, il contenuto vero è nel piano 4
```

Un file per responsabilità: ogni modulo di `core` sta sotto le ~150 righe e ha il suo file di test corrispondente.

---

### Task 1: Impalcatura del monorepo

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `vitest.config.ts`
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/index.ts`
- Test: `packages/core/test/smoke.test.ts`

**Interfaces:**
- Consumes: niente
- Produces: `npm test` esegue vitest su tutti i workspace; `npm run typecheck` esegue `tsc --noEmit`.

- [ ] **Step 1: Scrivere il test che fallisce**

`packages/core/test/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { VERSION } from '../src/index.js'

describe('core', () => {
  it('espone la versione del formato dati', () => {
    expect(VERSION).toBe(1)
  })
})
```

- [ ] **Step 2: Eseguire il test per verificare che fallisca**

Run: `npm test`
Expected: FAIL — non esiste né `vitest` né `src/index.ts`.

- [ ] **Step 3: Creare l'impalcatura**

`package.json` alla radice:
```json
{
  "name": "poliglotta",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit -p tsconfig.base.json",
    "validate": "node --experimental-strip-types packages/validate/src/cli.ts content"
  },
  "devDependencies": {
    "typescript": "^5.9.0",
    "vitest": "^3.2.0",
    "zod": "^4.0.0",
    "yaml": "^2.8.0"
  }
}
```

`tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noEmit": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "lib": ["ES2023", "DOM"]
  },
  "include": ["packages/*/src/**/*.ts", "packages/*/test/**/*.ts"]
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['packages/*/test/**/*.test.ts'] },
})
```

`packages/core/package.json`:
```json
{
  "name": "@poliglotta/core",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" }
}
```

`packages/core/src/index.ts`:
```ts
/** Versione del formato dati serializzato (save code e pack). */
export const VERSION = 1
```

- [ ] **Step 4: Eseguire i test per verificare che passino**

Run: `npm install && npm test`
Expected: PASS, 1 test.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Imposta il monorepo con vitest e il pacchetto core"
```

---

### Task 2: Primitive binarie — varint, CRC32, base64url, deflate

**Files:**
- Create: `packages/core/src/bytes.ts`
- Test: `packages/core/test/bytes.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `class ByteWriter { u8(n: number): void; varint(n: number): void; bytes(b: Uint8Array): void; finish(): Uint8Array }`
  - `class ByteReader { constructor(b: Uint8Array); u8(): number; varint(): number; bytes(n: number): Uint8Array; get done(): boolean }`
  - `crc32(data: Uint8Array): number`
  - `toBase64Url(data: Uint8Array): string`
  - `fromBase64Url(s: string): Uint8Array`
  - `deflate(data: Uint8Array): Promise<Uint8Array>`
  - `inflate(data: Uint8Array): Promise<Uint8Array>`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/bytes.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import {
  ByteWriter, ByteReader, crc32, toBase64Url, fromBase64Url, deflate, inflate,
} from '../src/bytes.js'

describe('varint', () => {
  it('fa il round-trip su valori a più byte', () => {
    const w = new ByteWriter()
    const valori = [0, 1, 127, 128, 300, 16383, 16384, 2 ** 31]
    for (const v of valori) w.varint(v)
    const r = new ByteReader(w.finish())
    expect(valori.map(() => r.varint())).toEqual(valori)
    expect(r.done).toBe(true)
  })

  it('usa un byte solo sotto 128', () => {
    const w = new ByteWriter()
    w.varint(127)
    expect(w.finish().length).toBe(1)
  })

  it('rifiuta i negativi', () => {
    expect(() => new ByteWriter().varint(-1)).toThrow()
  })
})

describe('crc32', () => {
  it('corrisponde al valore noto per "123456789"', () => {
    expect(crc32(new TextEncoder().encode('123456789')) >>> 0).toBe(0xcbf43926)
  })

  it('cambia se cambia un byte', () => {
    const a = crc32(new Uint8Array([1, 2, 3]))
    const b = crc32(new Uint8Array([1, 2, 4]))
    expect(a).not.toBe(b)
  })
})

describe('base64url', () => {
  it('fa il round-trip e non produce +, / o =', () => {
    const dati = new Uint8Array(256).map((_, i) => (i * 7) % 256)
    const s = toBase64Url(dati)
    expect(s).not.toMatch(/[+/=]/)
    expect(fromBase64Url(s)).toEqual(dati)
  })
})

describe('deflate', () => {
  it('fa il round-trip', async () => {
    const dati = new TextEncoder().encode('ripetuto '.repeat(100))
    expect(await inflate(await deflate(dati))).toEqual(dati)
  })

  it('comprime davvero il testo ripetitivo', async () => {
    const dati = new TextEncoder().encode('ripetuto '.repeat(100))
    expect((await deflate(dati)).length).toBeLessThan(dati.length / 4)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- bytes`
Expected: FAIL — `bytes.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/bytes.ts`:
```ts
/** Scrittore di byte con varint LEB128 senza segno. */
export class ByteWriter {
  #out: number[] = []

  u8(n: number): void {
    this.#out.push(n & 0xff)
  }

  varint(n: number): void {
    if (!Number.isInteger(n) || n < 0) throw new RangeError(`varint richiede un intero non negativo, ricevuto ${n}`)
    let v = n
    while (v >= 0x80) {
      this.#out.push((v & 0x7f) | 0x80)
      v = Math.floor(v / 128)
    }
    this.#out.push(v)
  }

  bytes(b: Uint8Array): void {
    for (const x of b) this.#out.push(x)
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.#out)
  }
}

export class ByteReader {
  #buf: Uint8Array
  #pos = 0

  constructor(buf: Uint8Array) {
    this.#buf = buf
  }

  get done(): boolean {
    return this.#pos >= this.#buf.length
  }

  u8(): number {
    if (this.done) throw new RangeError('lettura oltre la fine del buffer')
    return this.#buf[this.#pos++]!
  }

  varint(): number {
    let risultato = 0
    let scala = 1
    for (;;) {
      const b = this.u8()
      risultato += (b & 0x7f) * scala
      if ((b & 0x80) === 0) return risultato
      scala *= 128
    }
  }

  bytes(n: number): Uint8Array {
    if (this.#pos + n > this.#buf.length) throw new RangeError('lettura oltre la fine del buffer')
    const slice = this.#buf.subarray(this.#pos, this.#pos + n)
    this.#pos += n
    return slice
  }
}

const TABELLA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (const b of data) c = TABELLA_CRC[(c ^ b) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export function toBase64Url(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i < data.length; i += 3) {
    const a = data[i]!, b = data[i + 1], c = data[i + 2]
    s += ALFABETO[a >> 2]! + ALFABETO[((a & 3) << 4) | ((b ?? 0) >> 4)]!
    if (b === undefined) break
    s += ALFABETO[((b & 15) << 2) | ((c ?? 0) >> 6)]!
    if (c === undefined) break
    s += ALFABETO[c & 63]!
  }
  return s
}

export function fromBase64Url(s: string): Uint8Array {
  const out: number[] = []
  let acc = 0
  let bit = 0
  for (const ch of s) {
    const v = ALFABETO.indexOf(ch)
    if (v < 0) throw new SyntaxError(`carattere non valido in base64url: ${ch}`)
    acc = (acc << 6) | v
    bit += 6
    if (bit >= 8) {
      bit -= 8
      out.push((acc >> bit) & 0xff)
    }
  }
  return Uint8Array.from(out)
}

async function attraversa(data: Uint8Array, s: ReadableWritablePair<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(s)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export const deflate = (data: Uint8Array): Promise<Uint8Array> =>
  attraversa(data, new CompressionStream('deflate-raw'))

export const inflate = (data: Uint8Array): Promise<Uint8Array> =>
  attraversa(data, new DecompressionStream('deflate-raw'))
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- bytes`
Expected: PASS, 8 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/bytes.ts packages/core/test/bytes.test.ts
git commit -m "Aggiunge le primitive binarie: varint, CRC32, base64url e deflate"
```

---

### Task 3: PRNG deterministico

**Files:**
- Create: `packages/core/src/rng.ts`
- Test: `packages/core/test/rng.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `function hashString(s: string): number` — FNV-1a a 32 bit, usato anche dal mascheramento in `pack.ts`
  - `class Rng { constructor(seed: string | number); next(): number; int(max: number): number; shuffle<T>(a: readonly T[]): T[]; pick<T>(a: readonly T[]): T }`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/rng.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { Rng, hashString } from '../src/rng.js'

describe('hashString', () => {
  it('è stabile e distingue stringhe simili', () => {
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
  })
})

describe('Rng', () => {
  it('dà la stessa sequenza a parità di seme', () => {
    const a = Array.from({ length: 20 }, () => new Rng('seme').next())
    const b = Array.from({ length: 20 }, () => new Rng('seme').next())
    expect(a[0]).toBe(b[0])
    expect(new Rng('seme').shuffle([1, 2, 3, 4, 5])).toEqual(new Rng('seme').shuffle([1, 2, 3, 4, 5]))
  })

  it('dà sequenze diverse a semi diversi', () => {
    expect(new Rng('a').shuffle([1, 2, 3, 4, 5, 6, 7, 8]))
      .not.toEqual(new Rng('b').shuffle([1, 2, 3, 4, 5, 6, 7, 8]))
  })

  it('produce valori in [0,1)', () => {
    const r = new Rng(42)
    for (let i = 0; i < 1000; i++) {
      const v = r.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('int(max) resta nell'intervallo e li copre tutti', () => {
    const r = new Rng('x')
    const visti = new Set<number>()
    for (let i = 0; i < 500; i++) {
      const v = r.int(5)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(5)
      visti.add(v)
    }
    expect(visti.size).toBe(5)
  })

  it('shuffle non altera l'array originale e ne conserva gli elementi', () => {
    const originale = [1, 2, 3, 4, 5]
    const mescolato = new Rng('s').shuffle(originale)
    expect(originale).toEqual([1, 2, 3, 4, 5])
    expect([...mescolato].sort()).toEqual([1, 2, 3, 4, 5])
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- rng`
Expected: FAIL — `rng.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/rng.ts`:
```ts
/** FNV-1a a 32 bit. Non crittografico: serve a derivare semi e keystream. */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Generatore mulberry32: deterministico dato il seme, veloce, sufficiente
 * per mescolare domande. Non usarlo per scopi crittografici.
 */
export class Rng {
  #stato: number

  constructor(seed: string | number) {
    this.#stato = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) || 1
  }

  next(): number {
    this.#stato = (this.#stato + 0x6d2b79f5) >>> 0
    let t = this.#stato
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  int(max: number): number {
    return Math.floor(this.next() * max)
  }

  shuffle<T>(a: readonly T[]): T[] {
    const out = [...a]
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      ;[out[i], out[j]] = [out[j]!, out[i]!]
    }
    return out
  }

  pick<T>(a: readonly T[]): T {
    if (a.length === 0) throw new RangeError('pick su array vuoto')
    return a[this.int(a.length)]!
  }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- rng`
Expected: PASS, 6 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/rng.ts packages/core/test/rng.test.ts
git commit -m "Aggiunge il generatore pseudocasuale deterministico"
```

---

### Task 4: Tipi condivisi

**Files:**
- Create: `packages/core/src/types.ts`
- Test: nessuno (solo dichiarazioni di tipo; la verifica è `npm run typecheck`)

**Interfaces:**
- Consumes: niente
- Produces: i tipi usati da tutti i moduli successivi.

- [ ] **Step 1: Scrivere i tipi**

`packages/core/src/types.ts`:
```ts
export type Livello = string
export type Slug = string
export type IdDomanda = string

export interface PacchettoLingua {
  code: string
  name: Record<string, string>
  direction: 'ltr' | 'rtl'
  scripts: string[]
  levels: { system: string; values: Livello[] }
  features: { readings: boolean; transliteration: boolean }
  normalization: RegolaNormalizzazione[]
}

export type RegolaNormalizzazione = 'case' | 'apostrophes' | 'contractions-en' | 'punctuation'

export interface ErroreComune {
  wrong: string
  right: string
  why: string
}

export interface Item {
  slug: Slug
  title: string
  category: string
  level: Livello
  prerequisites: Slug[]
  concepts: string[]
  common_errors: ErroreComune[]
  status: 'draft' | 'reviewed'
}

interface DomandaBase {
  id: IdDomanda
  difficulty: 1 | 2 | 3 | 4 | 5
  tests: string
  prompt: string
  explanation: string
  status: 'draft' | 'reviewed'
  reviewed_by: string[]
}

export interface DomandaScelta extends DomandaBase {
  type: 'mcq'
  options: string[]
  answer: number
  distractors: Record<string, string>
}

export interface DomandaCompletamento extends DomandaBase {
  type: 'gap'
  accept: string[]
}

export interface DomandaErrore extends DomandaBase {
  type: 'error-id'
  /** Indice del token errato in `prompt.split(/\s+/)`. */
  wrong_token: number
  accept: string[]
}

export type Domanda = DomandaScelta | DomandaCompletamento | DomandaErrore

/** La parte di domanda che il mascheramento nasconde al client. */
export type Soluzione =
  | { type: 'mcq'; answer: number; distractors: Record<string, string>; explanation: string }
  | { type: 'gap'; accept: string[]; explanation: string }
  | { type: 'error-id'; wrong_token: number; accept: string[]; explanation: string }

/** Domanda come viaggia nel pack: senza soluzione in chiaro. */
export type DomandaMascherata = Omit<Domanda, keyof Soluzione | 'explanation'> & { sol: string }

export interface Pool {
  item: Slug
  next_id: number
  questions: Domanda[]
}

/** Vista in memoria di tutto il contenuto di una lingua. */
export interface Catalogo {
  lingua: PacchettoLingua
  items: Map<Slug, Item>
  pools: Map<Slug, Pool>
  idPerSlug: Map<Slug, number>
  slugPerId: Map<number, Slug>
}

export interface StatoItem {
  seen: number
  correct: number
  /** Ordinali (suffisso numerico dell'id) delle domande già incontrate. */
  seenQuestions: number[]
}

export interface Progresso {
  lingua: string
  items: Map<Slug, StatoItem>
  /** Voci il cui id non è noto a questa build: conservate, non scartate. */
  sconosciuti: Array<{ id: number } & StatoItem>
}
```

- [ ] **Step 2: Verificare che compili**

Run: `npm run typecheck`
Expected: nessun errore.

- [ ] **Step 3: Commit**

```bash
git add packages/core/src/types.ts
git commit -m "Definisce i tipi condivisi del dominio"
```

---

### Task 5: Lettura del registro degli id

**Files:**
- Create: `packages/core/src/ids.ts`
- Test: `packages/core/test/ids.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `interface VoceId { seq: number; op: 'assign' | 'retire'; slug: string; id: number; at: string; by: string; prev: string; hash: string }`
  - `function serializzaVoce(v: Omit<VoceId, 'hash'>): string` — serializzazione canonica a chiavi ordinate
  - `async function calcolaHash(v: Omit<VoceId, 'hash'>): Promise<string>` — sha256 esadecimale
  - `function leggiRegistro(testo: string): VoceId[]`
  - `async function verificaCatena(voci: VoceId[]): Promise<string[]>` — elenco degli errori, vuoto se integro
  - `function costruisciMappe(voci: VoceId[]): { idPerSlug: Map<string, number>; slugPerId: Map<number, string>; ritirati: Set<number>; prossimoId: number }`
  - `async function aggiungiVoce(voci: VoceId[], nuova: { op: 'assign' | 'retire'; slug: string; at: string; by: string }): Promise<VoceId>`
  - `const HASH_INIZIALE = '0'.repeat(64)`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/ids.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import {
  leggiRegistro, verificaCatena, costruisciMappe, aggiungiVoce, calcolaHash, HASH_INIZIALE,
} from '../src/ids.js'

async function registroDiProva() {
  let voci: Awaited<ReturnType<typeof aggiungiVoce>>[] = []
  for (const slug of ['past-simple', 'present-perfect', 'third-conditional']) {
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug, at: '2026-08-11', by: 'ribben' })]
  }
  return voci
}

describe('registro degli id', () => {
  it('assegna id progressivi a partire da 1', async () => {
    const voci = await registroDiProva()
    expect(voci.map(v => v.id)).toEqual([1, 2, 3])
    expect(voci.map(v => v.seq)).toEqual([1, 2, 3])
    expect(voci[0]!.prev).toBe(HASH_INIZIALE)
    expect(voci[1]!.prev).toBe(voci[0]!.hash)
  })

  it('accetta una catena integra', async () => {
    expect(await verificaCatena(await registroDiProva())).toEqual([])
  })

  it('rileva la manomissione di una voce passata', async () => {
    const voci = await registroDiProva()
    voci[0] = { ...voci[0]!, slug: 'manomesso' }
    const errori = await verificaCatena(voci)
    expect(errori.length).toBeGreaterThan(0)
    expect(errori.join(' ')).toMatch(/hash/i)
  })

  it('rileva una voce eliminata dal mezzo', async () => {
    const voci = await registroDiProva()
    const errori = await verificaCatena([voci[0]!, voci[2]!])
    expect(errori.length).toBeGreaterThan(0)
  })

  it('non riassegna mai un id ritirato', async () => {
    let voci = await registroDiProva()
    voci = [...voci, await aggiungiVoce(voci, { op: 'retire', slug: 'past-simple', at: '2026-09-01', by: 'ribben' })]
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug: 'nuovo', at: '2026-09-02', by: 'ribben' })]
    const mappe = costruisciMappe(voci)
    expect(mappe.ritirati.has(1)).toBe(true)
    expect(voci.at(-1)!.id).toBe(4)
    expect(mappe.idPerSlug.get('past-simple')).toBeUndefined()
    expect(mappe.slugPerId.get(1)).toBeUndefined()
  })

  it('rifiuta di riassegnare uno slug già attivo', async () => {
    const voci = await registroDiProva()
    await expect(
      aggiungiVoce(voci, { op: 'assign', slug: 'past-simple', at: '2026-09-01', by: 'x' }),
    ).rejects.toThrow(/già assegnato/)
  })

  it('rifiuta di ritirare uno slug non assegnato', async () => {
    const voci = await registroDiProva()
    await expect(
      aggiungiVoce(voci, { op: 'retire', slug: 'inesistente', at: '2026-09-01', by: 'x' }),
    ).rejects.toThrow(/non assegnato/)
  })

  it('fa il round-trip attraverso il testo JSONL', async () => {
    const voci = await registroDiProva()
    const testo = voci.map(v => JSON.stringify(v)).join('\n') + '\n'
    expect(leggiRegistro(testo)).toEqual(voci)
  })

  it('l'hash dipende da ogni campo', async () => {
    const base = { seq: 1, op: 'assign' as const, slug: 'a', id: 1, at: '2026-01-01', by: 'x', prev: HASH_INIZIALE }
    const h = await calcolaHash(base)
    expect(await calcolaHash({ ...base, slug: 'b' })).not.toBe(h)
    expect(await calcolaHash({ ...base, id: 2 })).not.toBe(h)
    expect(await calcolaHash({ ...base, by: 'y' })).not.toBe(h)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- ids`
Expected: FAIL — `ids.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/ids.ts`:
```ts
export interface VoceId {
  seq: number
  op: 'assign' | 'retire'
  slug: string
  id: number
  at: string
  by: string
  prev: string
  hash: string
}

export const HASH_INIZIALE = '0'.repeat(64)

/** Serializzazione canonica: ordine dei campi fisso, così l'hash è riproducibile. */
export function serializzaVoce(v: Omit<VoceId, 'hash'>): string {
  return JSON.stringify([v.seq, v.op, v.slug, v.id, v.at, v.by, v.prev])
}

export async function calcolaHash(v: Omit<VoceId, 'hash'>): Promise<string> {
  const dati = new TextEncoder().encode(v.prev + serializzaVoce(v))
  const digest = await crypto.subtle.digest('SHA-256', dati)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function leggiRegistro(testo: string): VoceId[] {
  return testo
    .split('\n')
    .map(r => r.trim())
    .filter(r => r.length > 0)
    .map((riga, i) => {
      try {
        return JSON.parse(riga) as VoceId
      } catch {
        throw new SyntaxError(`riga ${i + 1} di ids.log non è JSON valido`)
      }
    })
}

export async function verificaCatena(voci: VoceId[]): Promise<string[]> {
  const errori: string[] = []
  let atteso = HASH_INIZIALE
  for (const [i, v] of voci.entries()) {
    const posizione = `voce ${i + 1} (${v.slug})`
    if (v.seq !== i + 1) errori.push(`${posizione}: seq è ${v.seq}, atteso ${i + 1}`)
    if (v.prev !== atteso) errori.push(`${posizione}: prev non corrisponde all'hash della voce precedente`)
    const { hash: _, ...senzaHash } = v
    const calcolato = await calcolaHash(senzaHash)
    if (calcolato !== v.hash) errori.push(`${posizione}: hash non valido — la voce è stata modificata dopo la scrittura`)
    atteso = v.hash
  }
  return errori
}

export function costruisciMappe(voci: VoceId[]) {
  const idPerSlug = new Map<string, number>()
  const slugPerId = new Map<number, string>()
  const ritirati = new Set<number>()
  let massimo = 0
  for (const v of voci) {
    massimo = Math.max(massimo, v.id)
    if (v.op === 'assign') {
      idPerSlug.set(v.slug, v.id)
      slugPerId.set(v.id, v.slug)
    } else {
      idPerSlug.delete(v.slug)
      slugPerId.delete(v.id)
      ritirati.add(v.id)
    }
  }
  return { idPerSlug, slugPerId, ritirati, prossimoId: massimo + 1 }
}

export async function aggiungiVoce(
  voci: VoceId[],
  nuova: { op: 'assign' | 'retire'; slug: string; at: string; by: string },
): Promise<VoceId> {
  const { idPerSlug, prossimoId } = costruisciMappe(voci)
  const esistente = idPerSlug.get(nuova.slug)

  if (nuova.op === 'assign' && esistente !== undefined) {
    throw new Error(`lo slug "${nuova.slug}" è già assegnato all'id ${esistente}`)
  }
  if (nuova.op === 'retire' && esistente === undefined) {
    throw new Error(`lo slug "${nuova.slug}" non è assegnato: non si può ritirare`)
  }

  const senzaHash = {
    seq: voci.length + 1,
    op: nuova.op,
    slug: nuova.slug,
    id: nuova.op === 'assign' ? prossimoId : esistente!,
    at: nuova.at,
    by: nuova.by,
    prev: voci.at(-1)?.hash ?? HASH_INIZIALE,
  }
  return { ...senzaHash, hash: await calcolaHash(senzaHash) }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- ids`
Expected: PASS, 9 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/ids.ts packages/core/test/ids.test.ts
git commit -m "Aggiunge la lettura e la verifica del registro append-only degli id"
```

---

### Task 6: Save code

**Files:**
- Create: `packages/core/src/savecode.ts`
- Test: `packages/core/test/savecode.test.ts`

**Interfaces:**
- Consumes: `ByteWriter`, `ByteReader`, `crc32`, `toBase64Url`, `fromBase64Url`, `deflate`, `inflate` da `bytes.ts`; `Progresso`, `StatoItem` da `types.ts`
- Produces:
  - `const PREFISSO_SAVE = 'PGL1.'`
  - `async function codificaProgresso(p: Progresso, idPerSlug: Map<string, number>): Promise<string>`
  - `async function decodificaProgresso(codice: string, slugPerId: Map<number, string>): Promise<Progresso>`

Formato del payload prima della compressione:
```
u8      versione (= 1)
varint  lunghezza del codice lingua, poi quei byte ASCII
varint  numero di item
  per item, ordinati per id crescente:
    varint  id - idPrecedente          (delta, il primo rispetto a 0)
    varint  viste
    varint  giuste
    varint  numero di domande viste
      varint  ordinale - ordinalePrecedente
u32 LE  crc32 di tutto ciò che precede
```

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/savecode.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { codificaProgresso, decodificaProgresso, PREFISSO_SAVE } from '../src/savecode.js'
import { Rng } from '../src/rng.js'
import type { Progresso } from '../src/types.js'

const idPerSlug = new Map([['a', 1], ['b', 2], ['c', 7]])
const slugPerId = new Map([[1, 'a'], [2, 'b'], [7, 'c']])

const esempio: Progresso = {
  lingua: 'en',
  items: new Map([
    ['a', { seen: 12, correct: 9, seenQuestions: [1, 2, 5, 40] }],
    ['c', { seen: 3, correct: 0, seenQuestions: [7] }],
  ]),
  sconosciuti: [],
}

describe('save code', () => {
  it('fa il round-trip', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    expect(codice.startsWith(PREFISSO_SAVE)).toBe(true)
    const tornato = await decodificaProgresso(codice, slugPerId)
    expect(tornato.lingua).toBe('en')
    expect(tornato.items.get('a')).toEqual(esempio.items.get('a'))
    expect(tornato.items.get('c')).toEqual(esempio.items.get('c'))
    expect(tornato.items.size).toBe(2)
  })

  it('produce un codice compatto per uno studente realistico', async () => {
    const rng = new Rng('realistico')
    const items = new Map<string, { seen: number; correct: number; seenQuestions: number[] }>()
    const id = new Map<string, number>()
    for (let i = 1; i <= 20; i++) {
      const slug = `item-${i}`
      id.set(slug, i)
      const viste = 8 + rng.int(6)
      items.set(slug, {
        seen: viste,
        correct: rng.int(viste + 1),
        seenQuestions: [...new Set(Array.from({ length: viste }, () => 1 + rng.int(25)))].sort((x, y) => x - y),
      })
    }
    const codice = await codificaProgresso({ lingua: 'en', items, sconosciuti: [] }, id)
    expect(codice.length).toBeLessThan(600)
  })

  it('non usa caratteri che si rompono in un URL', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    expect(encodeURIComponent(codice)).toBe(codice)
  })

  it('rifiuta un codice corrotto', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    const corrotto = codice.slice(0, -4) + (codice.at(-4) === 'A' ? 'B' : 'A') + codice.slice(-3)
    await expect(decodificaProgresso(corrotto, slugPerId)).rejects.toThrow()
  })

  it('rifiuta un prefisso sconosciuto', async () => {
    await expect(decodificaProgresso('PGL9.abcd', slugPerId)).rejects.toThrow(/formato/i)
  })

  it('conserva gli item il cui id non è noto a questa build', async () => {
    const codice = await codificaProgresso(esempio, idPerSlug)
    const buildVecchia = new Map([[1, 'a']])           // non conosce il 7
    const tornato = await decodificaProgresso(codice, buildVecchia)
    expect(tornato.items.size).toBe(1)
    expect(tornato.sconosciuti).toEqual([{ id: 7, seen: 3, correct: 0, seenQuestions: [7] }])

    // e ricodificando non si perde nulla
    const rifatto = await codificaProgresso(tornato, new Map([['a', 1]]))
    const finale = await decodificaProgresso(rifatto, slugPerId)
    expect(finale.items.get('c')).toEqual({ seen: 3, correct: 0, seenQuestions: [7] })
  })

  it('gestisce il progresso vuoto', async () => {
    const vuoto: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    const tornato = await decodificaProgresso(await codificaProgresso(vuoto, idPerSlug), slugPerId)
    expect(tornato.items.size).toBe(0)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- savecode`
Expected: FAIL — `savecode.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/savecode.ts`:
```ts
import { ByteReader, ByteWriter, crc32, deflate, fromBase64Url, inflate, toBase64Url } from './bytes.js'
import type { Progresso, StatoItem } from './types.js'

export const PREFISSO_SAVE = 'PGL1.'
const VERSIONE_FORMATO = 1

export async function codificaProgresso(p: Progresso, idPerSlug: Map<string, number>): Promise<string> {
  const voci: Array<{ id: number } & StatoItem> = [...p.sconosciuti]
  for (const [slug, stato] of p.items) {
    const id = idPerSlug.get(slug)
    if (id === undefined) continue      // item ritirato: si lascia cadere
    voci.push({ id, ...stato })
  }
  voci.sort((a, b) => a.id - b.id)

  const w = new ByteWriter()
  w.u8(VERSIONE_FORMATO)
  const lingua = new TextEncoder().encode(p.lingua)
  w.varint(lingua.length)
  w.bytes(lingua)
  w.varint(voci.length)

  let idPrecedente = 0
  for (const v of voci) {
    w.varint(v.id - idPrecedente)
    idPrecedente = v.id
    w.varint(v.seen)
    w.varint(v.correct)
    const ordinali = [...v.seenQuestions].sort((a, b) => a - b)
    w.varint(ordinali.length)
    let ordinalePrecedente = 0
    for (const o of ordinali) {
      w.varint(o - ordinalePrecedente)
      ordinalePrecedente = o
    }
  }

  const corpo = w.finish()
  const conCrc = new Uint8Array(corpo.length + 4)
  conCrc.set(corpo)
  new DataView(conCrc.buffer).setUint32(corpo.length, crc32(corpo), true)

  return PREFISSO_SAVE + toBase64Url(await deflate(conCrc))
}

export async function decodificaProgresso(codice: string, slugPerId: Map<number, string>): Promise<Progresso> {
  const pulito = codice.trim()
  if (!pulito.startsWith(PREFISSO_SAVE)) {
    throw new SyntaxError('formato del codice non riconosciuto: manca il prefisso PGL1.')
  }

  let dati: Uint8Array
  try {
    dati = await inflate(fromBase64Url(pulito.slice(PREFISSO_SAVE.length)))
  } catch {
    throw new SyntaxError('codice illeggibile: potrebbe essere stato troncato durante la copia')
  }
  if (dati.length < 5) throw new SyntaxError('codice troppo corto per essere valido')

  const corpo = dati.subarray(0, dati.length - 4)
  const crcAtteso = new DataView(dati.buffer, dati.byteOffset).getUint32(corpo.length, true)
  if (crc32(corpo) !== crcAtteso) {
    throw new SyntaxError('codice corrotto: il controllo di integrità non torna')
  }

  const r = new ByteReader(corpo)
  const versione = r.u8()
  if (versione !== VERSIONE_FORMATO) {
    throw new SyntaxError(`versione del formato non supportata: ${versione}`)
  }
  const lingua = new TextDecoder().decode(r.bytes(r.varint()))

  const items = new Map<string, StatoItem>()
  const sconosciuti: Array<{ id: number } & StatoItem> = []
  const totale = r.varint()
  let idPrecedente = 0

  for (let i = 0; i < totale; i++) {
    const id = idPrecedente + r.varint()
    idPrecedente = id
    const seen = r.varint()
    const correct = r.varint()
    const quante = r.varint()
    const seenQuestions: number[] = []
    let ordinalePrecedente = 0
    for (let k = 0; k < quante; k++) {
      ordinalePrecedente += r.varint()
      seenQuestions.push(ordinalePrecedente)
    }
    const slug = slugPerId.get(id)
    if (slug === undefined) sconosciuti.push({ id, seen, correct, seenQuestions })
    else items.set(slug, { seen, correct, seenQuestions })
  }

  return { lingua, items, sconosciuti }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- savecode`
Expected: PASS, 7 test. Il test di compattezza deve confermare < 600 caratteri.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/savecode.ts packages/core/test/savecode.test.ts
git commit -m "Aggiunge la codifica compatta del progresso dello studente"
```

---

### Task 7: Pack offuscati

**Files:**
- Create: `packages/core/src/pack.ts`
- Test: `packages/core/test/pack.test.ts`

**Interfaces:**
- Consumes: `deflate`, `inflate`, `toBase64Url`, `fromBase64Url` da `bytes.ts`; `hashString` da `rng.ts`; `Domanda`, `Soluzione`, `Pool` da `types.ts`
- Produces:
  - `const SALE = 'poliglotta/v1'`
  - `function estraiSoluzione(d: Domanda): Soluzione`
  - `function maschera(id: string, s: Soluzione): string`
  - `function smaschera(id: string, blob: string): Soluzione`
  - `async function scriviPack(pool: Pool): Promise<Uint8Array>` — include solo le domande `reviewed`
  - `async function leggiPack(dati: Uint8Array): Promise<{ item: string; questions: Array<Omit<Domanda, keyof Soluzione> & { sol: string }> }>`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/pack.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { maschera, smaschera, estraiSoluzione, scriviPack, leggiPack } from '../src/pack.js'
import type { Domanda, Pool } from '../src/types.js'

const scelta: Domanda = {
  id: 'ppvps-0007', type: 'mcq', difficulty: 2, tests: 'life-experience',
  prompt: 'I ___ that film three times.',
  options: ['saw', 'have seen', 'was seeing', 'had seen'],
  answer: 1,
  distractors: { '0': 'Evento datato', '2': 'Continuo per uno stato', '3': 'Trapassato senza riferimento' },
  explanation: 'Esperienza di vita senza tempo concluso.',
  status: 'reviewed', reviewed_by: ['alice'],
}

const bozza: Domanda = { ...scelta, id: 'ppvps-0008', status: 'draft', reviewed_by: [] }

const pool: Pool = { item: 'present-perfect-vs-past-simple', next_id: 9, questions: [scelta, bozza] }

describe('mascheramento', () => {
  it('fa il round-trip', () => {
    const s = estraiSoluzione(scelta)
    expect(smaschera(scelta.id, maschera(scelta.id, s))).toEqual(s)
  })

  it('non lascia la risposta in chiaro nel blob', () => {
    const blob = maschera(scelta.id, estraiSoluzione(scelta))
    expect(blob).not.toContain('have seen')
    expect(blob).not.toContain('Esperienza')
  })

  it('con un id diverso non restituisce la soluzione originale', () => {
    const blob = maschera(scelta.id, estraiSoluzione(scelta))
    let diverso: unknown = null
    try { diverso = smaschera('altro-0001', blob) } catch { /* atteso */ }
    expect(diverso).not.toEqual(estraiSoluzione(scelta))
  })
})

describe('pack', () => {
  it('esclude le domande in bozza', async () => {
    const letto = await leggiPack(await scriviPack(pool))
    expect(letto.questions.map(q => q.id)).toEqual(['ppvps-0007'])
  })

  it('non contiene la risposta in chiaro nei byte serializzati', async () => {
    const dati = await scriviPack(pool)
    const testo = new TextDecoder().decode(dati)
    expect(testo).not.toContain('Esperienza di vita')
  })

  it('conserva prompt e opzioni, che servono per mostrare la domanda', async () => {
    const letto = await leggiPack(await scriviPack(pool))
    const q = letto.questions[0]!
    expect(q.prompt).toBe(scelta.prompt)
    expect((q as { options: string[] }).options).toEqual(scelta.options)
    expect(smaschera(q.id, q.sol)).toEqual(estraiSoluzione(scelta))
  })

  it('è più piccolo del JSON equivalente', async () => {
    const dati = await scriviPack(pool)
    expect(dati.length).toBeLessThan(JSON.stringify(pool).length)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- pack`
Expected: FAIL — `pack.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/pack.ts`:
```ts
import { deflate, fromBase64Url, inflate, toBase64Url } from './bytes.js'
import { hashString } from './rng.js'
import type { Domanda, Pool, Soluzione } from './types.js'

export const SALE = 'poliglotta/v1'

/**
 * Keystream xorshift32 seminato dall'id della domanda.
 * Offuscamento, non cifratura: la chiave viaggia col codice del sito.
 */
function keystream(id: string, lunghezza: number): Uint8Array {
  let stato = hashString(id + ':' + SALE) || 1
  const out = new Uint8Array(lunghezza)
  for (let i = 0; i < lunghezza; i++) {
    stato ^= stato << 13; stato >>>= 0
    stato ^= stato >>> 17
    stato ^= stato << 5; stato >>>= 0
    out[i] = stato & 0xff
  }
  return out
}

export function estraiSoluzione(d: Domanda): Soluzione {
  switch (d.type) {
    case 'mcq':
      return { type: 'mcq', answer: d.answer, distractors: d.distractors, explanation: d.explanation }
    case 'gap':
      return { type: 'gap', accept: d.accept, explanation: d.explanation }
    case 'error-id':
      return { type: 'error-id', wrong_token: d.wrong_token, accept: d.accept, explanation: d.explanation }
  }
}

export function maschera(id: string, s: Soluzione): string {
  const chiaro = new TextEncoder().encode(JSON.stringify(s))
  const k = keystream(id, chiaro.length)
  return toBase64Url(chiaro.map((b, i) => b ^ k[i]!))
}

export function smaschera(id: string, blob: string): Soluzione {
  const cifrato = fromBase64Url(blob)
  const k = keystream(id, cifrato.length)
  const chiaro = cifrato.map((b, i) => b ^ k[i]!)
  return JSON.parse(new TextDecoder().decode(chiaro)) as Soluzione
}

export async function scriviPack(pool: Pool): Promise<Uint8Array> {
  const questions = pool.questions
    .filter(q => q.status === 'reviewed')
    .map(q => {
      const { answer, distractors, accept, wrong_token, explanation, ...resto } =
        q as Domanda & { answer?: unknown; distractors?: unknown; accept?: unknown; wrong_token?: unknown }
      return { ...resto, sol: maschera(q.id, estraiSoluzione(q)) }
    })
  const json = JSON.stringify({ item: pool.item, questions })
  return deflate(new TextEncoder().encode(json))
}

export async function leggiPack(dati: Uint8Array) {
  const json = new TextDecoder().decode(await inflate(dati))
  return JSON.parse(json) as { item: string; questions: Array<Omit<Domanda, keyof Soluzione> & { sol: string }> }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- pack`
Expected: PASS, 7 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/pack.ts packages/core/test/pack.test.ts
git commit -m "Aggiunge i pack compressi con le soluzioni mascherate"
```

---

### Task 8: Normalizzazione e correzione

**Files:**
- Create: `packages/core/src/grade.ts`
- Test: `packages/core/test/grade.test.ts`

**Interfaces:**
- Consumes: `Domanda`, `Soluzione`, `RegolaNormalizzazione` da `types.ts`
- Produces:
  - `function normalizza(testo: string, regole: readonly RegolaNormalizzazione[]): string`
  - `interface Esito { corretto: boolean; attese: string[]; spiegazione: string; motivoDistrattore?: string }`
  - `function correggi(d: Omit<Domanda, keyof Soluzione>, sol: Soluzione, risposta: string | number, regole: readonly RegolaNormalizzazione[]): Esito`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/grade.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { normalizza, correggi } from '../src/grade.js'
import type { Soluzione } from '../src/types.js'

const regole = ['case', 'apostrophes', 'contractions-en'] as const

describe('normalizza', () => {
  it('uniforma maiuscole e spazi', () => {
    expect(normalizza('  Have   SEEN ', regole)).toBe('have seen')
  })

  it('uniforma gli apostrofi tipografici', () => {
    expect(normalizza('didn’t', regole)).toBe(normalizza("didn't", regole))
  })

  it('espande le contrazioni inglesi', () => {
    expect(normalizza("didn't", regole)).toBe(normalizza('did not', regole))
    expect(normalizza("I've", regole)).toBe(normalizza('i have', regole))
    expect(normalizza("he's seen", regole)).toBe(normalizza('he has seen', regole))
  })

  it('senza la regola non espande', () => {
    expect(normalizza("didn't", ['case'])).not.toBe(normalizza('did not', ['case']))
  })
})

describe('correggi', () => {
  const scelta = { id: 'q-0001', type: 'mcq' as const, difficulty: 2 as const, tests: 't', prompt: 'p', options: ['a', 'b'], status: 'reviewed' as const, reviewed_by: [] }
  const solScelta: Soluzione = { type: 'mcq', answer: 1, distractors: { '0': 'confonde X con Y' }, explanation: 'perché b' }

  it('accetta l'indice giusto', () => {
    expect(correggi(scelta, solScelta, 1, regole).corretto).toBe(true)
  })

  it('rifiuta l'indice sbagliato e restituisce il motivo del distrattore', () => {
    const e = correggi(scelta, solScelta, 0, regole)
    expect(e.corretto).toBe(false)
    expect(e.motivoDistrattore).toBe('confonde X con Y')
    expect(e.spiegazione).toBe('perché b')
  })

  const gap = { id: 'q-0002', type: 'gap' as const, difficulty: 2 as const, tests: 't', prompt: 'I ___ him yesterday.', status: 'reviewed' as const, reviewed_by: [] }
  const solGap: Soluzione = { type: 'gap', accept: ['saw'], explanation: 'tempo concluso' }

  it('accetta la risposta digitata a meno di maiuscole e spazi', () => {
    expect(correggi(gap, solGap, '  Saw ', regole).corretto).toBe(true)
  })

  it('accetta le varianti equivalenti dopo normalizzazione', () => {
    const sol: Soluzione = { type: 'gap', accept: ['did not go'], explanation: '' }
    expect(correggi(gap, sol, "didn't go", regole).corretto).toBe(true)
  })

  it('rifiuta una risposta diversa ed espone quelle attese', () => {
    const e = correggi(gap, solGap, 'have seen', regole)
    expect(e.corretto).toBe(false)
    expect(e.attese).toEqual(['saw'])
  })

  const err = { id: 'q-0003', type: 'error-id' as const, difficulty: 3 as const, tests: 't', prompt: 'I have seen him yesterday', status: 'reviewed' as const, reviewed_by: [] }
  const solErr: Soluzione = { type: 'error-id', wrong_token: 1, accept: ['saw'], explanation: 'avverbio di tempo concluso' }

  it('accetta il token giusto con la correzione giusta', () => {
    expect(correggi(err, solErr, '1:saw', regole).corretto).toBe(true)
  })

  it('rifiuta il token giusto con la correzione sbagliata', () => {
    expect(correggi(err, solErr, '1:see', regole).corretto).toBe(false)
  })

  it('rifiuta il token sbagliato anche con una parola plausibile', () => {
    expect(correggi(err, solErr, '4:saw', regole).corretto).toBe(false)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- grade`
Expected: FAIL — `grade.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/grade.ts`:
```ts
import type { Domanda, RegolaNormalizzazione, Soluzione } from './types.js'

const CONTRAZIONI: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bcan't\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'],
  [/\bn't\b/g, ' not'],
  [/\b(i|you|we|they)'re\b/g, '$1 are'], [/\bi'm\b/g, 'i am'],
  [/\b(i|you|we|they)'ve\b/g, '$1 have'],
  [/\b(i|you|he|she|it|we|they)'ll\b/g, '$1 will'],
  [/\b(i|you|he|she|it|we|they)'d\b/g, '$1 would'],
  // 's è ambiguo (is/has): davanti a participio vale "has", altrimenti "is".
  [/\b(he|she|it|that|there)'s\b(?=\s+\w+(en|ed|ne)\b)/g, '$1 has'],
  [/\b(he|she|it|that|there)'s\b/g, '$1 is'],
]

export function normalizza(testo: string, regole: readonly RegolaNormalizzazione[]): string {
  let s = testo.trim().replace(/\s+/g, ' ')
  if (regole.includes('apostrophes')) s = s.replace(/[‘’ʼ`´]/g, "'")
  if (regole.includes('case')) s = s.toLowerCase()
  if (regole.includes('contractions-en')) {
    for (const [da, a] of CONTRAZIONI) s = s.replace(da, a)
    s = s.replace(/\s+/g, ' ').trim()
  }
  if (regole.includes('punctuation')) s = s.replace(/[.,;:!?]/g, '').replace(/\s+/g, ' ').trim()
  return s
}

export interface Esito {
  corretto: boolean
  attese: string[]
  spiegazione: string
  motivoDistrattore?: string
}

export function correggi(
  d: Omit<Domanda, keyof Soluzione>,
  sol: Soluzione,
  risposta: string | number,
  regole: readonly RegolaNormalizzazione[],
): Esito {
  const n = (s: string) => normalizza(s, regole)

  if (sol.type === 'mcq') {
    const scelto = typeof risposta === 'number' ? risposta : Number.parseInt(risposta, 10)
    const corretto = scelto === sol.answer
    const opzioni = (d as { options?: string[] }).options ?? []
    return {
      corretto,
      attese: [opzioni[sol.answer] ?? String(sol.answer)],
      spiegazione: sol.explanation,
      ...(corretto ? {} : { motivoDistrattore: sol.distractors[String(scelto)] ?? '' }),
    }
  }

  if (sol.type === 'gap') {
    const dato = n(String(risposta))
    return {
      corretto: sol.accept.some(a => n(a) === dato),
      attese: sol.accept,
      spiegazione: sol.explanation,
    }
  }

  // error-id: la risposta arriva come "<indiceToken>:<correzione>"
  const separatore = String(risposta).indexOf(':')
  const indice = Number.parseInt(String(risposta).slice(0, separatore), 10)
  const correzione = n(String(risposta).slice(separatore + 1))
  return {
    corretto: indice === sol.wrong_token && sol.accept.some(a => n(a) === correzione),
    attese: sol.accept,
    spiegazione: sol.explanation,
  }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- grade`
Expected: PASS, 11 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/grade.ts packages/core/test/grade.test.ts
git commit -m "Aggiunge la normalizzazione delle risposte e la correzione dei tre tipi di domanda"
```

---

### Task 9: Padronanza e report

**Files:**
- Create: `packages/core/src/mastery.ts`
- Test: `packages/core/test/mastery.test.ts`

**Interfaces:**
- Consumes: `Catalogo`, `Progresso`, `Slug` da `types.ts`
- Produces:
  - `function padronanza(seen: number, correct: number): number` — `(correct+1)/(seen+2)`
  - `function ordineTopologico(items: Map<Slug, Item>): Slug[]` — prerequisiti prima; lancia sui cicli
  - `interface Riga { slug: Slug; titolo: string; livello: string; categoria: string; padronanza: number; viste: number }`
  - `interface Report { perItem: Riga[]; perCategoria: Array<{ categoria: string; padronanza: number; viste: number }>; forti: Riga[]; deboli: Riga[]; daStudiare: Riga[] }`
  - `function costruisciReport(cat: Catalogo, p: Progresso, opzioni?: { sogliaDebole?: number; sogliaForte?: number; minimeViste?: number }): Report`

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/mastery.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { padronanza, ordineTopologico, costruisciReport } from '../src/mastery.js'
import type { Catalogo, Item, Progresso } from '../src/types.js'

function item(slug: string, prerequisites: string[] = [], categoria = 'verbs'): Item {
  return { slug, title: slug, category: categoria, level: 'B1', prerequisites, concepts: ['c'], common_errors: [], status: 'reviewed' }
}

const items = new Map<string, Item>([
  ['past-simple', item('past-simple')],
  ['present-perfect', item('present-perfect', ['past-simple'])],
  ['ppvps', item('ppvps', ['past-simple', 'present-perfect'])],
  ['inversion', item('inversion', [], 'syntax')],
])

const catalogo = {
  lingua: { code: 'en', levels: { system: 'cefr', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] } },
  items,
  pools: new Map(),
  idPerSlug: new Map(),
  slugPerId: new Map(),
} as unknown as Catalogo

describe('padronanza', () => {
  it('resta prudente con pochi dati', () => {
    expect(padronanza(1, 1)).toBeCloseTo(2 / 3)
    expect(padronanza(0, 0)).toBeCloseTo(0.5)
  })

  it('converge alla frequenza osservata', () => {
    expect(padronanza(100, 90)).toBeGreaterThan(0.87)
    expect(padronanza(100, 90)).toBeLessThan(0.9)
  })

  it('non arriva mai a 0 né a 1', () => {
    expect(padronanza(50, 0)).toBeGreaterThan(0)
    expect(padronanza(50, 50)).toBeLessThan(1)
  })
})

describe('ordineTopologico', () => {
  it('mette i prerequisiti prima dei dipendenti', () => {
    const ordine = ordineTopologico(items)
    expect(ordine.indexOf('past-simple')).toBeLessThan(ordine.indexOf('present-perfect'))
    expect(ordine.indexOf('present-perfect')).toBeLessThan(ordine.indexOf('ppvps'))
  })

  it('lancia sui cicli indicando gli item coinvolti', () => {
    const ciclo = new Map([['a', item('a', ['b'])], ['b', item('b', ['a'])]])
    expect(() => ordineTopologico(ciclo)).toThrow(/cicl/i)
  })
})

describe('costruisciReport', () => {
  const progresso: Progresso = {
    lingua: 'en',
    items: new Map([
      ['past-simple', { seen: 20, correct: 4, seenQuestions: [] }],       // debole
      ['present-perfect', { seen: 20, correct: 5, seenQuestions: [] }],   // debole
      ['ppvps', { seen: 20, correct: 19, seenQuestions: [] }],            // forte
      ['inversion', { seen: 1, correct: 0, seenQuestions: [] }],          // troppo pochi dati
    ]),
    sconosciuti: [],
  }

  it('separa forti e deboli', () => {
    const r = costruisciReport(catalogo, progresso)
    expect(r.deboli.map(x => x.slug)).toContain('past-simple')
    expect(r.forti.map(x => x.slug)).toContain('ppvps')
  })

  it('esclude dai giudizi gli item con troppe poche prove', () => {
    const r = costruisciReport(catalogo, progresso)
    expect([...r.forti, ...r.deboli].map(x => x.slug)).not.toContain('inversion')
  })

  it('suggerisce prima il prerequisito quando entrambi sono deboli', () => {
    const r = costruisciReport(catalogo, progresso)
    const slugs = r.daStudiare.map(x => x.slug)
    expect(slugs.indexOf('past-simple')).toBeLessThan(slugs.indexOf('present-perfect'))
  })

  it('aggrega per categoria', () => {
    const r = costruisciReport(catalogo, progresso)
    const verbi = r.perCategoria.find(c => c.categoria === 'verbs')!
    expect(verbi.viste).toBe(60)
    expect(verbi.padronanza).toBeGreaterThan(0)
  })

  it('ignora gli item mai incontrati', () => {
    const vuoto: Progresso = { lingua: 'en', items: new Map(), sconosciuti: [] }
    const r = costruisciReport(catalogo, vuoto)
    expect(r.perItem).toEqual([])
    expect(r.daStudiare).toEqual([])
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- mastery`
Expected: FAIL — `mastery.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/mastery.ts`:
```ts
import type { Catalogo, Item, Progresso, Slug } from './types.js'

/** Stima con smorzamento di Laplace: con poche prove resta vicina a 0,5. */
export function padronanza(seen: number, correct: number): number {
  return (correct + 1) / (seen + 2)
}

export function ordineTopologico(items: Map<Slug, Item>): Slug[] {
  const stato = new Map<Slug, 'in corso' | 'fatto'>()
  const ordine: Slug[] = []

  const visita = (slug: Slug, percorso: Slug[]): void => {
    const s = stato.get(slug)
    if (s === 'fatto') return
    if (s === 'in corso') {
      throw new Error(`ciclo fra i prerequisiti: ${[...percorso, slug].join(' → ')}`)
    }
    stato.set(slug, 'in corso')
    for (const p of items.get(slug)?.prerequisites ?? []) {
      if (items.has(p)) visita(p, [...percorso, slug])
    }
    stato.set(slug, 'fatto')
    ordine.push(slug)
  }

  for (const slug of items.keys()) visita(slug, [])
  return ordine
}

export interface Riga {
  slug: Slug
  titolo: string
  livello: string
  categoria: string
  padronanza: number
  viste: number
}

export interface Report {
  perItem: Riga[]
  perCategoria: Array<{ categoria: string; padronanza: number; viste: number }>
  forti: Riga[]
  deboli: Riga[]
  daStudiare: Riga[]
}

export function costruisciReport(
  cat: Catalogo,
  p: Progresso,
  opzioni: { sogliaDebole?: number; sogliaForte?: number; minimeViste?: number } = {},
): Report {
  const { sogliaDebole = 0.6, sogliaForte = 0.8, minimeViste = 4 } = opzioni

  const perItem: Riga[] = []
  for (const [slug, stato] of p.items) {
    const it = cat.items.get(slug)
    if (!it) continue
    perItem.push({
      slug,
      titolo: it.title,
      livello: it.level,
      categoria: it.category,
      padronanza: padronanza(stato.seen, stato.correct),
      viste: stato.seen,
    })
  }
  perItem.sort((a, b) => a.padronanza - b.padronanza)

  const giudicabili = perItem.filter(r => r.viste >= minimeViste)
  const deboli = giudicabili.filter(r => r.padronanza < sogliaDebole)
  const forti = giudicabili.filter(r => r.padronanza >= sogliaForte)

  const perCategoria = [...Map.groupBy(perItem, r => r.categoria)]
    .map(([categoria, righe]) => {
      const viste = righe.reduce((s, r) => s + r.viste, 0)
      const pesata = righe.reduce((s, r) => s + r.padronanza * r.viste, 0)
      return { categoria, viste, padronanza: viste === 0 ? 0.5 : pesata / viste }
    })
    .sort((a, b) => a.padronanza - b.padronanza)

  // Fra due item deboli si studia prima quello che sta più a monte nel grafo.
  const posizione = new Map(ordineTopologico(cat.items).map((s, i) => [s, i]))
  const daStudiare = [...deboli].sort(
    (a, b) => (posizione.get(a.slug) ?? 0) - (posizione.get(b.slug) ?? 0),
  )

  return { perItem, perCategoria, forti, deboli, daStudiare }
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- mastery`
Expected: PASS, 10 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/mastery.ts packages/core/test/mastery.test.ts
git commit -m "Aggiunge il calcolo della padronanza e il report per item e categoria"
```

---

### Task 10: Composizione dei test

**Files:**
- Create: `packages/core/src/compose.ts`
- Test: `packages/core/test/compose.test.ts`

**Interfaces:**
- Consumes: `Rng` da `rng.ts`; `Catalogo`, `Domanda`, `Slug` da `types.ts`
- Produces:
  - `interface RichiestaTest { modo: 'fixed' | 'drill' | 'review'; lunghezza: number; seme: string; ambito?: { livello?: string; categoria?: string; items?: Slug[] }; escludi?: ReadonlySet<string> }`
  - `interface DomandaComposta { slug: Slug; domanda: Domanda }`
  - `function componiTest(cat: Catalogo, req: RichiestaTest): DomandaComposta[]`

Regole di composizione, nell'ordine:
1. si considerano solo item `reviewed` e domande `reviewed` nell'ambito richiesto;
2. si scartano quelle in `escludi`, ma se restano meno domande della lunghezza richiesta le escluse rientrano (meglio ripetere che consegnare un test corto);
3. si distribuisce a giro fra gli item, così N item ricevono all'incirca `lunghezza/N` domande ciascuno invece di concentrarsi su pochi;
4. si ordina per difficoltà crescente;
5. si scambiano localmente le adiacenti che mettono alla prova lo stesso concetto.

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/compose.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { componiTest } from '../src/compose.js'
import type { Catalogo, Domanda, Item, Pool } from '../src/types.js'

function domanda(id: string, difficulty: 1 | 2 | 3 | 4 | 5, tests: string, status: 'draft' | 'reviewed' = 'reviewed'): Domanda {
  return { id, type: 'mcq', difficulty, tests, prompt: id, options: ['a', 'b'], answer: 0, distractors: {}, explanation: '', status, reviewed_by: [] }
}

function item(slug: string, livello: string, categoria: string): Item {
  return { slug, title: slug, category: categoria, level: livello, prerequisites: [], concepts: ['x', 'y'], common_errors: [], status: 'reviewed' }
}

const items = new Map<string, Item>([
  ['a', item('a', 'B1', 'verbs')],
  ['b', item('b', 'B1', 'verbs')],
  ['c', item('c', 'B2', 'syntax')],
  ['bozza', { ...item('bozza', 'B1', 'verbs'), status: 'draft' }],
])

const pools = new Map<string, Pool>([
  ['a', { item: 'a', next_id: 31, questions: Array.from({ length: 30 }, (_, i) => domanda(`a-${i}`, ((i % 5) + 1) as 1, i % 2 ? 'x' : 'y')) }],
  ['b', { item: 'b', next_id: 31, questions: Array.from({ length: 30 }, (_, i) => domanda(`b-${i}`, ((i % 5) + 1) as 1, i % 2 ? 'x' : 'y')) }],
  ['c', { item: 'c', next_id: 31, questions: Array.from({ length: 30 }, (_, i) => domanda(`c-${i}`, ((i % 5) + 1) as 1, 'x')) }],
  ['bozza', { item: 'bozza', next_id: 3, questions: [domanda('bz-1', 1, 'x'), domanda('bz-2', 1, 'x', 'draft')] }],
])

const cat = { lingua: { normalization: [] }, items, pools, idPerSlug: new Map(), slugPerId: new Map() } as unknown as Catalogo

describe('componiTest', () => {
  it('è deterministico dato il seme', () => {
    const uno = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's' })
    const due = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's' })
    expect(uno.map(x => x.domanda.id)).toEqual(due.map(x => x.domanda.id))
  })

  it('cambia con il seme', () => {
    const uno = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's1' })
    const due = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's2' })
    expect(uno.map(x => x.domanda.id)).not.toEqual(due.map(x => x.domanda.id))
  })

  it('consegna la lunghezza richiesta', () => {
    expect(componiTest(cat, { modo: 'fixed', lunghezza: 50, seme: 's' })).toHaveLength(50)
  })

  it('non consegna mai la stessa domanda due volte', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 50, seme: 's' })
    expect(new Set(t.map(x => x.domanda.id)).size).toBe(50)
  })

  it('filtra per livello', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's', ambito: { livello: 'B2' } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['c']))
  })

  it('filtra per categoria', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's', ambito: { categoria: 'syntax' } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['c']))
  })

  it('non pesca mai da item o domande in bozza', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 60, seme: 's' })
    expect(t.map(x => x.slug)).not.toContain('bozza')
    expect(t.map(x => x.domanda.id)).not.toContain('bz-2')
  })

  it('copre gli item in modo equilibrato invece di accanirsi su uno', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 30, seme: 's', ambito: { categoria: 'verbs' } })
    const conteggi = [...Map.groupBy(t, x => x.slug).values()].map(v => v.length)
    expect(Math.max(...conteggi) - Math.min(...conteggi)).toBeLessThanOrEqual(1)
  })

  it('ordina per difficoltà non decrescente', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 30, seme: 's' })
    const d = t.map(x => x.domanda.difficulty)
    expect(d).toEqual([...d].sort((a, b) => a - b))
  })

  it('evita due domande consecutive sullo stesso concetto quando può', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 20, seme: 's', ambito: { categoria: 'verbs' } })
    const adiacenti = t.filter((x, i) => i > 0 && t[i - 1]!.domanda.tests === x.domanda.tests).length
    expect(adiacenti).toBeLessThanOrEqual(3)
  })

  it('esclude le domande già viste', () => {
    const escludi = new Set(Array.from({ length: 20 }, (_, i) => `a-${i}`))
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 10, seme: 's', ambito: { items: ['a'] }, escludi })
    expect(t.map(x => x.domanda.id).some(id => escludi.has(id))).toBe(false)
  })

  it('riammette le già viste piuttosto che consegnare un test corto', () => {
    const escludi = new Set(Array.from({ length: 30 }, (_, i) => `a-${i}`))
    const t = componiTest(cat, { modo: 'drill', lunghezza: 10, seme: 's', ambito: { items: ['a'] }, escludi })
    expect(t).toHaveLength(10)
  })

  it('in modo drill resta su un solo item', () => {
    const t = componiTest(cat, { modo: 'drill', lunghezza: 15, seme: 's', ambito: { items: ['b'] } })
    expect(new Set(t.map(x => x.slug))).toEqual(new Set(['b']))
  })

  it('restituisce meno domande se il pool complessivo non basta', () => {
    const t = componiTest(cat, { modo: 'fixed', lunghezza: 500, seme: 's' })
    expect(t.length).toBe(90)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- compose`
Expected: FAIL — `compose.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/compose.ts`:
```ts
import { Rng } from './rng.js'
import type { Catalogo, Domanda, Slug } from './types.js'

export interface RichiestaTest {
  modo: 'fixed' | 'drill' | 'review'
  lunghezza: number
  seme: string
  ambito?: { livello?: string; categoria?: string; items?: Slug[] }
  escludi?: ReadonlySet<string>
}

export interface DomandaComposta {
  slug: Slug
  domanda: Domanda
}

function itemNellAmbito(cat: Catalogo, ambito: RichiestaTest['ambito']): Slug[] {
  const scelti: Slug[] = []
  for (const [slug, it] of cat.items) {
    if (it.status !== 'reviewed') continue
    if (ambito?.items && !ambito.items.includes(slug)) continue
    if (ambito?.livello && it.level !== ambito.livello) continue
    if (ambito?.categoria && !it.category.startsWith(ambito.categoria)) continue
    scelti.push(slug)
  }
  return scelti.sort()
}

/** Prende a giro dai gruppi finché non raggiunge il totale o li esaurisce. */
function aGiro(gruppi: DomandaComposta[][], totale: number): DomandaComposta[] {
  const presi: DomandaComposta[] = []
  for (let riga = 0; presi.length < totale; riga++) {
    let qualcosaPreso = false
    for (const g of gruppi) {
      if (presi.length >= totale) break
      const q = g[riga]
      if (q) {
        presi.push(q)
        qualcosaPreso = true
      }
    }
    if (!qualcosaPreso) break
  }
  return presi
}

/** Scambio locale per allontanare due domande adiacenti sullo stesso concetto. */
function separaConcettiRipetuti(t: DomandaComposta[]): DomandaComposta[] {
  const out = [...t]
  for (let i = 1; i < out.length; i++) {
    if (out[i - 1]!.domanda.tests !== out[i]!.domanda.tests) continue
    for (let j = i + 1; j < out.length; j++) {
      const candidato = out[j]!
      // Scambia solo a parità di difficoltà, per non rompere l'ordinamento.
      if (candidato.domanda.difficulty !== out[i]!.domanda.difficulty) continue
      if (candidato.domanda.tests === out[i - 1]!.domanda.tests) continue
      ;[out[i], out[j]] = [candidato, out[i]!]
      break
    }
  }
  return out
}

export function componiTest(cat: Catalogo, req: RichiestaTest): DomandaComposta[] {
  const rng = new Rng(req.seme)
  const slugs = itemNellAmbito(cat, req.ambito)

  const gruppi = slugs.map(slug => {
    const tutte = (cat.pools.get(slug)?.questions ?? []).filter(q => q.status === 'reviewed')
    const nuove = tutte.filter(q => !req.escludi?.has(q.id))
    const viste = tutte.filter(q => req.escludi?.has(q.id))
    // Prima le mai viste; le già viste restano in coda come riserva.
    return [...rng.shuffle(nuove), ...rng.shuffle(viste)].map(domanda => ({ slug, domanda }))
  })

  const presi = aGiro(gruppi, req.lunghezza)
  presi.sort((a, b) => a.domanda.difficulty - b.domanda.difficulty)
  return separaConcettiRipetuti(presi)
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- compose`
Expected: PASS, 14 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/compose.ts packages/core/test/compose.test.ts
git commit -m "Aggiunge la composizione dei test con copertura, difficoltà e non ripetizione"
```

---

### Task 11: Piazzamento adattivo

**Files:**
- Create: `packages/core/src/placement.ts`
- Test: `packages/core/test/placement.test.ts`

**Interfaces:**
- Consumes: `componiTest` da `compose.ts`; `Catalogo`, `Livello` da `types.ts`
- Produces:
  - `interface StatoPiazzamento { livello: Livello; blocchi: Array<{ livello: Livello; giuste: number; totale: number }>; visti: string[]; finito: boolean }`
  - `function iniziaPiazzamento(cat: Catalogo, livelloIniziale?: Livello): StatoPiazzamento`
  - `function prossimoBlocco(cat: Catalogo, s: StatoPiazzamento, seme: string): DomandaComposta[]`
  - `function registraBlocco(cat: Catalogo, s: StatoPiazzamento, giuste: number, totale: number, visti: string[]): StatoPiazzamento`
  - `function livelloStimato(s: StatoPiazzamento): Livello`
  - `const DOMANDE_PER_BLOCCO = 6`, `const MASSIMO_BLOCCHI = 7`

Regola: ≥ 5/6 sale di livello, ≤ 2/6 scende, altrimenti si ferma. Si ferma anche quando si torna su un livello già visitato (oscillazione), quando si esce dalla scala, o al raggiungimento di `MASSIMO_BLOCCHI`.

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/core/test/placement.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import {
  iniziaPiazzamento, prossimoBlocco, registraBlocco, livelloStimato,
  DOMANDE_PER_BLOCCO, MASSIMO_BLOCCHI,
} from '../src/placement.js'
import type { Catalogo, Domanda, Item, Pool } from '../src/types.js'

const livelli = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

function domanda(id: string): Domanda {
  return { id, type: 'mcq', difficulty: 3, tests: 'x', prompt: id, options: ['a', 'b'], answer: 0, distractors: {}, explanation: '', status: 'reviewed', reviewed_by: [] }
}

const items = new Map<string, Item>(livelli.map(l => [
  l.toLowerCase(),
  { slug: l.toLowerCase(), title: l, category: 'verbs', level: l, prerequisites: [], concepts: ['x'], common_errors: [], status: 'reviewed' },
]))
const pools = new Map<string, Pool>(livelli.map(l => [
  l.toLowerCase(),
  { item: l.toLowerCase(), next_id: 41, questions: Array.from({ length: 40 }, (_, i) => domanda(`${l}-${i}`)) },
]))
const cat = { lingua: { levels: { system: 'cefr', values: livelli } }, items, pools, idPerSlug: new Map(), slugPerId: new Map() } as unknown as Catalogo

/** Simula uno studente che sa tutto fino a `soglia` compreso e nulla sopra. */
function simula(soglia: string) {
  let s = iniziaPiazzamento(cat)
  for (let i = 0; i < MASSIMO_BLOCCHI && !s.finito; i++) {
    const blocco = prossimoBlocco(cat, s, `seme-${i}`)
    if (blocco.length === 0) break
    const giuste = livelli.indexOf(s.livello) <= livelli.indexOf(soglia) ? blocco.length : 0
    s = registraBlocco(cat, s, giuste, blocco.length, blocco.map(b => b.domanda.id))
  }
  return s
}

describe('piazzamento', () => {
  it('parte da B1 e chiede blocchi della dimensione prevista', () => {
    const s = iniziaPiazzamento(cat)
    expect(s.livello).toBe('B1')
    expect(prossimoBlocco(cat, s, 'x')).toHaveLength(DOMANDE_PER_BLOCCO)
  })

  it('sale di livello quando il blocco va quasi tutto bene', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 6, 6, [])
    expect(s.livello).toBe('B2')
  })

  it('scende quando il blocco va male', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 1, 6, [])
    expect(s.livello).toBe('A2')
  })

  it('si ferma quando il blocco è intermedio', () => {
    const s = registraBlocco(cat, iniziaPiazzamento(cat), 4, 6, [])
    expect(s.finito).toBe(true)
    expect(livelloStimato(s)).toBe('B1')
  })

  it('non chiede mai due volte la stessa domanda', () => {
    let s = iniziaPiazzamento(cat)
    const visti = new Set<string>()
    for (let i = 0; i < MASSIMO_BLOCCHI && !s.finito; i++) {
      const blocco = prossimoBlocco(cat, s, `s-${i}`)
      for (const b of blocco) {
        expect(visti.has(b.domanda.id)).toBe(false)
        visti.add(b.domanda.id)
      }
      s = registraBlocco(cat, s, 6, blocco.length, blocco.map(b => b.domanda.id))
    }
  })

  it('individua il livello di uno studente simulato', () => {
    expect(livelloStimato(simula('B2'))).toBe('B2')
    expect(livelloStimato(simula('A2'))).toBe('A2')
  })

  it('non esce dalla scala verso l'alto', () => {
    const s = simula('C2')
    expect(livelli).toContain(livelloStimato(s))
    expect(s.finito).toBe(true)
  })

  it('non esce dalla scala verso il basso', () => {
    let s = iniziaPiazzamento(cat, 'A1')
    s = registraBlocco(cat, s, 0, 6, [])
    expect(s.livello).toBe('A1')
    expect(s.finito).toBe(true)
  })

  it('termina sempre entro il numero massimo di blocchi', () => {
    let s = iniziaPiazzamento(cat)
    for (let i = 0; i < 50 && !s.finito; i++) {
      s = registraBlocco(cat, s, i % 2 === 0 ? 6 : 0, 6, [])
    }
    expect(s.finito).toBe(true)
    expect(s.blocchi.length).toBeLessThanOrEqual(MASSIMO_BLOCCHI)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- placement`
Expected: FAIL — `placement.ts` non esiste.

- [ ] **Step 3: Implementare**

`packages/core/src/placement.ts`:
```ts
import { componiTest, type DomandaComposta } from './compose.js'
import type { Catalogo, Livello } from './types.js'

export const DOMANDE_PER_BLOCCO = 6
export const MASSIMO_BLOCCHI = 7
const SOGLIA_SALITA = 5 / 6
const SOGLIA_DISCESA = 2 / 6

export interface StatoPiazzamento {
  livello: Livello
  blocchi: Array<{ livello: Livello; giuste: number; totale: number }>
  visti: string[]
  finito: boolean
}

export function iniziaPiazzamento(cat: Catalogo, livelloIniziale?: Livello): StatoPiazzamento {
  const scala = cat.lingua.levels.values
  const partenza = livelloIniziale ?? scala[Math.floor(scala.length / 2) - 1] ?? scala[0]!
  return { livello: partenza, blocchi: [], visti: [], finito: false }
}

export function prossimoBlocco(cat: Catalogo, s: StatoPiazzamento, seme: string): DomandaComposta[] {
  if (s.finito) return []
  return componiTest(cat, {
    modo: 'fixed',
    lunghezza: DOMANDE_PER_BLOCCO,
    seme,
    ambito: { livello: s.livello },
    escludi: new Set(s.visti),
  })
}

export function registraBlocco(
  cat: Catalogo,
  s: StatoPiazzamento,
  giuste: number,
  totale: number,
  visti: string[],
): StatoPiazzamento {
  const scala = cat.lingua.levels.values
  const blocchi = [...s.blocchi, { livello: s.livello, giuste, totale }]
  const tuttiVisti = [...s.visti, ...visti]
  const quota = totale === 0 ? 0 : giuste / totale
  const indice = scala.indexOf(s.livello)

  let prossimo = indice
  if (quota >= SOGLIA_SALITA) prossimo = indice + 1
  else if (quota <= SOGLIA_DISCESA) prossimo = indice - 1

  const fuoriScala = prossimo < 0 || prossimo >= scala.length
  const stabile = prossimo === indice
  const giaVisitato = blocchi.some(b => b.livello === scala[prossimo])
  const esaurito = blocchi.length >= MASSIMO_BLOCCHI

  const finito = stabile || fuoriScala || giaVisitato || esaurito
  const livello = fuoriScala ? s.livello : scala[prossimo]!

  return { livello, blocchi, visti: tuttiVisti, finito }
}

/**
 * Il livello più alto in cui lo studente ha superato la soglia di salita;
 * se non ne ha superato nessuno, il più basso che ha provato.
 */
export function livelloStimato(s: StatoPiazzamento): Livello {
  const superati = s.blocchi.filter(b => b.totale > 0 && b.giuste / b.totale >= SOGLIA_SALITA)
  if (superati.length > 0) return superati.at(-1)!.livello
  const intermedi = s.blocchi.filter(b => b.totale > 0 && b.giuste / b.totale > SOGLIA_DISCESA)
  if (intermedi.length > 0) return intermedi.at(-1)!.livello
  return s.blocchi.at(-1)?.livello ?? s.livello
}
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- placement`
Expected: PASS, 9 test.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/placement.ts packages/core/test/placement.test.ts
git commit -m "Aggiunge il piazzamento adattivo a blocchi"
```

---

### Task 12: Superficie pubblica di core

**Files:**
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/index.test.ts`

**Interfaces:**
- Consumes: tutti i moduli precedenti
- Produces: un unico punto d'importazione `@poliglotta/core` per il sito, il pannello e il validatore.

- [ ] **Step 1: Scrivere il test che fallisce**

`packages/core/test/index.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import * as core from '../src/index.js'

describe('superficie pubblica', () => {
  it('espone tutto ciò che serve ai consumatori', () => {
    for (const nome of [
      'VERSION', 'PREFISSO_SAVE',
      'codificaProgresso', 'decodificaProgresso',
      'scriviPack', 'leggiPack', 'maschera', 'smaschera', 'estraiSoluzione',
      'normalizza', 'correggi',
      'padronanza', 'costruisciReport', 'ordineTopologico',
      'componiTest',
      'iniziaPiazzamento', 'prossimoBlocco', 'registraBlocco', 'livelloStimato',
      'leggiRegistro', 'verificaCatena', 'costruisciMappe', 'aggiungiVoce',
      'Rng', 'hashString',
    ]) {
      expect(core, `manca l'export ${nome}`).toHaveProperty(nome)
    }
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- index`
Expected: FAIL — mancano gli export.

- [ ] **Step 3: Implementare**

`packages/core/src/index.ts`:
```ts
/** Versione del formato dati serializzato (save code e pack). */
export const VERSION = 1

export * from './types.js'
export * from './bytes.js'
export * from './rng.js'
export * from './ids.js'
export * from './savecode.js'
export * from './pack.js'
export * from './grade.js'
export * from './mastery.js'
export * from './compose.js'
export * from './placement.js'
```

- [ ] **Step 4: Eseguire tutti i test**

Run: `npm test && npm run typecheck`
Expected: PASS su tutti i file, nessun errore di tipo.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/index.ts packages/core/test/index.test.ts
git commit -m "Espone la superficie pubblica del pacchetto core"
```

---

### Task 13: Schemi Zod

**Files:**
- Create: `packages/schema/package.json`, `packages/schema/src/index.ts`
- Test: `packages/schema/test/schema.test.ts`

**Interfaces:**
- Consumes: `zod`
- Produces:
  - `SchemaLingua`, `SchemaItem`, `SchemaDomanda`, `SchemaPool`, `SchemaVoceId` (oggetti Zod)
  - `function formattaErroriZod(e: z.ZodError, file: string): string[]`

Zod verifica **solo la forma**. I riferimenti fra file — che `level` sia nella scala della lingua, che i prerequisiti esistano, che `tests` sia fra i `concepts` — sono compito di `packages/validate` (Task 14), perché richiedono di vedere più file insieme.

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/schema/test/schema.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { SchemaLingua, SchemaItem, SchemaPool, SchemaVoceId } from '../src/index.js'

const linguaValida = {
  code: 'en', name: { it: 'Inglese' }, direction: 'ltr', scripts: ['latn'],
  levels: { system: 'cefr', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
  features: { readings: false, transliteration: false },
  normalization: ['case', 'apostrophes'],
}

const itemValido = {
  slug: 'present-perfect', title: 'Present perfect', category: 'verbs/tense-aspect',
  level: 'B1', prerequisites: ['past-simple'], concepts: ['life-experience'],
  common_errors: [{ wrong: 'a', right: 'b', why: 'c' }], status: 'reviewed',
}

const sceltaValida = {
  id: 'pp-0001', type: 'mcq', difficulty: 2, tests: 'life-experience',
  prompt: 'I ___ it.', options: ['saw', 'have seen'], answer: 1,
  distractors: { '0': 'motivo' }, explanation: 'perché', status: 'reviewed', reviewed_by: ['alice'],
}

describe('SchemaLingua', () => {
  it('accetta un pacchetto valido', () => {
    expect(SchemaLingua.safeParse(linguaValida).success).toBe(true)
  })
  it('rifiuta una scala di livelli vuota', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, levels: { system: 'x', values: [] } }).success).toBe(false)
  })
  it('rifiuta livelli duplicati', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, levels: { system: 'x', values: ['A1', 'A1'] } }).success).toBe(false)
  })
  it('rifiuta una regola di normalizzazione sconosciuta', () => {
    expect(SchemaLingua.safeParse({ ...linguaValida, normalization: ['inventata'] }).success).toBe(false)
  })
})

describe('SchemaItem', () => {
  it('accetta un item valido', () => {
    expect(SchemaItem.safeParse(itemValido).success).toBe(true)
  })
  it('rifiuta uno slug con maiuscole o spazi', () => {
    expect(SchemaItem.safeParse({ ...itemValido, slug: 'Present Perfect' }).success).toBe(false)
  })
  it('rifiuta un item senza concetti', () => {
    expect(SchemaItem.safeParse({ ...itemValido, concepts: [] }).success).toBe(false)
  })
  it('rifiuta un item che dichiara sé stesso come prerequisito', () => {
    expect(SchemaItem.safeParse({ ...itemValido, prerequisites: ['present-perfect'] }).success).toBe(false)
  })
})

describe('SchemaDomanda', () => {
  it('accetta una scelta multipla valida', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [sceltaValida] }).success).toBe(true)
  })
  it('rifiuta un indice di risposta fuori dalle opzioni', () => {
    const p = SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, answer: 5 }] })
    expect(p.success).toBe(false)
  })
  it('rifiuta meno di due opzioni', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, options: ['una'], answer: 0 }] }).success).toBe(false)
  })
  it('rifiuta opzioni duplicate', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, options: ['a', 'a'], answer: 0 }] }).success).toBe(false)
  })
  it('rifiuta un id di domanda in formato sbagliato', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, id: 'pp1' }] }).success).toBe(false)
  })
  it('rifiuta un id il cui ordinale supera next_id', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, id: 'pp-0009' }] }).success).toBe(false)
  })
  it('rifiuta una domanda reviewed senza revisore', () => {
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [{ ...sceltaValida, reviewed_by: [] }] }).success).toBe(false)
  })
  it('accetta un completamento con varianti', () => {
    const gap = { id: 'pp-0001', type: 'gap', difficulty: 3, tests: 't', prompt: 'I ___ him.', accept: ['saw', 'did see'], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [gap] }).success).toBe(true)
  })
  it('rifiuta un completamento senza risposte accettate', () => {
    const gap = { id: 'pp-0001', type: 'gap', difficulty: 3, tests: 't', prompt: 'I ___ him.', accept: [], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [gap] }).success).toBe(false)
  })
  it('rifiuta un error-id il cui token non esiste nel prompt', () => {
    const e = { id: 'pp-0001', type: 'error-id', difficulty: 3, tests: 't', prompt: 'I have seen', wrong_token: 9, accept: ['saw'], explanation: 'x', status: 'draft', reviewed_by: [] }
    expect(SchemaPool.safeParse({ item: 'x', next_id: 2, questions: [e] }).success).toBe(false)
  })
})

describe('SchemaVoceId', () => {
  it('accetta una voce valida', () => {
    expect(SchemaVoceId.safeParse({ seq: 1, op: 'assign', slug: 'a', id: 1, at: '2026-08-11', by: 'x', prev: '0'.repeat(64), hash: 'a'.repeat(64) }).success).toBe(true)
  })
  it('rifiuta un hash di lunghezza sbagliata', () => {
    expect(SchemaVoceId.safeParse({ seq: 1, op: 'assign', slug: 'a', id: 1, at: '2026-08-11', by: 'x', prev: '0', hash: 'a' }).success).toBe(false)
  })
  it('rifiuta un id minore di 1', () => {
    expect(SchemaVoceId.safeParse({ seq: 1, op: 'assign', slug: 'a', id: 0, at: '2026-08-11', by: 'x', prev: '0'.repeat(64), hash: 'a'.repeat(64) }).success).toBe(false)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- schema`
Expected: FAIL — il pacchetto non esiste.

- [ ] **Step 3: Implementare**

`packages/schema/package.json`:
```json
{
  "name": "@poliglotta/schema",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "dependencies": { "zod": "^4.0.0" }
}
```

`packages/schema/src/index.ts`:
```ts
import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lo slug ammette solo minuscole, cifre e trattini')
const esadecimale64 = z.string().regex(/^[0-9a-f]{64}$/, 'atteso un digest esadecimale di 64 caratteri')
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'attesa una data AAAA-MM-GG')

export const SchemaLingua = z.object({
  code: z.string().min(2).max(8),
  name: z.record(z.string(), z.string()),
  direction: z.enum(['ltr', 'rtl']),
  scripts: z.array(z.string()).min(1),
  levels: z.object({
    system: z.string().min(1),
    values: z.array(z.string().min(1)).min(1)
      .refine(v => new Set(v).size === v.length, 'i livelli devono essere distinti'),
  }),
  features: z.object({ readings: z.boolean(), transliteration: z.boolean() }),
  normalization: z.array(z.enum(['case', 'apostrophes', 'contractions-en', 'punctuation'])),
})

export const SchemaItem = z.object({
  slug,
  title: z.string().min(1),
  category: z.string().regex(/^[a-z0-9/-]+$/),
  level: z.string().min(1),
  prerequisites: z.array(slug).default([]),
  concepts: z.array(z.string().min(1)).min(1, 'serve almeno un concetto'),
  common_errors: z.array(z.object({
    wrong: z.string().min(1), right: z.string().min(1), why: z.string().min(1),
  })).default([]),
  status: z.enum(['draft', 'reviewed']),
}).refine(
  i => !i.prerequisites.includes(i.slug),
  { message: 'un item non può essere prerequisito di sé stesso', path: ['prerequisites'] },
)

const baseDomanda = {
  id: z.string().regex(/^[a-z0-9-]+-\d{4}$/, 'formato atteso: <prefisso>-<4 cifre>'),
  difficulty: z.number().int().min(1).max(5),
  tests: z.string().min(1),
  prompt: z.string().min(1),
  explanation: z.string(),
  status: z.enum(['draft', 'reviewed']),
  reviewed_by: z.array(z.string()).default([]),
}

const SchemaScelta = z.object({
  ...baseDomanda,
  type: z.literal('mcq'),
  options: z.array(z.string().min(1)).min(2, 'servono almeno due opzioni')
    .refine(o => new Set(o).size === o.length, 'le opzioni devono essere distinte'),
  answer: z.number().int().min(0),
  distractors: z.record(z.string(), z.string()).default({}),
}).refine(q => q.answer < q.options.length, {
  message: 'answer indica un\'opzione che non esiste', path: ['answer'],
})

const SchemaCompletamento = z.object({
  ...baseDomanda,
  type: z.literal('gap'),
  accept: z.array(z.string().min(1)).min(1, 'serve almeno una risposta accettata'),
})

const SchemaErrore = z.object({
  ...baseDomanda,
  type: z.literal('error-id'),
  wrong_token: z.number().int().min(0),
  accept: z.array(z.string().min(1)).min(1),
}).refine(q => q.wrong_token < q.prompt.trim().split(/\s+/).length, {
  message: 'wrong_token indica un token oltre la fine del prompt', path: ['wrong_token'],
})

export const SchemaDomanda = z.discriminatedUnion('type', [
  SchemaScelta.def.in ?? SchemaScelta, SchemaCompletamento, SchemaErrore.def.in ?? SchemaErrore,
] as never) as unknown as z.ZodType<
  z.infer<typeof SchemaScelta> | z.infer<typeof SchemaCompletamento> | z.infer<typeof SchemaErrore>
>

export const SchemaPool = z.object({
  item: slug,
  next_id: z.number().int().min(1),
  questions: z.array(z.union([SchemaScelta, SchemaCompletamento, SchemaErrore])),
})
  .refine(
    p => p.questions.every(q => Number.parseInt(q.id.slice(-4), 10) < p.next_id),
    { message: 'un id di domanda supera next_id: il contatore non è stato aggiornato', path: ['next_id'] },
  )
  .refine(
    p => new Set(p.questions.map(q => q.id)).size === p.questions.length,
    { message: 'ci sono id di domanda duplicati nel pool', path: ['questions'] },
  )
  .refine(
    p => p.questions.every(q => q.status !== 'reviewed' || q.reviewed_by.length > 0),
    { message: 'una domanda reviewed deve indicare chi l\'ha revisionata', path: ['questions'] },
  )

export const SchemaVoceId = z.object({
  seq: z.number().int().min(1),
  op: z.enum(['assign', 'retire']),
  slug,
  id: z.number().int().min(1),
  at: data,
  by: z.string().min(1),
  prev: esadecimale64,
  hash: esadecimale64,
})

export function formattaErroriZod(e: z.ZodError, file: string): string[] {
  return e.issues.map(i => `${file}: ${i.path.join('.') || '(radice)'} — ${i.message}`)
}
```

> Nota per chi implementa: se la composizione della `discriminatedUnion` con oggetti già passati per `.refine()` dà problemi di tipo con la versione di Zod installata, si usi `SchemaPool` (che impiega `z.union`) come unica porta d'ingresso e si esporti `SchemaDomanda` come `z.union([...])`. I test verificano il comportamento, non la costruzione interna.

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- schema && npm run typecheck`
Expected: PASS, 20 test.

- [ ] **Step 5: Commit**

```bash
git add packages/schema
git commit -m "Aggiunge gli schemi Zod per lingua, item, domande e registro id"
```

---

### Task 14: Validatore dei contenuti

**Files:**
- Create: `packages/validate/package.json`, `packages/validate/src/cli.ts`, `packages/validate/src/load.ts`, `packages/validate/src/report.ts`
- Create: `packages/validate/src/checks/ids.ts`, `packages/validate/src/checks/refs.ts`, `packages/validate/src/checks/quality.ts`
- Test: `packages/validate/test/checks.test.ts`

**Interfaces:**
- Consumes: `@poliglotta/schema`, `@poliglotta/core` (`leggiRegistro`, `verificaCatena`, `costruisciMappe`, `ordineTopologico`, `normalizza`)
- Produces:
  - `interface Segnalazione { gravita: 'errore' | 'avviso'; dove: string; messaggio: string }`
  - `function controllaIds(precedente: string | null, attuale: string, slugAttivi: Set<string>): Promise<Segnalazione[]>`
  - `function controllaRiferimenti(cat: Catalogo): Segnalazione[]`
  - `function controllaQualita(cat: Catalogo): Segnalazione[]`
  - CLI: esce con codice 1 se c'è almeno un `errore`, 0 se solo avvisi.

Controlli su `ids.log` — **il prefisso è il vero controllo di append-only**: il contenuto al commit precedente dev'essere un prefisso byte per byte di quello attuale.

Controlli sui riferimenti: `level` nella scala della lingua; ogni prerequisito esiste; grafo aciclico; ogni pool si riferisce a un item esistente; ogni item ha una voce non ritirata nel registro e viceversa; `tests` di ogni domanda è fra i `concepts` del suo item.

Controlli di qualità (avvisi, non errori): la risposta giusta è la più lunga in oltre il 60% delle scelte multiple del pool; la posizione della risposta corretta è sbilanciata; un distrattore senza spiegazione; due domande quasi identiche nel pool; un item `reviewed` senza domande `reviewed`.

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/validate/test/checks.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { aggiungiVoce, type VoceId } from '@poliglotta/core'
import { controllaIds } from '../src/checks/ids.js'
import { controllaRiferimenti } from '../src/checks/refs.js'
import { controllaQualita } from '../src/checks/quality.js'
import type { Catalogo, Domanda, Item, Pool } from '@poliglotta/core'

async function registro(slugs: string[]): Promise<{ testo: string; voci: VoceId[] }> {
  let voci: VoceId[] = []
  for (const slug of slugs) {
    voci = [...voci, await aggiungiVoce(voci, { op: 'assign', slug, at: '2026-08-11', by: 'x' })]
  }
  return { testo: voci.map(v => JSON.stringify(v)).join('\n') + '\n', voci }
}

const errori = (s: Awaited<ReturnType<typeof controllaIds>>) => s.filter(x => x.gravita === 'errore')

describe('controllaIds', () => {
  it('accetta un registro integro senza precedente', async () => {
    const { testo } = await registro(['a', 'b'])
    expect(errori(await controllaIds(null, testo, new Set(['a', 'b'])))).toEqual([])
  })

  it('accetta un'aggiunta in coda', async () => {
    const primo = await registro(['a', 'b'])
    const secondo = await registro(['a', 'b', 'c'])
    expect(errori(await controllaIds(primo.testo, secondo.testo, new Set(['a', 'b', 'c'])))).toEqual([])
  })

  it('rifiuta la modifica di una riga passata', async () => {
    const primo = await registro(['a', 'b'])
    const alterato = primo.testo.replace('"a"', '"manomesso"')
    const s = await controllaIds(primo.testo, alterato, new Set(['manomesso', 'b']))
    expect(errori(s).length).toBeGreaterThan(0)
    expect(errori(s).map(x => x.messaggio).join(' ')).toMatch(/append-only|prefisso/i)
  })

  it('rifiuta la rimozione di una riga', async () => {
    const primo = await registro(['a', 'b', 'c'])
    const secondo = await registro(['a', 'b'])
    expect(errori(await controllaIds(primo.testo, secondo.testo, new Set(['a', 'b']))).length).toBeGreaterThan(0)
  })

  it('rifiuta il riordino delle righe', async () => {
    const { testo } = await registro(['a', 'b'])
    const righe = testo.trim().split('\n')
    const invertito = [righe[1], righe[0]].join('\n') + '\n'
    expect(errori(await controllaIds(null, invertito, new Set(['a', 'b']))).length).toBeGreaterThan(0)
  })

  it('segnala uno slug attivo senza voce nel registro', async () => {
    const { testo } = await registro(['a'])
    const s = await controllaIds(null, testo, new Set(['a', 'orfano']))
    expect(errori(s).map(x => x.messaggio).join(' ')).toMatch(/orfano/)
  })
})

function item(slug: string, over: Partial<Item> = {}): Item {
  return { slug, title: slug, category: 'verbs', level: 'B1', prerequisites: [], concepts: ['x'], common_errors: [], status: 'reviewed', ...over }
}

function scelta(id: string, over: Partial<Domanda> = {}): Domanda {
  return { id, type: 'mcq', difficulty: 2, tests: 'x', prompt: `prompt ${id}`, options: ['aa', 'bb'], answer: 0, distractors: { '1': 'motivo' }, explanation: 'e', status: 'reviewed', reviewed_by: ['alice'], ...over } as Domanda
}

function catalogo(items: Item[], pools: Pool[]): Catalogo {
  return {
    lingua: { code: 'en', name: {}, direction: 'ltr', scripts: ['latn'], levels: { system: 'cefr', values: ['A1', 'B1', 'C1'] }, features: { readings: false, transliteration: false }, normalization: ['case'] },
    items: new Map(items.map(i => [i.slug, i])),
    pools: new Map(pools.map(p => [p.item, p])),
    idPerSlug: new Map(items.map((i, n) => [i.slug, n + 1])),
    slugPerId: new Map(items.map((i, n) => [n + 1, i.slug])),
  }
}

describe('controllaRiferimenti', () => {
  it('accetta un catalogo coerente', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001')] }])
    expect(controllaRiferimenti(cat).filter(s => s.gravita === 'errore')).toEqual([])
  })

  it('rifiuta un livello fuori dalla scala della lingua', () => {
    const cat = catalogo([item('a', { level: 'B7' })], [])
    expect(controllaRiferimenti(cat).map(s => s.messaggio).join(' ')).toMatch(/B7/)
  })

  it('rifiuta un prerequisito inesistente', () => {
    const cat = catalogo([item('a', { prerequisites: ['fantasma'] })], [])
    expect(controllaRiferimenti(cat).map(s => s.messaggio).join(' ')).toMatch(/fantasma/)
  })

  it('rifiuta un ciclo fra prerequisiti', () => {
    const cat = catalogo([item('a', { prerequisites: ['b'] }), item('b', { prerequisites: ['a'] })], [])
    expect(controllaRiferimenti(cat).map(s => s.messaggio).join(' ')).toMatch(/cicl/i)
  })

  it('rifiuta un pool che punta a un item inesistente', () => {
    const cat = catalogo([item('a')], [{ item: 'fantasma', next_id: 2, questions: [] }])
    expect(controllaRiferimenti(cat).map(s => s.messaggio).join(' ')).toMatch(/fantasma/)
  })

  it('rifiuta una domanda che dichiara un concetto non previsto dall'item', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { tests: 'inventato' })] }])
    expect(controllaRiferimenti(cat).map(s => s.messaggio).join(' ')).toMatch(/inventato/)
  })
})

describe('controllaQualita', () => {
  const avvisi = (c: Catalogo) => controllaQualita(c).map(s => s.messaggio).join(' | ')

  it('non segnala nulla su un pool sano', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, { options: ['aaaa', 'bbbb'], answer: i % 2, distractors: { '0': 'm', '1': 'm' }, prompt: `frase numero ${i}` }))
    expect(controllaQualita(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toEqual([])
  })

  it('segnala quando la risposta giusta è quasi sempre la più lunga', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, { options: ['si', 'una risposta molto più lunga'], answer: 1, distractors: { '0': 'm' }, prompt: `frase ${i}` }))
    expect(avvisi(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toMatch(/più lunga/)
  })

  it('segnala quando la risposta corretta è sempre nella stessa posizione', () => {
    const domande = Array.from({ length: 10 }, (_, i) =>
      scelta(`a-${String(i).padStart(4, '0')}`, { options: ['aaaa', 'bbbb'], answer: 0, distractors: { '1': 'm' }, prompt: `frase ${i}` }))
    expect(avvisi(catalogo([item('a')], [{ item: 'a', next_id: 11, questions: domande }]))).toMatch(/posizione/)
  })

  it('segnala un distrattore senza spiegazione', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { distractors: {} })] }])
    expect(avvisi(cat)).toMatch(/distrattor/)
  })

  it('segnala due domande quasi identiche', () => {
    const cat = catalogo([item('a')], [{
      item: 'a', next_id: 3,
      questions: [scelta('a-0001', { prompt: 'I have seen him twice' }), scelta('a-0002', { prompt: 'I have seen him twice.' })],
    }])
    expect(avvisi(cat)).toMatch(/simil|identic/i)
  })

  it('segnala un item reviewed senza domande reviewed', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { status: 'draft', reviewed_by: [] })] }])
    expect(avvisi(cat)).toMatch(/nessuna domanda/i)
  })

  it('gli esiti di qualità sono avvisi, non errori', () => {
    const cat = catalogo([item('a')], [{ item: 'a', next_id: 2, questions: [scelta('a-0001', { distractors: {} })] }])
    expect(controllaQualita(cat).every(s => s.gravita === 'avviso')).toBe(true)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- checks`
Expected: FAIL — il pacchetto non esiste.

- [ ] **Step 3: Implementare**

`packages/validate/package.json`:
```json
{
  "name": "@poliglotta/validate",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/cli.ts",
  "dependencies": {
    "@poliglotta/core": "*",
    "@poliglotta/schema": "*",
    "yaml": "^2.8.0"
  }
}
```

`packages/validate/src/report.ts`:
```ts
export interface Segnalazione {
  gravita: 'errore' | 'avviso'
  dove: string
  messaggio: string
}

export const errore = (dove: string, messaggio: string): Segnalazione =>
  ({ gravita: 'errore', dove, messaggio })

export const avviso = (dove: string, messaggio: string): Segnalazione =>
  ({ gravita: 'avviso', dove, messaggio })

export function stampa(segnalazioni: Segnalazione[]): void {
  const errori = segnalazioni.filter(s => s.gravita === 'errore')
  const avvisi = segnalazioni.filter(s => s.gravita === 'avviso')

  for (const s of [...errori, ...avvisi]) {
    const etichetta = s.gravita === 'errore' ? 'ERRORE' : 'avviso'
    console.log(`${etichetta}  ${s.dove}\n        ${s.messaggio}`)
  }

  if (segnalazioni.length === 0) console.log('Contenuti validi: nessun problema rilevato.')
  else console.log(`\n${errori.length} error${errori.length === 1 ? 'e' : 'i'}, ${avvisi.length} avvis${avvisi.length === 1 ? 'o' : 'i'}.`)
}
```

`packages/validate/src/checks/ids.ts`:
```ts
import { costruisciMappe, leggiRegistro, verificaCatena } from '@poliglotta/core'
import { errore, type Segnalazione } from '../report.js'

/**
 * `precedente` è il contenuto di ids.log al commit precedente (null se il file
 * è nuovo). Il controllo di append-only è il confronto di prefisso: non serve
 * nemmeno interpretare il contenuto per accorgersi di una manomissione.
 */
export async function controllaIds(
  precedente: string | null,
  attuale: string,
  slugAttivi: Set<string>,
): Promise<Segnalazione[]> {
  const dove = 'ids.log'
  const segnalazioni: Segnalazione[] = []

  if (precedente !== null && !attuale.startsWith(precedente)) {
    segnalazioni.push(errore(dove, 'il registro non è più append-only: il contenuto precedente non ne è un prefisso. Righe passate sono state modificate, riordinate o rimosse.'))
  }

  let voci
  try {
    voci = leggiRegistro(attuale)
  } catch (e) {
    return [...segnalazioni, errore(dove, (e as Error).message)]
  }

  for (const messaggio of await verificaCatena(voci)) {
    segnalazioni.push(errore(dove, messaggio))
  }

  const { idPerSlug } = costruisciMappe(voci)
  for (const slug of slugAttivi) {
    if (!idPerSlug.has(slug)) {
      segnalazioni.push(errore(dove, `l'item "${slug}" non ha un id assegnato nel registro`))
    }
  }
  for (const slug of idPerSlug.keys()) {
    if (!slugAttivi.has(slug)) {
      segnalazioni.push(errore(dove, `il registro assegna un id a "${slug}", ma quell'item non esiste: va ritirato con un'operazione retire`))
    }
  }

  return segnalazioni
}
```

`packages/validate/src/checks/refs.ts`:
```ts
import { ordineTopologico, type Catalogo } from '@poliglotta/core'
import { errore, type Segnalazione } from '../report.js'

export function controllaRiferimenti(cat: Catalogo): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []
  const livelli = new Set(cat.lingua.levels.values)

  for (const [slug, it] of cat.items) {
    const dove = `taxonomy/${slug}`
    if (!livelli.has(it.level)) {
      segnalazioni.push(errore(dove, `il livello "${it.level}" non esiste nella scala ${cat.lingua.levels.system} (${cat.lingua.levels.values.join(', ')})`))
    }
    for (const p of it.prerequisites) {
      if (!cat.items.has(p)) {
        segnalazioni.push(errore(dove, `il prerequisito "${p}" non corrisponde a nessun item`))
      }
    }
  }

  try {
    ordineTopologico(cat.items)
  } catch (e) {
    segnalazioni.push(errore('taxonomy', (e as Error).message))
  }

  for (const [slug, pool] of cat.pools) {
    const it = cat.items.get(slug)
    if (!it) {
      segnalazioni.push(errore(`questions/${slug}`, `il pool si riferisce all'item "${slug}", che non esiste`))
      continue
    }
    const concetti = new Set(it.concepts)
    for (const q of pool.questions) {
      if (!concetti.has(q.tests)) {
        segnalazioni.push(errore(
          `questions/${slug}#${q.id}`,
          `mette alla prova il concetto "${q.tests}", che non è fra i concepts dell'item (${it.concepts.join(', ')})`,
        ))
      }
    }
  }

  return segnalazioni
}
```

`packages/validate/src/checks/quality.ts`:
```ts
import type { Catalogo, Domanda } from '@poliglotta/core'
import { avviso, type Segnalazione } from '../report.js'

const MINIMO_PER_STATISTICHE = 8
const QUOTA_PIU_LUNGA = 0.6
const QUOTA_STESSA_POSIZIONE = 0.7

const impronta = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function controllaQualita(cat: Catalogo): Segnalazione[] {
  const segnalazioni: Segnalazione[] = []

  for (const [slug, pool] of cat.pools) {
    const dove = `questions/${slug}`
    const scelte = pool.questions.filter((q): q is Extract<Domanda, { type: 'mcq' }> => q.type === 'mcq')

    if (scelte.length >= MINIMO_PER_STATISTICHE) {
      const piuLunga = scelte.filter(q => {
        const massimo = Math.max(...q.options.map(o => o.length))
        return q.options[q.answer]!.length === massimo
      }).length
      if (piuLunga / scelte.length > QUOTA_PIU_LUNGA) {
        segnalazioni.push(avviso(dove, `nel ${Math.round((piuLunga / scelte.length) * 100)}% delle scelte multiple la risposta giusta è la più lunga: si può indovinare senza sapere la regola`))
      }

      const perPosizione = new Map<number, number>()
      for (const q of scelte) perPosizione.set(q.answer, (perPosizione.get(q.answer) ?? 0) + 1)
      const massimo = Math.max(...perPosizione.values())
      if (massimo / scelte.length > QUOTA_STESSA_POSIZIONE) {
        segnalazioni.push(avviso(dove, `la risposta corretta è nella stessa posizione nel ${Math.round((massimo / scelte.length) * 100)}% delle domande: va distribuita`))
      }
    }

    for (const q of scelte) {
      const mancanti = q.options
        .map((_, i) => i)
        .filter(i => i !== q.answer && !q.distractors[String(i)])
      if (mancanti.length > 0) {
        segnalazioni.push(avviso(`${dove}#${q.id}`, `mancano le spiegazioni per i distrattori in posizione ${mancanti.join(', ')}: senza non si può diagnosticare l'errore`))
      }
    }

    const viste = new Map<string, string>()
    for (const q of pool.questions) {
      const chiave = impronta(q.prompt)
      const gemella = viste.get(chiave)
      if (gemella) segnalazioni.push(avviso(`${dove}#${q.id}`, `è quasi identica a ${gemella}: nel pool conta come una domanda sola`))
      else viste.set(chiave, q.id)
    }

    const it = cat.items.get(slug)
    if (it?.status === 'reviewed' && !pool.questions.some(q => q.status === 'reviewed')) {
      segnalazioni.push(avviso(dove, "l'item è pubblicato ma non ha nessuna domanda reviewed: uscirà come sola spiegazione, senza esercizi"))
    }
  }

  return segnalazioni
}
```

`packages/validate/src/load.ts`:
```ts
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'yaml'
import { costruisciMappe, leggiRegistro, type Catalogo, type Item, type Pool } from '@poliglotta/core'
import { SchemaItem, SchemaLingua, SchemaPool, formattaErroriZod } from '@poliglotta/schema'
import { errore, type Segnalazione } from './report.js'

/** Estrae il frontmatter YAML da un file Markdown. */
function frontmatter(testo: string): unknown {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(testo)
  if (!m) throw new SyntaxError('manca il frontmatter YAML fra --- e ---')
  return parse(m[1]!)
}

async function fileRicorsivi(radice: string, estensione: string): Promise<string[]> {
  const voci = await readdir(radice, { withFileTypes: true, recursive: true })
  return voci
    .filter(v => v.isFile() && v.name.endsWith(estensione))
    .map(v => join(v.parentPath, v.name))
}

export async function caricaLingua(radice: string, codice: string): Promise<{ catalogo?: Catalogo; segnalazioni: Segnalazione[] }> {
  const base = join(radice, codice)
  const segnalazioni: Segnalazione[] = []

  const linguaGrezza = parse(await readFile(join(base, 'language.yaml'), 'utf8'))
  const lingua = SchemaLingua.safeParse(linguaGrezza)
  if (!lingua.success) {
    return { segnalazioni: formattaErroriZod(lingua.error, `${codice}/language.yaml`).map(m => errore(`${codice}/language.yaml`, m)) }
  }

  const items = new Map<string, Item>()
  for (const percorso of await fileRicorsivi(join(base, 'taxonomy'), '.md')) {
    const relativo = percorso.slice(base.length + 1)
    try {
      const parsed = SchemaItem.safeParse(frontmatter(await readFile(percorso, 'utf8')))
      if (!parsed.success) {
        segnalazioni.push(...formattaErroriZod(parsed.error, relativo).map(m => errore(relativo, m)))
        continue
      }
      items.set(parsed.data.slug, parsed.data as Item)
    } catch (e) {
      segnalazioni.push(errore(relativo, (e as Error).message))
    }
  }

  const pools = new Map<string, Pool>()
  for (const percorso of await fileRicorsivi(join(base, 'questions'), '.yaml')) {
    const relativo = percorso.slice(base.length + 1)
    const parsed = SchemaPool.safeParse(parse(await readFile(percorso, 'utf8')))
    if (!parsed.success) {
      segnalazioni.push(...formattaErroriZod(parsed.error, relativo).map(m => errore(relativo, m)))
      continue
    }
    pools.set(parsed.data.item, parsed.data as Pool)
  }

  const registro = leggiRegistro(await readFile(join(base, 'ids.log'), 'utf8'))
  const { idPerSlug, slugPerId } = costruisciMappe(registro)

  return { catalogo: { lingua: lingua.data, items, pools, idPerSlug, slugPerId }, segnalazioni }
}
```

`packages/validate/src/cli.ts`:
```ts
import { execFileSync } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { controllaIds } from './checks/ids.js'
import { controllaQualita } from './checks/quality.js'
import { controllaRiferimenti } from './checks/refs.js'
import { caricaLingua } from './load.js'
import { stampa, type Segnalazione } from './report.js'

/** Contenuto del file all'ultimo commit, o null se non era ancora versionato. */
function versionePrecedente(percorso: string): string | null {
  try {
    return execFileSync('git', ['show', `HEAD:${percorso}`], { encoding: 'utf8' })
  } catch {
    return null
  }
}

const radice = process.argv[2] ?? 'content'
const segnalazioni: Segnalazione[] = []

const lingue = (await readdir(radice, { withFileTypes: true }))
  .filter(v => v.isDirectory())
  .map(v => v.name)

for (const codice of lingue) {
  const { catalogo, segnalazioni: caricamento } = await caricaLingua(radice, codice)
  segnalazioni.push(...caricamento)
  if (!catalogo) continue

  const percorsoLog = join(radice, codice, 'ids.log')
  segnalazioni.push(...await controllaIds(
    versionePrecedente(percorsoLog),
    await readFile(percorsoLog, 'utf8'),
    new Set(catalogo.items.keys()),
  ))
  segnalazioni.push(...controllaRiferimenti(catalogo))
  segnalazioni.push(...controllaQualita(catalogo))
}

stampa(segnalazioni)
process.exit(segnalazioni.some(s => s.gravita === 'errore') ? 1 : 0)
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npm test -- checks && npm run typecheck`
Expected: PASS, 20 test.

- [ ] **Step 5: Commit**

```bash
git add packages/validate
git commit -m "Aggiunge il validatore dei contenuti con i controlli di append-only, riferimenti e qualità"
```

---

### Task 15: Contenuti di esempio e verifica dal capo alla coda

**Files:**
- Create: `content/en/language.yaml`, `content/en/ids.log`
- Create: `content/en/taxonomy/verbs/past-simple.md`, `content/en/taxonomy/verbs/present-perfect-vs-past-simple.md`
- Create: `content/en/questions/past-simple.yaml`, `content/en/questions/present-perfect-vs-past-simple.yaml`
- Create: `scripts/nuovo-id.ts`
- Test: `packages/validate/test/end-to-end.test.ts`

**Interfaces:**
- Consumes: tutto il resto
- Produces: `npm run validate` gira sui contenuti veri ed esce con 0. Il contenuto completo arriva nel piano 4; qui bastano due item per provare la catena.

- [ ] **Step 1: Scrivere il test che fallisce**

`packages/validate/test/end-to-end.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { caricaLingua } from '../src/load.js'
import { componiTest, costruisciReport, codificaProgresso, decodificaProgresso } from '@poliglotta/core'

const esegui = promisify(execFile)

describe('contenuti reali', () => {
  it('la CLI di validazione esce con 0', async () => {
    const { stdout } = await esegui('node', ['--experimental-strip-types', 'packages/validate/src/cli.ts', 'content'])
    expect(stdout).not.toMatch(/^ERRORE/m)
  })

  it('si caricano senza segnalazioni di errore', async () => {
    const { catalogo, segnalazioni } = await caricaLingua('content', 'en')
    expect(segnalazioni.filter(s => s.gravita === 'errore')).toEqual([])
    expect(catalogo!.items.size).toBeGreaterThanOrEqual(2)
    expect(catalogo!.idPerSlug.size).toBe(catalogo!.items.size)
  })

  it('ci si può comporre un test e leggerne il report', async () => {
    const { catalogo } = await caricaLingua('content', 'en')
    const test = componiTest(catalogo!, { modo: 'fixed', lunghezza: 5, seme: 'e2e' })
    expect(test.length).toBeGreaterThan(0)

    const progresso = {
      lingua: 'en',
      items: new Map(test.map(t => [t.slug, { seen: 5, correct: 1, seenQuestions: [1] }])),
      sconosciuti: [],
    }
    const report = costruisciReport(catalogo!, progresso)
    expect(report.deboli.length).toBeGreaterThan(0)

    const codice = await codificaProgresso(progresso, catalogo!.idPerSlug)
    const tornato = await decodificaProgresso(codice, catalogo!.slugPerId)
    expect(tornato.items.size).toBe(progresso.items.size)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npm test -- end-to-end`
Expected: FAIL — `content/en` non esiste.

- [ ] **Step 3: Creare i contenuti**

`content/en/language.yaml`:
```yaml
code: en
name:
  it: Inglese
  en: English
direction: ltr
scripts: [latn]
levels:
  system: cefr
  values: [A1, A2, B1, B2, C1, C2]
features:
  readings: false
  transliteration: false
normalization: [case, apostrophes, contractions-en]
```

`content/en/taxonomy/verbs/past-simple.md`:
```markdown
---
slug: past-simple
title: Past simple
category: verbs/tense-aspect
level: A2
prerequisites: []
concepts:
  - finished-time
  - sequence-of-events
common_errors:
  - wrong: "I have gone there last year"
    right: "I went there last year"
    why: finished-time-adverbial
status: reviewed
---

Il past simple colloca un fatto in un momento **concluso** del passato. È la
scelta obbligata quando la frase indica *quando* è successo — `yesterday`,
`last year`, `in 2019`, `two hours ago` — perché quel momento è chiuso e non
tocca il presente.

È anche il tempo con cui si raccontano gli eventi in sequenza: ogni verbo fa
avanzare la storia di un passo.
```

`content/en/taxonomy/verbs/present-perfect-vs-past-simple.md`:
```markdown
---
slug: present-perfect-vs-past-simple
title: Present perfect vs past simple
category: verbs/tense-aspect
level: B1
prerequisites: [past-simple]
concepts:
  - unfinished-time
  - life-experience
  - result-in-present
common_errors:
  - wrong: "I have seen him yesterday"
    right: "I saw him yesterday"
    why: finished-time-adverbial
  - wrong: "I went to London three times"
    right: "I have been to London three times"
    why: life-experience-without-time
status: reviewed
---

La differenza non sta nella distanza dell'evento, ma nel **rapporto col
presente**.

Il past simple chiude: l'evento sta in un momento finito e concluso. Il present
perfect tiene aperto: l'evento conta *adesso*, o perché il periodo di tempo non
è ancora finito, o perché è un'esperienza accumulata, o perché il risultato è
ancora sotto gli occhi.

Da qui la regola pratica: un'espressione di tempo concluso — `yesterday`,
`last week` — esclude il present perfect. Ma attenzione, non basta cercare le
parole: in `I've known him since yesterday` compare `yesterday` e il present
perfect è corretto, perché `since` apre un periodo che arriva fino a ora.
```

`content/en/questions/past-simple.yaml`:
```yaml
item: past-simple
next_id: 4
questions:
  - id: pastsimple-0001
    type: mcq
    difficulty: 1
    tests: finished-time
    prompt: "We ___ to the cinema last Friday."
    options: [go, went, have gone, were going]
    answer: 1
    distractors:
      "0": "Presente semplice con un'espressione di tempo passato"
      "2": "Present perfect con last Friday, che indica un momento concluso"
      "3": "Continuo per un evento puntuale e concluso"
    explanation: "\"last Friday\" indica un momento chiuso: serve il past simple."
    status: reviewed
    reviewed_by: [ribben]

  - id: pastsimple-0002
    type: gap
    difficulty: 2
    tests: sequence-of-events
    prompt: "She opened the door, ___ (look) around and left."
    accept: [looked]
    explanation: "Nella sequenza narrativa tutti i verbi restano al past simple."
    status: reviewed
    reviewed_by: [ribben]

  - id: pastsimple-0003
    type: error-id
    difficulty: 3
    tests: finished-time
    prompt: "I have finished the report two hours ago"
    wrong_token: 1
    accept: [finished]
    explanation: "\"two hours ago\" chiude il tempo: il present perfect non è ammesso."
    status: reviewed
    reviewed_by: [ribben]
```

`content/en/questions/present-perfect-vs-past-simple.yaml`:
```yaml
item: present-perfect-vs-past-simple
next_id: 5
questions:
  - id: ppvps-0001
    type: mcq
    difficulty: 2
    tests: life-experience
    prompt: "I ___ that film three times."
    options: [saw, have seen, was seeing, had seen]
    answer: 1
    distractors:
      "0": "Tratta un'esperienza accumulata come un evento datato"
      "2": "Usa il continuo per uno stato"
      "3": "Trapassato senza un punto di riferimento nel passato"
    explanation: "Esperienza di vita, senza indicazione di quando: present perfect."
    status: reviewed
    reviewed_by: [ribben]

  - id: ppvps-0002
    type: mcq
    difficulty: 2
    tests: unfinished-time
    prompt: "I ___ him yesterday."
    options: [have seen, saw, have been seeing, see]
    answer: 1
    distractors:
      "0": "Present perfect con un'espressione di tempo concluso"
      "2": "Continuo per un incontro puntuale"
      "3": "Presente per un fatto passato"
    explanation: "\"yesterday\" chiude il periodo: past simple."
    status: reviewed
    reviewed_by: [ribben]

  - id: ppvps-0003
    type: mcq
    difficulty: 4
    tests: unfinished-time
    prompt: "I ___ him since yesterday."
    options: [saw, have known, knew, was knowing]
    answer: 1
    distractors:
      "0": "Si ferma su \"yesterday\" senza vedere che \"since\" apre il periodo"
      "2": "Past simple con since, che richiede un periodo aperto"
      "3": "Continuo con un verbo di stato"
    explanation: "Qui \"yesterday\" compare ma \"since\" apre un periodo che arriva fino a ora: present perfect. È il caso che smaschera chi ha imparato solo \"yesterday → past simple\"."
    status: reviewed
    reviewed_by: [ribben]

  - id: ppvps-0004
    type: gap
    difficulty: 3
    tests: result-in-present
    prompt: "Look! Someone ___ (break) the window."
    accept: [has broken]
    explanation: "Il risultato è visibile adesso: present perfect."
    status: reviewed
    reviewed_by: [ribben]
```

`content/en/ids.log` — **non si scrive a mano**: si genera con lo script del passo successivo.

`scripts/nuovo-id.ts`:
```ts
/**
 * Assegna o ritira l'id di un item, aggiungendo una voce a ids.log.
 * È l'unico modo previsto per toccare quel file.
 *
 *   node --experimental-strip-types scripts/nuovo-id.ts en assign past-simple
 *   node --experimental-strip-types scripts/nuovo-id.ts en retire vecchio-item
 */
import { execFileSync } from 'node:child_process'
import { appendFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { aggiungiVoce, leggiRegistro, type VoceId } from '@poliglotta/core'

const [lingua, op, slug] = process.argv.slice(2)
if (!lingua || (op !== 'assign' && op !== 'retire') || !slug) {
  console.error('uso: nuovo-id.ts <lingua> <assign|retire> <slug>')
  process.exit(2)
}

const percorso = join('content', lingua, 'ids.log')
let voci: VoceId[] = []
try {
  voci = leggiRegistro(await readFile(percorso, 'utf8'))
} catch {
  // il registro non esiste ancora: si parte da vuoto
}

const autore = execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim()
const oggi = new Date().toISOString().slice(0, 10)
const voce = await aggiungiVoce(voci, { op, slug, at: oggi, by: autore })

await appendFile(percorso, JSON.stringify(voce) + '\n')
console.log(`${op}: ${slug} → id ${voce.id}`)
```

Poi si eseguono, nell'ordine:
```bash
node --experimental-strip-types scripts/nuovo-id.ts en assign past-simple
node --experimental-strip-types scripts/nuovo-id.ts en assign present-perfect-vs-past-simple
```

- [ ] **Step 4: Eseguire tutto**

Run: `npm test && npm run typecheck && npm run validate`
Expected: tutti i test passano, nessun errore di tipo, il validatore esce con 0 e non stampa righe `ERRORE`.

- [ ] **Step 5: Commit**

```bash
git add content scripts packages/validate/test/end-to-end.test.ts
git commit -m "Aggiunge i primi contenuti inglesi e lo script di assegnazione degli id"
```

---

### Task 16: Hook di pre-commit

**Files:**
- Create: `.githooks/pre-commit`
- Modify: `package.json` (script `prepare`)

**Interfaces:**
- Consumes: `npm run validate`, `npm test`
- Produces: la validazione gira prima di ogni commit, come in `sito-personale`.

- [ ] **Step 1: Scrivere l'hook**

`.githooks/pre-commit`:
```bash
#!/usr/bin/env bash
set -euo pipefail

# Se il commit non tocca né i contenuti né il codice che li interpreta,
# non c'è niente da validare.
if git diff --cached --name-only | grep -qE '^(content/|packages/)'; then
  echo "→ validazione dei contenuti"
  npm run --silent validate
  echo "→ test"
  npm test --silent
fi
```

`package.json`, aggiungere agli script:
```json
"prepare": "git config core.hooksPath .githooks"
```

- [ ] **Step 2: Attivare e verificare che blocchi un contenuto rotto**

```bash
chmod +x .githooks/pre-commit
npm run prepare
```

Poi, per verificare che l'hook faccia davvero il suo lavoro:
```bash
sed -i 's/level: B1/level: B7/' content/en/taxonomy/verbs/present-perfect-vs-past-simple.md
git add content && git commit -m "prova che deve fallire"
```
Expected: il commit viene rifiutato con `ERRORE ... il livello "B7" non esiste nella scala cefr`.

Ripristinare:
```bash
git checkout content/en/taxonomy/verbs/present-perfect-vs-past-simple.md
```

- [ ] **Step 3: Commit**

```bash
git add .githooks package.json
git commit -m "Valida contenuti e test prima di ogni commit"
```

---

## Autoverifica del piano

**Copertura dello spec.** §4 architettura → Task 1; §6.1 pacchetto lingua → Task 13, 15; §6.2 item → Task 13, 15; §6.3 pool e tre tipi di domanda → Task 13, 15; §6.4 stati di revisione → Task 7 (i pack escludono le bozze), 13, 14; §7 registro id → Task 5, 14, 15; §8 motore → Task 10, 11; §8 padronanza e report → Task 9; §9 save code → Task 6; §10 pack offuscati → Task 7; §13 controlli automatici → Task 14; §15 testing → ogni task.

Restano fuori da questo piano, per costruzione: §11 pannello admin, §12 segnalazioni, §14 sviluppo locale con `run_all.sh` (piano 3); la generazione assistita `gen:plan` e il `wordlist.tsv` (piano 4); il sito Astro (piano 2). Il controllo lessicale di §13 slitta al piano 4 insieme alla lista di frequenza da cui dipende.

**Coerenza dei nomi.** `Catalogo` con i campi `lingua`/`items`/`pools`/`idPerSlug`/`slugPerId` è usato identico in `mastery.ts`, `compose.ts`, `placement.ts`, `refs.ts`, `quality.ts` e `load.ts`. `Segnalazione` con `gravita`/`dove`/`messaggio` è la stessa in tutti i controlli. `componiTest` restituisce `DomandaComposta[]` sia in `compose.ts` sia in `placement.ts`. `Progresso` con `lingua`/`items`/`sconosciuti` è lo stesso in `savecode.ts` e `mastery.ts`.

**Rischio noto.** Il Task 13 usa `z.discriminatedUnion` su schemi già passati per `.refine()`, costruzione che alcune versioni di Zod rifiutano. La nota nel task indica la via alternativa (`z.union`), e i test verificano il comportamento, non la costruzione.
