# Mappa Sganghe

La mappa privata del gruppo: ognuno segna dove l'ha fatta, dà un voto al bagno e lascia le sue note.

- Accesso con email e password, e volendo con Google. Per entrare serve un codice invito.
- Mappa del mondo con i pin di tutti, un colore per persona. Toccando un pin si aprono i dettagli.
- Dal menu, toccando un nome, la mappa mostra solo le sganghe di quella persona.
- Tasto **+** per aggiungere: GPS, ricerca indirizzo o tocco sulla mappa, più voto, data e note.
- Statistiche per persona: in quanti paesi diversi, e quali.
- Storico con filtri per testo, persona, voto e date.
- Notifica a chi le ha attivate quando qualcuno aggiunge una sganga, e riepilogo delle novità dall'ultima visita, con la mappa delle sole novità.
- Ognuno può modificare ed eliminare solo le proprie sganghe.

## Provarlo sul computer

Serve [Node.js](https://nodejs.org) 22 o successivo.

```bash
npm install
```

```bash
npm run dev
```

Senza configurazione parte in **modalità demo**: dati di esempio, salvati solo nel browser.

## Metterlo online

### 1. Database e account (Supabase)

1. Crea un progetto gratuito su [supabase.com](https://supabase.com).
2. Apri **SQL Editor**, incolla tutto [`supabase/schema.sql`](supabase/schema.sql) ed eseguilo una sola volta.
   Il risultato mostra il **codice invito** da dare agli amici.
3. In **Authentication → Sign In / Providers → Email** disattiva **Confirm email**.
   Il servizio email incluso in Supabase scrive solo ai membri del progetto, quindi gli amici non riceverebbero il link.
   Per lo stesso motivo "Password dimenticata?" funziona solo dopo aver collegato un proprio SMTP
   (**Authentication → Emails → SMTP Settings**).
4. Prendi l'**URL del progetto** e la chiave **publishable** (o `anon`) dalle impostazioni API.
   Sono fatte per stare nel sito. La chiave `secret` / `service_role` invece non va mai usata qui.

### 2. Sito (Vercel)

1. Su [vercel.com](https://vercel.com) importa questo repository. Riconosce Vite da solo.
2. Aggiungi le variabili d'ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`, poi pubblica.
   Se le cambi in seguito, ripubblica.
3. In Supabase, **Authentication → URL Configuration**, metti l'indirizzo del sito come **Site URL**
   e aggiungilo alle **Redirect URLs**.

Va bene qualsiasi altro hosting statico: comando `npm run build`, cartella `dist`. Serve HTTPS, altrimenti il GPS non funziona.

### 3. Accesso con Google (facoltativo)

1. Nella [Google Cloud Console](https://console.cloud.google.com) crea un **client ID OAuth** di tipo applicazione web.
   Come URI di reindirizzamento usa quello mostrato in Supabase, **Authentication → Sign In / Providers → Google**.
2. Incolla ID e secret in quella pagina di Supabase e attiva Google.
3. Aggiungi `VITE_GOOGLE_LOGIN=true` alle variabili del sito e ripubblica.

### 4. Importare la lista di Google Maps (facoltativo)

Con il link di condivisione della lista:

```bash
node scripts/import-google-list.mjs "https://maps.app.goo.gl/..." > importa-lista.sql
```

Incolla il contenuto di `importa-lista.sql` nel SQL Editor. Si può ripetere: aggiunge solo i posti nuovi.
Il file contiene nomi e posizioni reali, quindi resta fuori dal repository.

- La data è quella in cui il posto è stato aggiunto alla lista.
- Il voto viene letto dalle note quando ce n'è uno solo in decimi, per esempio `7.5/10`. Gli altri restano senza voto.
- Dopo l'iscrizione il sito chiede a ognuno quale profilo della lista è il suo, oppure nessuno. Un profilo già preso non compare più.
  Chi ha risposto "nessuno" può ripensarci dal menu.

Se qualcuno sceglie il profilo sbagliato, annulla la scelta dal SQL Editor: alla visita successiva il sito glielo richiede.

```sql
select public.release_imported('nomeutente');
```

#### Sincronizzazione giornaliera

Il sito può aggiungere da solo i pin nuovi della lista, una volta al giorno. Su Vercel aggiungi due variabili e ripubblica:

- `GOOGLE_LIST_URL`: il link di condivisione della lista
- `CRON_SECRET`: il valore `cron_secret` mostrato alla fine di `schema.sql`. Per rileggerlo: `select sync_secret from public.settings;`

L'orario è in `vercel.json`, in UTC: `0 11 * * *` sono le 12 in Italia d'inverno e le 13 d'estate, e con il piano gratuito
può partire in qualsiasi momento di quell'ora. Per avviarla a mano: su Vercel, **Settings → Cron Jobs → Run**.

Vale in una sola direzione e solo per i pin nuovi: le modifiche e le eliminazioni fatte su Google Maps non arrivano sul sito.
Un pin eliminato dal sito non ritorna.

La lista viene letta da un indirizzo non documentato di Google, che potrebbe cambiare senza preavviso.

### 5. Notifiche (facoltative)

1. Crea le chiavi una volta sola:

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Su Vercel aggiungi `VITE_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`, poi ripubblica.
   La chiave privata è un segreto. Cambiando le chiavi, tutti devono riattivare le notifiche.

Ognuno le attiva sul proprio dispositivo, dall'invito sulla mappa o dal menu.
Su iPhone e iPad serve iOS 16.4 o successivo e il sito va aggiunto alla schermata Home.
Le spedisce `api/notify.js`, quindi serve Vercel: con un altro hosting statico il resto funziona, le notifiche no.

## Gestione del gruppo

Dal SQL Editor di Supabase. Cambiare il codice non esclude chi è già dentro (almeno 6 caratteri, tutto minuscolo):

```sql
update public.settings set invite_code = 'nuovo-codice';
```

Per togliere una persona e tutte le sue sganghe, eliminala da **Authentication → Users**.

## Da sapere

- I progetti Supabase gratuiti vanno in pausa dopo un periodo di inattività: si riattivano dal pannello.
- Mappa e ricerca indirizzi usano i server pubblici di OpenStreetMap, adatti a un piccolo gruppo e non a traffico intenso.
  Le coordinate scelte vengono inviate a Nominatim per proporre il nome del posto.

## Codice

| File | Cosa contiene |
| --- | --- |
| `src/app.js` | mappa, menu, dettaglio, modulo, storico |
| `src/auth.js` | accesso, registrazione, codice invito, password |
| `src/map.js`, `src/geo.js` | Leaflet, GPS e ricerca indirizzi |
| `src/push.js`, `public/sw.js`, `api/notify.js` | notifiche: attivazione, ricezione, invio |
| `api/sync.js`, `scripts/google-list.js` | lettura della lista di Google Maps |
| `src/stats.js` | statistiche; i confini dei paesi vengono da country-coder |
| `src/filters.js` | filtri dello storico (test con `npm test`) |
| `src/backend/` | Supabase e modalità demo, con la stessa interfaccia |
| `supabase/schema.sql` | tabelle e regole di accesso, per chi parte da zero |
| `supabase/migrations/` | aggiornamenti per un database già creato |
