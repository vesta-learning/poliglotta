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

## Quando aprire la revisione

Lo studio come ospite e la lettura delle lezioni si possono provare subito. Prima di concedere accessi a revisori esterni, completare i primi due controlli. Tenere un verbale privato delle prove operative. Per il pilota didattico si può partire anche solo dai file pubblici.

1. **Account e continuità.** Verificare un nuovo login con TOTP, la revoca e il recupero su account di prova. Controllare le [credenziali precedenti](DATABASE.md), la custodia della chiave e le regole di accesso. I flussi giornaliero e pre-rilascio controllano l’export in SQLite e rileggono la copia R2. Completare il [ripristino su D1 isolato](CONTINUITY_HANDBOOK.md) e misurare il tempo richiesto. Provare la consegna di posta a entrambe le destinazioni, gli avvisi di consumo e la scadenza delle copie.
2. **Consegna editoriale.** Far completare a due revisori indipendenti i [quattro casi](REVISIONE_LEZIONI.md) su A1 (`subject-pronouns`, `articles-basic`), A2 (`duration`) e C1 (`hedging`). Controllare una fonte precisa per affermazione e un feedback specifico per errore. Portare almeno una proposta dalla [dashboard alla PR](REDAZIONE.md), provare il rifiuto di un testo superato e verificare le 14 schede di propagazione. La pubblicazione richiede ancora l’intervento di un manutentore.
3. **Esperienza mobile e RTL.** Il Reading Dock offre opzioni di contrasto, colore, lettura e movimento. Attivarne una non certifica la conformità WCAG. Verificare su telefono reale (iOS Safari / Android Chrome), tastiera, lettore di schermo e layout arabo (`ar`) con `dir="ltr"` sugli esempi inglesi.
4. **Abusi e moderazione su scala.** Simulare gruppi di votanti coordinati, riconciliare gli eventi con i saldi e monitorare i limiti D1 (vedi `abuse-monitoring` e `d1-headroom`).
5. **Invito aperto.** Allargare ai volontari quando una persona nuova riesce dal clone a trovare una scheda, riprodurre un problema, proporre la modifica, ricevere un giudizio indipendente e lasciare ogni lingua nello stato corretto. La guida di ingresso è [CONTRIBUTING](../CONTRIBUTING.md). Un volontario non deve ricevere token di moderazione o dump privati.

Per lo stato aggiornato interrogare SQLite e leggere il [Kanban](kanban.json). Questa guida descrive i controlli previsti. Un push e una build locale non certificano la disponibilità del Worker, la configurazione di Access o la possibilità di ripristinare il database remoto.
