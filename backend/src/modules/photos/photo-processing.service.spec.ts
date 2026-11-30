import sharp from 'sharp';
import { PhotoProcessingService } from './photo-processing.service.js';
import { PhotoUploadError } from './photo-upload.error.js';

describe('PhotoProcessingService', () => {
  const service = new PhotoProcessingService();

  it('elabora un’immagine priva di EXIF senza invalidarla', async () => {
    const buffer = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: '#3d4435',
      },
    })
      .jpeg()
      .toBuffer();

    const result = await service.process(buffer);

    expect(result.width).toBe(120);
    expect(result.height).toBe(80);
    expect(result.takenAt).toBeNull();
    expect(result.cameraModel).toBeNull();
    expect(result.thumbnail.length).toBeGreaterThan(0);
  });

  it('rifiuta un file che non è un’immagine valida', async () => {
    await expect(
      service.process(Buffer.from('non è un jpeg')),
    ).rejects.toBeInstanceOf(PhotoUploadError);
  });
});
