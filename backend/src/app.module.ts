import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MultipartModule } from './common/multipart/multipart.module.js';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LineListModule } from './modules/line-list/line-list.module.js';
import { PhotosModule } from './modules/photos/photos.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnvironment,
    }),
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
