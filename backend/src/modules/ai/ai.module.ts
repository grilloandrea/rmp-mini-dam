import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { AiAnalysisService } from './ai-analysis.service.js';
import { AiQueueService } from './ai-queue.service.js';
import { GeminiService } from './gemini.service.js';

@Module({
  imports: [StorageModule],
  providers: [GeminiService, AiAnalysisService, AiQueueService],
  exports: [GeminiService, AiAnalysisService, AiQueueService],
})
export class AiModule {}
