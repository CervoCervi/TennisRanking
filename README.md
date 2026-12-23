# Ranking tra amici

Una classifica in stile ATP per un gruppo di amici che gioca a tennis. Ognuno registra le sue sfide dal telefono e i punti si aggiornano per tutti.

![La classifica è un campo da tennis visto dall'alto](schermata.png)

Tutto il codice è open source, senza pubblicità, tracciamento o librerie esterne. I giocatori non devono creare nessun account.

## Metterlo online

Servono un account GitHub e uno Supabase, entrambi gratuiti.

### 1. L'archivio dei risultati

1. Su [supabase.com](https://supabase.com) crea un nuovo progetto con il piano Free, in una regione europea. Lascia attiva la Data API.
2. Apri **SQL Editor**, incolla tutto il contenuto di [`database/schema.sql`](database/schema.sql) ed eseguilo.
3. In fondo compare il **codice organizzatore**. Copialo subito in un posto sicuro: non sarà più visibile.

### 2. Il sito

1. In Supabase copia l'indirizzo del progetto (`https://….supabase.co`) e la chiave **publishable**, che inizia con `sb_publishable_`. Le trovi con il pulsante **Connect** o nelle impostazioni, alla voce **API Keys**.
2. Scrivile in [`config.json`](config.json), tra le virgolette:
   ```json
   { "url": "https://abcd.supabase.co", "chiave": "sb_publishable_…" }
   ```
   La chiave publishable è fatta per stare in pubblico. **Non mettere mai qui la chiave `sb_secret_`** né il tuo codice organizzatore.
3. In questo repository apri **Settings → Pages**, scegli **Deploy from a branch**, poi `main` e `/ (root)`. Dopo un paio di minuti il sito è su `https://cervocervi.github.io/TennisRanking/`.
4. Apri la scheda **Actions**, scegli **Copia dei dati** e premi **Run workflow** per verificare che la copia automatica funzioni.

### 3. I giocatori

1. Apri il sito, premi **Entra** e incolla il codice organizzatore.
2. Inserisci i nomi. Puoi dare una posizione iniziale a ognuno o partire tutti alla pari.
3. Tocca il tuo nome in alto, poi **Gestisci gli accessi**, e crea un link per ogni giocatore. Mandalo in privato: chi lo apre può registrare risultati da quel dispositivo.

Finché `config.json` è vuoto il sito funziona come dimostrazione, con dati di esempio.

## Tornei

Con **Registra torneo** si scelgono i partecipanti e il formato: eliminazione diretta (fino a 64 giocatori), gironi con fase finale, girone unico, oppure solo i piazzamenti finali. Il sito prepara abbinamenti e calendario, per sorteggio o con le teste di serie, e chiunque abbia un link può scrivere i risultati partita per partita, anche da più campi insieme. I punti arrivano da soli quando il torneo finisce, in base al piazzamento. La durata delle partite è libera e non cambia i punti.

## Aggiornare un archivio già in uso

Quando una nuova versione cambia `database/schema.sql`, l'organizzatore vede un avviso sul sito. Basta incollare di nuovo tutto il file nell'SQL Editor ed eseguirlo: giocatori, risultati e codici restano.

## Cosa è pubblico

- Chiunque abbia l'indirizzo vede classifica, nomi e risultati, e la copia dei dati è in questo repository. Usa nomi o soprannomi, e chiedi prima ai tuoi amici.
- Può scrivere solo chi ha un link personale. Solo l'organizzatore cambia le regole, crea gli accessi o ricomincia da capo.
- Se un link finisce in mani sbagliate, crealo di nuovo con lo stesso nome: quello vecchio smette di valere.

## La pausa di Supabase

Supabase può sospendere i progetti gratuiti poco usati per una settimana. Il progetto ci convive così:

- quattro volte al giorno GitHub legge i risultati e ne salva una copia in `data/backup.json`. Queste letture possono bastare a evitare la pausa, ma Supabase non lo garantisce;
- se l'archivio è in pausa, il sito mostra l'ultima copia in sola lettura;
- per riattivarlo basta premere **Resume project** nella dashboard di Supabase. I dati restano.

## Rimediare a un errore

Ogni modifica conserva la versione precedente. Nell'editor SQL: `select * from ranking.storico order by n desc;`

Codice organizzatore perso? Nell'editor SQL: `select ranking.nuovo_codice('Organizzatore', true);` ne crea uno nuovo e annulla il vecchio.

## Spostarlo altrove

L'archivio è un normale PostgreSQL. Funziona su Supabase installato in proprio, o su qualsiasi PostgreSQL 14+ con [PostgREST](https://postgrest.org) e il ruolo `anon`. Senza Supabase, aggiungi `"percorso": ""` a `config.json` se le funzioni rispondono su `/rpc/…`. Il sito è fatto di file statici e può stare su qualsiasi server.

## Per chi vuole metterci mano

Nessuna compilazione: si modificano i file e basta.

| File | Cosa fa |
| --- | --- |
| `engine.js` | calcola punti e posizioni |
| `tornei.js` | gironi, tabelloni e piazzamenti |
| `store.js` | legge e scrive i dati |
| `app.js`, `style.css` | interfaccia |
| `database/schema.sql` | tabelle, controlli e permessi |
| `scripts/backup.mjs` | copia automatica |

In locale: `python3 -m http.server`. Test: `node --test test/engine.test.cjs`.

## Licenze

Codice: [MIT](LICENSE). Carattere Archivo: [SIL Open Font License](font/LICENSE-OFL.txt).
