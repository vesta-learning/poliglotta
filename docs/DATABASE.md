# Dove finiscono i dati

Per studiare da ospite basta il browser. Un account aggiunge la sincronizzazione con il Worker. Per revisionare le lezioni basta il repository pubblico. Un volontario non ha bisogno del database degli utenti.

| Dove | Cosa contiene | Chi lo legge |
|---|---|---|
| Browser | Preferenze, esercizi, cronologia, lessico, ascolto e sessione | Il profilo del browser e gli script dell’origine. Chi usa lo stesso dispositivo deve separare i profili. |
| D1 privato | Identità, accessi, progressi, voti, segnalazioni e decisioni | Worker e operatori con accesso all’infrastruttura. Le API filtrano per utente, ruolo o permesso del token. |
| `simulation.sqlite` | Ambiente locale di prova, con possibili dati reali dopo un’importazione | Solo operatori autorizzati. Percorso derivato da `scripts/studio/private.mjs`, fuori da Git. |
| [tracker.sqlite](tracker.sqlite) | Metadati editoriali, URL, impronte, revisioni e code di lavoro | Pubblico, rigenerabile dal clone. [Guida e query](FLUSSO_EDITORIALE.md). |
| `/downloads/` | Estratti per corso in JSON, SQLite e CSV, con manifest e varianti gzip | Pubblico. Sono sottoinsiemi dei materiali didattici. |

## Cosa si vede aprendo D1

Qui «in chiaro» significa leggibile da chi può interrogare il database o aprire il dump. Il codice non permette di attestare configurazioni esterne di cifratura, accesso o conservazione.

| Campo | Rappresentazione e rischio |
|---|---|
| `utenti.password_hash` | PBKDF2 con SHA-256, 100.000 iterazioni, sale casuale di 16 byte e risultato di 32 byte. Sale e risultato sono esadecimali separati da due punti. [Implementazione](../apps/admin/src/auth.ts). |
| `user_profiles.recovery_hash` | SHA-256 del codice normalizzato. Il recupero confronta e ruota il codice, sostituisce la password, azzera TOTP, revoca sessioni e token personali e crea una sessione nuova in un batch condizionato. Conservare il nuovo codice fuori dal sito. |
| `agent_tokens` e `contributor_tokens` | Impronta SHA-256 del token, permessi, proprietario se presente e revoca. Il valore consegnato al titolare è una credenziale. |
| `sessioni.token` | Impronta `sha256:<hex>` del token emesso per tutte le nuove sessioni (login, registrazione, recupero e scambio Zero Trust). Il token grezzo viene restituito solo al client; il middleware rifiuta eventuali valori con prefisso `sha256:` per impedire il replay del digest. Compatibilità temporanea per righe legacy senza prefisso. Durata sessione di registrazione: 30 giorni. |
| `user_totp.secret`, inviti, elevazioni | Con `TOTP_ENCRYPTION_KEY` il Worker cifra il segreto TOTP con AES-256-GCM (`enc:v1:<iv>:<ciphertext>`). Senza chiave una nuova configurazione può restare in chiaro. Una riga già cifrata richiede la chiave corretta, altrimenti la verifica restituisce `503`. Inviti ed elevazioni usano token a scadenza. |
| Identità e testi | Username, indirizzo fornito o identificatore sintetico, lingue, bio, motivi, voti e proposte sono leggibili. La classifica è facoltativa. Vedi [campi pubblici](XP.md). |
| `user_progress.payload` | JSON o formati `PGZ1.`, `PGB1.`, `PGB2.` compatibili col [codec](../packages/core/src/progress-bitmap.ts). Compressione, bitmap, Base64 e CRC non proteggono la riservatezza. |
| `rate_limits` | Funzione, impronta di identità o IP, contatore e scadenza. La pseudonimizzazione non garantisce anonimato. |

## Passaggio dalle vecchie credenziali

Impostare la chiave nel Worker agisce sulle scritture future. Un segreto TOTP precedente viene cifrato quando l’utente conferma un codice valido con la chiave configurata. Aprire la dashboard con una sessione esistente non esegue quel passaggio. Login e azioni protette condividono un aggiornamento condizionato al segreto attivo e a un intervallo TOTP successivo all’ultimo accettato. Se due richieste presentano lo stesso codice nello stesso intervallo, una sola può consumarlo. Prima di emettere la sessione il login ricontrolla password memorizzata e fattore attivo.

Conservare la chiave nel deposito privato e verificare di avere il codice di recupero. Senza chiudere l’accesso funzionante, provare un nuovo login con password e TOTP in un altro profilo. Dopo la conferma, revocare le vecchie sessioni tramite disconnessione globale e accedere di nuovo. Ogni utente migra separatamente. La scadenza rende inutilizzabile la sessione anche se il valore precedente resta nel database. Prima di cambiare chiave pianificare la ricifratura e il recupero degli archivi storici.

Per un controllo privato in sola lettura usare le due condizioni seguenti. Uno indica che restano righe da gestire. Zero non dimostra che la chiave possa decifrare le righe o che le copie storiche siano state eliminate.

```sql
SELECT EXISTS(SELECT 1 FROM user_totp
              WHERE enabled = 1 AND secret NOT LIKE 'enc:v1:%') AS legacy_totp,
       EXISTS(SELECT 1 FROM sessioni
              WHERE token NOT LIKE 'sha256:%'
                AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')) AS legacy_active_sessions;
```

## Contratti che proteggono le scritture

- `GET /api/me/progress` restituisce `payload` e `updated_at`, entrambi nulli se assenti. `PUT` o `POST` con `updated_at: null` crea soltanto. Per aggiornare, rimandare la revisione ricevuta. Il server aumenta il timestamp anche fra due richieste nello stesso millisecondo. Un `409` richiede una nuova lettura e riconciliazione. Evitare di ritentare alla cieca. Limiti di 500 KiB serializzati e 64 KiB memorizzati, con `413` oltre soglia.
- `DELETE /api/me/progress` elimina la copia cloud e invalida il calcolo dello studio. La successiva lettura della reputazione ricalcola la quota. Un dispositivo con dati locali può risincronizzarli. La rimozione dell’account ha un percorso diverso, con anonimizzazione e sospensione se esistono legami storici. Restano possibili dati identificativi nei testi e nei backup.
- `POST /api/votes` sostituisce il voto dello stesso utente sullo stesso elemento. Il batch elimina la scelta precedente e inserisce quella nuova. `question_ballots` combina voti storici, intensità e neutri. `DELETE /api/votes?record_id=…` ritira il voto. `GET /api/votes/me` restituisce fino a 500 scelte recenti. Le segnalazioni hanno un autore separato in `report_authors`. Quelle preesistenti restano senza autore.
- Lo schema include ruoli multipli e ruolo principale compatibile con le vecchie letture. Un token agente non vale come sessione. Con `moderation:write` può modificare ruoli consentiti, fiducia e punti oppure avviare un rollback. I cambi di ruolo e bonus lasciano una riga in `moderation_events` col motivo. Il rollback segue le revisioni. Limitare questo permesso agli operatori necessari.
- La registrazione di un verdetto o di una traduzione su D1 non aggiorna i file Git, il sito statico o l’approvazione nel tracker. Il passaggio fra questi ambienti richiede ancora una revisione della modifica.

## Cambiare schema e ripristinare

1. Provare la modifica su una copia privata con righe esistenti. Aggiungere una migrazione numerata e aggiornare lo schema completo. La pipeline di rilascio applica `schema.sql`, non scorre le migrazioni. Per modifiche incompatibili progettare prima la transizione. La sola clausola `IF NOT EXISTS` non modifica una vecchia colonna.
2. Eseguire `npm run tracker:sync` e `npm run studio`. Leggere il diff di campi, permessi e dati pubblici. Aggiornare le sezioni scritte a mano, poi `npm run contracts:sync` e `npm run verify`. [Il controllo](../scripts/dev/contracts.mjs) applica due volte lo schema in memoria, riparte da zero con le migrazioni, confronta anche indici, trigger e viste, controlla i due export e ricalcola le impronte del codice, dei flussi di backup e del passaggio da D1 alla redazione. Segnala modifiche da riesaminare. Non verifica il significato della prosa né lo stato remoto.
3. Per un ripristino seguire il [manuale di continuità](CONTINUITY_HANDBOOK.md). `db:export` e `db:import` scambiano solo `segnalazioni`, `simulation_events` e `local_agent_reviews` locali. `db:pull-cloud` sostituisce il file di simulazione con una copia privata verificata. Chiudere prima il server e salvare la simulazione. Un dump SQL in una CI temporanea non costituisce un archivio recuperabile.
4. Prima di aprire a volontari verificare un ripristino separato, rotazione credenziali, revoche e trattamento dei testi liberi. Tenere dump, sessioni e segreti fuori da Git, allegati e log pubblici. Riferimenti operativi per [query D1](https://developers.cloudflare.com/d1/worker-api/prepared-statements/) e [autenticazione](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

<!-- contracts:generated -->

## Inventario generato

`PKn` indica la posizione nella chiave primaria, `!` il vincolo NOT NULL esplicito. Vincoli CHECK, riferimenti, indici e trigger sono nello [schema](../apps/admin/schema.sql).

Impronta delle sorgenti controllate `3ee99ebe229dfee1705979ee405a99580a196f4d6642042b6e46fdf1ecbd7191`.

Migrazioni confrontate con lo schema da zero — 0001_initial_schema.sql, 0002_user_xp_snapshots.sql, 0003_leaderboard_indexes.sql, 0004_league_stats_cache.sql, 0005_votes_and_reports_refactor.sql, 0006_rate_limit_expiry.sql, 0007_moderation_events.sql, 0008_hot_query_indexes.sql.

### D1

| Oggetto | Tipo | Colonne |
|---|---|---|
| `admin_elevated_sessions` | table | session_token TEXT PK1, verified_email TEXT !, verified_at TEXT !, expires_at TEXT ! |
| `admin_elevations` | table | nonce TEXT PK1, session_token TEXT !, user_id TEXT !, expires_at TEXT ! |
| `agent_reviews` | table | id TEXT PK1, agent_id TEXT !, record_id TEXT !, opinion TEXT !, reason TEXT !, created_at TEXT ! |
| `agent_tokens` | table | id TEXT PK1, name TEXT !, token_hash TEXT !, scopes TEXT !, created_by TEXT !, created_at TEXT !, revoked_at TEXT |
| `community_contributions` | table | id TEXT PK1, user_id TEXT !, token_id TEXT, kind TEXT !, course TEXT !, level TEXT !, target_id TEXT !, source_locale TEXT !, target_locale TEXT !, payload_json TEXT !, license TEXT !, provenance_json TEXT !, cc_status TEXT !, ai_assisted INTEGER !, tool_name TEXT, status TEXT !, crowd_score REAL !, votes_up INTEGER !, votes_down INTEGER !, reviewed_by TEXT, review_note TEXT, created_at TEXT !, updated_at TEXT ! |
| `content_revisions` | table | id TEXT PK1, item_slug TEXT !, tipo TEXT !, author_id TEXT !, approved_by TEXT !, proposal_id TEXT, prev_payload TEXT, next_payload TEXT !, created_at TEXT !, reverted_at TEXT, reverted_by TEXT, revert_reason TEXT |
| `contribution_votes` | table | id TEXT PK1, contribution_id TEXT !, user_id TEXT !, vote TEXT !, weight REAL !, reason TEXT, created_at TEXT ! |
| `contributor_tokens` | table | id TEXT PK1, user_id TEXT !, name TEXT !, token_hash TEXT !, scopes TEXT !, created_at TEXT !, last_used_at TEXT, revoked_at TEXT |
| `editor_events` | table | sequence INTEGER PK1, actor TEXT !, editor TEXT !, action TEXT !, reason TEXT !, created_at TEXT ! |
| `editorial_changes` | table | id TEXT PK1, author TEXT !, record_id TEXT !, revision TEXT !, source_locale TEXT !, content TEXT !, reason TEXT !, status TEXT !, reviewed_by TEXT, created_at TEXT ! |
| `held_proposals` | table | proposal TEXT PK1, event INTEGER ! |
| `inviti` | table | code TEXT PK1, created_by TEXT !, ruolo TEXT !, used INTEGER !, expires_at TEXT ! |
| `league_stats_cache` | table | id INTEGER PK1, counts_json TEXT !, total_users INTEGER !, updated_at TEXT ! |
| `moderation_events` | table | id TEXT PK1, agent_id TEXT !, subject_id TEXT, action TEXT !, details TEXT !, reason TEXT !, created_at TEXT ! |
| `neutral_votes` | table | id TEXT PK1, record_id TEXT !, user_id TEXT !, reason TEXT, created_at TEXT ! |
| `profile_languages` | table | user_id TEXT PK1, studying TEXT !, known TEXT ! |
| `proposte` | table | id TEXT PK1, user_id TEXT !, item_slug TEXT !, tipo TEXT !, payload TEXT !, status TEXT !, created_at TEXT ! |
| `question_ballots` | view | id TEXT, record_id TEXT, user_id TEXT, vote TEXT, rating, weight REAL, reason TEXT, updated_at TEXT |
| `question_votes` | table | id TEXT PK1, record_id TEXT !, user_id TEXT !, vote TEXT !, weight REAL !, reason TEXT, created_at TEXT ! |
| `rate_limits` | table | key TEXT PK1, count INTEGER !, reset_at INTEGER ! |
| `report_authors` | table | report_id TEXT PK1, user_id TEXT ! |
| `reputation_events` | table | id TEXT PK1, user_id TEXT !, kind TEXT !, source_id TEXT !, record_id TEXT, xp_delta INTEGER !, credibility_delta REAL !, elo_delta INTEGER !, depth INTEGER !, note TEXT, created_at TEXT ! |
| `segnalazioni` | table | id TEXT PK1, domanda_id TEXT !, messaggio TEXT !, status TEXT !, created_at TEXT ! |
| `sessioni` | table | token TEXT PK1, user_id TEXT !, expires_at TEXT ! |
| `suspended_editors` | view | editor TEXT |
| `teacher_verdicts` | table | id TEXT PK1, record_id TEXT !, teacher_id TEXT !, verdict TEXT !, edited_payload TEXT, note TEXT, created_at TEXT ! |
| `translation_drafts` | table | id TEXT PK1, change_id TEXT !, locale TEXT !, agent_id TEXT !, content TEXT !, status TEXT !, reviewed_by TEXT, created_at TEXT ! |
| `user_avatars` | table | user_id TEXT PK1, pixel_art TEXT !, updated_at TEXT ! |
| `user_elo` | table | user_id TEXT PK1, rating REAL !, matches INTEGER !, wins INTEGER !, losses INTEGER !, chain_bonus REAL !, updated_at TEXT ! |
| `user_profiles` | table | user_id TEXT PK1, username TEXT !, public_profile INTEGER !, website_url TEXT, github_url TEXT, linkedin_url TEXT, bio TEXT, recovery_hash TEXT, updated_at TEXT ! |
| `user_progress` | table | user_id TEXT PK1, payload TEXT !, updated_at TEXT ! |
| `user_reputation` | table | user_id TEXT PK1, credibility REAL !, xp INTEGER !, level INTEGER !, votes_aligned INTEGER !, votes_misaligned INTEGER !, teacher_agreements INTEGER !, updated_at TEXT ! |
| `user_roles` | table | user_id TEXT PK1 !, role TEXT PK2 ! |
| `user_totp` | table | user_id TEXT PK1, secret TEXT !, enabled INTEGER !, last_step INTEGER, created_at TEXT !, verified_at TEXT |
| `user_xp_snapshots` | table | user_id TEXT PK1, study_xp INTEGER !, editorial_xp INTEGER !, completed_json TEXT !, xp_recomputed_at TEXT ! |
| `utenti` | table | id TEXT PK1, email TEXT !, password_hash TEXT !, ruolo TEXT !, trusted INTEGER !, created_at TEXT ! |
| `vote_ratings` | table | record_id TEXT PK1 !, user_id TEXT PK2 !, rating INTEGER ! |

### Tracker pubblico

| Oggetto | Tipo | Colonne |
|---|---|---|
| `assessment_review_gaps` | view | id TEXT, course TEXT, level TEXT, kind TEXT, item TEXT, slug TEXT, options INTEGER, rev INTEGER, source_hash TEXT |
| `content_translations` | table | language TEXT PK1 !, level TEXT PK2 !, slug TEXT PK3 !, locale TEXT PK4 !, status TEXT !, source_hash TEXT !, translated_hash TEXT, updated_at TEXT ! |
| `curriculum_levels` | table | language TEXT PK1 !, level TEXT PK2 !, lessons_count INTEGER !, status TEXT !, notes TEXT ! |
| `diagnostics` | table | unit TEXT PK1 !, locale TEXT PK2 !, wrong INTEGER, filled INTEGER, distinct_notes INTEGER |
| `dictionary_candidates` | view | unit TEXT, lemma TEXT, pos TEXT, locale TEXT, candidate_url |
| `editorial_approvals` | table | unit TEXT PK1 !, rev INTEGER PK2 !, locale TEXT PK3 !, target_hash TEXT PK4 !, evidence TEXT |
| `editorial_history` | table | unit TEXT PK1 !, rev INTEGER PK2 !, source_hash TEXT |
| `editorial_matrix` | view | id TEXT, course TEXT, level TEXT, kind TEXT, item TEXT, slug TEXT, options INTEGER, rev INTEGER, source_hash TEXT, locale TEXT, target_hash TEXT, evidence TEXT, state |
| `editorial_units` | table | id TEXT PK1, course TEXT, level TEXT, kind TEXT, item TEXT, slug TEXT, options INTEGER, rev INTEGER, source_hash TEXT |
| `editorial_variants` | table | unit TEXT PK1 !, locale TEXT PK2 !, target_hash TEXT |
| `item_kanban` | view | id TEXT, area TEXT, language TEXT, level TEXT, slug TEXT, item TEXT, locale TEXT, file TEXT, status, priority, title, notes |
| `item_tasks` | table | id TEXT PK1 !, area TEXT !, language TEXT !, level TEXT !, slug TEXT !, item TEXT !, locale TEXT !, file TEXT ! |
| `kanban` | view | id TEXT, area TEXT, title BLOB, status BLOB, priority BLOB, notes TEXT |
| `lesson_enrichment` | table | language TEXT PK1 !, level TEXT PK2 !, slug TEXT PK3 !, has_table INTEGER !, has_list INTEGER !, has_callout INTEGER !, has_inline INTEGER !, rich_status TEXT !, file_it TEXT !, file_en TEXT ! |
| `lesson_examples` | table | unit TEXT PK1 !, locale TEXT PK2 !, has_title INTEGER, examples INTEGER, parity INTEGER, source_status TEXT |
| `lesson_sources` | table | unit TEXT PK1 !, locale TEXT PK2 !, url TEXT PK3 ! |
| `level_modules` | table | language TEXT PK1 !, level TEXT PK2 !, vocab_count INTEGER !, listening_count INTEGER !, has_sources_doc INTEGER ! |
| `meta` | table | key TEXT PK1, value TEXT ! |
| `question_type_stats` | table | language TEXT PK1 !, level TEXT PK2 !, mcq_3plus INTEGER !, mcq_2 INTEGER !, mg_bank INTEGER !, mg_select INTEGER !, mg_type INTEGER !, gap INTEGER !, order_q INTEGER !, transform_q INTEGER !, error_id INTEGER !, total INTEGER !, assessment_bank INTEGER !, gaps_note TEXT ! |
| `roadmap_tasks` | table | id TEXT PK1, area TEXT !, title TEXT !, status TEXT !, priority TEXT !, notes TEXT ! |
| `translation_coverage` | table | locale TEXT PK1, name TEXT !, ui_keys_done INTEGER !, ui_keys_total INTEGER !, explain_available INTEGER !, missing_keys TEXT !, status TEXT ! |
| `vocabulary` | table | unit TEXT PK1, lemma TEXT, pos TEXT, encoded TEXT |

### Download per corso

| Oggetto | Tipo | Colonne |
|---|---|---|
| `exams` | table | id TEXT PK1, slug TEXT !, level TEXT !, item_index INTEGER !, scope TEXT !, prompt TEXT !, answer TEXT !, alternative TEXT !, feedback_it TEXT, feedback_en TEXT |
| `lessons` | table | slug TEXT PK1, level TEXT !, chapter_it TEXT !, chapter_en TEXT !, sort_order INTEGER !, status TEXT !, title_it TEXT !, title_en TEXT !, body_it TEXT !, body_en TEXT !, prerequisites_json TEXT !, writing_json TEXT, application_json TEXT |
| `levels` | table | level TEXT PK1, lessons_count INTEGER !, chapters_count INTEGER !, questions_count INTEGER !, exam_questions_count INTEGER !, scenarios_count INTEGER !, applications_count INTEGER !, records_count INTEGER ! |
| `locales` | table | lang TEXT PK1 !, key TEXT PK2 !, value TEXT ! |
| `meta` | table | key TEXT PK1, value TEXT ! |
| `questions` | table | id TEXT PK1, slug TEXT !, level TEXT !, family TEXT, type TEXT !, task TEXT, difficulty INTEGER, status TEXT !, prompt TEXT !, options_json TEXT, answer_index INTEGER, accept_json TEXT, wrong_token INTEGER, explanation_it TEXT !, explanation_en TEXT ! |
| `scenarios` | table | id TEXT PK1, level TEXT !, slug TEXT !, chapter_it TEXT !, chapter_en TEXT !, prompt TEXT !, answer TEXT !, alternative TEXT !, explanation_it TEXT !, explanation_en TEXT ! |
