import { describe, expect, it } from 'vitest';
import { extractSkuFromFilename, normalizeSkuCode } from './sku.utils.js';

describe('SKU utils', () => {
  it('estrae style e color dal nome file', () => {
    expect(extractSkuFromFilename('8FHB_QLI_IMG_1211.jpg')).toEqual({
      styleCode: '8FHBQLI',
      colorCode: 'QLI',
    });
  });

  it('gestisce estensioni e spazi in modo case-insensitive', () => {
    expect(extractSkuFromFilename(' 8fhb_qli_IMG_1.JPG ')).toEqual({
      styleCode: '8FHBQLI',
      colorCode: 'QLI',
    });
  });

  it('restituisce null per nomi privi delle due parti utili', () => {
    expect(extractSkuFromFilename('foto-singola.jpg')).toBeNull();
    expect(extractSkuFromFilename('8FHB__IMG_1211.jpg')).toBeNull();
  });

  it('normalizza i codici provenienti dalla Line List', () => {
    expect(normalizeSkuCode(' 8fhb qli ')).toBe('8FHBQLI');
  });
});
