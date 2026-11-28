import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

/**
 * La CLI Prisma usa la connessione diretta: le migrazioni non devono passare
 * dal pooler di Neon. L'applicazione usa invece DATABASE_URL a runtime.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DIRECT_URL'),
  },
});
