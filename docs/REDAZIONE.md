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
