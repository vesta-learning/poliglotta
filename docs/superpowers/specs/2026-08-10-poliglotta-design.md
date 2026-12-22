# Poliglotta — design

Data: 2026-08-10
Stato: approvato, pronto per il piano di implementazione

## 1. Obiettivo

Un sito dove si studiano le **regole** di una lingua e si **misura il proprio
livello** con test seri.

Il valore non sta nel generico "test di inglese" ma nella granularità del
responso: non «sei B2», ma «i tempi verbali li padroneggi, l'inversione al 42%,
le frasi scisse al 38%, e sugli articoli sbagli sistematicamente il caso
dell'articolo zero». Da lì si studia la regola, si fanno esercizi mirati su
quella, si rimisura.

Il primo (e per ora unico) linguaggio è l'inglese, ma l'impianto dati è
progettato dall'inizio per reggere altre lingue, comprese quelle con sistemi di
scrittura e scale di livello diversi.

## 2. Non-obiettivi

Esclusi deliberatamente, per non costruire cose che esistono già o che non
servono:

- **Vocabolario, flashcard, ripetizione spaziata.** Anki lo fa meglio. Nessuno
  scheduler temporale nel sistema.
- **Ascolto, parlato, pronuncia.**
- **Account per gli studenti.** I progressi vivono nel browser, con un codice di
  esportazione. Nessuna registrazione, nessuna email, nessun dato personale.
- **Valore certificativo.** Il piazzamento è un orientamento, non un esame.
- **Redistribuzione dell'English Grammar Profile.** L'EGP è materiale Cambridge:
  si usa come *riferimento* per costruire la tassonomia, e i file citano la
  fonte, ma il dataset non viene copiato nel repo né pubblicato.

## 3. Le due identità del sistema

Sono separate e non vanno mai mescolate.

| | Collaboratori | Studenti |
|---|---|---|
| Quanti | pochi (2-10) | chiunque |
| Account | sì, con password | mai |
| Persistenza | Cloudflare D1 | localStorage + save code |
| Interfaccia | pannello admin | sito pubblico |

## 3-bis. Le due lingue di ogni pagina

Ogni schermata mette in gioco **due** lingue, e confonderle rende il prodotto
inutilizzabile fuori dall'Italia:

- la **lingua studiata** — l'inglese, oggi;
- la **lingua di chi studia** (d'ora in poi *veicolare*) — l'italiano, il
  tedesco, l'inglese stesso.

Un tedesco che studia inglese ha bisogno dello stimolo in inglese e della
spiegazione in tedesco. Non è un problema di traduzione dell'interfaccia: è la
**didattica** a essere scritta nella lingua di chi legge.

### I tre strati del contenuto

| Strato | Lingua | Campi |
|---|---|---|
| **Stimolo** | studiata | `prompt`, `options`, `accept`, `common_errors.wrong` e `.right` |
| **Struttura** | nessuna | `slug`, `level`, `category`, `prerequisites`, `concepts`, `difficulty`, `tests`, `answer`, `wrong_token`, `id` |
| **Commento** | veicolare | `title`, il corpo della spiegazione, `explanation`, `distractors`, i nomi leggibili di categorie e concetti |

Solo il terzo strato si traduce. Il primo e il secondo esistono una volta sola.

### Disposizione dei file

```
content/
├── interfaccia/
│   ├── it.json                  le stringhe del sito
│   └── en.json
└── en/                          LA LINGUA STUDIATA
    ├── language.yaml
    ├── ids.log
    ├── taxonomy/verbs/past-simple.yaml     struttura e stimoli
    ├── questions/past-simple.yaml          struttura e stimoli
    └── in/                                 il commento, una cartella per veicolare
        ├── it/
        │   ├── meta.yaml                   nomi di categorie e concetti
        │   ├── taxonomy/verbs/past-simple.md   titolo e spiegazione
        │   └── questions/past-simple.yaml      explanation e distractors
        └── de/
```

`content/en/in/de/` si legge come «i materiali in tedesco per l'inglese».

**Perché file paralleli e non campi multilingua nello stesso file.** Un
`title: { it: …, de: … }` terrebbe tutto insieme, ma: i corpi in Markdown non
stanno bene dentro YAML; ogni lingua aggiunta gonfia ogni file e rende i diff
illeggibili; e soprattutto **lo stato di revisione dev'essere per traduzione**,
perché un revisore italiano non può approvare il tedesco. Un file parallelo è
un'unità di lavoro autonoma: «traduci questo in tedesco» è un compito
assegnabile a un agente e revisionabile da solo.

### Regola di pubblicazione, estesa

Un item raggiunge chi studia in lingua veicolare L **solo se** il file base è
`reviewed` **e** la sua glossa in L è `reviewed`. Idem per ogni domanda.

Conseguenza voluta: un corso tedesco tradotto a metà mostra **meno item**, non
item con dentro dell'italiano. La traduzione incompleta degrada in silenzio e
correttamente, invece di produrre pagine miste.

### Cosa non cambia

`packages/core` non sa nulla di tutto questo. La fusione fra strato base e
glossa avviene in `packages/content`, e il motore continua a ricevere una
`Domanda` completa. È il motivo per cui questa modifica, per quanto profonda
nei dati, non tocca la logica.

### Indirizzi

`/{veicolare}/{studiata}/…` — per esempio `/it/en/past-simple/`. La radice `/`
sceglie in base a `navigator.language` e mostra comunque l'elenco esplicito,
perché indovinare la lingua sbagliata senza via d'uscita è peggio che chiedere.

I pack diventano `/packs/{studiata}/{veicolare}/…`: lo stimolo viene duplicato
per ogni veicolare invece di essere scaricato a parte. Costa qualche KB e
risparmia una seconda richiesta per ogni item.

## 4. Architettura

Un monorepo, due Worker Cloudflare, sulla falsariga di `Laura-Photo-Project` ma
con git al posto di R2 come archivio dei contenuti.

```
                    ┌──────────────────────────────────┐
   visitatori ────► │ Worker "sito"  (asset statici)   │
   (nessun account) │ Astro build → HTML + pack binari │
                    └──────────────────────────────────┘
                                   ▲
                                   │ Workers Build al push su main
                    ┌──────────────┴───────────────────┐
                    │      repo git — content/         │  ◄── Claude Code (locale)
                    │   YAML + Markdown = LA VERITÀ    │      edita i file, poi push
                    └──────────────▲───────────────────┘
                                   │ commit via API GitHub
                    ┌──────────────┴───────────────────┐
   collaboratori ─► │ Worker "admin" (login + D1)      │
                    │ tabelle, form, coda proposte     │
                    └──────────────────────────────────┘
```

**I contenuti stanno in git, non in un database.** Conseguenze volute:
cronologia, diff leggibili, attribuzione per autore, rollback di qualsiasi
modifica, validazione a build time, ed editabilità nativa da parte di agenti LLM
in locale. Prezzo accettato: una modifica fatta online dal pannello compare sul
sito dopo il rebuild (~1 minuto), non istantaneamente.

**D1 contiene solo ciò che git non può contenere**: account, password hashate,
sessioni, inviti, coda delle proposte, sospensioni.

### Scelta dello stack: Astro

Il sito è Astro, non Zola (che pure resta la scelta giusta per il blog
personale) e non una SPA React. Le tre ragioni, in ordine di peso:

1. **Codice condiviso.** Il decodificatore del save code, il compositore dei
   test e il correttore devono funzionare identici nel sito, nel pannello e nel
   validatore. Con Astro sono un pacchetto TypeScript importato da tutti e tre.
   Con Zola sarebbero due implementazioni parallele (JS nel sito, TS nel Worker)
   destinate a divergere.
2. **Validazione dei dati a build time.** Le Content Collections con schemi Zod
   fanno fallire la build su `level: B7` o su un prerequisito inesistente. Zola
   costruirebbe senza fiatare e il problema esploderebbe nel browser di uno
   studente. Con contenuti scritti in larga parte da agenti, questo è il
   requisito che decide.
3. **Isole.** Il JavaScript viene spedito solo sulle pagine interattive; le
   pagine di teoria restano a zero JS, come con Zola.

## 5. Struttura del repo

```
poliglotta/
├── content/                    solo dati, zero codice
│   └── en/
│       ├── language.yaml       scala livelli, script, normalizzazione
│       ├── ids.log             registro append-only slug → id numerico
│       ├── taxonomy/           un file per item: frontmatter + spiegazione
│       │   └── verbs/present-perfect-vs-past-simple.md
│       └── questions/          un pool per item
│           └── present-perfect-vs-past-simple.yaml
├── packages/
│   ├── schema/                 Zod — definizione unica, usata da tutti
│   ├── core/                   TS puro: composizione, correzione, save code
│   └── validate/               CLI dei controlli
├── apps/
│   ├── site/                   Astro → sito pubblico
│   └── admin/                  Worker + D1 → pannello
├── docs/
├── run_all.sh
└── package.json                workspaces
```

`packages/core` non tocca il DOM né le API Cloudflare: è TypeScript puro,
testabile con `vitest` in millisecondi, ed è il cuore del sistema.

## 6. Modello dati

> **Nota (2026-08-11).** Le §6.2 e §6.3 qui sotto descrivono i file *prima*
> della divisione fra strato base e glossa introdotta nella §3-bis. La forma
> dei campi resta quella; cambia solo in quale dei due file ciascun campo vive.

### 6.1 Il pacchetto lingua

Nessuna scala di livelli è cablata nel codice. Ogni lingua dichiara le proprie
regole.

```yaml
# content/en/language.yaml
code: en
name: { it: Inglese, en: English }
direction: ltr
scripts: [latn]
levels:
  system: cefr
  values: [A1, A2, B1, B2, C1, C2]   # ordinati dal più basso al più alto
features:
  readings: false            # furigana, pinyin
  transliteration: false
normalization: [case, apostrophes, contractions-en]
```

Il giapponese, quando arriverà, dichiarerà `levels.system: jlpt`,
`values: [N5, N4, N3, N2, N1]`, `scripts: [jpan]`, `features.readings: true`
senza che venga toccata una riga di codice.

### 6.2 L'item grammaticale

```yaml
# content/en/taxonomy/verbs/present-perfect-vs-past-simple.md
---
slug: present-perfect-vs-past-simple
title: Present perfect vs past simple
category: verbs/tense-aspect
level: B1                       # validato contro language.levels.values
prerequisites: [past-simple, present-perfect-basic]
concepts: [unfinished-time, life-experience, result-in-present]
common_errors:
  - wrong: "I have seen him yesterday"
    right: "I saw him yesterday"
    why: finished-time-adverbial
sources:
  - { ref: egp, note: "consultato come riferimento, non copiato" }
status: reviewed
---

Testo della spiegazione in Markdown.
```

`concepts` è il campo che rende possibile il responso granulare: ogni domanda
dichiara quale concetto mette alla prova, così il report distingue «conosci il
present perfect» da «non hai capito il caso del risultato nel presente».

`prerequisites` forma un grafo aciclico fra item; il validatore rifiuta i cicli.
Serve per ordinare i suggerimenti di studio e per non proporre un item il cui
prerequisito è ancora debole.

### 6.3 Il pool di domande

```yaml
# content/en/questions/present-perfect-vs-past-simple.yaml
item: present-perfect-vs-past-simple
questions:
  - id: ppvps-0007          # stabile: usato per il mascheramento e per "già vista"
    type: mcq
    difficulty: 2           # 1-5
    tests: life-experience  # deve comparire in concepts dell'item
    prompt: "I ___ that film three times."
    options: [saw, have seen, was seeing, had seen]
    answer: 1
    distractors:
      0: "Tratta un'esperienza di vita come evento concluso e datato"
      2: "Usa il continuo per uno stato"
      3: "Trapassato senza un punto di riferimento nel passato"
    explanation: "…"
    status: reviewed
    reviewed_by: [alice]
```

Tre tipi di domanda:

- **`mcq`** — scelta multipla. Correzione certa. I `distractors` non sono
  decorativi: spiegano *perché* si sbaglierebbe, e sono ciò che permette al
  report di diagnosticare l'errore invece di limitarsi a segnarlo.
- **`gap`** — risposta digitata. Campo `accept` con le varianti valide,
  confrontate dopo la normalizzazione dichiarata dalla lingua.
- **`error-id`** — data una frase scorretta, individuare il token sbagliato e
  correggerlo. Campi `wrong_token` e `accept`.

### 6.4 Stato di revisione

Ogni domanda e ogni item hanno `status: draft | reviewed`.

**Il sito pubblica soltanto ciò che è `reviewed`.** Un agente può generare
diecimila domande: finché nessun umano le ha lette, non ne raggiunge una sola
uno studente. La promozione da `draft` a `reviewed` è il lavoro del
collaboratore ed è ciò che gli fa punteggio.

La regola vale a due livelli: un item in `draft` non viene pubblicato affatto,
con la sua spiegazione e il suo intero pool; un item `reviewed` viene pubblicato
con le sole domande a loro volta `reviewed`. Un item senza almeno una domanda
`reviewed` è pubblicato come sola spiegazione, senza esercizi, e il validatore lo
segnala come avvertimento — non come errore, perché è uno stato legittimo
durante la lavorazione.

## 7. Il registro degli ID

### Il problema

Il save code deve indicare la padronanza di una ventina di item. Scriverci
dentro gli slug (`present-perfect-vs-past-simple:75, …`) costerebbe ~700
caratteri per venti item e diventerebbe ingestibile a regime. Quindi ogni item
ha **un numero**, e nel codice finisce quello: un byte invece di trenta.

Quel numero non può essere derivato dall'ordine alfabetico o di file, perché
aggiungere un item farebbe scalare tutti i successivi e **ogni save code già
distribuito si decodificherebbe sull'item sbagliato**, in silenzio e senza
errori.

### La soluzione

`content/en/ids.log`, log a sola aggiunta con catena di hash, una riga JSON per
operazione:

```jsonl
{"seq":1,"op":"assign","slug":"present-perfect-vs-past-simple","id":1,"at":"2026-08-10","by":"ribben","prev":"0000…","hash":"a3f1…"}
{"seq":2,"op":"assign","slug":"third-conditional","id":2,"at":"2026-08-11","by":"alice","prev":"a3f1…","hash":"9c4e…"}
{"seq":7,"op":"retire","slug":"old-item","id":7,"at":"2026-09-02","by":"ribben","prev":"…","hash":"…"}
```

`hash = sha256(prev + serializzazione canonica della riga senza hash)`.

Quattro controlli, in `packages/validate`:

1. **Prefisso**: il file al commit precedente dev'essere un prefisso *byte per
   byte* del nuovo. È il vero controllo di append-only e non richiede nemmeno di
   interpretare il contenuto.
2. **Catena**: ogni `hash` verificato, `seq` crescente di uno.
3. **Unicità**: nessuno slug assegnato due volte, nessun id riciclato dopo un
   `retire`.
4. **Coerenza**: ogni item della tassonomia ha una voce e ogni voce non ritirata
   ha un item.

Girano nell'hook di pre-commit, in CI, e nella build di Astro — quindi un log
manomesso non arriva in produzione. Il pannello admin espone solo `assegna` e
`ritira`, nessuna via di modifica.

**Limite dichiarato**: chi può fare force-push su `main` può riscrivere la
cronologia e coprire le tracce. Si chiude con la protezione del ramo su GitHub,
non con il codice.

## 8. Il motore dei test

### Composizione

Un solo compositore serve tutte le modalità. La richiesta è dichiarativa e il
risultato **deterministico dato un seme**:

```ts
composeTest({ mode: 'fixed', level: 'B2', length: 50, seed, exclude: seenIds })
```

Vincoli rispettati: copertura di tutti gli item dell'ambito invece di
accanimento su pochi, difficoltà crescente lungo il test, mai due domande
consecutive sullo stesso concetto, esclusione delle domande già viste finché il
pool non si esaurisce. Il determinismo dà gratis la possibilità di condividere
un test identico fra due persone.

### Quattro modalità

- **`placement`** — adattivo: blocchi di sei domande, si sale o si scende di
  livello secondo il punteggio del blocco, ci si ferma quando la stima si
  stabilizza o finisce il budget. Euristica dichiarata, **non IRT e non validata
  psicometricamente**; il sito lo dice esplicitamente.
- **`fixed`** — N domande su un livello o una macro-area.
- **`drill`** — un singolo item, a oltranza.
- **`review`** — costruito sugli item sbagliati nei test precedenti, leggendo lo
  stato locale.

### Correzione

Funzione pura in `packages/core`. `mcq` per indice; `gap` per confronto dopo
normalizzazione; `error-id` per token più confronto normalizzato.

### Padronanza

Non `giuste/viste` secco — con 1 su 1 direbbe 100%. Si usa `(giuste+1)/(viste+2)`:
con pochi dati resta prudente vicino al 50% e si sposta man mano che le prove si
accumulano.

### Report

Aggregazione su tre livelli: per concetto, per item, per categoria. L'esito non
è un numero unico ma l'elenco di cosa regge e cosa no, con i link alle
spiegazioni e ai drill corrispondenti, ordinati tenendo conto del grafo dei
prerequisiti.

## 9. Il save code

Formato: `PGL1.<base64url>`.

Payload prima della compressione: byte di versione, codice lingua, per ogni item
toccato `(id, viste, giuste)` in varint con delta sugli id, mappa sparsa delle
domande già incontrate, CRC32. Poi `CompressionStream('deflate-raw')` — nativo
nei browser — e base64url.

Gli ordinali delle domande nella mappa sparsa sono il suffisso numerico del loro
id (`ppvps-0007` → 7), che un contatore `next_id` nel file del pool garantisce
stabile e mai riciclato. Evita un secondo registro parallelo a `ids.log`.

Dimensione misurata: **204 caratteri** per uno studente con 20 item e 200
domande alle spalle.

Tre vie di esportazione:

- copia negli appunti;
- download di `progresso.pgl`;
- **QR code**, che non contiene il codice nudo ma l'URL
  `https://sito/import#<codice>`: si inquadra col telefono e il sito si apre col
  progresso già caricato. Il codice sta nel frammento dopo `#`, che non viene
  mai trasmesso al server né finisce nei log.

Due accortezze di compatibilità: il byte di versione permette di cambiare
formato in futuro; gli id sconosciuti — provenienti da una versione più recente
dei contenuti — vengono **conservati e ignorati**, non scartati, così importare
un codice nuovo su una build vecchia non distrugge dati.

## 10. Offuscamento dei pack

I pool non vengono spediti come JSON leggibile ma come file binari compatti
`.pack`: JSON con la soluzione mascherata, compresso con `deflate-raw`. La
soluzione — risposta, distrattori e spiegazione — è mascherata in XOR con un
keystream derivato dall'id della domanda.

> Deciso in implementazione: né CBOR né base64 per i pack. `deflate` ottiene
> già sia la compattezza sia l'illeggibilità, e i file si scaricano con
> `arrayBuffer()`; il base64url resta solo per il save code, che dev'essere
> una stringa. Il keystream è una funzione sincrona non crittografica
> (FNV-1a + xorshift32): dichiarare un SHA-256 prometterebbe una sicurezza
> che questo meccanismo comunque non dà.

**È un dosso, non una serratura**: chi sa usare gli strumenti da sviluppatore ci
arriva comunque, perché il codice di decodifica viaggia con la pagina. Ferma il
curioso che apre la scheda Rete. Si fa comunque perché la stessa scelta riduce i
500 quesiti dell'MVP da ~250 KB di JSON indentato a ~50 KB.

Un pack per item più un `index` leggero: il client scarica solo i pool degli item
che il test richiede, così l'impianto regge anche quando gli item saranno oltre
il migliaio.

**Conseguenza accettata**: le risposte corrette sono ricavabili dal traffico di
rete. Il sistema non può diventare un esame con valore certificativo senza
spostare la correzione lato server.

## 11. Il pannello admin

### Ruoli

- **`admin`** — tutto: utenti, inviti, tassonomia, eliminazioni, revert,
  approvazione delle proposte.
- **`editor`** — aggiunge, corregge e revisiona domande. **Non** può eliminare
  item né toccare la tassonomia.

Ogni utente ha inoltre un flag `trusted`, a zero per i nuovi arrivati: le
modifiche di un editor non fidato non vengono commesse direttamente ma finiscono
nella **coda delle proposte** in D1, che un admin approva o rifiuta.

### Account

Bootstrap con un secret `BOOTSTRAP_ADMIN_PASSWORD` che al primo accesso crea
l'admin iniziale, come `ADMIN_PASSWORD` in `Laura-Photo-Project`. Da lì l'admin
invita gli altri con link monouso e la persona sceglie la propria password.
Hash con PBKDF2 via WebCrypto — nativo nei Worker, nessuna dipendenza.

I permessi sono verificati **lato server** su ogni endpoint che scrive. Il
frontend nasconde i pulsanti, ma non è lui a decidere.

### Punteggio dei collaboratori

**Calcolato dalla cronologia git alla build**, non da un contatore. `git log` sa
già chi ha aggiunto quali domande e chi ha promosso quali `draft` a `reviewed`.
Nessuna contabilità parallela da tenere sincronizzata, nessuna possibilità che
il punteggio diverga dalla realtà, e nulla di falsificabile dal pannello.

### Moderazione

Tre livelli contro il collaboratore malevolo:

- **Prevenzione** — i ruoli limitano il danno possibile; gli editor non fidati
  passano dalla coda di approvazione.
- **Rilevazione** — pagina "Attività": ogni modifica in ordine cronologico, con
  autore, diff leggibile e filtro per utente. È `git log` reso umano.
- **Riparazione** — ogni modifica è un commit, quindi è annullabile: revert
  della singola modifica, oppure «annulla tutto ciò che questo utente ha fatto
  dal giorno X» in un unico commit di revert. Più la sospensione dell'account.
  Nessun dato viene mai perso davvero, perché la cronologia è immutabile.

### Astrazione dello storage

Il pannello scrive attraverso un'unica interfaccia con due implementazioni:

- **`FsBackend`** (sviluppo locale) — scrive direttamente i file di `content/`;
- **`GitHubBackend`** (produzione) — commette via API GitHub con un token nei
  secret del Worker, attivando il rebuild.

Stesso codice applicativo sopra entrambe.

## 12. Segnalazioni dal sito pubblico

Ogni domanda e ogni spiegazione hanno un pulsante «segnala un errore». La
segnalazione finisce in una coda in D1 (testo libero più id della domanda), che
un editor lavora dal pannello. Non richiede account: è l'unico canale di
contributo per chi non è un collaboratore.

## 13. Pipeline di generazione

Nessuna chiamata API a pagamento: gira Claude Code in locale sul repo.

```
npm run gen:plan <item>
   → "mancano 12 domande; scoperti i concetti X e Y; nessuna di difficoltà 4-5"
        ↓  l'agente scrive lo YAML in status: draft
npm run validate
        ↓  controlli automatici
        ↓  revisione umana dal pannello  →  status: reviewed
        ↓
   il sito pubblica solo le reviewed
```

### Controlli automatici

Oltre allo schema Zod, `packages/validate` verifica:

- una sola risposta corretta, opzioni tutte distinte;
- la risposta giusta non è sistematicamente la più lunga del gruppo — è
  l'indizio classico che si impara a sfruttare senza sapere la grammatica;
- la posizione della risposta corretta è distribuita nel pool, non sempre la
  stessa;
- ogni distrattore ha la sua spiegazione;
- nessuna domanda quasi-duplicata già presente nel pool;
- il concetto dichiarato in `tests` esiste fra i `concepts` dell'item;
- il lessico della frase non supera il livello dichiarato: ogni lingua porta un
  `content/<lingua>/wordlist.tsv` (lemma, livello) costruito da una lista di
  frequenza a licenza libera, e il controllo segnala le parole troppo avanzate —
  inutile testare il present perfect con lessico da C1;
- il grafo dei prerequisiti è aciclico e tutti i riferimenti esistono.

Sono controlli deterministici e istantanei: scartano la maggior parte del
materiale mediocre prima che un umano ci perda tempo.

## 14. Sviluppo locale

```bash
./run_all.sh
```

Sito su `localhost:4321`, pannello su `localhost:8787` con D1 simulato su file e
`FsBackend` che scrive i file veri di `content/`. Nessun account Cloudflare,
nessun dominio: è lo stesso codice della produzione con un backend di storage
diverso dietro la stessa interfaccia.

## 15. Testing

- **`packages/core`** — test unitari con `vitest` su composizione, correzione,
  padronanza e codifica/decodifica del save code, incluso il round-trip su stati
  generati casualmente.
- **`packages/validate`** — casi noti buoni e casi noti cattivi, compreso un
  `ids.log` manomesso che deve fallire.
- **Pannello** — test degli endpoint sui permessi: ogni operazione riservata
  agli admin deve essere rifiutata a un editor.
- **Contenuti** — il validatore gira su tutto `content/` in CI a ogni push.

## 16. Limiti noti e accettati

1. Le risposte corrette sono ricavabili dal traffico di rete: niente valore
   certificativo senza correzione lato server.
2. Il piazzamento adattivo è euristico, non psicometricamente validato.
3. Le modifiche fatte dal pannello online compaiono dopo il rebuild (~1 minuto).
3-bis. Un corso in una lingua veicolare tradotta a metà mostra meno item degli
   altri. È voluto, ma significa che due utenti con lingue diverse possono
   vedere mappe grammaticali di dimensioni diverse.
4. `ids.log` è a prova di manomissione *rilevabile*, non impedibile: serve la
   protezione del ramo su GitHub.
5. La correzione automatica esclude gli esercizi di riscrittura libera, che
   richiederebbero un LLM in linea.

## 17. Ambito della prima fetta

Fetta verticale sottile ma completa da capo a fondo:

- inglese, macro-area **tempi verbali B1**;
- ~20 item, ~25 domande ciascuno (~500 domande);
- tutte e quattro le modalità di test, tutti e tre i tipi di domanda;
- report per concetto con suggerimenti di studio;
- save code completo, con copia, file e QR;
- pannello con login, ruoli, inviti, coda proposte, attività, revert e
  classifica;
- build che fallisce se i dati sono incoerenti.

Poco contenuto, ma ogni pezzo dell'architettura provato sul serio prima di
investire mesi in data entry.

## 18. Espansione successiva

Nell'ordine: allargare la tassonomia inglese alle altre macro-aree e agli altri
livelli; aggiungere una seconda lingua europea per verificare sul campo che
l'astrazione del pacchetto lingua regga; solo dopo, una lingua con sistema di
scrittura diverso.
