# L’origine delle parole come aiuto alla memoria

Immagina di studiare *book*. Il primo compito è saper distinguere *a book* da *book a room*. Una curiosità sull’origine vale lo spazio che occupa se ti aiuta a ricordare il senso giusto o a evitare un errore. Per una parola senza un collegamento utile basta una buona frase. L’etimologia è facoltativa.

## Come preparare una scheda

1. **Fissa il significato.** Annota corso, lemma, categoria grammaticale, senso preciso e una frase naturale. Se parti da una forma flessa, individua il lemma prima della ricerca. Distingui sensi, omografi e varianti regionali.
2. **Fai una domanda concreta.** Quale dettaglio può riconoscere chi parla la lingua della spiegazione? Può essere un prestito presente anche in quella lingua, una famiglia di parole o la differenza tra due termini simili. Se non aiuta, ometti il riquadro.
3. **Separa i tipi di spiegazione.** L’origine storica richiede una fonte sul percorso della parola. La struttura attuale riguarda componenti ancora riconoscibili. Un’associazione personale va etichettata come trucco di memoria. Somiglianza sonora e grafica da sole non provano parentela.
4. **Scrivi per quel lettore.** Una frase per il collegamento, una per il limite, poi una domanda breve che costringa a usare la parola. Conserva esempio e obiettivo comuni. Cambia il confronto secondo la lingua di spiegazione, indipendentemente dalla lingua dei menu.
5. **Verifica il ricordo.** In un incontro successivo mostra una frase nuova senza il suggerimento. Chiedi il significato, poi l’uso in un’altra frase. Se il lettore ricorda la curiosità e sceglie il senso sbagliato, riscrivi o rimuovi il riquadro.

## Lo stesso obiettivo in lingue diverse

| Lettore e corso | Intervento da provare | Controllo |
|---|---|---|
| Italiano che studia inglese | Per *book* mostrare «libro» e «prenotare» in due contesti. Per un eventuale legame storico controllare entrambe le accezioni. | Sa completare *Can I … a table for two?* |
| Inglese che studia tedesco | In *Haustür* mettere in evidenza i componenti attuali e affiancare una frase con articolo. | Distingue la porta dell’abitazione dall’edificio? |
| Giapponese che studia inglese | Se il termine è entrato nell’uso locale, far controllare al revisore forma in katakana, pronuncia e possibili restrizioni di senso. | Il confronto induce una pronuncia o un uso improprio? |
| Arabo che studia inglese | Spiegazione RTL con parola bersaglio LTR isolata. Usare un confronto con famiglie lessicali note solo quando pertinente. | Ordine di lettura, pronuncia e punteggiatura sono chiari su telefono? |

Sono esempi di progettazione. Nessuna derivazione storica è stata approvata. Il pilota dovrebbe coprire dieci lemmi per corso, in italiano e in una lingua con sistema di scrittura diverso. Includere almeno un falso amico, una parola polisemica e una voce da lasciare senza etimologia.

## Dizionari e fonti

Il tracker produce **indirizzi candidati** nelle 15 edizioni linguistiche di Wiktionary. La lingua del sottodominio segue il lettore. La sezione della voce deve trattare la lingua studiata. Un indirizzo come [book sul Wikizionario italiano](https://it.wiktionary.org/wiki/book) è un punto di partenza. La [struttura delle voci nell’edizione inglese](https://en.wiktionary.org/wiki/Wiktionary:Entry_layout) aiuta a distinguere lingua, etimologia e accezioni. Le altre edizioni hanno convenzioni proprie.

```sql
SELECT c.unit,c.lemma,c.pos,c.locale,c.candidate_url
FROM dictionary_candidates c JOIN editorial_units u ON c.unit=u.id
WHERE u.course='en' AND u.level='A1' AND c.locale='it'
ORDER BY c.lemma LIMIT 10;
```

Il generatore usa la forma disponibile in `level-modules.json`. Mai presumere che sia la forma di dizionario corretta. Verificare anche maiuscole, diacritici, verbi separabili, locuzioni, reindirizzamenti e senso. Una risposta HTTP valida può portare alla lingua sbagliata. Aprire la voce, selezionare la sezione corretta, conservare un link permanente quando disponibile. Se manca una buona fonte nella lingua del lettore, indicare esplicitamente la lingua dell’alternativa o omettere il link.

**Prima della pubblicazione** registrare ID e revisione, senso, lingua del lettore, tipo di rapporto, affermazione, grado di certezza, URL e sezione, data di consultazione, licenza, uso consentito, eventuale fonte indipendente e prova di revisione. Aggiornare i registri del corso e [le attribuzioni comuni](../sources/common/ATTRIBUTIONS.md). Un’origine controversa va qualificata e confrontata con un dizionario storico o specialistico. Una sola fonte precisa può bastare per un fatto semplice. Tre link generici non motivano una derivazione.

Per ora si generano soltanto URL locali. Nessuna richiesta automatica a terzi, testo copiato, immagine importata o voce pubblicata. Una futura interfaccia dovrebbe aprire i riferimenti solo su scelta del lettore, accettare link HTTPS verificati e mantenere la lezione utilizzabile offline. Prima di mostrare le note servono campi per senso e provenienza, approvazione per revisione e propagazione per lingua come nel [flusso editoriale](FLUSSO_EDITORIALE.md).
