# Inglese A1–C2 · Piano di revisione e sincronizzazione

**Decisione proposta.** Conservare i testi e le decisioni verificabili in Git. Estendere [SQLite](tracker.sqlite) per interrogare ogni versione, lingua, dipendenza e incarico. Se domani si cancella il database, da un clone pulito si deve poter ricostruire anche il lavoro rimasto a metà. Nessun servizio esterno necessario.

**Da dove partire.** Il primo intervento tecnico è `editorial-field-inventory`. Per lavorare sulla didattica aprire [il manuale con gli esempi](REVISIONE_LEZIONI.md). Per una sessione breve leggere solo il §1, la riga del proprio incarico nel §6 e la procedura del §7. Il §2 descrive strumenti già disponibili. Le sezioni da 3 a 6 contengono le specifiche da implementare. L'automazione delle 14 schede non è ancora attiva.

## 1. Cosa abbiamo misurato

Inventario locale di `3173956`, dopo la build Studio. Il perimetro è il corso di grammatica inglese definito in [rules.csv](../sources/en/rules.csv). La presenza di contenuto su tutti gli obiettivi previsti lascia aperta la valutazione di eventuali lacune nel programma stesso. Non sono stati verificati il sito in produzione, verdetti privati o la correttezza linguistica di ogni frase.

| Livello | Lezioni | Capitoli | Pratica generata | Minimo per lezione | Famiglie o ID singoli | Quesiti dedicati | Banca multiformato |
|---|---:|---:|---:|---:|---:|---:|---:|
| A1 | 34 | 8 | 888 | 24 | 524 | 136 | 66 |
| A2 | 36 | 7 | 864 | 24 | 216 | 144 | 66 |
| B1 | 33 | 6 | 990 | 30 | 198 | 132 | 66 |
| B2 | 32 | 6 | 960 | 30 | 192 | 128 | 66 |
| C1 | 25 | 5 | 900 | 36 | 150 | 100 | 66 |
| C2 | 20 | 4 | 1.000 | 50 | 200 | 80 | 66 |
| **Totale** | **180** | **36** | **5.602** | **24** | **1.480** | **720** | **396** |

Tutte le lezioni hanno pratica, quattro righe d’esame e almeno una voce nella banca. Ci sono verifiche per capitolo e livello. Le colonne contano materiali disponibili, non la lunghezza di una prova né frasi sicuramente distinte. Cambiare il nome di una persona può produrre un nuovo ID senza esercitare una nuova abilità.

**Un vuoto nella coda di revisione.** Solo 180 dei 396 ID della banca inglese hanno una scheda dedicata con il nome previsto `review-assessment-<id>`, contando anche l’archivio. Ne mancano 216, ossia 36 per livello. La prima fase deve rilevare automaticamente questa differenza, cercare eventuali incarichi equivalenti e generare solo le schede mancanti. Una scheda esistente non dimostra l’avvenuta revisione.

### Quanto è tradotto e quanto è approvato

- **Titoli di lezione e corpi** presenti in 15 lingue, 2.700 coppie, tutte con stato `draft` nei dati Studio. IT ed EN compresi. Le 2.340 altre versioni hanno file separati. La disponibilità degli asset non garantisce caricamento riuscito, significato equivalente o testo interamente nella lingua giusta.
- **Esempi**. Le righe inglesi `> ` coincidono in A1. Da A2 a C2 ognuna delle 146 lezioni IT/EN include tre righe aggiunte da [makeLevel](../scripts/studio/practice.mjs). Nelle altre 13 lingue i blocchi mancano in **1.898 versioni**. Possono esserci esempi nel corpo. Confrontare anche introduzione e note finali. In [duration in francese](../sources/en/translations/fr/items/duration.md) si vede il testo del pilot, mentre [lesson()](../scripts/studio/client.js) sostituisce l’intero corpo assemblato. Correggere una volta il montaggio degli esempi condivisi e tradurre solo il commento locale. Evitare 1.898 copie manuali.
- **Capitoli e restituzione dei quiz**. Il titolo del capitolo dipende ancora dalla coppia IT/EN. Lo strato aggiuntivo cambia titolo e corpo della lezione, lasciando le domande della base. Verificare [client.js](../scripts/studio/client.js), [question-ui.js](../scripts/studio/question-ui.js) e i dati `didactic`. Anche la lingua delle diagnosi va rilevata separatamente. Le 22 chiavi UI del tracker non coprono tutte le pagine.
- **Revisioni**. I vecchi contatori `a1_*` comprendono tutto `content/en/taxonomy` e `content/en/questions`. Le 4 strutture e le 14 domande `reviewed` appartengono a `past-simple`, `past-continuous`, `present-perfect-vs-past-simple` e `used-to-vs-would`, fuori dall'A1 corrente. Il percorso A1 espone **0/34 lezioni e 0/888 domande di pratica** marcate `reviewed`. Anche A2–C2 espone zero in questi campi. Un’approvazione storica richiede riconciliazione con ID e revisione effettiva. Non attribuirla automaticamente a un pilot omonimo.

### Dove investire sui quiz e sulle fonti

| Evidenza | Intervento |
|---|---|
| 2.594 scelte multiple di pratica, 720 righe d’esame e 60 MCQ della banca hanno già quattro opzioni ciascuna | Verificare unicità della soluzione e plausibilità. Il pool in [assessment.js](../scripts/studio/assessment.js) conserva solo il primo errore nella sua rappresentazione intermedia, il client ricostruisce le opzioni dalla riga intera. Testare entrambi i percorsi. |
| 328 schede binarie nel tracker | 36 scenari e 146 applicazioni mostrano due pulsanti. Gli altri 146 `-check` provengono dai pilot e sono registrati in redazione, esclusi da `exerciseIndex` in [build.mjs](../scripts/studio/build.mjs). Verificarne gli utilizzatori prima di convertirli o ritirarli. |
| 259 dei 304 menu dei singoli spazi hanno tre scelte, 45 ne hanno quattro | Valutare ogni spazio nel contesto delle altre risposte. Passare a quattro alternative valide come esercizio, oppure a produzione guidata. Separare le banche di parole condivise. |
| 727 completamenti mostrano un possibile suggerimento a due termini tra parentesi | È un rilevamento testuale da confermare. In prova eliminare scorciatoie binarie e verificare le varianti accettate. In pratica distinguere l'aiuto facoltativo dal tentativo autonomo. |
| A1, 277 MCQ in 34 lezioni | Per ciascuna lingua IT ed EN sono compilate 277 diagnosi su 831 possibili. Ne mancano 554 per lingua. Nessuna domanda copre tutti e tre gli errori. |
| A2–C2, 2.317 MCQ di pratica | In entrambe le lingue il generatore ripete la stessa nota sui tre errori in tutti i 2.317 casi. Correggere la famiglia prima di tradurla. |
| Tutte le 180 lezioni italiane e le 180 inglesi hanno tre link HTTPS estraibili | I due indirizzi generali CEFR ed English Grammar Profile ricorrono sempre. In 146 per lingua anche il terzo è lo stesso indice Cambridge. Verificare la sezione che sostiene ciascuna affermazione. Nessuna conclusione sull’attendibilità dei siti dal conteggio. |

## 2. Controlli disponibili oggi

Dalla radice del progetto. `tracker:sync` rigenera due file tracciati. Per una semplice consultazione usare il tracker presente e controllare la revisione di Git. L’[inventario](../scripts/dev/editorial-baseline.mjs) legge gli asset dell’ultima build, i pilot correnti, il Kanban e il suo archivio, stampa JSON e non modifica file. Rigenerare Studio dopo modifiche ai contenuti.

```sh
git status -sb
git log -1 --oneline
npm run -s kanban -- editorial-field-inventory
npm run -s tracker:missing -- --locale fr --level A2 --limit 5
node scripts/dev/tracker.mjs stale
npm run studio
node scripts/dev/editorial-baseline.mjs
```

```sql
-- Eseguibili adesso su docs/tracker.sqlite
SELECT level, locale, status, count(*) AS lessons
FROM content_translations WHERE language='en'
GROUP BY level, locale, status ORDER BY level, locale, status;

SELECT level, file, count(*) AS pairs FROM item_kanban
WHERE language='en' AND area='mcq' GROUP BY level, file ORDER BY level, file;

SELECT id, status, notes FROM kanban
WHERE id IN ('review-source-en-a2-duration','review-source-en-c1-hedging');
```

**Perché oggi una modifica si perde.** [scanLessonTranslations](../scripts/dev/tracker.mjs) per A1 combina tassonomia ed EN, usa IT solo se manca EN. Per A2–C2 usa tutta la scheda del pilot, inclusi campi estranei alla spiegazione, e ignora parti aggiunte in fase di build. IT ed EN sono considerate complete a priori. Per le altre lingue `translated_hash` può essere il valore dichiarato nel file, indipendentemente dal corpo. `updated_at` è l’ora di sincronizzazione. La CI segnala `stale` con avvisi. Questi dati non ricostruiscono le revisioni.

[Il generatore di schede](../scripts/dev/item-tasks.mjs) crea già una voce per lingua mancante o obsoleta. L’ID non distingue revisioni, un vecchio `done` può coprire un nuovo problema e le coppie scenario/apply/check vengono inferite dalla struttura. [Il comando Kanban](../scripts/dev/kanban.mjs) legge le schede generate per ID ma `next` sceglie fra quelle manuali. Estendere questo percorso, compresi [roadmap e feed](../scripts/dev/render-roadmap.mjs).

## 3. Modello locale da implementare

### Quale dato vive dove

1. **Contenuto** nei Markdown, YAML, JSON, CSV e generatori già proprietari di ogni campo. Usare estrattori condivisi con Studio. Niente secondo editor di testi nel database. Per ricostruire una versione passata usare il relativo albero Git, con versione dello schema e del generatore.
2. **Decisioni durature** in piccoli manifesti versionati, per esempio `sources/en/editorial/A1/articles-basic.json`. Schema validato, ordinamento stabile, una cronologia append-only per entità con predecessore esplicito, ID evento, revisione, impronte, campi, motivazione, riferimenti pubblicabili e stato. Conservare solo metadati idonei al repository pubblico. Un'approvazione richiede riscontro autorizzato sulla versione precisa. Identità private, bozze non integrate e verbali restano nella redazione protetta. Se il riscontro manca, mantenere la revisione pendente.
3. **SQLite derivato** in `docs/tracker.sqlite`. Indici per livello, campo, lingua, stato, famiglia e ID. Transazione, chiavi esterne attive, controlli di integrità, sostituzione atomica già usata dal tracker. Nessuna decisione esclusiva nel binario. Per eventuale ricerca sul testo integrale usare un indice locale ignorato e ricostruibile. Tenere separati tracker pubblico, database di download, progressi degli utenti e D1.
4. **Kanban**. In `docs/kanban.json` restano traguardi e incarichi manuali con i sei campi previsti. In `item_kanban` confluiscono le singole azioni generate. Ogni azione deve essere consultabile dal terminale e dalla roadmap, anche quando il traguardo è bloccato. Pubblicare nei feed solo ID, stato e metadati sicuri. Nessun testo di bozze o risposta riservata.

### Unità di lavoro e dipendenze

| Entità stabile | Campi e sorgenti minime | Regola |
|---|---|---|
| Corso, livello, capitolo, lezione | `rules.csv`, tassonomia, nomi in `client.js` e `practice.mjs`, prerequisiti | Dare al capitolo un ID indipendente dall’etichetta. Migrare le chiavi salvate e conservare alias delle rotte. |
| Spiegazione | Titolo, obiettivo, regola, contrasti, note, esempi, verifica breve e fonti. A1 in `content/en/in/{it,en}/taxonomy`, altri livelli in `pilot`, `practice` e regole | Tracciare anche la composizione finale. Un esempio inglese condiviso ha un solo ID, ogni commento locale ha versione propria. |
| Esercizio o famiglia | `questions`, `in/*/questions`, `practice`, `assessment.json`, `assessments`, `application`, `scenarios.txt`, pilot, scrittura | Separare consegna traducibile, frase inglese, chiave, varianti, opzioni con ID, posizione errata, difficoltà e destinazione. Ogni variante eredita le dipendenze della famiglia. |
| Feedback | `feedback.txt`, note, `exam-feedback.js`, `item-feedback.js`, `didactic` e `distractors` | Collegare motivazione e diagnosi alla risposta o all’errore stabile. Cambiare una chiave invalida correzione, spiegazione ed errori collegati. |
| Evidenza | Affermazione, riferimento, sezione, diritti, data, valutazione | Collegare la stessa prova a più lezioni. Un cambio di URL a parità di contenuto richiede controllo della citazione. Una rettifica della regola richiede riesame dei dipendenti. |
| Altri moduli | Lessico, ascolto, risorse multimediali, testi alternativi, metadati ed esportazioni | Estendere gli stessi contratti per voce. UI e contenuto didattico hanno code e denominatori distinti. |

### Tabelle logiche minime

| Relazione proposta | Dati e vincoli |
|---|---|
| `entity` | ID globale stabile, corso, livello, capitolo, slug, tipo, genitore, famiglia, percorso relativo e selettore, attiva o ritirata. Vincolo di unicità sull’identità originaria. |
| `field_revision` | Chiave `(entity_id, field, revision)`, predecessore, lingua di riferimento, hash del contenuto e delle dipendenze, motivo, evento. Una sola testa per campo. |
| `dependency` | Origine, destinazione, campo, tipo di effetto e versione della regola di derivazione. Rifiutare cicli di generazione e riferimenti orfani. |
| `locale_variant` | Entità, campo, lingua, revisione locale, revisione sorgente effettivamente recepita, hash proprio, percorso, stato formale. Conservare anche le versioni superate. |
| `review_event` | Decisione, ruolo autorizzato, riferimento verificabile, versione sorgente, lingua, hash locale, versione della griglia, esito e motivazione. Una decisione superata rimane consultabile. |
| `claim`, `reference`, `claim_reference` | Affermazione identificabile, fonte, localizzatore, ambito, licenza, esito del confronto e controlli pendenti. |
| `work_event`, `item_kanban` | Presa in carico, impedimento, rifiuto, consegna, approvazione, superamento. Vista attiva con una sola scheda per entità, lingua e tipo di lavoro, elenco dei campi e delle revisioni richieste. |
| `edition`, `edition_member` | Obiettivo editoriale comune, ambito di livelli, versione della griglia, elenco congelato dei campi e delle revisioni richieste. Un’edizione già chiusa è immutabile. |

**Tre assi indipendenti.** Presenza e allineamento (`missing`, `unknown`, `stale`, `current`), valutazione (`draft`, `sourced`, `reviewed`, `rejected`) e disponibilità (`private`, `preview`, `released`). Un testo aggiornato può essere in bozza. Solo un verdetto valido sull’impronta corrente conta come approvazione. La calibrazione empirica rimane separata. Inizializzare il pregresso con base `unknown` se manca una prova di equivalenza, mantenendo le vecchie impronte per confronto. Non inventare date o approvazioni retroattive.

## 4. Come una modifica italiana produce quattordici incarichi

**Esempio ipotetico.** La spiegazione di `articles-basic` passa dalla revisione 7 alla 8 perché si chiarisce il ruolo dell’aggettivo. L’inglese rimane la lingua studiata. L’italiano è la lingua guida del testo modificato. La parte inglese condivisa degli esempi resta protetta.

1. Al salvataggio di una revisione editoriale locale, oppure con osservatore dei file e `tracker:sync` per chi modifica Git, confrontare i campi con l’ultima base registrata. Una bozza privata rimane privata. Per un file cambiato fuori dal flusso generare comunque un avviso locale con le lingue interessate e bloccare l’integrazione finché manca l’evento. Nessun collegamento implicito fra browser, D1 e filesystem.
2. Calcolare SHA-256 completo su valori canonici, chiavi ordinate, UTF-8, fine riga uniforme e dipendenze pertinenti. Conservare ordine significativo, segnaposto, punteggiatura e spazi Markdown. Escludere data di scansione, voti e hash dichiarati. Modifiche solo tipografiche all’italiano entrano comunque in valutazione. Una deroga locale richiede motivazione verificata, senza aggiornare in massa le basi.
3. Registrare `it` come sorgente per questa modifica. Per default una modifica italiana alla spiegazione genera la propagazione. Una traduzione che recepisce la revisione 8 dichiara `based_on=8` e non innesca il percorso inverso. Una correzione sostanziale scoperta in una traduzione apre una proposta sulla fonte e un confronto umano. Nessuna elezione della sorgente con il timestamp più recente.
4. Dall’elenco configurato delle lingue togliere solo `it`. Generare **14 schede distinte** per `ar de en es fr hi ja ko nl pl pt ru tr zh`, anche se il file esiste. Esempio di ID `propagate-en-a1-articles-basic-r8-fr`. Mostrare lingua guida, differenza tra versioni, destinatario, campi, motivazione, dipendenze, test e file effettivi. Stato `blocked` se la fonte richiede approvazione. Dopo il via libera passare a `todo`. Per un nuovo item generare anche gli obblighi mancanti nella lingua guida. Per un testo inglese condiviso aprire le verifiche di impatto sui commenti, senza tradurre il testo bersaglio.
5. Confrontare la versione attesa prima di salvare. Se nel frattempo arriva la 9, conservare il lavoro sulla 8, marcare l’incarico precedente superato nello storico e riunire i campi ancora aperti nella nuova scheda per lingua. Rendere esplicita la ripresa del lavoro in corso. Una consegna sulla 8 non chiude la 9. Un conflitto fra due teste richiede riconciliazione, mai sovrascrittura automatica.
6. Dopo l’aggiornamento francese ci sono 13 testi da allineare e una versione francese da revisionare. La scheda resta visibile fino all’approvazione. Se il testo era già equivalente, accettare un esito motivato di conferma invariata, firmato dal revisore sulla coppia di versioni. Cambiare soltanto `source_hash` non basta. Un rifiuto riapre la stessa scheda. Alla chiusura mantenere ID ed evidenze nello storico, archiviare gli eventuali incarichi manuali in `kanban-archive.json`.
7. In CI ricostruire su copia temporanea, confrontare righe ordinate ignorando solo gli orari di build. Fallire per modifiche senza evento, dipendenze mancanti, approvazioni scadute conteggiate come valide o lingue senza incarico. Consentire integrazione del lavoro parziale tracciato. La verifica di pubblicabilità è distinta e blocca una nuova edizione con obblighi irrisolti. Mantenere l’ultima versione approvata ove appropriato, indicarne lo stato e mostrare un avviso cliccabile se manca. Nessuna pubblicazione automatica.

## 5. Query richieste al nuovo tracker

Le viste seguenti sono **contratti proposti**. `editorial_matrix` parte dal prodotto degli elementi obbligatori per le lingue previste, con `LEFT JOIN` alle versioni disponibili. Una riga per campo e lingua, inclusi quelli senza file. `approved_current` vale 0 o 1 e include la verifica della base. `edition_progress` espone anche livelli privi di avanzamento.

```sql
-- Quali lingue devono ancora recepire o approvare la spiegazione aggiornata?
SELECT locale, required_rev, based_on_rev, freshness, review_state, task_id
FROM editorial_matrix
WHERE course='en' AND level='A1' AND slug='articles-basic'
  AND field='lesson.body' AND approved_current=0
ORDER BY locale;

-- Quanti campi sono assenti, superati, senza base o in attesa di giudizio?
SELECT level, locale, kind, count(*) AS required,
       sum(freshness='missing') AS missing, sum(freshness='stale') AS stale,
       sum(freshness='unknown') AS unknown_base,
       sum(freshness='current' AND approved_current=0) AS awaiting_review,
       sum(approved_current) AS approved
FROM editorial_matrix WHERE course='en'
GROUP BY level, locale, kind ORDER BY level, locale, kind;

-- A1 ha completato la nuova revisione didattica. Chi è ancora indietro?
SELECT level, target_edition, last_completed_edition, required, approved, blocking
FROM edition_progress WHERE course='en' AND target_edition='grammar-v2'
ORDER BY level;

-- Invariante di CI. Il risultato deve essere vuoto.
SELECT entity_id, field, locale FROM editorial_matrix
WHERE approved_current=0 AND task_id IS NULL;
```

Per confrontare A1 e B2 usare un obiettivo comune, per esempio «tutte le lezioni rispettano la griglia 2, con esempi allineati e diagnosi verificate». Un `r8` di A1 e un `r3` di B2 non misurano il progresso relativo. Distinguere una revisione locale da una modifica dello standard che apre un controllo su tutti i livelli. Riportare sempre numeratore, denominatore, esclusioni motivate, impedimenti e differenze rispetto all’ultima edizione. Un livello senza inventario resta indeterminato.

## 6. Sequenza di lavoro e prove di accettazione

| Ordine e incarico | Primo risultato verificabile | Condizione per estendere |
|---|---|---|
| 1 · `editorial-field-inventory` | Estrattori e viste di sola lettura su A1 `articles-basic`, A2 `duration`, C1 `hedging` e `subject-pronouns-0001`. Includere il capitolo, la famiglia, la chiave e ogni feedback | Test con corpo vuoto, campo mancante, doppio slug, due percorsi in conflitto, dipendenza del generatore e confronto col build. Inventariare poi i sei livelli e riconciliare i contatori legacy. |
| 2 · `editorial-revision-ledger` | Manifesti validati, importazione senza promozioni, eventi e viste del §5 | Due ricostruzioni identiche a livello logico, anche eliminando il DB temporaneo. Prove di ripristino, conflitto e migrazione di schema. |
| 3 · `editorial-propagation-kanban` | Flusso del §4 dalla modifica alla coda, integrazione con `next`, ricerca per lingua, roadmap, feed e CI | Test sotto indicati. Un agente nuovo ritrova il singolo incarico da un clone pulito. |
| 4 · `editorial-example-parity` | Ripristinare gli esempi condivisi A2–C2 partendo da `duration`. Rendere osservabili introduzioni, note e fonti localizzate mancanti | Parità per tutte le lingue senza duplicare esempi, verifica IT/EN e AR, A1 intatto. |
| 5 · `editorial-lesson-pilot` e `sources-schema-and-ui-all-modules` | Applicare il [manuale](REVISIONE_LEZIONI.md) a quattro lezioni campione, prima in italiano. Prova separata con un lettore e con il revisore | Risolvere errori critici, confrontare prima e dopo, far accettare la griglia. Riutilizzare i task `review-source-*` e `review-assessment-*`. |
| 6 · `mcq-upgrade-4-5-options-a1`, `mcq-upgrade-4-5-options-a2-c2`, `editorial-distractor-feedback` | Primo scenario, prima applicazione e prima famiglia con diagnosi per errore, poi estendere ai casi misurati | Confrontare fonti, dati generati, interfaccia e correzione. Zero coppie residue nel perimetro attivo e zero falsi positivi in coda. |
| 7 · `editorial-chapter-quiz-locales` | Titoli e feedback del primo capitolo, inclusi messaggi e diagnosi. Prima IT, EN, FR e AR per testare i percorsi, mantenendo aperte tutte le altre destinazioni | Verifica delle 15 lingue sulla stessa revisione. Controllare anche ricerca, suggerimenti, Anki, download e accessibilità. |
| 8 · `editorial-review-a1-c2` | Chiudere prima un capitolo, quindi A1 e i livelli successivi con la stessa griglia | Riconciliare tutte le schede e le approvazioni con l’edizione. Ripetere l’audit sui nuovi item. |

**Test indispensabili per la fase 3**

- IT A1 cambia, EN invariato → 14 ID distinti, EN incluso. Secondo avvio → stessi ID. Modifica a un altro slug → nessun effetto sul primo.
- Solo traduzione FR modificata → riesame FR senza ciclo. Una modifica alla fonte e alla traduzione nello stesso commit richiede base esplicita. Un nuovo locale produce obblighi solo per quella lingua.
- Modifica a un distrattore → invalidare le relative diagnosi. Modifica alla chiave → controllare tutte le opzioni, varianti e spiegazioni dipendenti. Solo riordino visivo → stessi ID di risposta.
- Revisione successiva durante una traduzione, vecchio `done`, rifiuto, ripristino del testo precedente e due rami concorrenti → conservare cronologia e lavori, zero chiusure implicite.
- Nuova domanda, ritiro e spostamento → creare i compiti richiesti, ritirare senza cancellare lo storico, preservare ID e progressi. Un semplice cambio di percorso non invalida testi identici.
- Errore durante la generazione → snapshot precedente leggibile. Ogni scheda attiva appare una volta sola in SQLite, ricerca CLI e feed pertinente. Nessun dato privato nel repository o nei feed.

## 7. Passaggio fra sessioni

**Oggi**, prima dell’automazione, per una modifica effettiva alla fonte, aprire manualmente una scheda per lingua in [kanban.json](kanban.json) nello stesso cambiamento. Usare ID con revisione univoca, sei campi come da [CONTRIBUTING](../CONTRIBUTING.md) e indicare nelle note la base, il campo e l’eventuale ID automatico esistente. Per esempio, per una nuova revisione italiana di A1, usare `propagate-en-a1-articles-basic-r8-fr` per il francese e sostituire l’ultimo codice per le altre 13 destinazioni. Prima che esista il registro, usare come revisione un identificatore univoco della modifica, uguale per tutte le destinazioni. Riusare una scheda già pertinente alla stessa revisione. Verificare che ogni lingua sia rappresentata una sola volta come incarico operativo. Le righe automatiche legacy sono segnali di copertura, non una seconda assegnazione. Con la fase 3 migrare queste associazioni senza perdere lo storico. Nessuna scheda di propagazione serve per la sola scrittura di questo piano.

**All’inizio** leggere un solo ID, controllare PR e incarichi, stato Git, sorgente e dipendenze. **Alla fine** aggiornare la scheda con risultato riproducibile, file e selettore, versione, prova eseguita, ostacolo e prossima operazione precisa. I task tecnici possono essere conclusi con le prove richieste. Tenere separato il giudizio umano. Prima del commit locale eseguire `npm run tracker:sync`, `npm run verify`, `git diff --check` e `npm run audit:public` dopo lo staging. Non distribuire, inviare o pubblicare senza autorizzazione.

### Prompt di avvio per il prossimo agente

> Leggi AGENTS.md, CONTRIBUTING.md e docs/PIANO_EDITORIALE.md. Apri `npm run -s kanban -- editorial-field-inventory` e controlla che sia libero. Implementa solo la fase 1, con fixture e interrogazioni sulla versione generata. Usa `node scripts/dev/editorial-baseline.mjs` dopo la build per il confronto. Dimostra che una modifica al solo italiano A1 è visibile e che una traduzione priva di esempi resta distinguibile da una completa. Non riscrivere il corso, non aggiornare in blocco gli hash e non assegnare approvazioni. Lascia test, limiti e primo ID per la sessione successiva. Commit locale in inglese. Nessun push o deploy.
