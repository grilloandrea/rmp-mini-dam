import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { GeminiService } from '../src/modules/ai/gemini.service.js';
import { StorageService } from '../src/modules/storage/storage.service.js';

const PREFIX = 'AIX_';

// Garantisce che la coda AI non lanci chiamate automatiche durante i test.
process.env.NODE_ENV = 'test';

describe('Analisi AI di una foto (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let prisma: PrismaService;
  let storage: StorageService;
  let photoId: string;
  const analyze = vi.fn();

  beforeAll(async () => {
    analyze.mockResolvedValue({
      colore: 'blu navy',
      tipoCapo: 'camicia',
      sfondo: 'studio fotografico',
      descrizione:
        'Camicia in lino dal taglio morbido, ideale per il daily wear.',
    });

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GeminiService)
      .useValue({
        isConfigured: true,
        modelName: 'gemini-fake',
        analyze,
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();

    prisma = app.get(PrismaService);
    storage = app.get(StorageService);

    const config = app.get(ConfigService);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: config.getOrThrow('DEMO_EMAIL'),
        password: config.getOrThrow('DEMO_PASSWORD'),
      })
      .expect(200);

    token = login.body.accessToken as string;

    const jpeg = await sharp({
      create: {
        width: 640,
        height: 960,
        channels: 3,
        background: '#3d4435',
      },
    })
      .jpeg()
      .toBuffer();

    const upload = await request(app.getHttpServer())
      .post('/api/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('files', jpeg, {
        filename: `${PREFIX}QLI_001.JPG`,
        contentType: 'image/jpeg',
      })
      .expect(200);

    photoId = upload.body.uploaded[0].id as string;
    expect(upload.body.uploaded[0].aiStatus).toBe('PENDING');
  });

  afterAll(async () => {
    if (app && prisma) {
      const photos = await prisma.photo.findMany({
        where: { originalFilename: { startsWith: PREFIX } },
        select: { storageKey: true, thumbnailKey: true },
      });

      await Promise.all(
        photos.flatMap((photo) => [
          storage.delete(photo.storageKey).catch(() => undefined),
          storage.delete(photo.thumbnailKey).catch(() => undefined),
        ]),
      );

      await prisma.photo.deleteMany({
        where: { originalFilename: { startsWith: PREFIX } },
      });
    }

    await app?.close();
  });

  it('rigenera tag e descrizione tramite POST /photos/:id/analyze', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/photos/${photoId}/analyze`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.aiStatus).toBe('READY');
    expect(response.body.aiError).toBeNull();
    expect(response.body.tags).toEqual({
      color: 'blu navy',
      garment: 'camicia',
      background: 'studio fotografico',
    });
    expect(response.body.description).toContain('Camicia in lino');

    expect(analyze).toHaveBeenCalledTimes(1);
    expect(analyze).toHaveBeenCalledWith(
      expect.objectContaining({ buffer: expect.any(Buffer) }),
      expect.objectContaining({
        originalFilename: `${PREFIX}QLI_001.JPG`,
      }),
    );
  });

  it('mantiene i dati salvati nel dettaglio foto', async () => {
    await request(app.getHttpServer())
      .get(`/api/photos/${photoId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.tags.color).toBe('blu navy');
        expect(body.aiStatus).toBe('READY');
      });
  });
});
