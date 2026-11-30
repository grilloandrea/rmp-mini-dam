import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { apiErrorMessage } from '../../../core/http-error';
import type { UploadBatchResult, UploadIssue } from '../../../core/models';
import { PhotoService } from '../../../core/photo.service';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BATCH_FILES = 10;
const MAX_BATCH_BYTES = 100 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const RAW_EXTENSIONS = new Set(['.cr2', '.nef', '.arw', '.dng', '.raf', '.orf']);

interface UploadSummary {
  uploaded: string[];
  errors: UploadIssue[];
  successCount: number;
}

@Component({
  selector: 'app-upload-panel',
  templateUrl: './upload-panel.component.html',
  styleUrl: './upload-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UploadPanelComponent {
  /** Notifica la galleria per ricaricare foto e tag appena il batch termina. */
  readonly batchDone = output<UploadBatchResult>();

  protected readonly dragging = signal(false);
  protected readonly uploading = signal(false);
  protected readonly progress = signal(0);
  protected readonly summary = signal<UploadSummary | null>(null);
  protected readonly error = signal<string | null>(null);

  private readonly photos = inject(PhotoService);

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.startUpload(files);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);

    if (this.uploading()) {
      return;
    }

    this.startUpload(Array.from(event.dataTransfer?.files ?? []));
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();

    if (!this.uploading()) {
      this.dragging.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDropzoneKeydown(event: KeyboardEvent, input: HTMLInputElement): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openPicker(input);
    }
  }

  openPicker(input: HTMLInputElement): void {
    if (!this.uploading()) {
      input.click();
    }
  }

  dismissSummary(): void {
    this.summary.set(null);
  }

  dismissError(): void {
    this.error.set(null);
  }

  private startUpload(files: File[]): void {
    if (this.uploading() || files.length === 0) {
      return;
    }

    this.summary.set(null);
    this.error.set(null);

    const { accepted, errors } = this.validate(files);

    if (accepted.length === 0) {
      this.summary.set({ uploaded: [], errors, successCount: 0 });
      return;
    }

    this.uploading.set(true);
    this.progress.set(0);

    this.photos.upload(accepted).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          const total = event.total ?? 0;
          this.progress.set(total > 0 ? Math.round((event.loaded / total) * 100) : 0);
          return;
        }

        if (event.type === HttpEventType.Response) {
          const result = event.body;

          if (!result) {
            this.uploading.set(false);
            this.error.set('Risposta del server non valida.');
            return;
          }

          const mergedErrors = [...errors, ...result.errors];
          const mergedResult: UploadBatchResult = {
            ...result,
            errors: mergedErrors,
            total: result.successCount + mergedErrors.length,
            errorCount: mergedErrors.length,
          };

          this.progress.set(100);
          this.summary.set({
            uploaded: result.uploaded.map((photo) => photo.originalFilename),
            errors: mergedErrors,
            successCount: result.successCount,
          });
          this.batchDone.emit(mergedResult);
        }
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.error.set(apiErrorMessage(error, 'Caricamento non riuscito. Riprova.'));
      },
      complete: () => this.uploading.set(false),
    });
  }

  /**
   * I controlli locali evitano di trasferire file palesemente non validi.
   * I file accettati passano comunque dal backend, che rileva anche le
   * immagini corrotte e restituisce un errore per singolo file.
   */
  private validate(files: File[]): {
    accepted: File[];
    errors: UploadIssue[];
  } {
    const accepted: File[] = [];
    const errors: UploadIssue[] = [];

    // I limiti del batch proteggono la memoria del backend: meglio chiedere
    // all'utente di dividere la selezione che rischiare un OOM in produzione.
    if (files.length > MAX_BATCH_FILES) {
      return {
        accepted: [],
        errors: [
          {
            filename: '-',
            code: 'TOO_MANY_FILES',
            message: `Massimo ${MAX_BATCH_FILES} file per caricamento. Dividi la selezione in più batch.`,
          },
        ],
      };
    }

    for (const file of files) {
      const extension = this.extensionOf(file.name);

      if (RAW_EXTENSIONS.has(extension)) {
        errors.push({
          filename: file.name,
          code: 'RAW_NOT_SUPPORTED',
          message: `Il formato RAW ${extension.toUpperCase()} non è supportato. Esporta la foto in JPEG o PNG.`,
        });
      } else if (!ALLOWED_EXTENSIONS.has(extension)) {
        errors.push({
          filename: file.name,
          code: 'UNSUPPORTED_FORMAT',
          message: 'Formato non supportato: sono accettati JPEG e PNG.',
        });
      } else if (file.size > MAX_FILE_BYTES) {
        errors.push({
          filename: file.name,
          code: 'FILE_TOO_LARGE',
          message: 'File oltre il limite di 25 MB.',
        });
      } else if (file.size === 0) {
        errors.push({
          filename: file.name,
          code: 'EMPTY_FILE',
          message: 'Il file è vuoto.',
        });
      } else {
        accepted.push(file);
      }
    }

    const acceptedBytes = accepted.reduce((total, file) => total + file.size, 0);

    if (acceptedBytes > MAX_BATCH_BYTES) {
      return {
        accepted: [],
        errors: [
          {
            filename: '-',
            code: 'BATCH_TOO_LARGE',
            message: 'La selezione supera 100 MB complessivi. Carica meno immagini alla volta.',
          },
        ],
      };
    }

    return { accepted, errors };
  }

  private extensionOf(filename: string): string {
    const dot = filename.lastIndexOf('.');
    return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
  }
}
