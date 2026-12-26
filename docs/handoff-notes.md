> **Archivio storico.** Questo documento risale al prototipo iniziale (dicembre 2026). Per l'architettura vigente e i comandi attuali consultare [ARCHITECTURE.md](ARCHITECTURE.md) e [DEVELOPMENT.md](DEVELOPMENT.md).

# Poliglotta — consegna del lavoro

Questo documento è pensato per essere dato a un assistente che non ha mai
visto il progetto. Contiene il contesto, le regole che non si violano, e il
lavoro che resta, in ordine di priorità.

---

## 1. Cos'è

Un sito dove si studiano le **regole grammaticali** di una lingua e si misura
il proprio livello con test seri. Il valore non è il generico «test di
inglese»: è la **granularità del responso**. Non «sei B2», ma «i tempi verbali
li padroneggi, l'inversione la sbagli in tre casi su cinque, e la regola è
questa». Da lì si studia quella regola, si fanno esercizi mirati, si rimisura.

Repo: `<local-repo-path>`
GitHub: `https://github.com/vesta-learning/poliglotta`, ramo `main`.
Si lavora **direttamente su `main`**, tutto in locale, nessun deploy attivo.

```bash
npm install
./run_all.sh            # sito su http://localhost:4321
npm test                # 248 test
npm run typecheck       # tsc su ogni pacchetto + astro check
npm run validate        # controlla content/
```

Un hook di pre-commit esegue validatore e test a ogni commit che tocca
`content/`, `packages/` o `scripts/`. Se fallisce, il commit non avviene.

Documenti da leggere prima di toccare qualcosa:
- `docs/superpowers/specs/2026-08-10-poliglotta-design.md` — il design e i
  limiti accettati consapevolmente
- `docs/superpowers/plans/` — i tre piani già eseguiti

**La lingua del progetto è l'italiano**: commenti, messaggi di commit, nomi di
funzioni e variabili. I messaggi di commit sono all'imperativo
(«Aggiunge…», «Ripara…»). Mantenere questa convenzione.

---

## 2. Com'è fatto

```
content/                     i dati. LA VERITÀ. Versionati in git.
├── interfaccia/it.json      le stringhe del sito, una per lingua
├── interfaccia/en.json
└── en/                      LA LINGUA STUDIATA
    ├── language.yaml        scala dei livelli, scrittura, normalizzazione
    ├── ids.log              registro append-only degli id numerici
    ├── taxonomy/**/*.yaml   struttura e stimoli — nessun testo da tradurre
    ├── questions/*.yaml     idem
    └── in/                  il commento, una cartella per lingua veicolare
        ├── it/meta.yaml, taxonomy/**/*.md, questions/*.yaml
        └── en/…

packages/core        logica pura: composizione test, correzione, padronanza,
                     save code, pack. Nessun DOM, nessuna API di piattaforma.
packages/schema      schemi Zod: la forma di un singolo file
packages/content     legge content/ e fonde i due strati
packages/validate    CLI: i vincoli che attraversano più file
apps/site            Astro a output statico
scripts/nuovo-id.ts  assegna gli id numerici
```

### Le due lingue

Ogni pagina ne mette in gioco due, e confonderle rende il prodotto
inutilizzabile fuori dall'Italia:

- **lingua studiata** — l'inglese
- **lingua veicolare** — quella di chi studia: italiano, inglese, domani il
  tedesco

Il contenuto ha **tre strati**:

| Strato | Lingua | Campi | File |
|---|---|---|---|
| stimolo | studiata | `prompt`, `options`, `accept`, `common_errors.wrong/right` | `content/en/questions/`, `taxonomy/` |
| struttura | nessuna | `slug`, `level`, `category`, `prerequisites`, `concepts`, `difficulty`, `tests`, `answer`, `wrong_token`, `id` | idem |
| commento | veicolare | `title`, corpo Markdown, `explanation`, `distractors`, nomi di categorie e concetti | `content/en/in/<lingua>/` |

Gli indirizzi sono `/{veicolare}/{studiata}/…` — per esempio
`/it/en/past-simple/`. I pack sono `/packs/{studiata}/{veicolare}/`.

---

## 3. Le regole che non si violano

Sono invarianti già in vigore, verificate da test. Romperle è il modo più
rapido di fare danni silenziosi.

### 3.1 Gli id degli item non cambiano e non si riciclano mai

`content/en/ids.log` è un log a sola aggiunta con catena di hash. Quegli id
numerici finiscono **dentro i codici di salvataggio degli studenti**:
cambiarne uno significa attribuire a un item il punteggio di un altro, in
silenzio, senza errori.

Per assegnare un id a un nuovo item si usa **solo** lo script:

```bash
node scripts/nuovo-id.ts en assign nome-del-nuovo-item
node scripts/nuovo-id.ts en retire vecchio-item
```

Mai modificare `ids.log` a mano. Tre controlli indipendenti lo rifiutano:
confronto di prefisso col commit precedente, integrità della catena di hash,
coerenza con la tassonomia.

### 3.2 `packages/core` non conosce la piattaforma

Niente `import 'node:*'`, niente `process`, niente `require`, niente
`__dirname`. Solo API web standard (`CompressionStream`, `crypto.subtle`,
`TextEncoder`). Serve perché lo stesso codice gira in Node, nel browser e nei
Worker Cloudflare — ed è il motivo per cui il formato del save code esiste in
**una** implementazione invece che in tre.

Il test `packages/core/test/portabilita.test.ts` ispeziona il sorgente e
fallisce se compare uno di quei costrutti. **Il typecheck da solo non basta**:
`types: []` toglie i tipi globali di Node, non la risoluzione dei moduli.

### 3.3 Le frasi non si scrivono mai con `innerHTML`

Il contenuto lo scrivono collaboratori e agenti. Un `<img onerror>` dentro una
frase d'esempio diventerebbe uno script nel browser di chi studia. Si usa
`document.createElement` e `textContent`. C'è un test che lo verifica in
`apps/site/test/rendi-domanda.test.ts`.

### 3.4 Si pubblica solo ciò che è `reviewed`, in entrambi gli strati

Un item raggiunge chi studia in lingua L solo se **il file base è `reviewed`
e la sua glossa in L è `reviewed`**. Idem per ogni domanda.

Una traduzione a metà produce **meno item**, mai item con dentro il testo di
un'altra lingua. Niente ripiego su un'altra lingua: mostrare italiano a un
tedesco è il problema che stiamo risolvendo.

### 3.5 Nessuna stringa dell'interfaccia scritta a mano nelle pagine

Ogni testo passa da `content/interfaccia/<lingua>.json` tramite
`apps/site/src/i18n.ts`. Le isole leggono le stringhe **dal DOM** (blocco
`<script type="application/json" id="stringhe-interfaccia">` inserito dal
layout), non con un `import`: importarle spedirebbe tutte le lingue a tutti.

Il validatore **fallisce** se una lingua non ha tutte le chiavi della lingua
di riferimento (`it`), perché una chiave mancante è un buco visibile.

### 3.6 `hidden` deve vincere su `display`

C'è una regola globale `[hidden] { display: none !important }` in
`apps/site/src/stili/globale.css`. Non toglierla: senza, un elemento con una
classe che dichiara `display: flex` resta visibile pur avendo l'attributo
`hidden`, e il difetto passa inosservato perché lo stato del DOM è corretto.

### 3.7 La riga di scrittura è una sottolineatura, non uno sfondo

La firma visiva del sito è il foglio a righe: il testo poggia sulle righe, e
il buco di un esercizio è quella riga resa spessa. È realizzato con
`text-decoration: underline` + `text-underline-offset` (classe
`.riga-scrittura` e `.vuoto`), **non** con un gradiente di sfondo. Motivo: la
sottolineatura è ancorata alla linea di base, quindi riga e buco coincidono
per costruzione a qualsiasi corpo. Un gradiente andrebbe riaccordato a ogni
cambio di dimensione e sbaglierebbe in silenzio — è già successo.

### 3.8 Ogni lavoro segue TDD

Scrivere prima il test, eseguirlo per **vederlo fallire**, poi implementare,
poi rieseguirlo. Non saltare il passaggio del fallimento: un test che non è
mai fallito non dimostra nulla.

---

## 4. Il lavoro che resta

### PRIORITÀ 1 — Chiudere il cerchio diagnostico

È il buco più grosso e non si vede guardando il sito. La tesi del prodotto è
*test → scopri cosa non sai → studia quello → rimisura*. Oggi l'ultimo passo
non esiste.

#### 1.1 `modo` è dichiarato e non usato — decidere

In `packages/core/src/compose.ts`, `RichiestaTest` dichiara
`modo: 'fixed' | 'drill' | 'review'`. **Quel campo non viene mai letto.** Le
modalità sono la stessa funzione con `ambito` diverso. Un'API che promette
quattro comportamenti e ne fa uno è peggio di una che ne promette uno.

Fare così:
- **togliere `modo` da `RichiestaTest`** in `packages/core/src/compose.ts`, e
  aggiornare i chiamanti (`placement.ts`, `apps/site/src/isole/quiz.ts`, i
  test in `packages/core/test/compose.test.ts` e
  `apps/site/test/quiz.test.ts`);
- **tenere `modo` in `ConfigQuiz`** (`apps/site/src/isole/quiz.ts`): lì ha un
  senso vero, perché decide *come si calcola l'ambito*.

Verifica: `npm test && npm run typecheck` verdi, nessun cambiamento di
comportamento osservabile.

#### 1.2 La modalità ripasso, davvero

Oggi `modo: 'review'` si comporta come `fixed`. Deve invece comporre il test
**solo sugli item che lo studente sbaglia**.

In `Quiz.avvia` (`apps/site/src/isole/quiz.ts`), quando `cfg.modo === 'review'`:
1. costruire il report con `costruisciReport(catalogo, progresso)` da
   `@poliglotta/core`;
2. prendere `report.daStudiare` (è già ordinato per prerequisiti: in cima c'è
   ciò che va sistemato per primo);
3. passare quegli slug come `ambito.items`;
4. se `daStudiare` è vuoto, restituire un test vuoto — la pagina mostrerà il
   messaggio `test.niente`, che esiste già in `content/interfaccia/*.json`.

Test da scrivere in `apps/site/test/quiz.test.ts`: dato un progresso in cui un
item ha 8 viste e 1 giusta e un altro 8 viste e 8 giuste, il ripasso deve
pescare solo dal primo.

#### 1.3 Una pagina per scegliere il test

Oggi si arriva al test solo dal collegamento «piazzamento» o scrivendo l'URL a
mano. Le modalità `fixed` per livello o per categoria sono irraggiungibili.

Creare `apps/site/src/pages/[veicolare]/[studiata]/test.astro` → quando
**non ci sono parametri nella query**, mostrare la scelta invece di partire:

- **Piazzamento** — «scopri il tuo livello», ~30-40 domande adattive
- **Per livello** — un menu con `catalogo.lingua.levels.values`, lunghezza a
  scelta fra 10 / 25 / 50
- **Per area** — un menu con le categorie e i loro nomi leggibili
  (`indice.nomiCategoria`)
- **Ripassa i tuoi errori** — visibile solo se il progresso locale contiene
  almeno un item debole; disabilitato con una spiegazione altrimenti

Ogni scelta costruisce l'indirizzo con `via.test()` da
`apps/site/src/i18n.ts`. **Non comporre URL a mano**: hanno due segmenti di
lingua e si rompono in silenzio.

Le stringhe nuove vanno aggiunte a **entrambi** i file di
`content/interfaccia/`, altrimenti il validatore blocca la build.

#### 1.4 Dal report all'azione

In `apps/site/src/isole/rendi-report.ts`, sotto l'elenco «da sistemare»,
aggiungere un pulsante che porta a `via.test(v, s, { modo: 'review', n: 20 })`.
È l'anello che chiude il cerchio: oggi il report ti dice cosa non sai e ti
lascia lì.

#### 1.5 Tastiera nel quiz

Nel `<script>` di `test.astro`: i tasti `1`-`9` scelgono l'opzione
corrispondente nelle scelte multiple, `Invio` avanza quando il pulsante
«Avanti» è visibile. Non intercettare i tasti mentre il fuoco è dentro un
campo di testo (le domande di completamento hanno un `input`).

---

### PRIORITÀ 2 — Il pannello di amministrazione

Senza, nessun non-tecnico può scrivere né tradurre — e la traduzione è
esattamente il lavoro che la struttura a due strati ha appena reso possibile.

L'architettura è già decisa nel design (§11 e §12). Va in `apps/admin/`, come
Worker Cloudflare separato, sul modello di `<reference-project-path>`
(vale la pena leggerlo: stessa forma, R2 al posto di git).

**Punto chiave:** i contenuti restano in **git**, non vanno in un database. Il
pannello scrive attraverso un'unica interfaccia con due implementazioni:
- `FsBackend` — in sviluppo locale, scrive direttamente i file di `content/`;
- `GitHubBackend` — in produzione, commette via API GitHub, il che fa partire
  il rebuild.

**D1 contiene solo ciò che git non può contenere**: account, password
hashate, sessioni, inviti, coda delle proposte, sospensioni, coda delle
segnalazioni. Mai i contenuti.

Da costruire, in quest'ordine:

1. **Impalcatura**: Worker, `wrangler.toml`, D1 con le migrazioni, `run_all.sh`
   che avvia sito e pannello insieme (porte 4321 e 8787).
2. **Accesso**: secret `BOOTSTRAP_ADMIN_PASSWORD` che crea il primo admin al
   primo accesso; da lì l'admin invita gli altri con link monouso e la persona
   sceglie la propria password. Hash con **PBKDF2 via WebCrypto** — nativo nei
   Worker, nessuna dipendenza. Sessioni in D1.
3. **Ruoli**: `admin` può tutto; `editor` aggiunge, corregge e revisiona
   domande ma **non** può eliminare item né toccare la tassonomia. Ogni utente
   ha un flag `trusted`, a zero per i nuovi: le modifiche di un editor non
   fidato finiscono nella **coda delle proposte** invece di essere commesse.
   I permessi si verificano **lato server** su ogni endpoint che scrive. Il
   frontend nasconde i pulsanti, ma non è lui a decidere.
4. **Editing**: tabelle e moduli per item, domande e glosse. Per il traduttore
   serve una vista affiancata «stimolo a sinistra, commento da tradurre a
   destra», con lo stato di revisione per lingua.
5. **Attività e ripristino**: `git log` presentato in modo umano, con autore,
   diff leggibile e filtro per utente; un pulsante «Annulla» per la singola
   modifica e uno «Annulla tutto ciò che questo utente ha fatto dal giorno X»
   che produce un unico commit di revert.
6. **Punteggio dei collaboratori**: **calcolato dalla cronologia git alla
   build**, non da un contatore. `git log` sa già chi ha aggiunto quali
   domande e chi ha promosso quali `draft` a `reviewed`. Nessuna contabilità
   parallela che possa divergere, e niente di falsificabile dal pannello.
7. **Segnalazioni**: pulsante «segnala un errore» su ogni domanda e
   spiegazione del sito pubblico, che scrive in una coda D1 (testo libero più
   id della domanda). Non richiede account: è l'unico canale di contributo per
   chi non è collaboratore.

---

### PRIORITÀ 3 — La pipeline di generazione e i contenuti veri

Oggi ci sono **2 item e 8 domande**. L'impalcatura è provata, la sostanza no.
Ha senso solo dopo la priorità 1: generare 500 domande per un motore che non
sa ancora farci il ripasso è lavoro sprecato.

Obiettivo dichiarato nel design: **~20 item × ~25 domande** sui tempi verbali
B1, cioè ~500 domande.

1. **`npm run gen:plan <item>`** — una CLI che dice cosa manca: quante domande
   servono, quali concetti dell'item non sono ancora coperti, quali fasce di
   difficoltà sono vuote, quali tipi di domanda mancano.
2. **La generazione gira in locale** con un agente sul repo, non via API a
   pagamento. L'agente scrive YAML in `status: draft`.
3. **Controlli automatici** — `packages/validate/src/checks/quality.ts` ne ha
   già sei. Ne manca uno, dichiarato nel design e rimandato:
   **il vincolo lessicale**. Serve un `content/en/wordlist.tsv` (lemma, livello)
   da una lista di frequenza a licenza libera, e un controllo che segnali le
   domande il cui lessico supera il livello dichiarato — è inutile testare il
   present perfect con parole da C1.
4. **La revisione umana è il cancello.** Il sito pubblica solo `reviewed`.
5. **Le traduzioni**: ogni item nuovo va commentato in `in/it/` e `in/en/`.
   Il validatore stampa la copertura per coppia di lingue a ogni esecuzione.

---

## 5. Cose minori, se avanza tempo

- **La frase della home è cablata** in
  `apps/site/src/pages/[veicolare]/index.astro`
  (`I ___ that film three times.`). È uno stimolo nella lingua studiata,
  quindi il posto giusto sarebbe `content/en/`, scelto per corso.
- **La lingua di riferimento dell'interfaccia è cablata a `it`** in
  `packages/validate/src/cli.ts` (`LINGUA_RIFERIMENTO`).
- **Manca il deploy.** `apps/site/wrangler.toml` esiste ma non è mai stato
  provato. Il dominio non è ancora stato comprato.
- **Il piazzamento con 2 item è degenere**: parte da B1 e solo A2 e B1 hanno
  contenuti. Si risolve da sé con la priorità 3.

---

## 6. Limiti accettati consapevolmente — non «risolverli»

Sono scelte, non difetti. Se qualcuno propone di sistemarle, sta cambiando il
prodotto, non correggendolo.

1. **Le risposte corrette sono ricavabili dal traffico di rete.** I pack sono
   offuscati (XOR con un keystream derivato dall'id della domanda), ma la
   chiave viaggia col codice del sito: è un dosso, non una serratura. Il
   sistema non può diventare un esame con valore certificativo senza spostare
   la correzione lato server.
2. **Il piazzamento adattivo è euristico**, non IRT e non validato
   psicometricamente. Dà un orientamento.
3. **Le modifiche dal pannello online compaiono dopo il rebuild** (~1 minuto).
   È il prezzo di avere i contenuti in git invece che in un database, e in
   cambio si hanno diff, attribuzione e rollback.
4. **`ids.log` è a prova di manomissione *rilevabile*, non impedibile.** Chi
   può fare force-push su `main` può riscrivere la cronologia. Si chiude con
   la protezione del ramo su GitHub, non con il codice.
5. **Niente vocabolario, flashcard o ripetizione spaziata.** Anki lo fa
   meglio. Il posizionamento è diverso: studiare le regole e misurare il
   livello.
6. **Nessun account per gli studenti.** I progressi vivono in `localStorage` e
   si esportano con un codice di ~200 caratteri (`PGL1.…`), copiabile,
   scaricabile e leggibile via QR. Nessuna email, nessun dato personale.
