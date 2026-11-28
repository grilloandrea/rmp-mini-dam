import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { MultipartParserService } from '../../common/multipart/multipart-parser.service.js';
import { AiQueueService } from '../ai/ai-queue.service.js';
import {
  photoExportQuerySchema,
  photoListQuerySchema,
} from './dto/photo-query.dto.js';
import { PhotoUploadService } from './photo-upload.service.js';
import { toPhotoResponse } from './photo-response.js';
import { PhotosService } from './photos.service.js';
import { buildPhotosCsv } from './photos.csv.js';

@Controller('photos')
export class PhotosController {
  constructor(
    private readonly photosService: PhotosService,
    private readonly uploadService: PhotoUploadService,
    private readonly aiQueue: AiQueueService,
    private readonly multipart: MultipartParserService,
  ) {}

  /**
   * Upload batch tollerante: la risposta 200 contiene sia le foto importate sia
   * gli errori dei singoli file non validi.
   */
  @Post('upload')
  @HttpCode(HttpStatus.OK)
  async upload(@Req() request: Request) {
    const parsed = await this.multipart.parseFiles(request);

    if (parsed.files.length === 0 && parsed.issues.length === 0) {
      throw new BadRequestException('Nessun file ricevuto');
    }

    return this.uploadService.uploadBatch(parsed.files, parsed.issues);
  }

  @Get()
  async list(@Query() query: Record<string, unknown>) {
    const parsed = photoListQuerySchema.safeParse(query);

    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Filtri non validi',
      );
    }

    return this.photosService.list(parsed.data);
  }

  @Get('tags')
  tags() {
    return this.photosService.getAvailableTags();
  }

  // Deve precedere la rotta parametrica `:id`.
  @Get('export.csv')
  async exportCsv(
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const parsed = photoExportQuerySchema.safeParse(query);

    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Filtri non validi',
      );
    }

    const photos = await this.photosService.findForExport(parsed.data);
    const csv = `\uFEFF${buildPhotosCsv(photos)}`;
    const date = new Date().toISOString().slice(0, 10);

    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="rmp-foto-${date}.csv"`,
    );
    response.setHeader('Cache-Control', 'no-store');

    return new StreamableFile(Buffer.from(csv, 'utf8'));
  }

  @Get(':id/file/:variant')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('variant') variant: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.photosService.getFile(id, variant);
    const safeFilename = file.filename
      .replaceAll(/[^\x20-\x7E]/g, '_')
      .replaceAll(/["\\\r\n]/g, '_');

    response.setHeader('Content-Type', file.contentType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFilename}"`,
    );
    response.setHeader('Cache-Control', 'private, max-age=3600');

    return new StreamableFile(file.buffer);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.photosService.findOne(id);
  }

  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.photosService.updateStatus(id, body);
  }

  /**
   * Rigenera l'analisi AI di una foto. La risposta restituisce la foto
   * aggiornata: se Gemini non è disponibile lo stato AI è `FAILED` con il
   * relativo messaggio, così l'utente può riprovare.
   */
  @Post(':id/analyze')
  @HttpCode(HttpStatus.OK)
  async analyze(@Param('id', ParseUUIDPipe) id: string) {
    // Garantisce un 404 esplicito prima di accodare il lavoro.
    await this.photosService.findOne(id);
    const outcome = await this.aiQueue.enqueueAndWait(id);

    return outcome.photo
      ? toPhotoResponse(outcome.photo)
      : this.photosService.findOne(id);
  }
}
