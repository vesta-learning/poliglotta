# English · registro delle fonti

Usare insieme ai [riferimenti comuni](../common/). Consultazione del 19 dicembre 2026, solo orientamento editoriale. Nessuna licenza di redistribuzione presunta.

| ID | Ente e punto di ingresso | Impiego |
|---|---|---|
| en-egp | [Cambridge, introduzione a English Grammar Profile](https://www.cambridge.org/elt/blog/2015/11/11/introducing-english-grammar-profile-1-building-profile/) | Distinguere forma e funzione osservata nelle produzioni. Reperire la voce specifica prima della convalida. |
| en-track | [TrackTest, A1–C2 grammar](https://tracktest.eu/english-grammar-cef-level-requirements/) | Controllare eventuali lacune per livello. |
| en-te | [Test-English, Grammar points](https://test-english.com/grammar-points/) | Confrontare sequenza e granularità degli argomenti. |

Il [registro delle regole](rules.csv) è una proposta editoriale interna. La colonna refs indica riferimenti da confrontare, non una conferma del livello. Una riga per obiettivo, prerequisiti separati da spazi. Prima della revisione annotare in evidence sezione precisa e motivazione delle divergenze. Le lezioni effettive vivono in content/en. Gli slug di pianificazione non assegnano ID numerici.

## Programma di grammatica · prima edizione

| Livello | Obiettivi | Prova di uscita proposta |
|---|---:|---|
| A1 | 34 | Presentarsi, descrivere una stanza e confrontare una giornata abituale con oggi. |
| A2 | 36 | Raccontare un imprevisto, confrontare alternative e organizzare una visita. |
| B1 | 33 | Riassumere una conversazione, riferire esperienze e suggerire scenari. |
| B2 | 32 | Discutere una decisione passata, ipotesi alternative e conseguenze attuali. |
| C1 | 25 | Ristrutturare un argomento scegliendo fuoco, grado di certezza e coesione. |
| C2 | 20 | Riformulare per pubblici diversi conservando attribuzione, implicazioni e limiti. |

Leggere il CSV dall’alto. Ogni capitolo termina con una prova mista su contesti nuovi. Le dipendenze descrivono il percorso raccomandato, anche quando il prototipo storico consente accesso diretto. example illustra il bersaglio, non è un quesito di verifica. candidate e planned indicano progettazione, draft materiale da revisionare, existing lezioni preesistenti. Valutare le prove aperte con una persona competente su correttezza, adeguatezza al contesto e conservazione del significato. Non attribuire un livello CEFR globale.

Riferimenti di confronto per en-te: [A1](https://test-english.com/grammar-points/a1/), [A2](https://test-english.com/grammar-points/a2/), [B1](https://test-english.com/grammar-points/b1/), [B2](https://test-english.com/grammar-points/b2/). en-bc indica [British Council, C1, enfasi](https://learnenglish.britishcouncil.org/grammar/c1-grammar/emphasis-cleft-sentences-inversion-auxiliaries) e il relativo indice C1. A C2 gli obiettivi integrano fenomeni precedenti. Sono compiti originali ispirati alla precisione del QCER, senza attribuzione di singole forme al Consiglio d’Europa. Nella colonna evidence, TE identifica l’argomento affine negli indici di Test-English, compresi [B1+](https://test-english.com/grammar-points/b1-b2/) e [C1](https://test-english.com/grammar-points/c1/). BC indica British Council. I riferimenti segnalano confronti tematici, non convalide della singola regola. Per C2 si usa la [scala di precisione proposizionale, volume complementare 2018, p. 143](https://rm.coe.int/cefr-companion-volume-withnewdescriptors-2018/1680787989#page=143). Ogni attività C2 richiede di preservare sfumature ed evitare ambiguità.

### Scelte di sequenza da verificare

Il percorso A1 concentra lo studio su soggetto, sintagma nominale, presente e interazione quotidiana. Test-English introduce già in A1 passato, futuro e comparazione. Qui il loro studio sistematico è all’inizio di A2 per consolidare prima gli ausiliari. Alcune forme, tra cui il passivo, compaiono prima in riconoscimento e poi in produzione. Per C1 si riprendono anche strutture B2 chiedendo scelte di registro e organizzazione del testo. Prima di dichiarare equivalenza con un programma d’esame, confrontarne le singole richieste e provare i compiti di uscita con studenti reali.

## Pilota A1

Le 34 lezioni e gli 864 esercizi sono bozze originali generate con assistenza IA. Per ogni slug consultare la struttura in content/en/taxonomy/foundations, la banca in content/en/questions e le due glosse in content/en/in/{it,en}. Le spiegazioni sono adattate a ciascuna famiglia di risposte. Esempi e varianti dello stesso modello ricorrono nella pratica guidata, quindi non usarli per stimare il livello.

[assessment.json](assessment.json) contiene bozze separate. Per ciascuno slug le prime due righe sono riservate al capitolo e le ultime due alla prova cumulativa. Ogni riga contiene frase con spazio, risposta corretta e distrattore. Conservare l’ordine finché è usato per gli ID locali. La UI mescola le opzioni. Non esportare queste righe nei mazzi. Prima di pubblicare assegnare ID permanenti, revisionare separatamente chiavi e distrattori, aggiungere diagnosi specifiche, verificare varianti accettabili, lessico, prerequisiti e alternative corrette. Mantenere draft finché la verifica umana non è conclusa.

## Schede A2–C2

I cinque file in pilot seguono gli slug del CSV e sono indipendenti dai quattro costrutti storici A2/B1. Il campo state del CSV descrive il piano della banca principale. Per l’anteprima fa fede lo stato draft delle schede. Ogni voce contiene spiegazione italiana, domanda con risposta e alternativa, consegna di produzione libera e modello non esclusivo. L’esempio viene dal curriculum. Contenuto originale assistito da IA, ancora da revisionare. Non derivare un livello da queste prove. I riferimenti del CSV sono orientativi.

## Pratica e verifiche A2–C2

La cartella practice contiene bozze originali assistite da IA. Per ogni obiettivo, in ordine di curriculum, il file del livello contiene una riga `slug|regola inglese`, sei tracce di pratica (dieci per C2) e una riga che inizia con `!` con quattro quesiti separati dal carattere `|`. I primi due sono di capitolo e gli altri due finali. La sintassi `[chiave/alternativa]` identifica lo spazio da completare. Le prove usano frasi autonome senza segnaposto. In contrasts.txt ogni slug ha un confronto o un esempio d’uso. Le regole italiane e le risposte modello provengono da pilot, gli esempi iniziali dal curriculum.

Il generatore scripts/studio/practice.mjs sostituisce @ con un nome, % con una professione al plurale, # con un edificio, & con una città, ^ con un giorno e * con un documento. Per ogni traccia genera quattro varianti A2, cinque B1 e B2, sei C1 e cinque C2. I primi sei modelli C2 chiedono di interpretare il significato. Il formato varia fra scelta, completamento guidato, correzione, riordino e trasformazione. Conservare posizione delle tracce, delle prove e delle voci nei dizionari per mantenere gli ID. Per cambiare obiettivo creare un nuovo ID. I pareri sono legati alla versione del testo.

Il docente usa Revisione e indica ID, lettura alternativa e proposta. I controlli automatici verificano struttura, duplicati esatti delle frasi risolte nel livello, coerenza IT/EN e compatibilità con il correttore. La validità linguistica, le possibili risposte equivalenti e il livello di difficoltà richiedono giudizio umano. Prima della pubblicazione separare le bozze approvate dalle altre e documentare le revisioni.

## Situazioni e separazione delle prove

[scenarios.txt](scenarios.txt) raccoglie 36 bozze originali assistite da IA, una per capitolo. Ogni riga contiene, separati da una barra verticale, slug della lezione, contesto con un solo spazio `___`, chiave, alternativa, spiegazione italiana e inglese. La spiegazione deve restare comprensibile con entrambe le disposizioni delle opzioni. Lo slug determina capitolo, livello e ID di revisione. Mantenere il legame con la stessa regola durante le correzioni.

La generazione dell'anteprima controlla i 720 quesiti riservati alle prove. Per il confronto rimuove punteggiatura e differenze di maiuscole, ricostruisce le frasi con la chiave e cerca copie nei materiali di tutti i livelli. Verifica anche le soluzioni del laboratorio e le frasi degli esempi e delle spiegazioni. È un controllo lessicale. Un docente deve ancora valutare somiglianze di significato, contesto, indizi, registro e alternative accettabili.

## Applicazioni per lezione

[application](application/) contiene una domanda originale assistita da IA per ogni obiettivo da A2 a C2. I sei campi, separati da una barra verticale, sono slug, consegna inglese con spazio, chiave, alternativa, riscontro italiano e inglese. Seguire l’ordine del curriculum. Le opzioni possono essere entrambe grammaticali quando la consegna chiede una specifica interpretazione. Evitare riferimenti alla posizione delle opzioni, che cambia a ogni apertura. Il revisore verifica se il contesto esclude davvero l’altra lettura e confronta le due spiegazioni. Queste attività sono bozze separate dalla pratica ordinaria e dalle prove. Il portale usa il suffisso -apply per i loro identificativi.

## Gruppi A1 e calendario

[a1-families.json](a1-families.json) specifica i gruppi iniziali per slug della banca originaria. Le prime dodici lezioni hanno quattro gruppi da quattro varianti, le altre due gruppi da sei. Il generatore deriva il gruppo dal suffisso numerico stabile dell'ID e verifica la chiave comune. Tratta i sei riordini e le sei trasformazioni di ciascuna lezione come esercizi autonomi. Totale 92 gruppi ripetuti e 408 singoli. Questa classificazione organizza la rotazione e non garantisce indipendenza statistica. Per estendere il dataset dichiarare le nuove famiglie senza rinumerare gli ID esistenti.

## Riscontri di fine prova

[feedback.txt](feedback.txt) associa l’ID di un quesito finale alle spiegazioni italiana e inglese. La build richiede almeno due spiegazioni mirate per ogni capitolo A1–C2. Gli altri riscontri mostrano la soluzione e la regola. Ricontrollare i riscontri dopo ogni modifica alla consegna o alle alternative. Il portale lega i giudizi anche alla versione della spiegazione personalizzata.
