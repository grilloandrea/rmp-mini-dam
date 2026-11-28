import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  AiAnalysisService,
  type AiAnalysisOutcome,
} from './ai-analysis.service.js';

type Waiter = (outcome: AiAnalysisOutcome) => void;

/**
 * Coda AI in-process, sequenziale.
 * - Una sola chiamata Gemini alla volta, con pausa configurabile (default 1,5 s)
 *   per rispettare il limite RPM del piano gratuito.
 * - L'upload non attende mai la coda: se Gemini va in errore la foto resta
 *   salvata con `aiStatus=FAILED`, pronta per la rigenerazione manuale.
 * - All'avvio le analisi rimaste `PROCESSING` vengono recuperate.
 */
@Injectable()
export class AiQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiQueueService.name);
  private readonly queue: string[] = [];
  private readonly queued = new Set<string>();
  private readonly waiters = new Map<string, Waiter[]>();
  private readonly delayMs: number;
  private readonly backgroundEnabled: boolean;

  private running = false;
  private stopped = false;
  private runningId: string | null = null;
  private lastRequestAt = 0;

  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly analysis: AiAnalysisService,
  ) {
    this.delayMs = configService.get<number>('GEMINI_REQUEST_DELAY_MS', 1500);
    // Nei test e2e non vogliamo chiamate esterne automatiche.
    this.backgroundEnabled = configService.get<string>('NODE_ENV') !== 'test';
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.recoverInterruptedAnalyses();
    } catch (error) {
      this.logger.error(
        `Recupero analisi AI interrotte non riuscito: ${this.errorMessage(error)}`,
      );
    }
  }

  onModuleDestroy(): void {
    this.stopped = true;
    this.queue.length = 0;
    this.queued.clear();

    for (const photoId of this.waiters.keys()) {
      this.resolveWaiters(photoId, {
        photoId,
        status: 'FAILED',
        photo: null,
        error: 'Analisi annullata: applicazione in chiusura.',
      });
    }
  }

  /** Accoda le foto di un upload senza bloccare la risposta HTTP. */
  enqueueMany(photoIds: string[]): void {
    if (!this.backgroundEnabled) {
      return;
    }

    let added = false;

    for (const photoId of photoIds) {
      if (this.push(photoId)) {
        added = true;
      }
    }

    if (added) {
      void this.pump();
    }
  }

  /**
   * Usato da `POST /photos/:id/analyze`: accoda la foto e attende l'esito,
   * così l'utente vede subito tag e descrizione aggiornati.
   */
  enqueueAndWait(photoId: string): Promise<AiAnalysisOutcome> {
    const outcome = new Promise<AiAnalysisOutcome>((resolve) => {
      const current = this.waiters.get(photoId);

      if (current) {
        current.push(resolve);
      } else {
        this.waiters.set(photoId, [resolve]);
      }
    });

    // Se la foto è già in coda o in lavorazione, il waiter verrà risolto
    // dal ciclo in corso senza duplicare la chiamata a Gemini.
    if (photoId !== this.runningId) {
      this.push(photoId);
    }

    void this.pump();

    return outcome;
  }

  private push(photoId: string): boolean {
    if (
      this.stopped ||
      photoId === this.runningId ||
      this.queued.has(photoId)
    ) {
      return false;
    }

    this.queue.push(photoId);
    this.queued.add(photoId);
    return true;
  }

  private async pump(): Promise<void> {
    if (this.running || this.stopped) {
      return;
    }

    this.running = true;

    try {
      while (!this.stopped && this.queue.length > 0) {
        const photoId = this.queue.shift();

        if (!photoId) {
          break;
        }

        this.queued.delete(photoId);
        await this.waitForSlot();

        if (this.stopped) {
          this.resolveWaiters(photoId, {
            photoId,
            status: 'FAILED',
            photo: null,
            error: 'Analisi annullata: applicazione in chiusura.',
          });
          break;
        }

        this.runningId = photoId;
        this.lastRequestAt = Date.now();

        let outcome: AiAnalysisOutcome;

        try {
          outcome = await this.analysis.analyze(photoId);
        } catch (error) {
          const message =
            error instanceof NotFoundException
              ? 'Foto non trovata'
              : 'Analisi AI non riuscita';

          this.logger.error(
            `Analisi AI interrotta per ${photoId}: ${this.errorMessage(error)}`,
          );

          outcome = { photoId, status: 'FAILED', photo: null, error: message };
        } finally {
          this.runningId = null;
        }

        this.resolveWaiters(photoId, outcome);
      }
    } finally {
      this.running = false;

      if (!this.stopped && this.queue.length > 0) {
        void this.pump();
      }
    }
  }

  private async waitForSlot(): Promise<void> {
    if (this.lastRequestAt === 0 || this.delayMs <= 0) {
      return;
    }

    const remaining = this.delayMs - (Date.now() - this.lastRequestAt);

    if (remaining > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, remaining);
      });
    }
  }

  private resolveWaiters(photoId: string, outcome: AiAnalysisOutcome): void {
    const waiters = this.waiters.get(photoId);

    if (!waiters) {
      return;
    }

    this.waiters.delete(photoId);

    for (const waiter of waiters) {
      waiter(outcome);
    }
  }

  private async recoverInterruptedAnalyses(): Promise<void> {
    const interrupted = await this.prisma.photo.findMany({
      where: { aiStatus: AiStatus.PROCESSING },
      select: { id: true },
    });

    if (interrupted.length === 0) {
      return;
    }

    const ids = interrupted.map((photo) => photo.id);

    await this.prisma.photo.updateMany({
      where: { id: { in: ids } },
      data: { aiStatus: AiStatus.PENDING },
    });

    this.logger.log(
      `Recuperate ${ids.length} analisi AI interrotte da un avvio precedente`,
    );

    this.enqueueMany(ids);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'errore sconosciuto';
  }
}
