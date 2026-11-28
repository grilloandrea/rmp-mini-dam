import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { apiErrorMessage } from '../../../core/http-error';
import {
  AI_STATUS_LABELS,
  STATUS_LABELS,
  type Photo,
  type PhotoStatus,
} from '../../../core/models';
import { PhotoService } from '../../../core/photo.service';
import { AuthImageComponent } from '../../../shared/auth-image.component';

@Component({
  selector: 'app-photo-detail',
  imports: [DatePipe, AuthImageComponent],
  templateUrl: './photo-detail.component.html',
  styleUrl: './photo-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoDetailComponent implements OnInit, OnDestroy {
  readonly photo = input.required<Photo>();
  readonly updated = output<Photo>();
  readonly closed = output<void>();

  protected readonly local = signal<Photo | null>(null);
  protected readonly statusSaving = signal(false);
  protected readonly analyzing = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected readonly statuses: ReadonlyArray<PhotoStatus> = ['TO_REVIEW', 'APPROVED', 'REJECTED'];
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly aiLabels = AI_STATUS_LABELS;

  protected readonly tags = computed(() => {
    const tags = this.local()?.tags;

    if (!tags) {
      return [];
    }

    return [
      tags.color ? { label: 'Colore', value: tags.color } : null,
      tags.garment ? { label: 'Capo', value: tags.garment } : null,
      tags.background ? { label: 'Sfondo', value: tags.background } : null,
    ].filter((tag): tag is { label: string; value: string } => tag !== null);
  });

  protected readonly aiBusy = computed(
    () =>
      this.analyzing() ||
      this.local()?.aiStatus === 'PENDING' ||
      this.local()?.aiStatus === 'PROCESSING',
  );

  protected readonly aiStatusLabel = computed(() =>
    this.analyzing() ? 'AI in corso' : this.aiLabels[this.local()?.aiStatus ?? 'PENDING'],
  );

  protected readonly resolution = computed(() => {
    const photo = this.local();
    return photo ? `${photo.width} × ${photo.height} px` : '—';
  });

  private readonly photos = inject(PhotoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private previousBodyOverflow = '';

  constructor() {
    // Il pannello riceve aggiornamenti dal polling della galleria; la copia
    // locale evita che un refresh esterno sovrascriva un'azione in corso.
    effect(() => {
      const incoming = this.photo();
      untracked(() => this.local.set(incoming));
    });

    afterNextRender(() => {
      this.closeButton()?.nativeElement.focus();
    });
  }

  ngOnInit(): void {
    this.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.previousBodyOverflow;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  close(): void {
    this.closed.emit();
  }

  onStatus(status: PhotoStatus): void {
    const current = this.local();

    if (!current || current.status === status || this.statusSaving()) {
      return;
    }

    this.statusSaving.set(true);
    this.actionError.set(null);

    this.photos
      .updateStatus(current.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (photo) => {
          this.local.set(photo);
          this.statusSaving.set(false);
          this.updated.emit(photo);
        },
        error: (error: unknown) => {
          this.statusSaving.set(false);
          this.actionError.set(apiErrorMessage(error, 'Aggiornamento dello stato non riuscito.'));
        },
      });
  }

  onAnalyze(): void {
    const current = this.local();

    if (!current || this.analyzing()) {
      return;
    }

    this.analyzing.set(true);
    this.actionError.set(null);

    this.photos
      .analyze(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (photo) => {
          this.local.set(photo);
          this.analyzing.set(false);
          this.updated.emit(photo);
        },
        error: (error: unknown) => {
          this.analyzing.set(false);
          this.actionError.set(apiErrorMessage(error, 'Analisi AI non riuscita. Riprova.'));
        },
      });
  }

  formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }

    if (bytes >= 1024) {
      return `${Math.round(bytes / 1024)} KB`;
    }

    return `${bytes} B`;
  }

  display(value: string | null): string {
    return value?.trim() ? value : '—';
  }
}
