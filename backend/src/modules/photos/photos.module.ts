import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { PhotoProcessingService } from './photo-processing.service.js';
import { PhotoUploadService } from './photo-upload.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';

@Module({
  imports: [StorageModule],
  controllers: [PhotosController],
  providers: [PhotosService, PhotoUploadService, PhotoProcessingService],
})
export class PhotosModule {}
