import { NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import type { PhotoWithLineListItem } from '../photos/photo-response.js';
import { AiAnalysisService } from './ai-analysis.service.js';
import { AiAnalysisError } from './ai.types.js';

function buildPhoto(
  overrides: Partial<PhotoWithLineListItem> = {},
): PhotoWithLineListItem {
  return {
    id: 'photo-1',
    originalFilename: '8FHB_QLI_001.JPG',
    storageKey: 'originals/photo-1.jpg',
    thumbnailKey: 'thumbnails/photo-1.webp',
    mimeType: 'image/jpeg',
    sizeBytes: 1024,
    width: 800,
    height: 1200,
    takenAt: null,
    cameraModel: null,
    status: 'TO_REVIEW',
    colorTag: null,
    garmentTag: null,
    backgroundTag: null,
    description: null,
    aiStatus: 'PENDING',
    aiError: null,
    styleCode: null,
    colorCode: null,
    lineListItemId: null,
    lineListItem: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('AiAnalysisService', () => {
  const photo = buildPhoto();
  const prisma = {
    photo: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
  const storage = { get: vi.fn() };
  const gemini = { analyze: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.photo.findUnique.mockResolvedValue(photo);
    prisma.photo.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        ...photo,
        ...data,
      }),
    );
    storage.get.mockResolvedValue(Buffer.from('immagine-non-decodificabile'));
  });

  function createService(): AiAnalysisService {
    return new AiAnalysisService(
      prisma as never,
      storage as never,
      gemini as never,
    );
  }

  it('salva tag e descrizione quando Gemini risponde correttamente', async () => {
    gemini.analyze.mockResolvedValue({
      colore: 'blu navy',
      tipoCapo: 'camicia',
      sfondo: 'studio fotografico',
      descrizione: 'Camicia in lino dal taglio morbido.',
    });

    const outcome = await createService().analyze('photo-1');

    expect(outcome.status).toBe('READY');
    expect(outcome.error).toBeNull();
    expect(outcome.photo).toMatchObject({
      colorTag: 'blu navy',
      garmentTag: 'camicia',
      backgroundTag: 'studio fotografico',
      description: 'Camicia in lino dal taglio morbido.',
      aiStatus: 'READY',
      aiError: null,
    });

    expect(prisma.photo.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'photo-1' },
        data: { aiStatus: 'PROCESSING', aiError: null },
      }),
    );
    expect(gemini.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ buffer: expect.any(Buffer) }),
      expect.objectContaining({
        originalFilename: '8FHB_QLI_001.JPG',
        lineListItem: null,
      }),
    );
  });

  it('segnala FAILED senza perdere la foto quando Gemini va in rate-limit', async () => {
    gemini.analyze.mockRejectedValue(
      new AiAnalysisError('RATE_LIMITED', 'Troppe richieste'),
    );

    const outcome = await createService().analyze('photo-1');

    expect(outcome.status).toBe('FAILED');
    expect(outcome.error).toContain('Limite di richieste Gemini');

    expect(prisma.photo.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'photo-1' },
        data: {
          aiStatus: 'FAILED',
          aiError: expect.stringContaining('Limite di richieste Gemini'),
        },
      }),
    );
  });

  it.each([
    ['QUOTA_EXHAUSTED', 'Quota Gemini esaurita'],
    ['RESPONSE_TRUNCATED', 'Risposta AI troncata'],
    ['OVERLOADED', 'Modello Gemini sovraccarico'],
  ] as const)('distingue l’errore %s', async (code, expectedMessage) => {
    gemini.analyze.mockRejectedValue(
      new AiAnalysisError(code, 'Dettaglio tecnico'),
    );

    const outcome = await createService().analyze('photo-1');

    expect(outcome.status).toBe('FAILED');
    expect(outcome.error).toContain(expectedMessage);
  });

  it('restituisce 404 per una foto inesistente', async () => {
    prisma.photo.findUnique.mockResolvedValue(null);

    await expect(createService().analyze('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.photo.update).not.toHaveBeenCalled();
  });
});
