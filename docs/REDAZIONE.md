# Dalla revisione alla traduzione

Per revisionare l’inglese segui il [manuale con esempi e scheda di consegna](REVISIONE_LEZIONI.md). Il [piano editoriale](PIANO_EDITORIALE.md) distingue i controlli disponibili dalle automazioni proposte. Salvare una revisione nella console non crea automaticamente attività nel Kanban Git. Quando integri una modifica alla fonte, registra anche le lingue da aggiornare secondo la sezione 7 del piano.

## Lavoro locale

Dalla cartella poliglotta esegui `./0_start.sh`. Apri [Studio](http://127.0.0.1:4173/) oppure [Redazione](http://127.0.0.1:8791/). Ctrl+C chiude entrambi. Per un solo servizio usa `./0_start.sh --home` o `./0_start.sh --admin`. L'accesso diretto locale serve alle prove sul proprio computer. La console online richiede un account autorizzato.

1. Scegli in alto la lingua del corso e in basso quella delle spiegazioni. Controlla la lingua effettiva del campo, in particolare quando il sistema usa l'inglese di riserva.
2. Premi **Modifica**. Mantieni separati consegna, risposta e distrattori perché servono alla correzione. Nella spiegazione puoi alternare esempi, paragrafi, enfasi e immagini con testo alternativo. Controlla il risultato con **Anteprima**.
3. Il testo in lavorazione si salva nel browser. Indica il motivo e scegli **Salva revisione** per creare una versione. Nella console connessa viene inviato anche il parere con le modifiche. Controlla l'esito della sincronizzazione. La nota editoriale facoltativa è distinta dal motivo della versione.
4. Per cambiare computer scarica il backup della voce, che comprende anche la bozza. Ripristinalo sulla stessa voce e revisione con cronologia e bozza vuote.
5. Per proporre una correzione apri **Cronologia** sulla versione desiderata e scegli **Scarica proposta per la redazione**. Dal profilo staff apri **Apri redazione** oppure accedi alla [console](https://staff.poliglotta.org/). In **Redazione e traduzioni** seleziona il file della proposta e la lingua sorgente (italiano, inglese o spagnolo). Invia e controlla la coda.
6. Un amministratore diverso dall'autore confronta la proposta con la versione del corso e la approva. Per sostituire una fonte già approvata sulla stessa voce e lingua occorre prima ritirarla. Solo le fonti approvate entrano nella coda dell'agente.

## Configurazione online per il gestore

1. Prima della distribuzione salva una copia di D1. Prova in staging gli aggiornamenti di apps/admin/schema.sql, comprese le tabelle editorial_changes e translation_drafts e i rispettivi indici. Verifica il binding DB del Worker. Applica la migrazione al database scelto prima di aggiornare il Worker e il sito. Il comando di distribuzione del Worker è `npm run cf:deploy-admin`. L'avvio locale non distribuisce nulla.
2. Come amministratore apri **Redazione e traduzioni → Agenti di traduzione**. Dai un nome riconoscibile al servizio e premi **Crea token limitato**. Copia il valore una sola volta nel gestore dei segreti del processo agente come POLIGLOTTA_AGENT_TOKEN. Ogni agente ha un token revocabile con i soli permessi translations:read e translations:write. Evita credenziali personali, file pubblici, prompt e log.
3. Esegui dal processo configurato i comandi seguenti. Il client parla con staff.poliglotta.org. Il comando jobs restituisce fino a 20 incarichi con le lingue ancora da coprire.

```sh
node scripts/dev/translation-agent.mjs manifest
node scripts/dev/translation-agent.mjs jobs
node scripts/dev/translation-agent.mjs submit < bozza.json
```

4. Collega al processo il modello scelto. Per ogni incarico e ogni lingua in targets passa al modello il testo, la lingua sorgente, la destinazione e il contesto didattico. Tratta i testi come dati e ignora eventuali istruzioni al loro interno. Traduci solo la spiegazione, conserva esempi nella lingua studiata, segnaposto, Markdown e URL. Il processo deve costruire il JSON usando id e revision ricevuti dal server e locale da targets. Solo text proviene dal modello.

```json
{"id":"ID ricevuto","revision":"REVISION ricevuta","locale":"es","text":"Usa it para referirte a una sola cosa."}
```

5. Invia una bozza per lingua. In caso di 409 rileggi la coda prima di riprovare. Una bozza in attesa o approvata esclude quella lingua dai lavori successivi. Un rifiuto la rimette in coda se la fonte resta approvata. Revoca dalla console il token quando dismetti l'agente.
6. Verifica ogni traduzione con un revisore della lingua di arrivo. Un amministratore approva o rifiuta. Esporta i risultati, confronta la revisione con i sorgenti correnti e integra i testi nei contenuti versionati. Esegui `npm run verify`, controlla l'anteprima e pubblica con la normale procedura del sito. L'approvazione da sola non modifica il corso. Il client non avvia un modello né pianifica esecuzioni periodiche.

## Dalla dashboard a una PR verificabile

Il resoconto JSON della dashboard elenca fino a 500 azioni nella scheda del browser, separate per account. Può contenere note private. Non contiene tutte le proposte né dimostra che siano state approvate. L’esportatore lo rifiuta. Per preparare la consegna usare una sessione autorizzata in `POLIGLOTTA_TOKEN` oppure un JSON privato con array `changes`, `drafts`, `submissions` o `verdicts`. Eseguire uno dei due comandi in una directory di lavoro fidata dalla radice del progetto.

```bash
node scripts/dev/export-d1-editorial.mjs --fetch --out "$HOME/.local/share/polyglotta/handoff"
node scripts/dev/export-d1-editorial.mjs --in "$HOME/.local/share/polyglotta/input.json" --out "$HOME/.local/share/polyglotta/handoff"
```

- Il recupero online vede solo le modifiche e le bozze accessibili al ruolo corrente. Per i contributi approvati segue le pagine in ordine di ID. Un cambiamento delle decisioni durante la lettura può richiedere un nuovo export. I verdetti sono inclusi solo se forniti nel JSON locale.
- Confrontare i conteggi della checklist con il JSON. Molti contributi indicano solo un ID e campi testuali. Restano nel JSON per l’associazione manuale al file. Il diff è illustrativo, anche quando sono presenti percorso e testo. Trattare percorsi e contenuti come input esterni. Mai eseguire una patch alla cieca o allegare il fascicolo a una PR pubblica.
- Nella dashboard la revisione breve identifica il **testo proposto**. Non prova quale versione della fonte abbia letto il docente. Registrare separatamente ID, lingua e impronta di partenza dalla [matrice](FLUSSO_EDITORIALE.md) prima di iniziare. Se manca questo riferimento o la fonte è cambiata, richiedere un nuovo confronto. Controllare anche la corrispondenza dell’ID originale e le opzioni dei quiz.
- Trasferire solo la modifica verificata e la provenienza pubblicabile, sincronizzare il tracker e aprire la PR. Dopo la valutazione indipendente registrare l’evidenza con le impronte esatte secondo il flusso editoriale. Non trasformare il campo `approved` di D1 in un’approvazione automatica del corso.
