# Poliglotta — Piano 3: la lingua di chi studia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separare lo *stimolo* (nella lingua studiata) dal *commento* (nella lingua di chi studia), così che un tedesco possa studiare l'inglese senza leggere italiano — e così che aggiungere una lingua veicolare sia un lavoro di traduzione, non di rifacimento.

**Architecture:** Ogni item esiste in due file: uno **base** con struttura e stimoli, uno di **glossa** per ogni lingua veicolare, con titolo, spiegazione, `explanation` e `distractors`. `packages/content` li fonde e restituisce al resto del sistema la stessa `Domanda` completa di prima — quindi `packages/core` non cambia di una riga. Gli indirizzi diventano `/{veicolare}/{studiata}/…` e i pack `/packs/{studiata}/{veicolare}/`.

**Tech Stack:** Invariato. Zod, yaml, Astro.

## Global Constraints

- **`packages/core` non viene toccato.** Se un task lo richiede, il modello è sbagliato.
- **Nessun testo veicolare nei file base.** Il validatore deve poterlo far rispettare.
- **Niente ripiego su un'altra lingua**: un item senza glossa `reviewed` nella lingua richiesta non viene pubblicato in quella lingua. Mostrare italiano a un tedesco è il problema che stiamo risolvendo.
- **Nessuna stringa scritta a mano nelle pagine.** Ogni testo dell'interfaccia passa da `content/interfaccia/<lingua>.json`.
- Commit alla fine di ogni task, in italiano, all'imperativo.

## Struttura dei file

```
content/
├── interfaccia/
│   ├── it.json                     stringhe del sito, riferimento
│   └── en.json
└── en/
    ├── language.yaml
    ├── ids.log
    ├── taxonomy/verbs/past-simple.yaml      ← era .md, ora senza corpo
    ├── questions/past-simple.yaml           ← senza explanation né distractors
    └── in/
        ├── it/
        │   ├── meta.yaml                    nomi di categorie e concetti
        │   ├── taxonomy/verbs/past-simple.md
        │   └── questions/past-simple.yaml
        └── en/…

packages/content/src/
├── load.ts        caricaCorso: fonde base e glossa
├── glossa.ts      lettura dei file di glossa
└── interfaccia.ts caricaInterfaccia + tipo delle chiavi

apps/site/src/pages/
├── index.astro                  scelta della lingua
└── [veicolare]/[studiata]/…     tutto il resto
```

---

### Task 1: Gli schemi dei due strati

**Files:**
- Modify: `packages/schema/src/index.ts`
- Test: `packages/schema/test/schema.test.ts`

**Interfaces:**
- Produces:
  - `SchemaItemBase` — come `SchemaItem` ma **senza** `title`
  - `SchemaGlossaItem` — `{ item, title, status, reviewed_by }`
  - `SchemaPoolBase` — domande senza `explanation` né `distractors`
  - `SchemaGlossaPool` — `{ item, questions: [{ id, explanation, distractors?, status, reviewed_by }] }`
  - `SchemaMeta` — `{ nome, categorie, concetti, status, reviewed_by }`
  - `SchemaInterfaccia` — `Record<string, string>`

- [ ] **Step 1: Scrivere i test che falliscono**

Aggiungere a `packages/schema/test/schema.test.ts`:
```ts
describe('separazione fra base e glossa', () => {
  const base = {
    slug: 'past-simple', category: 'verbs', level: 'A2', prerequisites: [],
    concepts: ['finished-time'], common_errors: [], status: 'reviewed',
  }

  it('il file base non ammette testo nella lingua di chi studia', () => {
    expect(SchemaItemBase.safeParse({ ...base, title: 'Past simple' }).success).toBe(false)
  })

  it('il file base resta valido senza titolo', () => {
    expect(SchemaItemBase.safeParse(base).success).toBe(true)
  })

  it('una domanda base non porta spiegazioni', () => {
    const q = { id: 'ps-0001', type: 'mcq', difficulty: 1, tests: 'finished-time', prompt: 'a ___ b', options: ['x', 'y'], answer: 0, status: 'draft', reviewed_by: [] }
    expect(SchemaPoolBase.safeParse({ item: 'past-simple', next_id: 2, questions: [q] }).success).toBe(true)
    expect(SchemaPoolBase.safeParse({ item: 'past-simple', next_id: 2, questions: [{ ...q, explanation: 'perché' }] }).success).toBe(false)
  })

  it('una glossa di item vuole titolo e stato', () => {
    expect(SchemaGlossaItem.safeParse({ item: 'past-simple', title: 'Past simple', status: 'reviewed', reviewed_by: ['x'] }).success).toBe(true)
    expect(SchemaGlossaItem.safeParse({ item: 'past-simple', status: 'reviewed', reviewed_by: ['x'] }).success).toBe(false)
  })

  it('una glossa reviewed deve avere un revisore', () => {
    expect(SchemaGlossaItem.safeParse({ item: 'a', title: 'A', status: 'reviewed', reviewed_by: [] }).success).toBe(false)
  })

  it('una glossa di pool porta spiegazioni per id', () => {
    const g = { item: 'past-simple', questions: [{ id: 'ps-0001', explanation: 'perché', distractors: { '1': 'motivo' }, status: 'reviewed', reviewed_by: ['x'] }] }
    expect(SchemaGlossaPool.safeParse(g).success).toBe(true)
  })

  it('meta dichiara i nomi leggibili di categorie e concetti', () => {
    const m = { nome: 'Inglese', categorie: { verbs: 'Verbi' }, concetti: { 'finished-time': 'tempo concluso' }, status: 'reviewed', reviewed_by: ['x'] }
    expect(SchemaMeta.safeParse(m).success).toBe(true)
  })
})
```

- [ ] **Step 2: Eseguire per verificare il fallimento**

Run: `npx vitest run schema` — FAIL, gli schemi non esistono.

- [ ] **Step 3: Implementare**

`SchemaItemBase` è `SchemaItem` senza `title`, con `.strict()` così un `title` rimasto per sbaglio nel file base viene rifiutato invece di essere ignorato — è il modo per far rispettare dal validatore il vincolo «nessun testo veicolare nei file base».

Stessa cosa per le domande base: `.strict()` fa fallire un `explanation` dimenticato.

```ts
const glossaBase = {
  status: z.enum(['draft', 'reviewed']),
  reviewed_by: z.array(z.string()).default([]),
}
const revisoreObbligatorio = <T extends { status: string; reviewed_by: string[] }>(g: T) =>
  g.status !== 'reviewed' || g.reviewed_by.length > 0

export const SchemaGlossaItem = z.object({
  item: slug,
  title: z.string().min(1),
  ...glossaBase,
}).refine(revisoreObbligatorio, { message: "una glossa reviewed deve indicare chi l'ha revisionata", path: ['reviewed_by'] })
```

- [ ] **Step 4: Eseguire per verificare che passi**

Run: `npx vitest run schema && npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git add packages/schema && git commit -m "Separa gli schemi dello strato base da quelli delle glosse"
```

---

### Task 2: Il caricatore fonde base e glossa

**Files:**
- Modify: `packages/content/src/load.ts`
- Create: `packages/content/src/glossa.ts`, `packages/content/src/interfaccia.ts`
- Test: `packages/content/test/load.test.ts`, `packages/content/test/glossa.test.ts`

**Interfaces:**
- Produces:
  - `elencaCorsi(radice): Promise<Array<{ studiata: string; veicolari: string[] }>>`
  - `caricaCorso(radice, studiata, veicolare): Promise<{ catalogo?: CatalogoCaricato; segnalazioni: Segnalazione[] }>`
  - `caricaInterfaccia(radice, veicolare): Promise<Record<string, string>>`
  - `CatalogoCaricato` guadagna `nomiCategoria: Map<string,string>` e `nomiConcetto: Map<string,string>`
- Il catalogo restituito contiene `Item` e `Domanda` **complete**, identiche a prima della divisione: è ciò che permette a `core` di non cambiare.

Regole della fusione:
1. item base `reviewed` + glossa `reviewed` → item pubblicato, `status: 'reviewed'`;
2. una delle due in `draft` → item con `status: 'draft'`, quindi non pubblicato;
3. glossa mancante → item con `status: 'draft'` e **un avviso**, non un errore: una traduzione incompleta è uno stato legittimo;
4. glossa che nomina un item o una domanda inesistenti → **errore**.

- [ ] **Step 1: Scrivere i test che falliscono**

`packages/content/test/glossa.test.ts` verifica le quattro regole su fixture minime sotto `packages/content/test/fixtures/corso/`, con una lingua veicolare completa (`it`) e una incompleta (`xx`, che gloss a un item solo).

```ts
it('fonde stimolo e commento in una domanda completa', async () => {
  const { catalogo } = await caricaCorso(FIXTURE, 'en', 'it')
  const q = catalogo!.pools.get('uno')!.questions[0]!
  expect(q.prompt).toBe('I ___ it.')          // dallo strato base
  expect(q.explanation).toBe('perché sì')      // dalla glossa
})

it('non pubblica un item la cui glossa manca', async () => {
  const { catalogo, segnalazioni } = await caricaCorso(FIXTURE, 'en', 'xx')
  expect(catalogo!.items.get('due')!.status).toBe('draft')
  expect(segnalazioni.some(s => s.gravita === 'avviso' && /due/.test(s.messaggio))).toBe(true)
  expect(segnalazioni.filter(s => s.gravita === 'errore')).toEqual([])
})

it('segnala come errore una glossa che nomina un item inesistente', async () => { … })
it('elenca le lingue veicolari disponibili per ogni corso', async () => { … })
```

- [ ] **Step 2: Eseguire per verificare il fallimento**
- [ ] **Step 3: Implementare**
- [ ] **Step 4: Eseguire per verificare che passi**
- [ ] **Step 5: Commit**

---

### Task 3: Dividere i contenuti esistenti e aggiungere l'inglese

**Files:**
- Move/Create: tutto sotto `content/en/`
- Create: `content/interfaccia/it.json`, `content/interfaccia/en.json`
- Test: `packages/validate/test/end-to-end.test.ts`

I due item esistenti si dividono in base + `in/it/`, e si traducono in `in/en/` — che serve a provare il meccanismo con due lingue vere, non a fingerlo con una lingua finta.

Ogni chiave dell'interfaccia esiste in entrambi i file, e un test lo verifica: una chiave mancante in una lingua è un buco visibile nella pagina.

- [ ] **Step 1..5** come sopra.

---

### Task 4: Il validatore controlla ogni coppia

**Files:**
- Modify: `packages/validate/src/cli.ts`, `packages/validate/src/checks/refs.ts`
- Create: `packages/validate/src/checks/traduzioni.ts`
- Test: `packages/validate/test/checks.test.ts`

Nuovi controlli:
- ogni chiave di `content/interfaccia/<L>.json` esiste in tutte le lingue (**errore** se manca, perché produce un buco nella pagina);
- ogni categoria e ogni concetto usati dalla tassonomia hanno un nome in `meta.yaml` (**errore**: senza, il report direbbe `unfinished-time` a un utente);
- copertura della traduzione per lingua (**avviso** con la percentuale).

La CLI stampa in coda un riepilogo per corso e lingua veicolare, così si vede a colpo d'occhio quanto manca.

---

### Task 5: I pack diventano per coppia

**Files:**
- Modify: `apps/site/scripts/genera-pack.ts`, `apps/site/src/isole/pacchetti.ts`
- Test: `apps/site/test/genera-pack.test.ts`, `apps/site/test/pacchetti.test.ts`

`public/packs/<studiata>/<veicolare>/index.json` e `<slug>.pack`. L'indice guadagna `nomiCategoria` e `nomiConcetto`, che servono al report e alla mappa.

---

### Task 6: Le pagine passano sotto `/{veicolare}/{studiata}/`

**Files:**
- Move: le pagine sotto `apps/site/src/pages/[veicolare]/[studiata]/`
- Create: `apps/site/src/i18n.ts` — l'accesso alle stringhe
- Modify: layout, isole, tutte le pagine
- Test: `apps/site/test/build.test.ts`

`getStaticPaths` genera il prodotto cartesiano dei corsi disponibili. Nessuna stringa resta scritta a mano: il layout riceve `t` e lo passa.

Le isole ricevono le stringhe dal DOM (`data-` sul contenitore) o da un modulo generato: **niente `import` di JSON di lingua dentro le isole**, che spedirebbe tutte le lingue a tutti.

---

### Task 7: La radice sceglie la lingua

**Files:**
- Create: `apps/site/src/pages/index.astro` (nuovo), `apps/site/src/pages/404.astro`

`/` elenca le lingue disponibili e, con un frammento di script, propone quella di `navigator.language` **senza reindirizzare d'ufficio**: indovinare la lingua sbagliata e non lasciare via d'uscita è peggio che chiedere.

---

## Autoverifica del piano

**Copertura.** §3-bis strati → Task 1, 2; disposizione dei file → Task 3; regola di pubblicazione estesa → Task 2; indirizzi → Task 6, 7; pack per coppia → Task 5; «core non cambia» → vincolo globale, verificato dal fatto che nessun task lo modifica.

**Rischi.**
1. Il numero di pagine generate cresce come *veicolari × studiate × item*. Con 2×1×2 è nulla; a regime va tenuto d'occhio.
2. Lo stimolo è duplicato in ogni pack veicolare. Scelta consapevole: qualche KB contro una seconda richiesta per item.
3. Spostare le pagine sotto due segmenti dinamici rompe ogni collegamento interno: vanno tutti generati da una funzione, non scritti a mano.
