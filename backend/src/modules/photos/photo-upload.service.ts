import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import {
  IncomingFile,
  MAX_UPLOAD_BYTES,
  MultipartIssue,
} from '../../common/multipart/multipart-parser.service.js';
import { extractSkuFromFilename } from '../../common/sku/sku.utils.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AiQueueService } from '../ai/ai-queue.service.js';
import { StorageService } from '../storage/storage.service.js';
import { PhotoProcessingService } from './photo-processing.service.js';
import { PhotoUploadError } from './photo-upload.error.js';
import { PhotoResponse, toPhotoResponse } from './photo-response.js';

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const RAW_EXTENSIONS = new Set([
  '.cr2',
  '.nef',
  '.arw',
  '.dng',
  '.raf',
  '.orf',
]);

export interface UploadErrorResponse extends MultipartIssue {}

export interface UploadBatchResult {
  uploaded: PhotoResponse[];
  errors: UploadErrorResponse[];
  total: number;
  successCount: number;
  errorCount: number;
}

@Injectable()
export class PhotoUploadService {
  private readonly logger = new Logger(PhotoUploadService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly processing: PhotoProcessingService,
    private readonly storage: StorageService,
    private readonly aiQueue: AiQueueService,
  ) {}

  /**
   * I file vengono processati uno alla volta: un errore viene raccolto e il
   * ciclo continua, così un batch misto non perde le immagini valide.
   */
  async uploadBatch(
    files: IncomingFile[],
    initialIssues: MultipartIssue[],
  ): Promise<UploadBatchResult> {
    const uploaded: PhotoResponse[] = [];
    const errors: UploadErrorResponse[] = [...initialIssues];

    for (const file of files) {
      try {
        uploaded.push(await this.uploadOne(file));
      } catch (error) {
        errors.push(this.toErrorResponse(file, error));
      }
    }

    // L'analisi AI parte dopo la risposta HTTP e in modo sequenziale. Un
    // rate-limit o un timeout non devono mai far fallire l'upload.
    if (uploaded.length > 0) {
      this.aiQueue.enqueueMany(uploaded.map((photo) => photo.id));
    }

    return {
      uploaded,
      errors,
      total: uploaded.length + errors.length,
      successCount: uploaded.length,
      errorCount: errors.length,
    };
  }

  private async uploadOne(file: IncomingFile): Promise<PhotoResponse> {
    const extension = extname(file.originalFilename).toLowerCase();

    // Prima del limite di peso: un RAW di grandi dimensioni deve ricevere un
    // messaggio specifico sul formato, non soltanto "file troppo grande".
    if (RAW_EXTENSIONS.has(extension)) {
      throw new PhotoUploadError(
        'RAW_NOT_SUPPORTED',
        `Il formato RAW ${extension.toUpperCase()} non è supportato. Esporta la foto in JPEG o PNG.`,
      );
    }

    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new PhotoUploadError(
        'UNSUPPORTED_FORMAT',
        `Estensione ${extension || '(assente)'} non supportata. Sono accettati JPEG e PNG.`,
      );
    }

    if (file.batchLimitExceeded) {
      throw new PhotoUploadError(
        'BATCH_TOO_LARGE',
        'Limite complessivo di 100 MB per caricamento superato: carica meno file alla volta.',
      );
    }

    if (
      file.truncated ||
      file.sizeBytes > MAX_UPLOAD_BYTES ||
      file.buffer.length > MAX_UPLOAD_BYTES
    ) {
      throw new PhotoUploadError(
        'FILE_TOO_LARGE',
        'File oltre il limite di 25 MB',
      );
    }

    if (file.buffer.length === 0) {
      throw new PhotoUploadError('EMPTY_FILE', 'Il file è vuoto');
    }

    const processed = await this.processing.process(file.buffer);
    const sku = extractSkuFromFilename(file.originalFilename);
    const lineListItem = sku
      ? await this.prisma.lineListItem.findUnique({
          where: {
            styleCode_colorCode: {
              styleCode: sku.styleCode,
              colorCode: sku.colorCode,
            },
          },
        })
      : null;

    const baseKey = randomUUID();
    const storageKey = `originals/${baseKey}${processed.extension}`;
    const thumbnailKey = `thumbnails/${baseKey}.webp`;

    try {
      await this.storage.put(storageKey, file.buffer, processed.mimeType);
    } catch (error) {
      this.logger.error(
        `Storage originale fallito per ${file.originalFilename}: ${this.errorMessage(error)}`,
      );
      throw new PhotoUploadError(
        'STORAGE_ERROR',
        'Impossibile salvare l’immagine originale',
      );
    }

    try {
      await this.storage.put(thumbnailKey, processed.thumbnail, 'image/webp');
    } catch (error) {
      await this.safeDelete(storageKey);
      this.logger.error(
        `Storage thumbnail fallito per ${file.originalFilename}: ${this.errorMessage(error)}`,
      );
      throw new PhotoUploadError(
        'STORAGE_ERROR',
        'Impossibile generare e salvare la thumbnail',
      );
    }

    try {
      const photo = await this.prisma.photo.create({
        data: {
          originalFilename: file.originalFilename,
          storageKey,
          thumbnailKey,
          mimeType: processed.mimeType,
          sizeBytes: file.buffer.length,
          width: processed.width,
          height: processed.height,
          takenAt: processed.takenAt,
          cameraModel: processed.cameraModel,
          styleCode: sku?.styleCode ?? null,
          colorCode: sku?.colorCode ?? null,
          lineListItemId: lineListItem?.id ?? null,
        },
        include: { lineListItem: true },
      });

      return toPhotoResponse(photo);
    } catch (error) {
      await Promise.all([
        this.safeDelete(storageKey),
        this.safeDelete(thumbnailKey),
      ]);
      this.logger.error(
        `Salvataggio DB fallito per ${file.originalFilename}: ${this.errorMessage(error)}`,
      );
      throw new PhotoUploadError(
        'DATABASE_ERROR',
        'Impossibile registrare la foto nel database',
      );
    }
  }

  private toErrorResponse(
    file: IncomingFile,
    error: unknown,
  ): UploadErrorResponse {
    if (error instanceof PhotoUploadError) {
      return {
        filename: file.originalFilename,
        code: error.code,
        message: error.message,
      };
    }

    this.logger.error(
      `Errore inatteso su ${file.originalFilename}: ${this.errorMessage(error)}`,
    );

    return {
      filename: file.originalFilename,
      code: 'UPLOAD_FAILED',
      message: 'Elaborazione della foto non riuscita',
    };
  }

  private async safeDelete(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.warn(
        `Pulizia storage fallita per ${key}: ${this.errorMessage(error)}`,
      );
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'errore sconosciuto';
  }
}
