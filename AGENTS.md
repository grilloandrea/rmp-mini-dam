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
- `POST /auth/login` pubblico; `GET /auth/demo` pubblico solo fuori produzione; `GET /auth/me`.
- `POST /photos/upload`: multipart, più file, max 25 MiB ciascuno; risposta con `uploaded`
  ed `errors`; l'analisi AI parte in background dopo la risposta.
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
npm --prefix backend install
npm --prefix backend run start:dev       # API http://localhost:3000/api
npm --prefix frontend install
npm --prefix frontend start              # UI http://localhost:4200
npm --prefix backend run build
npm --prefix frontend run build
npm --prefix backend run test
npm --prefix backend run test:e2e
```
Prisma (da `backend/`):
```bash
npm run prisma:generate
npm run prisma:migrate:dev -- --name nome_migrazione
npm run prisma:migrate:deploy
```
Produzione: `NODE_ENV=production`; storage locale vietato, usare Supabase.

## Schema DB
- `User`: `id`, `email` unique, `passwordHash`, timestamp.
- `Photo`: storage key, dimensioni/peso/EXIF, stato `TO_REVIEW|APPROVED|REJECTED`,
  tag AI e descrizione, stato AI `PENDING|PROCESSING|READY|FAILED` con `aiError`,
  SKU e relazione opzionale.
- `LineListItem`: dati Excel A-G, `styleCode` + `colorCode` unique, relazione 1:N con Photo.
- FK `Photo.lineListItemId` con `onDelete: SetNull`; migrazioni Prisma versionate.

## Convenzioni
- Upload: un errore su un file non blocca gli altri; errori con `filename/code/message`.
- Chiavi storage UUID generate dal backend; mai path derivati dal filename utente.
- Config solo da env validato; nessun segreto in codice, log, test o commit.
- Import ESM relativi con `.js`; niente `__dirname`.
- AI: coda sequenziale con pausa 1,5 s; errori/timeout → `aiStatus=FAILED`, mai upload fallito.
- Frontend: immagini e CSV via HttpClient JWT; demo password solo da `/auth/demo` non-prod.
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
- Prossimo: **Step 5** - build Angular servita da NestJS, Render e Supabase.

## Promemoria utente
- Copiare i file del kit in `test-assets/` prima dello Step 5.
- Configurare Supabase Storage, GitHub e Render prima dello Step 5.
