import { Global, Module } from '@nestjs/common';
import { MultipartParserService } from './multipart-parser.service.js';

@Global()
@Module({
  providers: [MultipartParserService],
  exports: [MultipartParserService],
})
export class MultipartModule {}
