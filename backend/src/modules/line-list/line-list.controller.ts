import { extname } from 'node:path';
import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  PayloadTooLargeException,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { MultipartParserService } from '../../common/multipart/multipart-parser.service.js';
import { LineListService } from './line-list.service.js';

const MAX_XLSX_BYTES = 10 * 1024 * 1024;

@Controller('line-list')
export class LineListController {
  constructor(
    private readonly lineListService: LineListService,
    private readonly multipart: MultipartParserService,
  ) {}

  @Post('import')
  @HttpCode(HttpStatus.OK)
  async import(@Req() request: Request) {
    const parsed = await this.multipart.parseFiles(request);

    if (parsed.files.length !== 1) {
      throw new BadRequestException(
        'Caricare un solo file Line List in formato .xlsx',
      );
    }

    const file = parsed.files[0]!;

    if (extname(file.originalFilename).toLowerCase() !== '.xlsx') {
      throw new BadRequestException(
        'Formato non supportato: caricare un file .xlsx',
      );
    }

    if (
      file.truncated ||
      file.batchLimitExceeded ||
      file.sizeBytes > MAX_XLSX_BYTES
    ) {
      throw new PayloadTooLargeException(
        'Il file Line List supera il limite di 10 MB',
      );
    }

    if (file.buffer.length === 0) {
      throw new BadRequestException('Il file Line List è vuoto');
    }

    return this.lineListService.importFromExcel(
      file.buffer,
      file.originalFilename,
    );
  }
}
