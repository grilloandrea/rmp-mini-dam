# R.M.P DAM

Mini-DAM full-stack per lo shooting e-commerce fashion: archivio immagini, metadati,
workflow di revisione, arricchimento AI e matching con la Line List.

## Stack

- **Backend:** NestJS 12 ESM, Prisma 7, PostgreSQL Neon, JWT.
- **Frontend:** Angular 22 standalone, SCSS.
- **Immagini:** Sharp ed EXIF (dagli step successivi).
- **AI:** Google Gemini (dallo Step 3).
- **Deploy previsto:** servizio unico Render + Supabase Storage.

## Avvio locale

Prerequisiti: Node.js 22 e un database PostgreSQL raggiungibile.

```bash
npm --prefix backend install
npm --prefix frontend install
cp backend/.env.example backend/.env
# compilare backend/.env con credenziali reali, senza committarlo
npm --prefix backend run prisma:migrate:deploy
npm --prefix backend run start:dev
```

In un secondo terminale:

```bash
npm --prefix frontend start
```

- API: `http://localhost:3000/api`
- Health check: `GET http://localhost:3000/api/health`
- Frontend: `http://localhost:4200`

## Build e test

```bash
npm run build
npm test
npm --prefix backend run test:e2e
```

## Sicurezza

Il repository è pensato per essere pubblico. `.env`, upload locali, RAW Canon,
foto di test e Line List Excel sono esclusi da Git. Le credenziali demo e le chiavi
esterne provengono esclusivamente da variabili d'ambiente.
