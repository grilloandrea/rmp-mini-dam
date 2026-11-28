import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AI_STATUS_LABELS, type Photo } from '../../../core/models';
import { AuthImageComponent } from '../../../shared/auth-image.component';

@Component({
  selector: 'app-photo-card',
  imports: [AuthImageComponent],
  templateUrl: './photo-card.component.html',
  styleUrl: './photo-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoCardComponent {
  readonly photo = input.required<Photo>();
  readonly open = output<Photo>();

  protected readonly tags = computed(() => {
    const tags = this.photo().tags;

    return [
      tags.color ? `colore: ${tags.color}` : null,
      tags.garment ? `capo: ${tags.garment}` : null,
      tags.background ? `sfondo: ${tags.background}` : null,
    ].filter((tag): tag is string => tag !== null);
  });

  protected readonly aiBusy = computed(
    () => this.photo().aiStatus === 'PENDING' || this.photo().aiStatus === 'PROCESSING',
  );

  protected readonly aiLabel = computed(() => AI_STATUS_LABELS[this.photo().aiStatus]);

  protected readonly sku = computed(() => {
    const photo = this.photo();

    if (!photo.styleCode) {
      return null;
    }

    return photo.colorCode ? `${photo.styleCode} · ${photo.colorCode}` : photo.styleCode;
  });

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.open.emit(this.photo());
    }
  }
}
