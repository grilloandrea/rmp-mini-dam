import { describe, expect, it } from 'vitest';
import { buildPhotosCsv, escapeCsvCell } from './photos.csv.js';
import type { PhotoWithLineListItem } from './photo-response.js';

describe('CSV foto', () => {
  it('esegue escaping di separatore, virgolette e newline', () => {
    expect(escapeCsvCell('maglia; blu')).toBe('"maglia; blu"');
    expect(escapeCsvCell('lino "estivo"')).toBe('"lino ""estivo"""');
    expect(escapeCsvCell('riga 1\nriga 2')).toBe('"riga 1\nriga 2"');
  });

  it('genera le colonne richieste con stato italiano e separatore ;', () => {
    const photo = {
      originalFilename: '8FHB_QLI_IMG_1.JPG',
      colorTag: 'blu',
      garmentTag: 'camicia',
      backgroundTag: 'studio',
      description: 'Camicia in lino; vestibilità ampia',
      status: 'APPROVED',
    } as PhotoWithLineListItem;

    expect(buildPhotosCsv([photo])).toBe(
      'nome file;tag;descrizione;stato\r\n' +
        '8FHB_QLI_IMG_1.JPG;colore: blu, capo: camicia, sfondo: studio;"Camicia in lino; vestibilità ampia";Approvata',
    );
  });
});
