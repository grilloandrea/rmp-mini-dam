import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { downloadBlob } from '../../core/download';
import { apiErrorMessage } from '../../core/http-error';
import { LineListService } from '../../core/line-list.service';
import {
  STATUS_LABELS,
  type LineListImportResult,
  type Photo,
  type PhotoQuery,
  type PhotoStatus,
  type StatusFilter,
  type TagsResponse,
  type UploadBatchResult,
} from '../../core/models';
import { PhotoService } from '../../core/photo.service';
import { SessionService } from '../../core/session.service';
import { FilterBarComponent } from './filter-bar/filter-bar.component';
import { PhotoCardComponent } from './photo-card/photo-card.component';
import { PhotoDetailComponent } from './photo-detail/photo-detail.component';
import { UploadPanelComponent } from './upload-panel/upload-panel.component';

const PAGE_SIZE = 24;
const AI_POLL_MS = 4000;
const SEARCH_DEBOUNCE_MS = 300;
const NOTICE_TIMEOUT_MS = 6000;

interface Notice {
  tone: 'success' | 'error';
  text: string;
}

@Component({
  selector: 'app-dam',
  imports: [
    RouterLink,
    UploadPanelComponent,
    FilterBarComponent,
    PhotoCardComponent,
    PhotoDetailComponent,
  ],
  templateUrl: './dam.component.html',
  styleUrl: './dam.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DamComponent implements OnInit, OnDestroy {
  private readonly photosApi = inject(PhotoService);
  private readonly lineListApi = inject(LineListService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly user = this.session.user;
  protected readonly photos = signal<Photo[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly totalPages = signal(1);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tags = signal<TagsResponse>({
    colors: [],
    garments: [],
    backgrounds: [],
  });

  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly tagFilter = signal('');
  protected readonly searchInput = signal('');
  protected readonly appliedSearch = signal('');

  protected readonly selectedPhoto = signal<Photo | null>(null);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly importResult = signal<LineListImportResult | null>(null);
  protected readonly importing = signal(false);
  protected readonly exporting = signal(false);

  protected readonly pendingAiCount = computed(
    () =>
      this.photos().filter(
        (photo) => photo.aiStatus === 'PENDING' || photo.aiStatus === 'PROCESSING',
      ).length,
  );

  protected readonly activeFilterLabel = computed(() => {
    if (this.statusFilter() === 'ALL') {
      return 'Tutti';
    }

    return STATUS_LABELS[this.statusFilter() as PhotoStatus];
  });

  protected readonly skeletons = [1, 2, 3, 4, 5, 6, 7, 8];

  private requestId = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  ngOnInit(): void {
    this.loadTags();
    this.loadPhotos(true);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearTimer(this.searchTimer);
    this.clearPoll();
    this.clearTimer(this.noticeTimer);
  }

  loadPhotos(reset: boolean, silent = false): void {
    if (!reset && this.loadingMore()) {
      return;
    }

    const requestId = ++this.requestId;
    const page = reset ? 1 : this.page() + 1;

    if (reset) {
      if (!silent) {
        this.loading.set(true);
      }
    } else {
      this.loadingMore.set(true);
    }

    if (!silent) {
      this.error.set(null);
    }

    const query: PhotoQuery = { page, limit: PAGE_SIZE };

    if (this.statusFilter() !== 'ALL') {
      query.status = this.statusFilter() as PhotoStatus;
    }

    if (this.tagFilter()) {
      query.tag = this.tagFilter();
    }

    if (this.appliedSearch().trim()) {
      query.search = this.appliedSearch().trim();
    }

    this.photosApi.list(query).subscribe({
      next: (response) => {
        if (requestId !== this.requestId || this.destroyed) {
          return;
        }

        const items = reset ? response.items : [...this.photos(), ...response.items];

        this.photos.set(items);
        this.total.set(response.total);
        this.page.set(response.page);
        this.totalPages.set(response.totalPages);
        this.loading.set(false);
        this.loadingMore.set(false);
        this.syncSelected(items);
        this.scheduleAiPoll();
      },
      error: (error: unknown) => {
        if (requestId !== this.requestId || this.destroyed) {
          return;
        }

        this.loading.set(false);
        this.loadingMore.set(false);

        if (!silent) {
          this.error.set(apiErrorMessage(error, 'Impossibile caricare la galleria.'));
        }
      },
    });
  }

  loadMore(): void {
    if (!this.loadingMore() && this.page() < this.totalPages()) {
      this.loadPhotos(false);
    }
  }

  loadTags(): void {
    this.photosApi.tags().subscribe({
      next: (tags) => {
        if (!this.destroyed) {
          this.tags.set(tags);
        }
      },
      error: () => {
        // I filtri restano utilizzabili anche se il catalogo tag non risponde.
      },
    });
  }

  onStatusChange(status: StatusFilter): void {
    if (this.statusFilter() === status) {
      return;
    }

    this.statusFilter.set(status);
    this.loadPhotos(true);
  }

  onTagChange(tag: string): void {
    this.tagFilter.set(tag);
    this.loadPhotos(true);
  }

  /** Ricerca "in tempo reale" con debounce per non sovraccaricare l'API. */
  onSearchInput(value: string): void {
    this.searchInput.set(value);
    this.clearTimer(this.searchTimer);

    this.searchTimer = setTimeout(() => {
      this.appliedSearch.set(value.trim());
      this.loadPhotos(true);
    }, SEARCH_DEBOUNCE_MS);
  }

  resetFilters(): void {
    this.clearTimer(this.searchTimer);
    this.statusFilter.set('ALL');
    this.tagFilter.set('');
    this.searchInput.set('');
    this.appliedSearch.set('');
    this.loadPhotos(true);
  }

  openPhoto(photo: Photo): void {
    this.selectedPhoto.set(photo);
  }

  closePhoto(): void {
    this.selectedPhoto.set(null);
  }

  onPhotoUpdated(photo: Photo): void {
    this.selectedPhoto.set(photo);
    this.photos.update((items) => items.map((item) => (item.id === photo.id ? photo : item)));
    this.loadTags();
    this.loadPhotos(true, true);
  }

  onUploadDone(result: UploadBatchResult): void {
    const suffix = result.errors.length > 0 ? ` ${result.errors.length} file scartati.` : '';
    const aiSuffix = result.successCount > 0 ? ' Analisi AI avviata.' : '';
    this.showNotice(
      result.successCount > 0 ? 'success' : 'error',
      `${result.successCount} foto caricate.${suffix}${aiSuffix}`,
    );
    this.loadPhotos(true, true);
    this.loadTags();
  }

  onLineListSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.showNotice('error', 'Seleziona un file Line List in formato .xlsx.');
      return;
    }

    this.importing.set(true);
    this.importResult.set(null);

    this.lineListApi.import(file).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.importResult.set(result);
        this.showNotice(
          'success',
          `Line List importata: ${result.imported} righe, ${result.photosLinked} foto abbinate.`,
        );
        this.loadPhotos(true, true);
        this.loadTags();
      },
      error: (error: unknown) => {
        this.importing.set(false);
        this.showNotice(
          'error',
          apiErrorMessage(error, 'Importazione della Line List non riuscita.'),
        );
      },
    });
  }

  clearImportResult(): void {
    this.importResult.set(null);
  }

  exportCsv(): void {
    if (this.exporting()) {
      return;
    }

    this.exporting.set(true);

    const query: Omit<PhotoQuery, 'page' | 'limit'> = {};

    if (this.statusFilter() !== 'ALL') {
      query.status = this.statusFilter() as PhotoStatus;
    }

    if (this.tagFilter()) {
      query.tag = this.tagFilter();
    }

    if (this.appliedSearch().trim()) {
      query.search = this.appliedSearch().trim();
    }

    this.photosApi.exportCsv(query).subscribe({
      next: (blob) => {
        const date = new Date().toISOString().slice(0, 10);
        downloadBlob(blob, `rmp-foto-${date}.csv`);
        this.exporting.set(false);
        this.showNotice('success', 'CSV esportato con i filtri correnti.');
      },
      error: (error: unknown) => {
        this.exporting.set(false);
        this.showNotice('error', apiErrorMessage(error, 'Esportazione CSV non riuscita.'));
      },
    });
  }

  dismissNotice(): void {
    this.clearTimer(this.noticeTimer);
    this.notice.set(null);
  }

  dismissError(): void {
    this.error.set(null);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }

  private showNotice(tone: Notice['tone'], text: string): void {
    this.clearTimer(this.noticeTimer);
    this.notice.set({ tone, text });
    this.noticeTimer = setTimeout(() => this.notice.set(null), NOTICE_TIMEOUT_MS);
  }

  private syncSelected(items: Photo[]): void {
    const selected = this.selectedPhoto();

    if (!selected) {
      return;
    }

    const updated = items.find((photo) => photo.id === selected.id);

    if (updated && updated.updatedAt !== selected.updatedAt) {
      this.selectedPhoto.set(updated);
    }
  }

  /**
   * Polling leggero finché la pagina contiene foto in coda AI. Quando la
   * coda si svuota il timer non viene riprogrammato.
   */
  private scheduleAiPoll(): void {
    this.clearPoll();

    if (this.destroyed) {
      return;
    }

    const hasPending = this.photos().some(
      (photo) => photo.aiStatus === 'PENDING' || photo.aiStatus === 'PROCESSING',
    );

    if (!hasPending) {
      return;
    }

    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      this.loadTags();
      this.loadPhotos(true, true);
    }, AI_POLL_MS);
  }

  private clearPoll(): void {
    this.clearTimer(this.pollTimer);
    this.pollTimer = null;
  }

  private clearTimer(timer: ReturnType<typeof setTimeout> | null): void {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}
