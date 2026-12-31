# Poliglotta prima della revisione pubblica

Il sito permette già di studiare e proporre correzioni. La prossima decisione è se invitare molti revisori insieme. Consiglio prima una prova con poche persone su quattro lezioni. Serve capire se due revisori, lavorando separatamente, arrivano alla stessa valutazione e riescono a riprendere il lavoro da un ID.

## Cosa posso controllare senza accessi privati?

| Domanda | Prova locale | Limite |
|---|---|---|
| Quali dati escono dal progetto? | [Database](DATABASE.md), `npm run audit:public`, `node scripts/dev/check-export-gate.mjs` | L’audit controlla percorsi e firme note. Rileggere il diff, inclusi i testi liberi. |
| Quale traduzione manca o va riesaminata? | [Flusso editoriale](FLUSSO_EDITORIALE.md), `npm run tracker:check`, `npm run -s kanban -- next` | Corrispondenza delle versioni e verifica linguistica sono due operazioni diverse. |
| Come funziona la classifica? | [XP](XP.md) e [test delle fondamenta](../apps/admin/test/foundations.test.ts) | I progressi sono dichiarati dal dispositivo. I voti possono essere coordinati. |
| I download si aprono davvero? | `npm run studio` e `npm run foundations:check` verificano SHA-256, dimensioni e decompressione byte per byte. | Gli estratti pubblici non permettono di ripristinare il sito o gli account. |
| La pagina è leggera? | `node scripts/dev/measure-payload.mjs --json` dopo la build, poi verifica su telefono | La stima gzip non misura latenza, tempo di esecuzione, cache, eventuali richieste extra o audio. |

## Difese operative

Il Worker conta le richieste in finestre fisse di 15 minuti. Una singola scrittura SQLite aumenta il contatore e restituisce il risultato. Senza risposta valida la richiesta fallisce. Quando si apre una finestra nuova viene rimossa una quantità limitata di righe scadute. Il limite configurabile `RATE_LIMIT_MAX` può cambiare i valori di prova.

| Ambito | Identificatore | Limite ordinario |
|---|---|---:|
| Registrazione, login e recupero | IP comunicato dall’edge, altrimenti gruppo locale | 30, 40, 20 rispettivamente |
| Segnalazioni | Account | 40 |
| Voti e ritiri, verdetti, proposte e voti sulle proposte | Account con contatori separati, voto e ritiro condividono il contatore | 60 per gruppo |
| Scritture POST degli agenti | Token | 60 |

Il superamento produce `429` con `Retry-After`. Per provarlo usare un database temporaneo e richieste sintetiche. Non fare prove di carico sul servizio pubblico. La finestra fissa consente picchi a cavallo della scadenza. Reti condivise, account multipli, furto di token e accordi fra utenti restano possibili. Prima di aprire la moderazione servono un responsabile per ricorsi e abusi, tempi di conservazione, un percorso di escalation e controlli di concorrenza per ogni premio.

## Prestazioni e riuso

Per scaricare una sola parte partire da [manifest inglese](https://poliglotta.org/downloads/manifest.json) o [manifest tedesco](https://poliglotta.org/downloads/de/manifest.json) dopo il rilascio. Gli stessi percorsi esistono sotto `dist`. Trovare il livello in `files`, i CSV in `csv_files`, i pacchetti gzip in `compressed_files`. Risolvere `filename` rispetto alla cartella del manifest. Saltare `upcoming`. Verificare prima l’impronta del pacchetto compresso, poi quella del file ottenuto. Una somma fornita dallo stesso server aiuta a rilevare errori di trasferimento.

La pagina Studio usa file comuni con impronta nel nome e dati del livello separati. La stima del primo accesso somma HTML, client, dati, CSS e il più grande pacchetto opzionale di spiegazioni del livello. Una rotta oltre **450 KiB gzip** blocca la verifica. È una soglia di regressione iniziale da rivedere con misure reali. Il limite di 350 KiB resta un avviso per singolo file. Le anteprime social PNG sono risorse separate.

## Ordine di lavoro consigliato

1. **Account e ripristino.** Provare il ripristino isolato di una copia conservata e protetta, la rotazione dei segreti e la revoca. Ridurre l’esposizione di sessioni e segreti TOTP. Verificare i permessi effettivi sul servizio di staging. Vedi `restore-rehearsal` e `account-secrets`.
2. **Regolamentazione.** Simulare due verdetti simultanei e gruppi di votanti coordinati. Riconciliare gli eventi con i saldi e provare i limiti di D1 su code grandi. Vedi `moderation-concurrency` e `abuse-monitoring`.
3. **Esperienza.** Provare un telefono lento con rete limitata, tastiera, lettore di schermo e arabo. Verificare link profondi, lingua dei titoli dei capitoli, istruzioni e feedback. I controlli di accessibilità disabilitati restano nel Kanban. Le anteprime social non dimostrano che ogni percorso sia navigabile.
4. **Qualità.** Pilotare `subject-pronouns`, `articles-basic`, `duration` e `hedging`. Per ogni affermazione registrare una fonte precisa e per ogni risposta sbagliata una motivazione utile. Provare una domanda nuova. Tenere traccia delle divergenze fra revisori. In parallelo, preparare un piccolo campione di [etimologie](ETIMOLOGIA.md).
5. **Invito.** Aprire ad altri volontari quando una persona nuova riesce dal clone a trovare una scheda, riprodurre l’errore, proporre la modifica, ricevere un giudizio indipendente e lasciare ogni lingua nello stato corretto. La guida di ingresso è [CONTRIBUTING](../CONTRIBUTING.md). Un volontario non deve ricevere token di moderazione o dump privati.

Per lo stato aggiornato interrogare SQLite e leggere il [Kanban](kanban.json). Questa guida descrive i controlli previsti. Un push e una build locale non certificano la disponibilità del Worker, la configurazione di Access o la possibilità di ripristinare il database remoto.
