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

## Cosa è già pronto in produzione / sul ramo principale

- **Sicurezza account e concorrenza:** sessioni salvate in D1 con hash SHA-256 (`sha256:`), segreti TOTP cifrati a riposo con AES-256-GCM quando `TOTP_ENCRYPTION_KEY` è configurata (`enc:v1:`), RBAC multi-ruolo su `user_roles`, aggiornamenti atomici della reputazione in `applyReputationEvent`, header `X-Request-Id` e log JSON strutturati sugli errori 500.
- **Backup e continuità:** export D1 verificato con `scripts/dev/d1-backup-verify.mjs` (35 tabelle, `PRAGMA integrity_check = ok`, 0 errori FK) e workflow giornaliero `.github/workflows/d1-backup.yml` pronto per archiviare gli snapshot su bucket R2 privato in giurisdizione UE (richiede `Account → Workers R2 Storage: Edit` su `CLOUDFLARE_API_TOKEN`).
- **Accessibilità e SEO:** tutte e 4 le modalità del Reading Dock sono attive e persistenti (`dyslexia`, `colorblind` Okabe-Ito, `highContrast` WCAG AAA, `reducedMotion`); `robots.txt`, `sitemap.xml`, `404.html`, meta description, canonical e JSON-LD coprono il sito pubblico.
- **Strumenti per docenti:** pagina pubblica `/teachers/` (15 lingue), modello `docs/ACCORDO_DOCENTI_CC_BY.md`, Teacher Workbench v2 su `/dashboard/` con filtro capitolo e qualità, stato verdetti live, navigazione Prec./Succ., helper per distrattori e fonti HTTPS, export JSON di sessione e ponte offline `scripts/dev/export-d1-editorial.mjs` D1 → PR Git.

## Ordine di lavoro consigliato

1. **R2 e ripristino.** Abilitare `Account → Workers R2 Storage: Edit` sul token Cloudflare usato da GitHub Actions, completare il primo backup giornaliero su R2 UE ed eseguire un’esercitazione trimestrale di ripristino isolato su un D1 di staging (vedi `docs/CONTINUITY_HANDBOOK.md` e `restore-rehearsal`).
2. **Qualità editoriale (pilota docenti).** Pilotare `subject-pronouns`, `articles-basic`, `duration` e `hedging` con due revisori umani separati. Sostituire le fonti generiche con citazioni puntuali verificabili e scrivere un feedback distinto per ogni opzione errata.
3. **Esperienza mobile e RTL.** Verificare su telefono reale (iOS Safari / Android Chrome), tastiera, lettore di schermo e layout arabo (`ar`) con `dir="ltr"` sugli esempi inglesi.
4. **Abusi e moderazione su scala.** Simulare gruppi di votanti coordinati, riconciliare gli eventi con i saldi e monitorare i limiti D1 (vedi `abuse-monitoring` e `d1-headroom`).
5. **Invito aperto.** Allargare ai volontari quando una persona nuova riesce dal clone a trovare una scheda, riprodurre un problema, proporre la modifica, ricevere un giudizio indipendente e lasciare ogni lingua nello stato corretto. La guida di ingresso è [CONTRIBUTING](../CONTRIBUTING.md). Un volontario non deve ricevere token di moderazione o dump privati.

Per lo stato aggiornato interrogare SQLite e leggere il [Kanban](kanban.json). Questa guida descrive i controlli previsti. Un push e una build locale non certificano la disponibilità del Worker, la configurazione di Access o la possibilità di ripristinare il database remoto.
