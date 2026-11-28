import type { LineListItem } from '../../generated/prisma/client.js';
import { buildAiPrompt } from './ai-prompt.js';

const catalogItem: LineListItem = {
  id: 'line-item-1',
  season: 'FW26',
  divisionDescription: 'WOMAN',
  styleCode: '8FHBQLI',
  colorCode: 'QLI',
  gender: 'WOMAN',
  emea: 'EU',
  styleName: 'Camicia in lino',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('buildAiPrompt', () => {
  it('include tutti i dati catalogo disponibili', () => {
    const prompt = buildAiPrompt({
      originalFilename: '8FHB_QLI_001.JPG',
      lineListItem: catalogItem,
    });

    expect(prompt).toContain('italiano');
    expect(prompt).toContain('Nome stile: Camicia in lino');
    expect(prompt).toContain('Genere: WOMAN');
    expect(prompt).toContain('Divisione: WOMAN');
    expect(prompt).toContain('Stagione: FW26');
    expect(prompt).toContain('Codice stile: 8FHBQLI');
    expect(prompt).toContain('Codice colore: QLI');
    expect(prompt).toContain('8FHB_QLI_001.JPG');
  });

  it('dichiara esplicitamente l’assenza del catalogo', () => {
    const prompt = buildAiPrompt({
      originalFilename: 'foto.jpg',
      lineListItem: null,
    });

    expect(prompt).toContain('Dati catalogo Line List: non disponibili.');
    expect(prompt).not.toContain('Nome stile:');
  });
});
