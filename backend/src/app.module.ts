import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { MultipartModule } from './common/multipart/multipart.module.js';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LineListModule } from './modules/line-list/line-list.module.js';
import { PhotosModule } from './modules/photos/photos.module.js';

/**
 * In produzione NestJS serve anche la build Angular dallo stesso dominio.
 * La cartella viene cercata rispetto alla working directory del backend, così
 * funziona sia in locale sia su Render (`npm --prefix backend run start:prod`).
 * Se la build non esiste (sviluppo con `ng serve`) il modulo non viene caricato.
 */
const frontendDistPath = resolve(
  process.cwd(),
  process.env.FRONTEND_DIST_DIR ?? '../frontend/dist/frontend/browser',
);
const serveFrontend = existsSync(resolve(frontendDistPath, 'index.html'));

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnvironment,
    }),
    ...(serveFrontend
      ? [
          ServeStaticModule.forRoot({
            rootPath: frontendDistPath,
            // Tutte le rotte /api restano gestite dai controller NestJS.
            // path-to-regexp v8 richiede un wildcard con nome.
            exclude: ['/api/{*path}'],
            serveStaticOptions: {
              setHeaders: (
                response: { setHeader: (name: string, value: string) => void },
                filePath: string,
              ) => {
                if (filePath.endsWith('index.html')) {
                  response.setHeader('Cache-Control', 'no-store');
                } else if (/\.[0-9a-f]{8,}\./i.test(filePath)) {
                  response.setHeader(
                    'Cache-Control',
                    'public, max-age=31536000, immutable',
                  );
                }
              },
            },
          }),
        ]
      : []),
    DatabaseModule,
    MultipartModule,
    AuthModule,
    HealthModule,
    AiModule,
    PhotosModule,
    LineListModule,
  ],
})
export class AppModule {}
