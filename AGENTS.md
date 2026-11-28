# AGENTS.md - R.M.P DAM

Leggere questo file all'inizio di ogni step e aggiornarlo alla fine. Restare entro 100 righe.

## Stack
- Monorepo: NestJS 12 (ESM) in `backend/`, Angular 22 standalone in `frontend/`.
- Node.js 22, npm, TypeScript strict, Vitest.
- PostgreSQL Neon con Prisma 7 e `@prisma/adapter-pg`.
- Auth JWT con guard globale; utente demo creato da seed a ogni avvio.
- Storage locale in sviluppo; Supabase Storage previsto in produzione.
- Gemini (`@google/genai`) previsto dallo Step 3.

## Mappa cartelle
- `backend/src/config`: validazione env con Zod.
- `backend/src/database`: PrismaService, SeedService, DatabaseModule.
- `backend/src/modules/auth`: login JWT, guard globale, decorator `@Public()`.
- `backend/src/modules/health`: health check con verifica database.
- `backend/prisma`: schema e migrazioni versionate.
- `backend/src/generated/prisma`: client generato, non versionato.
- `frontend/src/app`: applicazione Angular; feature in arrivo negli Step 2-5.
- `test-assets/`: materiale riservato locale, ignorato da Git.
- `uploads/`: storage locale, ignorato da Git.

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
Produzione: `NODE_ENV=production`; non usare storage locale su filesystem effimero.

## Schema DB
- `User`: `id`, `email` unique, `passwordHash`, timestamp.
- `Photo`: file e storage key, dimensioni/peso/EXIF, stato `TO_REVIEW|APPROVED|REJECTED`,
  tag AI e descrizione, stato AI `PENDING|PROCESSING|READY|FAILED`, SKU e relazione opzionale.
- `LineListItem`: dati Excel A-G, `styleCode` + `colorCode` unique, relazione 1:N con Photo.
- FK `Photo.lineListItemId` con `onDelete: SetNull`; migrazioni Prisma versionate.

## Convenzioni
- Prefisso API globale `/api`; rotte pubbliche solo con `@Public()`.
- Import relativi ESM con estensione `.js`; usare `import.meta.dirname`, non `__dirname`.
- Config solo da env validato; nessun segreto in codice, log, test o commit.
- Errori HTTP espliciti, validazione ai confini, operazioni per singolo file isolate.
- UI: palette `#3D4435` / `#F4F3EF`, stile editoriale, responsive e accessibile.
- Git incrementale: ogni step verificato termina con un commit pulito.

## Stato attuale
- **Step 1 completato**: scaffold, Git, Prisma Neon migrato, seed demo, auth JWT,
  health check, `.env.example`, `.gitignore`. Backend e frontend compilano.
- Prossimo: **Step 2** - upload drag & drop robusto, Sharp/EXIF, storage locale, galleria.

## Promemoria utente
- Copiare i file del kit in `test-assets/` entro la fine dello Step 4.
- Configurare Supabase Storage, GitHub e Render prima dello Step 5.
