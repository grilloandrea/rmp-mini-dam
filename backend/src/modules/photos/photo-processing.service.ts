import { Injectable } from '@nestjs/common';
import exifr from 'exifr';
import sharp, { Metadata } from 'sharp';
import { PhotoUploadError } from './photo-upload.error.js';

const THUMBNAIL_WIDTH = 400;
const MAX_INPUT_PIXELS = 120_000_000;

export interface ProcessedImage {
  mimeType: 'image/jpeg' | 'image/png';
  extension: '.jpg' | '.png';
  width: number;
  height: number;
  takenAt: Date | null;
  cameraModel: string | null;
  thumbnail: Buffer;
}

interface ExifData {
  DateTimeOriginal?: unknown;
  CreateDate?: unknown;
  Make?: unknown;
  Model?: unknown;
}

@Injectable()
export class PhotoProcessingService {
  /**
   * Forza una decodifica completa tramite la generazione della thumbnail:
   * `metadata()` da solo non basta a garantire che il file sia integro.
   */
  async process(buffer: Buffer): Promise<ProcessedImage> {
    if (buffer.length === 0) {
      throw new PhotoUploadError('EMPTY_FILE', 'Il file è vuoto');
    }

    let metadata: Metadata;

    try {
      metadata = await sharp(buffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
      }).metadata();
    } catch {
      throw new PhotoUploadError(
        'INVALID_IMAGE',
        'Immagine non valida o file corrotto',
      );
    }

    if (metadata.format !== 'jpeg' && metadata.format !== 'png') {
      throw new PhotoUploadError(
        'UNSUPPORTED_FORMAT',
        'Formato immagine non supportato: sono accettati JPEG e PNG',
      );
    }

    if (!metadata.width || !metadata.height) {
      throw new PhotoUploadError(
        'INVALID_IMAGE',
        'Impossibile determinare le dimensioni dell’immagine',
      );
    }

    let thumbnail: Buffer;

    try {
      const result = await sharp(buffer, {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
      })
        .rotate()
        .resize({
          width: THUMBNAIL_WIDTH,
          withoutEnlargement: true,
          fit: 'inside',
        })
        .webp({ quality: 78, effort: 4 })
        .toBuffer({ resolveWithObject: true });

      thumbnail = result.data;
    } catch {
      throw new PhotoUploadError(
        'INVALID_IMAGE',
        'Impossibile decodificare l’immagine: file corrotto o illeggibile',
      );
    }

    const exif = await this.readExif(buffer);
    const orientation = metadata.orientation ?? 1;
    const isRotated = orientation >= 5 && orientation <= 8;

    return {
      mimeType: metadata.format === 'png' ? 'image/png' : 'image/jpeg',
      extension: metadata.format === 'png' ? '.png' : '.jpg',
      width: isRotated ? metadata.height : metadata.width,
      height: isRotated ? metadata.width : metadata.height,
      takenAt: this.firstValidDate(exif?.DateTimeOriginal, exif?.CreateDate),
      cameraModel: this.cameraModel(exif),
      thumbnail,
    };
  }

  /** L'assenza o la parzialità degli EXIF non deve mai invalidare la foto. */
  private async readExif(buffer: Buffer): Promise<ExifData | undefined> {
    try {
      return (await exifr.parse(buffer, {
        pick: ['DateTimeOriginal', 'CreateDate', 'Make', 'Model'],
        gps: false,
      })) as ExifData | undefined;
    } catch {
      return undefined;
    }
  }

  private firstValidDate(...values: unknown[]): Date | null {
    for (const value of values) {
      const date =
        value instanceof Date
          ? value
          : typeof value === 'string'
            ? new Date(value)
            : null;

      if (date && !Number.isNaN(date.getTime())) {
        return date;
      }
    }

    return null;
  }

  private cameraModel(exif: ExifData | undefined): string | null {
    const model = this.cleanText(exif?.Model);
    const make = this.cleanText(exif?.Make);

    if (model && make && !model.toLowerCase().includes(make.toLowerCase())) {
      return `${make} ${model}`;
    }

    return model ?? make;
  }

  private cleanText(value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }

    const cleaned = value.trim().replaceAll(/\s+/g, ' ');
    return cleaned.length > 0 ? cleaned : null;
  }
}
