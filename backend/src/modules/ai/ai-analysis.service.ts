import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { AiStatus, type Photo } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { PhotoWithLineListItem } from '../photos/photo-response.js';
import { StorageService } from '../storage/storage.service.js';
import { GeminiService, type AiImageInput } from './gemini.service.js';
import { AiAnalysisError } from './ai.types.js';

const AI_IMAGE_MAX_EDGE = 768;
const AI_IMAGE_QUALITY = 80;
const MAX_ERROR_LENGTH = 500;

export interface AiAnalysisOutcome {
  photoId: string;
  status: 'READY' | 'FAILED';
  photo: PhotoWithLineListItem | null;
  error: string | null;
}

type PhotoSource = Pick<
  Photo,
  'storageKey' | 'thumbnailKey' | 'mimeType' | 'originalFilename'
> & {
  lineListItem: PhotoWithLineListItem['lineListItem'];
};

@Injectable()
export class AiAnalysisService {
  private readonly logger = new Logger(AiAnalysisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly gemini: GeminiService,
  ) {}

  /**
   * Analizza una singola foto. Gli errori AI non vengono propagati come
   * eccezioni: la foto resta salvata con `aiStatus=FAILED` e un messaggio
   * utilizzabile per proporre la rigenerazione dall'interfaccia.
   */
  async analyze(photoId: string): Promise<AiAnalysisOutcome> {
    const photo = await this.prisma.photo.findUnique({
      where: { id: photoId },
      include: { lineListItem: true },
    });

    if (!photo) {
      throw new NotFoundException('Foto non trovata');
    }

    await this.prisma.photo.update({
      where: { id: photoId },
      data: { aiStatus: AiStatus.PROCESSING, aiError: null },
    });

    try {
      const image = await this.loadOptimizedImage(photo);
      const analysis = await this.gemini.analyze(image, {
        originalFilename: photo.originalFilename,
        lineListItem: photo.lineListItem,
      });

      const updated = await this.prisma.photo.update({
        where: { id: photoId },
        data: {
          colorTag: analysis.colore,
          garmentTag: analysis.tipoCapo,
          backgroundTag: analysis.sfondo,
          description: analysis.descrizione,
          aiStatus: AiStatus.READY,
          aiError: null,
        },
        include: { lineListItem: true },
      });

      return {
        photoId,
        status: 'READY',
        photo: updated,
        error: null,
      };
    } catch (error) {
      const message = this.describeFailure(error);

      this.logger.warn(`Analisi AI fallita per ${photoId}: ${message}`);

      let updated: PhotoWithLineListItem | null = null;

      try {
        updated = await this.prisma.photo.update({
          where: { id: photoId },
          data: { aiStatus: AiStatus.FAILED, aiError: message },
          include: { lineListItem: true },
        });
      } catch (updateError) {
        this.logger.error(
          `Impossibile registrare l'esito AI per ${photoId}: ${this.errorMessage(updateError)}`,
        );
      }

      return {
        photoId,
        status: 'FAILED',
        photo: updated,
        error: message,
      };
    }
  }

  /**
   * Invia a Gemini una versione ridotta (max 768 px, JPEG) per contenere
   * latenza e traffico. Se l'originale non è decodificabile usa la thumbnail.
   */
  private async loadOptimizedImage(photo: PhotoSource): Promise<AiImageInput> {
    try {
      const original = await this.storage.get(photo.storageKey);

      try {
        const optimized = await sharp(original, {
          failOn: 'error',
          limitInputPixels: 120_000_000,
        })
          .rotate()
          .resize({
            width: AI_IMAGE_MAX_EDGE,
            height: AI_IMAGE_MAX_EDGE,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .jpeg({ quality: AI_IMAGE_QUALITY })
          .toBuffer();

        return { buffer: optimized, mimeType: 'image/jpeg' };
      } catch {
        return { buffer: original, mimeType: photo.mimeType };
      }
    } catch {
      try {
        const thumbnail = await this.storage.get(photo.thumbnailKey);
        return { buffer: thumbnail, mimeType: 'image/webp' };
      } catch {
        throw new AiAnalysisError(
          'IMAGE_UNAVAILABLE',
          'Immagine non disponibile nello storage',
        );
      }
    }
  }

  private describeFailure(error: unknown): string {
    if (!(error instanceof AiAnalysisError)) {
      this.logger.error(`Errore AI inatteso: ${this.errorMessage(error)}`);
      return 'Analisi AI non riuscita: riprova più tardi.';
    }

    const messages: Record<AiAnalysisError['code'], string> = {
      NOT_CONFIGURED:
        'Analisi AI non configurata: impostare GEMINI_API_KEY nel backend.',
      RATE_LIMITED:
        'Limite di richieste Gemini raggiunto: riprova tra qualche minuto.',
      QUOTA_EXHAUSTED:
        'Quota Gemini esaurita o limite del piano raggiunto: riprova più tardi o verifica il piano Google AI.',
      OVERLOADED: 'Modello Gemini sovraccarico: riprova tra qualche minuto.',
      TIMEOUT: 'La richiesta a Gemini è andata in timeout: riprova.',
      AUTH: 'Chiave API Gemini non valida o non autorizzata.',
      CONFIG:
        'Configurazione AI non valida per il modello selezionato: verifica GEMINI_MODEL e GEMINI_THINKING_LEVEL.',
      SERVICE_ERROR: 'Servizio Gemini non disponibile: riprova più tardi.',
      RESPONSE_TRUNCATED:
        'Risposta AI troncata per limite di token: rigenera l’analisi.',
      BLOCKED:
        'Il modello AI ha bloccato la risposta per i contenuti dell’immagine: verifica la foto.',
      INVALID_RESPONSE: 'Risposta AI non valida: rigenera l’analisi.',
      IMAGE_UNAVAILABLE:
        'Immagine non disponibile per l’analisi AI: rigenera l’analisi.',
      UNKNOWN: 'Analisi AI non riuscita: riprova più tardi.',
    };

    return messages[error.code].slice(0, MAX_ERROR_LENGTH);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'errore sconosciuto';
  }
}
