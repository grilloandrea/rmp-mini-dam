# R.M.P — Mini Digital Asset Management

Applicazione full-stack per lo shooting e-commerce fashion: carica le foto della campagna,
cataloga automaticamente le immagini, gestisce il workflow di revisione e collega ogni scatto
alla Line List di prodotto.

Il progetto è pensato come esercizio completo di studio: copre autenticazione, pipeline di
elaborazione immagini, integrazione con un modello AI, importazione Excel, export CSV e deploy
di un servizio unico su Render con storage Supabase.

---

## Indice

- [Funzionalità](#funzionalità)
- [Stack tecnologico](#stack-tecnologico)
- [Architettura](#architettura)
- [Integrazione AI](#integrazione-ai)
- [Line List e matching SKU](#line-list-e-matching-sku)
- [Avvio in locale](#avvio-in-locale)
- [Variabili d'ambiente](#variabili-dambiente)
- [API principali](#api-principali)
- [Deploy su Render](#deploy-su-render)
- [Limiti noti e miglioramenti futuri](#limiti-noti-e-miglioramenti-futuri)
- [Tempo impiegato](#tempo-impiegato)

---

## Funzionalità

### Autenticazione e accesso

- Login JWT con guard globale su tutte le API, esclusi gli endpoint pubblici.
- Utente demo creato o riallineato a ogni avvio a partire dalle variabili d'ambiente.
- Pulsante "Usa le credenziali demo" visibile solo fuori produzione: il backend espone le
  credenziali tramite `GET /api/auth/demo` e le nasconde con un `404` quando
  `NODE_ENV=production`.
- Sessione persistita nel browser, interceptor che aggiunge il token a ogni richiesta e
  riporta alla login in caso di `401`.

### Caricamento foto

- Drag & drop o selezione multipla di immagini **JPEG e PNG**, fino a **25 MB per file**.
- Batch massimo di **10 file / 100 MB** per proteggere la memoria del servizio.
- Avanzamento reale del trasferimento tramite `HttpEventType.UploadProgress`.
- Validazione lato client e lato server: i RAW (`.CR2`, `.NEF`, `.ARW`, `.DNG`, `.RAF`, `.ORF`),
  i formati non supportati, i file vuoti e le immagini corrotte vengono scartati singolarmente
  senza bloccare il resto del batch.
- Riepilogo finale con file importati ed elenco degli errori per file.
- Generazione automatica della thumbnail WebP con Sharp, correzione dell'orientamento EXIF e
  lettura di data di scatto e modello fotocamera. Le immagini senza EXIF restano valide e
  mostrano "Non disponibile" nei metadati.

### Galleria e workflow

- Griglia responsive con thumbnail autenticate caricate come blob URL.
- Filtri combinabili in tempo reale per **stato**, **tag AI** e **ricerca per nome file o SKU**.
- Stati di workflow: `Da rivedere`, `Approvata`, `Scartata`.
- Badge di stato, indicatore della coda AI, SKU e tag principali su ogni scheda.
- Polling automatico mentre ci sono foto in coda o in analisi, così tag e descrizioni compaiono
  senza ricaricare la pagina.
- Stati vuoti dedicati per galleria, tag, metadati, analisi AI e scheda prodotto.
- Paginazione con pulsante "Carica altre foto".

### Scheda foto

- Anteprima dell'immagine originale.
- Cambio rapido dello stato.
- Tag AI strutturati (colore, capo, sfondo) e descrizione in italiano.
- Messaggio d'errore AI e pulsante per rigenerare l'analisi.
- Tabella metadati: risoluzione, peso, data di scatto, fotocamera, formato, data di upload.
- Scheda prodotto collegata dalla Line List.

### Line List `.xlsx`

- Importazione di un file Excel con colonne A–G:
  stagione, divisione, style code, color code, genere, mercato EMEA, nome stile.
- Riepilogo dell'import: righe lette, importate, create, aggiornate, foto abbinate, righe scartate
  ed errori per riga.
- **Matching automatico bidirezionale dello SKU**:
  - durante l'import, le foto già presenti vengono abbinate agli articoli;
  - durante l'upload, il nome file viene interpretato come `<styleCode>_<colorCode>_...` e la
    foto viene collegata all'articolo corrispondente, se esiste.
- Questa integrazione è stata aggiunta come miglioria per il flusso di studio: permette di
  collegare in modo deterministico le immagini della campagna al catalogo senza inserimento
  manuale.

### Export CSV

- Esportazione server-side delle foto filtrate con gli stessi filtri della galleria.
- File UTF-8 con BOM, separatore `;` e righe CRLF, compatibile con Excel italiano.
- Include dati della foto, stato, tag AI, descrizione, SKU e dati dell'articolo collegato.

### Produzione

- Build Angular servita direttamente da NestJS con `@nestjs/serve-static`.
- Fallback SPA: l'aggiornamento di `/`, `/login` o di una rotta Angular restituisce
  `index.html` senza `404`.
- Le rotte `/api/*` restano escluse dal fallback e vengono gestite dai controller NestJS.
- Storage Supabase privato in produzione; storage locale solo in sviluppo.
- Validazione fail-fast dell'ambiente: in produzione l'app non parte senza
  `STORAGE_DRIVER=supabase` e credenziali Supabase.

---

## Stack tecnologico

| Area | Tecnologia | Perché |
| --- | --- | --- |
| Backend | NestJS 12 in ESM | Struttura modulare, dependency injection, guard globali e testabilità. |
| Frontend | Angular 22 standalone + signals | Componenti leggeri, stato reattivo e lazy loading delle rotte. |
| Database | PostgreSQL Neon + Prisma 7 | Database gestito, migrazioni versionate e client tipizzato. |
| Auth | JWT + bcrypt | API stateless, semplice da consumare da Angular. |
| Immagini | Sharp + exifr | Elaborazione veloce, thumbnail WebP e lettura EXIF tollerante. |
| Upload | Busboy | Isolamento per singolo file: un errore non interrompe il batch. |
| AI | `@google/genai` + Gemini | Output strutturato e catalogazione in italiano. |
| Excel/CSV | ExcelJS + generatore CSV interno | Import Line List e export compatibile con Excel. |
| Storage | Locale / Supabase Storage | Sviluppo semplice, produzione su object storage persistente. |
| Deploy | Render + `render.yaml` | Un solo servizio web per UI e API, configurazione versionata. |

### Scelte architetturali

- **Monorepo con due package separati**: backend e frontend hanno dipendenze e build indipendenti,
  ma un unico comando dalla root orchestra installazione, build e avvio.
- **Prefisso globale `/api`**: separa nettamente API e SPA e rende banale l'esclusione delle rotte
  backend dal fallback statico.
- **Guard JWT globale con `@Public()`**: il default è sicuro; ogni eccezione è esplicita.
- **Upload tollerante per file**: il parser multipart personalizzato marca i file oltre soglia
  come troncati e continua a leggere il batch. La risposta contiene sia le foto importate sia gli
  errori, così l'utente non perde i file validi.
- **Chiavi storage UUID**: i path non derivano mai dal nome file caricato, evitando collisioni e
  directory traversal.
- **Analisi AI dopo la risposta HTTP**: un errore Gemini non può far fallire un upload.
- **Coda AI sequenziale in-process**: sufficiente per un progetto gratuito e a basso volume;
  rispetta i limiti del piano Gemini e mantiene il codice semplice.
- **Immagini protette**: il bucket Supabase è privato e le immagini passano dal backend con JWT,
  non da URL pubblici.
- **Stessa origine in produzione**: nessun CORS da configurare e nessun segreto nel frontend.

---

## Architettura

```text
Browser (Angular)
   │  JWT + fetch/HttpClient
   ▼
NestJS (Render, una sola istanza)
   ├── /api/auth        login, config, demo (solo dev)
   ├── /api/photos      upload, filtri, file, stati, CSV, analisi AI
   ├── /api/line-list   import Excel e matching SKU
   ├── /api/health      health check
   └── /*               build Angular + fallback SPA
   │
   ├── PostgreSQL Neon (Prisma 7)
   ├── Supabase Storage (bucket privato)
   └── Google Gemini (analisi immagini)
```

In sviluppo i due processi sono separati:

```text
Angular :4200  ──HTTP──▶  NestJS :3000/api  ──▶  PostgreSQL + storage locale
```

In produzione un solo processo serve sia la SPA sia le API:

```text
https://<servizio>.onrender.com/        → index.html Angular
https://<servizio>.onrender.com/login   → index.html (refresh SPA)
https://<servizio>.onrender.com/api/*   → controller NestJS
```

---

## Integrazione AI

- Modello predefinito: **`gemini-3.5-flash-lite`**, tramite l'SDK ufficiale **`@google/genai`**.
  È stato scelto dopo uno smoke test reale: `gemini-3.5-flash` rispondeva spesso `503 UNAVAILABLE`
  per alta domanda, mentre la variante Lite completava la stessa immagine in circa 1,3 secondi.
- La chiave arriva solo da `GEMINI_API_KEY`; se manca, l'analisi resta disattivata e l'upload
  continua a funzionare.
- Il thinking è impostato a `minimal` (`GEMINI_THINKING_LEVEL`) e il budget di output a 2048 token
  (`GEMINI_MAX_OUTPUT_TOKENS`): così i token di ragionamento non consumano lo spazio necessario al
  JSON strutturato. Su Gemini 3.5 si usa `thinkingConfig.thinkingLevel`; il vecchio
  `thinkingBudget` non è più supportato.
- Per ogni foto il backend invia l'immagine a Gemini chiedendo un JSON strutturato con:
  - `color`: colore principale del capo;
  - `garment`: tipologia di capo;
  - `background`: sfondo dello scatto;
  - `description`: descrizione breve in italiano.
- Il prompt include il contesto del catalogo (articoli Line List disponibili) per rendere tag e
  descrizioni coerenti con il lessico dello studio.
- La coda è **sequenziale**: una richiesta alla volta con pausa di 1,5 secondi per rispettare i
  limiti del piano gratuito.
- Ogni richiesta ha un timeout esplicito (`GEMINI_TIMEOUT_MS`, default 45 s) e un `AbortController`,
  così una chiamata bloccata non lascia la foto in `PROCESSING` per sempre.
- In caso di errore la foto passa a `aiStatus=FAILED` con `aiError` valorizzato: l'upload resta
  valido e l'utente può rigenerare l'analisi dalla scheda. Gli errori sono classificati in modo
  distinto: quota esaurita, rate limit, modello sovraccarico, timeout, risposta troncata per
  `MAX_TOKENS` e risposta JSON non valida.
- All'avvio il backend recupera le foto rimaste in `PROCESSING` da un riavvio precedente e le
  rimette in coda.

Stati AI: `PENDING` → `PROCESSING` → `READY` oppure `FAILED`.

---

## Line List e matching SKU

Il nome file viene interpretato con la convenzione:

```text
<part1>_<part2>_<...>
```

Le prime due parti diventano `styleCode` e `colorCode`. Esempio:

```text
FW26WOMAN_CAMICIA01_NERO_001.JPG
└─ styleCode ─┘ └ colorCode ┘
```

L'import Excel accetta le colonne:

| Colonna | Contenuto |
| --- | --- |
| A | Stagione |
| B | Divisione |
| C | Style code |
| D | Color code |
| E | Genere |
| F | Mercato EMEA |
| G | Nome stile |

La coppia `styleCode + colorCode` è univoca. L'import crea o aggiorna gli articoli e collega le
foto già presenti; un upload successivo con lo stesso SKU nel nome file viene collegato
automaticamente all'articolo.

---

## Avvio in locale

### Prerequisiti

- Node.js **22** (vedi `.nvmrc`)
- npm
- Un database PostgreSQL raggiungibile (Neon consigliato)
- Una chiave Google Gemini (opzionale per provare l'app senza AI)
- Un progetto Supabase con bucket privato (solo se si vuole testare lo storage di produzione)

### 1. Installazione

```bash
git clone https://github.com/grilloandrea/rmp-mini-dam.git
cd rmp-mini-dam
npm run install:all
```

### 2. Configurazione ambiente

```bash
# macOS / Linux
cp backend/.env.example backend/.env

# Windows PowerShell
Copy-Item backend/.env.example backend/.env
```

Compilare `backend/.env` con i valori reali. Il file è ignorato da Git e non deve mai essere
committato.

### 3. Database

```bash
# dalla root
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:migrate:deploy
```

Per creare una nuova migrazione durante lo sviluppo:

```bash
npm --prefix backend run prisma:migrate:dev -- --name nome_migrazione
```

### 4. Avvio

Terminale 1 — API:

```bash
npm --prefix backend run start:dev
```

Terminale 2 — interfaccia:

```bash
npm --prefix frontend start
```

- Frontend: `http://localhost:4200`
- API: `http://localhost:3000/api`
- Health check: `http://localhost:3000/api/health`

In sviluppo lo storage è locale (`backend/../uploads`, cioè `uploads/` nella root) e il pulsante
demo è attivo.

### 5. Build e test

```bash
npm run build
npm test
npm --prefix backend run test:e2e
npm --prefix frontend run test -- --watch=false
```

### 6. Verifica della modalità produzione in locale

```bash
npm run build

# PowerShell
$env:NODE_ENV="production"
$env:STORAGE_DRIVER="supabase"
$env:CORS_ORIGIN=""
npm start

# macOS / Linux
NODE_ENV=production STORAGE_DRIVER=supabase CORS_ORIGIN="" npm start
```

Aprire `http://localhost:3000`: la UI viene servita da NestJS. Verificare anche
`/login`, `/api/health` e un endpoint `/api/*` protetto.

---

## Variabili d'ambiente

Tutte le variabili del backend vivono in `backend/.env` (locale) o nel dashboard Render
(produzione). I placeholder sono documentati in `backend/.env.example`.

### Obbligatorie

| Variabile | Descrizione |
| --- | --- |
| `DATABASE_URL` | URL PostgreSQL pooled usato dall'app (Neon). |
| `JWT_SECRET` | Segreto di firma JWT, almeno 32 caratteri. |
| `DEMO_EMAIL` | Email dell'utente demo creato dal seed. |
| `DEMO_PASSWORD` | Password dell'utente demo, almeno 8 caratteri. |

### AI

| Variabile | Default | Descrizione |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | Chiave Google AI Studio; se assente l'AI è disattivata. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Modello usato per l'analisi. |
| `GEMINI_THINKING_LEVEL` | `minimal` | `minimal`, `low`, `medium`, `high` oppure `off`. |
| `GEMINI_MAX_OUTPUT_TOKENS` | `2048` | Budget output per JSON e thinking. |
| `GEMINI_REQUEST_DELAY_MS` | `1500` | Pausa tra due richieste consecutive. |
| `GEMINI_TIMEOUT_MS` | `45000` | Timeout di una singola richiesta. |

### Storage e rete

| Variabile | Default | Descrizione |
| --- | --- | --- |
| `STORAGE_DRIVER` | `local` | `local` in sviluppo, `supabase` in produzione. |
| `LOCAL_UPLOAD_DIR` | `../uploads` | Cartella dello storage locale. |
| `SUPABASE_URL` | — | URL del progetto Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | — | Service role key, solo lato backend. |
| `SUPABASE_BUCKET` | — | Nome del bucket privato. |
| `CORS_ORIGIN` | vuoto | Origin consentiti separati da virgola; vuoto = CORS spento. |
| `PORT` | `3000` | Porta HTTP; Render la imposta automaticamente. |
| `NODE_ENV` | `development` | `production` attiva i controlli di produzione. |
| `FRONTEND_DIST_DIR` | `../frontend/dist/frontend/browser` | Build Angular servita da NestJS. |

### Produzione

Con `NODE_ENV=production` l'app rifiuta l'avvio se:

- `STORAGE_DRIVER` non è `supabase`;
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` o `SUPABASE_BUCKET` mancano o contengono
  `CHANGE_ME`.

Il bucket Supabase deve essere **privato**: le immagini vengono lette dal backend dopo la
verifica JWT.

---

## API principali

Prefisso `/api`. Tutte le rotte richiedono JWT tranne quelle marcate come pubbliche.

| Metodo | Rotta | Descrizione |
| --- | --- | --- |
| `POST` | `/auth/login` | Login e rilascio JWT. Pubblico. |
| `GET` | `/auth/config` | Configurazione UI (`demoEnabled`). Pubblico. |
| `GET` | `/auth/demo` | Credenziali demo, solo fuori produzione. Pubblico. |
| `GET` | `/auth/me` | Utente della sessione. |
| `POST` | `/photos/upload` | Upload multipart di più file. |
| `GET` | `/photos` | Elenco con filtri `status`, `tag`, `search`, `page`, `limit`. |
| `GET` | `/photos/tags` | Tag AI disponibili. |
| `GET` | `/photos/:id` | Dettaglio foto. |
| `GET` | `/photos/:id/file/thumbnail` | Thumbnail WebP autenticata. |
| `GET` | `/photos/:id/file/original` | Immagine originale autenticata. |
| `PATCH` | `/photos/:id/status` | Cambio stato (`TO_REVIEW`, `APPROVED`, `REJECTED`). |
| `POST` | `/photos/:id/analyze` | Rigenera l'analisi AI. |
| `GET` | `/photos/export.csv` | Export CSV con gli stessi filtri. |
| `POST` | `/line-list/import` | Import `.xlsx` e matching SKU. |
| `GET` | `/health` | Health check con verifica database. Pubblico. |

---

## Deploy su Render

Il repository include `render.yaml`: un unico servizio web gratuito che builda Angular, builda
NestJS, applica le migrazioni Prisma e avvia il server.

### 1. Supabase Storage

1. Creare un progetto Supabase.
2. Creare un bucket **privato** (es. `dam-photos`).
3. Recuperare URL del progetto e service role key.

### 2. GitHub

```bash
git remote add origin https://github.com/grilloandrea/rmp-mini-dam.git
git push -u origin main
```

### 3. Render

1. Su Render scegliere **New → Blueprint** e collegare il repository.
2. Render legge `render.yaml` e crea il servizio `rmp-mini-dam`.
3. Inserire nel dashboard i valori richiesti con `sync: false`:
   - `DATABASE_URL` (URL pooled Neon)
   - `DIRECT_URL` (URL diretto Neon, usato dalle migrazioni)
   - `JWT_SECRET`
   - `DEMO_EMAIL`, `DEMO_PASSWORD`
   - `GEMINI_API_KEY`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`
4. Avviare il deploy.

Comandi usati da Render:

```text
Build: npm run render:build
Start: npm run start
Health: /api/health
```

Il build esegue:

```text
npm ci --include=dev (backend + frontend)
→ build Angular
→ build NestJS (+ Prisma generate)
→ prisma migrate deploy
```

### 4. Verifica post-deploy

- `/api/health` risponde `{"status":"ok","database":"up"}`.
- `/` e `/login` caricano la UI.
- Ricaricando `/login` non compare un `404`.
- Login con l'utente demo di produzione.
- Upload di una foto: il file compare nel bucket Supabase privato.
- `GET /api/auth/demo` risponde `404`.

> Nota: il piano gratuito Render mette il servizio in pausa dopo un periodo di inattività.
> La prima richiesta successiva può richiedere qualche decina di secondi.

---

## Limiti noti e miglioramenti futuri

### Limiti attuali

- **Un solo utente demo**: non esistono ruoli, inviti o gestione utenti reali.
- **Coda AI in-process**: se il servizio si riavvia, la coda in memoria si perde. Il recovery
  rimette in lavorazione le foto bloccate, ma non c'è una coda durevole né distribuita.
- **Upload in memoria**: il batch è limitato a 10 file / 100 MB; non ci sono upload resumable o
  chunked. Batch molto grandi vanno divisi.
- **Una sola thumbnail** (400 px WebP). Non vengono generate rendition multiple, AVIF o versioni
  responsive; l'originale viene conservato così com'è.
- **Nessuna cancellazione foto** dalla UI né pulizia automatica di DB/storage.
- **Nessun rate limiting** su login o API e nessuna protezione brute-force.
- **JWT in `localStorage`**: semplice, ma esposto a XSS; in produzione reale sarebbe preferibile
  un cookie `HttpOnly` con protezione CSRF.
- **Nessun audit log** delle modifiche di stato o delle importazioni.
- **Gemini free tier**: la coda sequenziale e la pausa di 1,5 s limitano il throughput; i modelli
  Flash possono inoltre rispondere `503 UNAVAILABLE` nei picchi di domanda, con retry automatici
  e fallback in `aiError`.
- **Storage locale non adatto alla produzione**: il filesystem di Render è effimero, per questo
  la produzione impone Supabase.
- **Nessuna pipeline CI/CD** con test automatici prima del deploy.

### Cosa migliorerei in produzione

1. **Code asincrone con Redis + BullMQ** per l'analisi AI: job durevoli, retry con backoff,
   priorità, concorrenza configurabile e dead-letter queue.
2. **Rendition multiple e CDN**: originale, large, medium, thumbnail, AVIF/WebP, trasformazioni
   on-the-fly e cache CDN con URL firmati.
3. **Gestione ruoli e permessi**: admin, editor, viewer; utenti reali, inviti, SSO e audit trail.
4. **Sicurezza**: rate limiting, helmet, cookie `HttpOnly`, CSRF, rotazione dei segreti,
   scadenza JWT più breve con refresh token.
5. **Ciclo di vita delle foto**: soft delete, cestino, retention policy e pulizia coordinata di
   database e object storage.
6. **Osservabilità**: log strutturati, metriche, tracing, Sentry e alert su errori AI/storage.
7. **Qualità**: test end-to-end Playwright, contract test sulle API, CI GitHub Actions con lint,
   test e build prima del deploy.
8. **Prestazioni**: streaming degli upload su object storage, elaborazione in worker separati,
   paginazione cursor-based e indici full-text per la ricerca.
9. **Backup e disaster recovery**: snapshot automatici del database e replica del bucket.
10. **Accessibilità e i18n**: audit WCAG completo e internazionalizzazione delle stringhe.

---

## Tempo impiegato

Circa 6 ore
