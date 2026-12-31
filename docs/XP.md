# Perché il mio punteggio è diverso dalla classifica?

Chi studia vede gli XP personali. Chi consulta la classifica vede il lavoro editoriale dei profili pubblici. Le leghe misurano quante prove hanno raggiunto il 95%. Un voto di gradimento da solo non dà punti.

## XP personali

Il [calcolo](../packages/core/src/reputation.ts) legge la mappa dei progressi, anche sotto `progress` o con valori JSON serializzati. Confronta gli ID col [catalogo generato](../packages/core/src/study-catalog.ts) per corso e livello. Una chiave inventata, una frazione impossibile o una lezione A2 sotto A1 valgono zero.

| Evento nello stato corrente | XP | Esempio |
|---|---:|---|
| Lezione con risultato valido positivo | 15 | Anche 1/5 conta come pratica. |
| Ultimo test di capitolo o finale almeno all’80% | 25 | 8/10 sì, 7/10 no. Soglia di prodotto modificabile. |
| Carta segnata come conosciuta | 2 | Una carta conta una volta. |
| Risorsa di ascolto segnata come completata | 10 | Riascoltarla non moltiplica gli XP. |

Due lezioni, un test, tre carte e un ascolto danno **71 XP**. Se il profilo aveva 50 XP editoriali, il totale diventa **121**. Se il test scende sotto soglia, il totale ricalcolato diventa 96. Le simulazioni di preparazione, la quantità di clic e gli ID liberi non assegnano XP di studio.

`GET /api/reputation/me` legge o rinnova lo snapshot, normalmente dopo 24 ore. È un calcolo su richiesta. Il server sottrae la vecchia componente di studio dal totale, con minimo zero, e aggiunge la nuova. Una modifica concorrente può richiedere un nuovo tentativo. Il campo `xp_breakdown` mostra componenti, contatori e data. Un admin può richiamare `POST /api/admin/recompute-xp` con `user_id` o scorrere i progressi cinque utenti alla volta rimandando `next_cursor` come `cursor` finché è nullo. `force: true` salta l’attesa. Verificare anche `failed`.

## Contributi, segnalazioni e affidabilità

Un giudizio da 1 a 5 esprime l’esperienza dello studente. Il 3 è registrato con peso zero. Ripetere la scelta attiva la ritira. La coda usa pesi e intensità. Un verdetto vincolante spetta a teacher o admin. Vedi [formula e ricompense](REPUTATION.md).

- Un voto utile confermato da un verdetto corretto dà 25 XP. Un problema segnalato e confermato dà 30. L’accordo fra revisori idonei può dare 40 XP. Un errore può ridurre la credibilità.
- Una traduzione approvata tramite `/api/editorial/decision` può dare 25 XP e 0,02 di credibilità al proprietario del token. Un agente di moderazione può regolare XP e credibilità entro i limiti dell’API. Il registro degli eventi di reputazione da solo non ricostruisce tutte queste operazioni.
- Il livello personale richiede 100 XP per il secondo grado, poi 300, 700 e 1.500 con credibilità minima rispettivamente 1,2, 1,5 e 2. Il livello non conferisce il ruolo docente.

## Due classifiche da leggere separatamente

**Contributori.** `GET /api/leaderboard` mostra fino a 100 profili pubblici, esclusi i sospesi. Ordine globale per `50 × contributi + XP editoriali`, poi username. I contributi sono proposte approvate e revisioni non ritirate, evitando di contare due volte la stessa proposta. Il filtro del corso ordina per contributi e username. La risposta può includere ruolo, corsi, lingue, bio, link, credibilità e conteggi dei voti. Gli XP di studio autodichiarati sono esclusi. Le modifiche editoriali concorrenti e gli account coordinati restano rischi da verificare.

**Leghe di studio.** Almeno il 95% assegna 1 punto per lezione, 5 per capitolo e 10 per finale. Per i test vale anche un tentativo storico idoneo. Una lezione al 100%, un capitolo all’80% con un precedente 100% e un finale perfetto danno **16 punti lega e 65 XP studio**. Ogni 25 punti si avanza di grado, ogni 125 di lega, fino a 625. `/api/leagues/stats` aggrega gli snapshot con il nuovo campo `leaguePoints`, esclusi i sospesi, con cache separata fino a 24 ore. Gli utenti senza snapshot aggiornato non sono nel denominatore. Il browser può mostrare progressi più recenti. I risultati provenienti dal dispositivo non provano che una persona abbia svolto l’esercizio.

<!-- contracts:generated -->

## Controllo automatico

Impronta dei file di calcolo e delle rotte sorvegliate `2074f883dfeb8d0ce1e6f28f1832d75e06d4c2a45b581b9acd080357689f8674`. Il catalogo degli ID è controllato contro Studio da `npm run tracker:check`.
