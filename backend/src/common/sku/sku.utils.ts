import { basename } from 'node:path';

export interface SkuMatch {
  styleCode: string;
  colorCode: string;
}

/** Normalizza codici Excel e parti del filename nello stesso modo. */
export function normalizeSkuCode(value: string): string {
  return value.trim().toUpperCase().replaceAll(/\s+/g, '');
}

/**
 * Estrae lo SKU dal pattern `<part1>_<part2>_...`.
 * Esempio: `8FHB_QLI_IMG_1211.JPG` -> style `8FHBQLI`, color `QLI`.
 * Un nome non conforme non è un errore: la foto resta senza abbinamento.
 */
export function extractSkuFromFilename(filename: string): SkuMatch | null {
  const fileName = basename(filename.replaceAll('\\', '/'));
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const parts = baseName.split('_');

  if (parts.length < 2) {
    return null;
  }

  const part1 = normalizeSkuCode(parts[0] ?? '');
  const part2 = normalizeSkuCode(parts[1] ?? '');

  if (!part1 || !part2) {
    return null;
  }

  return {
    styleCode: `${part1}${part2}`,
    colorCode: part2,
  };
}
