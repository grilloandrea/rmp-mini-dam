import type { PhotoWithLineListItem } from './photo-response.js';
import { PHOTO_STATUS_LABELS } from './photo-response.js';

/** Serializzazione CSV compatibile con Excel italiano. */
export function escapeCsvCell(value: string | null | undefined): string {
  const text = value ?? '';

  if (/[;"\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }

  return text;
}

export function buildPhotosCsv(photos: PhotoWithLineListItem[]): string {
  const rows = [
    ['nome file', 'tag', 'descrizione', 'stato'],
    ...photos.map((photo) => {
      const tags = [
        photo.colorTag ? `colore: ${photo.colorTag}` : null,
        photo.garmentTag ? `capo: ${photo.garmentTag}` : null,
        photo.backgroundTag ? `sfondo: ${photo.backgroundTag}` : null,
      ]
        .filter(Boolean)
        .join(', ');

      return [
        photo.originalFilename,
        tags,
        photo.description,
        PHOTO_STATUS_LABELS[photo.status],
      ];
    }),
  ];

  return rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(';'))
    .join('\r\n');
}
