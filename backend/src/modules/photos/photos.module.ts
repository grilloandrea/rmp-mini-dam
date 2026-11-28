import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { PhotoProcessingService } from './photo-processing.service.js';
import { PhotoUploadService } from './photo-upload.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';

@Module({
  imports: [StorageModule, AiModule],
  controllers: [PhotosController],
  providers: [PhotosService, PhotoUploadService, PhotoProcessingService],
})
export class PhotosModule {}
