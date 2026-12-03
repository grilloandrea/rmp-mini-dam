# AGENTS.md - R.M.P DAM

Leggere questo file all'inizio di ogni step e aggiornarlo alla fine. Restare entro 100 righe.

## Stack
- Monorepo: NestJS 12 (ESM) in `backend/`, Angular 22 standalone in `frontend/`.
- Node.js 22, npm, TypeScript strict, Vitest.
- PostgreSQL Neon con Prisma 7 e `@prisma/adapter-pg`.
- Auth JWT con guard globale; utente demo creato da seed a ogni avvio.
- Immagini: Sharp, exifr; parser multipart Busboy con isolamento per file.
- Line List: ExcelJS. Storage locale in sviluppo; Supabase Storage in produzione.
- AI: SDK ufficiale `@google/genai` (Gemini Flash), tag e descrizione in italiano.
- UI: Angular 22 standalone con signals, HttpClient, interceptor JWT e stile editoriale.
- Deploy: `@nestjs/serve-static` serve la build Angular; un solo servizio Render.

## Mappa cartelle
- `backend/src/config`: validazione env con Zod.
- `backend/src/database`: PrismaService, SeedService, DatabaseModule.
- `backend/src/common/multipart`: upload multipart per-file.
- `backend/src/common/sku`: parsing `<part1>_<part2>_...`.
- `backend/src/modules/auth`: login JWT, guard globale, `@Public()`.
- `backend/src/modules/photos`: upload, Sharp/EXIF, query, file, CSV.
- `backend/src/modules/line-list`: parser Excel e matching SKU.
- `backend/src/modules/ai`: Gemini, prompt catalogo, coda sequenziale e recovery.
- `backend/src/modules/storage`: driver locale e Supabase.
- `backend/src/modules/health`: health check con verifica database.
- `backend/prisma`: schema e migrazioni; client generato in `src/generated/prisma`.
- `frontend/src/app/core`: sessione JWT, interceptor, servizi foto/Line List.
- `frontend/src/app/features`: login e DAM (upload, filtri, galleria, dettaglio).
- `frontend/src/app/shared`: immagini protette caricate via blob URL autenticato.
- `test-assets/` e `uploads/`: materiale locale ignorato da Git.

## API (prefisso `/api`, JWT salvo `@Public`)
- `POST /auth/login` pubblico; `GET /auth/config` e `/auth/demo` pubblici (demo solo fuori
  produzione); `GET /auth/me`.
- `POST /photos/upload`: multipart, max 10 file / 100 MiB per batch, 25 MiB ciascuno; risposta
  con `uploaded` ed `errors`; l'analisi AI parte in background dopo la risposta.
- `GET /photos`: filtri combinabili `status`, `tag`, `search`; `page`, `limit`.
- `GET /photos/tags`; `GET /photos/:id`; `GET /photos/:id/file/thumbnail|original`.
- `PATCH /photos/:id/status`: body `{ "status": "TO_REVIEW|APPROVED|REJECTED" }`
  (accettati anche `Da rivedere`, `Approvata`, `Scartata`).
- `POST /photos/:id/analyze`: rigenera tag/descrizione AI e restituisce la foto;
  in caso di errore `aiStatus=FAILED` con `aiError` e possibilità di riprovare.
- `GET /photos/export.csv`: stessi filtri; UTF-8 BOM, `;`, CRLF.
- `POST /line-list/import`: multipart `.xlsx`, campo file; riepilogo import e abbinamenti.
- `GET /health` pubblico.

## Comandi (dalla root)
```bash
npm run install:all                      # npm ci backend + frontend
npm run dev:backend                      # API http://localhost:3000/api
npm run dev:frontend                     # UI http://localhost:4200
npm run build                            # Angular + NestJS
npm run start                            # produzione: API + SPA su :3000
npm run render:build                     # build + prisma migrate deploy
npm test && npm run test:e2e
```
Prisma (da `backend/`): `prisma:generate`, `prisma:migrate:dev -- --name nome`,
`prisma:migrate:deploy`.
Produzione: `NODE_ENV=production`, `STORAGE_DRIVER=supabase`, `CORS_ORIGIN=""`;
la validazione Zod rifiuta l'avvio con storage locale o Supabase incompleto.

## Schema DB
- `User`: `id`, `email` unique, `passwordHash`, timestamp.
- `Photo`: storage key, dimensioni/peso/EXIF, stato `TO_REVIEW|APPROVED|REJECTED`,
  tag AI e descrizione, stato AI `PENDING|PROCESSING|READY|FAILED` con `aiError`,
  SKU e relazione opzionale.
- `LineListItem`: dati Excel A-G, `styleCode` + `colorCode` unique, relazione 1:N con Photo.
- FK `Photo.lineListItemId` con `onDelete: SetNull`; migrazioni Prisma versionate.

## Convenzioni
- Upload: un errore su un file non blocca gli altri; errori con `filename/code/message`.
  Limiti 10 file / 100 MiB per batch; il parser scarta senza accumulare oltre soglia.
- Chiavi storage UUID generate dal backend; mai path derivati dal filename utente.
- Config solo da env validato; nessun segreto in codice, log, test o commit.
- Import ESM relativi con `.js`; niente `__dirname`.
- AI: coda sequenziale 1,5 s; `gemini-3.5-flash-lite`, thinking `minimal`, 2048 token output;
  errori 429/503/MAX_TOKENS classificati, `aiStatus=FAILED`, mai upload fallito.
- Frontend: immagini e CSV via HttpClient JWT; demo nascosta in produzione via `/auth/config`.
- SPA: ServeStatic con `exclude ['/api/{*path}']`; refresh delle rotte Angular senza 404.
- UI: palette `#3D4435` / `#F4F3EF`, stile editoriale, responsive e accessibile.
- Git incrementale: ogni step verificato termina con un commit pulito.

## Stato attuale
- **Step 1 completato**: scaffold, auth JWT, seed demo, Neon, health check.
- **Step 2 completato**: upload batch robusto, Sharp/EXIF/thumbnail, storage locale e
  Supabase, filtri/stati/dettaglio, matching Line List bidirezionale, export CSV.
- **Step 3 completato**: Gemini Flash, tag/descrizione italiano, prompt con catalogo,
  coda sequenziale, retry/backoff, recovery e rigenerazione manuale.
- **Step 4 completato**: login demo, upload progress, filtri combinabili, galleria con
  polling AI, dettaglio/modale, metadati, Line List e CSV.
- **Step 5 completato**: edge-case e limiti batch, ServeStatic con fallback SPA, validazione
  produzione, Supabase verificato, `render.yaml`, README e push su GitHub.
- **Fix AI produzione**: modello Lite, thinking minimal, 2048 token, errori 429/503/troncamento distinti.
- Su Render aggiornare `GEMINI_MODEL`, `GEMINI_THINKING_LEVEL`, `GEMINI_MAX_OUTPUT_TOKENS`.

## Promemoria utente
- Dopo il deploy aggiornare le env AI su Render e verificare una rigenerazione reale.
