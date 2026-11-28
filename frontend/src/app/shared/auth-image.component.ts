import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { PhotoService, type ImageVariant } from '../core/photo.service';

/**
 * Le immagini non sono pubbliche: ogni src viene caricato via HttpClient
 * (quindi con JWT) e trasformato in un object URL revocato alla distruzione.
 */
@Component({
  selector: 'app-auth-image',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <div class="fallback" role="img" [attr.aria-label]="alt()">Immagine non disponibile</div>
    } @else if (src()) {
      <img
        [src]="src()"
        [alt]="alt()"
        [style.object-fit]="fit()"
        [attr.loading]="variant() === 'thumbnail' ? 'lazy' : 'eager'"
        decoding="async"
      />
    } @else {
      <div class="skeleton" aria-hidden="true"></div>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--sand, #f4f3ef);
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
    }

    .skeleton {
      width: 100%;
      height: 100%;
      background: linear-gradient(100deg, #ebe9e2 30%, #f7f6f2 50%, #ebe9e2 70%);
      background-size: 200% 100%;
      animation: shimmer 1.4s ease-in-out infinite;
    }

    .fallback {
      display: grid;
      place-items: center;
      height: 100%;
      padding: 16px;
      color: var(--muted, #777a70);
      font-size: 10px;
      letter-spacing: 0.12em;
      text-align: center;
      text-transform: uppercase;
    }

    @keyframes shimmer {
      from {
        background-position: 200% 0;
      }
      to {
        background-position: -200% 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .skeleton {
        animation: none;
      }
    }
  `,
})
export class AuthImageComponent {
  readonly photoId = input.required<string>();
  readonly variant = input<ImageVariant>('thumbnail');
  readonly alt = input('');
  readonly fit = input<'cover' | 'contain'>('cover');

  protected readonly src = signal<string | null>(null);
  protected readonly failed = signal(false);

  private readonly photos = inject(PhotoService);
  private objectUrl: string | null = null;

  constructor() {
    effect((onCleanup) => {
      const photoId = this.photoId();
      const variant = this.variant();
      let disposed = false;

      this.release();
      this.src.set(null);
      this.failed.set(false);

      const subscription = this.photos.loadImage(photoId, variant).subscribe({
        next: (blob) => {
          if (disposed) {
            return;
          }

          this.objectUrl = URL.createObjectURL(blob);
          this.src.set(this.objectUrl);
        },
        error: () => {
          if (!disposed) {
            this.failed.set(true);
          }
        },
      });

      onCleanup(() => {
        disposed = true;
        subscription.unsubscribe();
        this.release();
      });
    });
  }

  private release(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
