import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service.js';
import { StorageService } from './storage.service.js';
import { SupabaseStorageService } from './supabase-storage.service.js';

@Module({
  providers: [
    {
      provide: StorageService,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): StorageService => {
        const driver = configService.get<string>('STORAGE_DRIVER', 'local');

        if (driver === 'supabase') {
          const url = configService.get<string>('SUPABASE_URL');
          const key = configService.get<string>('SUPABASE_SERVICE_ROLE_KEY');
          const bucket = configService.get<string>('SUPABASE_BUCKET');

          if (!url || !key || !bucket || url.includes('YOUR_PROJECT')) {
            throw new Error(
              'Storage Supabase selezionato ma SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o SUPABASE_BUCKET non sono configurati',
            );
          }

          return new SupabaseStorageService(url, key, bucket);
        }

        if (configService.get<string>('NODE_ENV') === 'production') {
          throw new Error(
            'STORAGE_DRIVER=local non è consentito in produzione: il filesystem può essere effimero',
          );
        }

        const uploadDir = configService.get<string>(
          'LOCAL_UPLOAD_DIR',
          '../uploads',
        );

        return new LocalStorageService(resolve(process.cwd(), uploadDir));
      },
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
