# Da una modifica a quattordici revisioni

Per chi riprende il lavoro, la prima domanda è «quale versione sto leggendo?». La seconda è «chi ha controllato questa versione?». La risposta sta in Git e nel [tracker SQLite](tracker.sqlite). Il sito statico non deve interrogare il tracker per mostrare una lezione.

## Una sessione da inizio a fine

1. Dopo `npm ci`, controllare `git status -sb` e `npm run tracker:check`. Se il clone è pulito e il controllo fallisce, capire quale sorgente diverge prima di rigenerare. Scegliere una scheda con `npm run -s kanban -- next`, verificare le PR e annotare ID e revisione.
2. Leggere la [guida di revisione](REVISIONE_LEZIONI.md). In Studio controllare il testo effettivo, la domanda, le soluzioni e il feedback. Usare `npm run studio` e aprire il livello. Gli esempi inglesi sono condivisi. Le note nella lingua di spiegazione richiedono un controllo a parte.
3. Per modificare la fonte lavorare sull’italiano e sui campi condivisi. Per una traduzione cambiare solo la destinazione. L’aggiunta di nuovi ID può richiedere `npm run catalog:sync` e `node scripts/dev/study-catalog.mjs --write`. Non riusare o riassegnare un ID, nemmeno riordinando righe di esame.
4. Eseguire **`npm run tracker:sync` dopo ogni modifica coerente**. Il comando usa la stessa costruzione dei corsi di Studio. Aggiunge una revisione per unità cambiata e rigenera le schede in `item_kanban`. Non c’è un osservatore attivo durante la digitazione. Modifiche intermedie fra due sincronizzazioni formano una sola revisione. `npm run verify` e la CI bloccano un indice obsoleto.
5. Controllare le query sotto, poi eseguire `npm run verify`. Consegnare insieme sorgenti, registro, eventuali decisioni, SQLite e scorecard. Dopo lo staging eseguire `git diff --cached --check` e `npm run audit:public`. In PR indicare ID, revisione, lingua, cambiamento, esempio provato, fonte precisa, dubbio residuo e prossimo passo. Nessun dato personale.

## Un caso già interrogabile

La lezione italiana su **a / an** ha chiarito quale parola ascoltare. L’unità `en-a1-lesson-articles-basic` è passata da r0 a r1. Lo stesso cambiamento ha toccato il testo inglese. Anche quello resta da revisionare. La coda contiene una scheda per ciascuna delle 14 lingue diverse dall’italiano. Il vecchio controllo segnalava soltanto le 13 lingue diverse da IT ed EN. Le due code sono deduplicate.

`npm run -s kanban -- propagate-en-a1-lesson-articles-basic-r1-fr` apre il lavoro francese. Cercare una frase con un aggettivo interposto. Il lettore deve saper spiegare perché si scrive *an empty bottle* e *a small orange*. Controllare anche il suono iniziale di *uniform*. Non cambiare gli esempi bloccati di A1. Aggiornare un hash legacy solo dopo il confronto puntuale.

Aprire `sqlite3 -readonly docs/tracker.sqlite` dalla radice. Per chi non ha la CLI, il codice usa `node:sqlite`.

```sql
-- Quale unità è cambiata e quante destinazioni sono ancora aperte?
SELECT course, level, id, rev,
       sum(locale <> 'it' AND state <> 'approved') AS outstanding
FROM editorial_matrix WHERE rev > 0
GROUP BY course, level, id, rev ORDER BY course, level, id;

-- Quali lingue? Quale versione deve controllare il revisore?
SELECT locale, rev, state, source_hash, target_hash, evidence
FROM editorial_matrix WHERE id='en-a1-lesson-articles-basic' ORDER BY locale;

-- Gli argomenti distinti hanno avanzamenti indipendenti.
SELECT level, count(*) AS lessons, sum(rev > 0) AS revised
FROM editorial_units WHERE course='en' AND kind='lesson'
GROUP BY level ORDER BY level;

-- Dove mancano i motivi degli errori o sono ripetuti?
SELECT u.level, u.slug, u.item, d.locale, d.wrong, d.filled, d.distinct_notes
FROM diagnostics d JOIN editorial_units u ON u.id=d.unit
WHERE d.filled < d.wrong OR (d.wrong>1 AND d.distinct_notes=1)
ORDER BY u.level,u.slug,u.item,d.locale LIMIT 12;

SELECT course,level,count(*) FROM assessment_review_gaps GROUP BY course,level;
SELECT id,item,locale,file FROM item_kanban WHERE id LIKE 'propagate-%' ORDER BY id;
```

Il numero di revisione si confronta nello stesso ID. Se A1 ha più revisioni di B1, B1 non è necessariamente indietro. Per misurare l’adozione di un nuovo standard su tutto il corso serve una campagna comune con criteri e prove per ciascuna lezione. Il [piano](PIANO_EDITORIALE.md) descrive le fasi successive.

## Come il registro evita falsi completamenti

- `editorial-revisions.jsonl` conserva una riga `[id, revisione, sha256]` per versione. r0 fotografa il pregresso senza approvarlo. Una nuova unità parte da r1. Cambiare un campo guida invalida le precedenti approvazioni. Una seconda sincronizzazione identica non duplica il lavoro. Una modifica alla sola destinazione non genera incarichi verso le altre lingue. Le citazioni inglesi della lezione sono parte della fonte condivisa.
- La chiave comprende corso, livello, tipo e identificatore. Le varianti si confrontano separatamente. Per le lezioni titolo e corpo viaggiano insieme. I quesiti hanno identità propria. Le diagnostiche vengono contate per opzione. I capitoli sono indicizzati per posizione, gli esami per posizione nello slug. Non spostarli senza una mappa di migrazione. La scomparsa di un ID blocca la sincronizzazione.
- `editorial_matrix` distingue `source`, `missing`, `unreviewed`, `pending` e `approved`. Una scheda indica un incarico. Se manca il supporto per mostrare un campo localizzato, documentare l’impedimento e il relativo task tecnico. Non scrivere una traduzione in un file che Studio ignora. Il file della guida è indicato quando non esiste ancora un percorso dedicato.
- Una revisione umana autorizzata si registra in `editorial-decisions.json` con oggetto `{id, rev, source, locale, target, evidence}`. Copiare gli hash completi dalle colonne `source_hash` e `target_hash`. `evidence` è il collegamento permanente alla review approvata della PR in questo repository, con frammento `#pullrequestreview-…`. Verificare identità, competenza e indipendenza prima di registrare. Il controllo offline verifica il formato e la corrispondenza delle impronte. Non consulta GitHub. Un testo mancante o modificato non eredita il giudizio.
- Le schede automatiche sono viste rigenerabili. Non copiarle nel JSON per chiuderle. Un’eventuale presa in carico manuale con lo stesso ID va riconciliata quando cambia la revisione. La coda mostra la revisione corrente. La cronologia conserva gli hash, Git conserva i testi. Per conflitti fra rami ripartire dalla cronologia già unita, riapplicare le sorgenti e rieseguire la sincronizzazione. Mai risolvere un conflitto binario scegliendo il database più recente in base alla data.

## Prima di chiedere aiuto su larga scala

Le 180 lezioni inglesi hanno spiegazioni nelle 15 lingue. Il controllo confronta i 2.700 titoli e corpi assemblati con l’indice e verifica la sequenza delle citazioni. Restano da valutare chiarezza, correttezza, testi diagnostici, fonti e adeguatezza al livello. L’etichetta `rich` misura formattazione. `complete` nella vecchia tabella misura corrispondenza di hash o una lingua base presunta.

Lanciare `node scripts/dev/editorial-baseline.mjs` dopo la build. Le 2.594 scelte multiple di pratica inglese, le 720 righe d’esame e le 60 scelte multiple della banca hanno quattro opzioni. Ci sono ancora 328 alternative binarie fra scenari, applicazioni e controlli rapidi e 259 spazi a tre opzioni nei multi-gap. Trasformare prima gli otto scenari A1. Se non esistono tre errori plausibili, preferire una risposta scritta verificabile.

Nelle 34 lezioni A1, per lingua base, soltanto 277 delle 831 opzioni sbagliate hanno una nota. In A2–C2 tutte le 2.317 scelte multiple ripetono la stessa nota sui tre errori. Un **distrattore** è una risposta errata plausibile. Spiegare perché proprio quella risposta fallisce e che cosa guardare al tentativo successivo. Far provare una nuova frase senza aiuti. Nessun numero fisso di fonti sostituisce la verifica delle singole affermazioni.
