import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { MAX_UPLOAD_BYTES } from '../src/common/multipart/multipart-parser.service.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { StorageService } from '../src/modules/storage/storage.service.js';

const STYLE_AFTER_PHOTO = 'TST9QLI';
const STYLE_BEFORE_PHOTO = 'TST8QLI';
const COLOR = 'QLI';

describe('Flusso foto, EXIF, matching e CSV (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let prisma: PrismaService;
  let storage: StorageService;
  let firstPhotoId: string;
  let secondPhotoId: string;
  let thirdPhotoId: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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
  });

  afterAll(async () => {
    if (app && prisma) {
      const photos = await prisma.photo.findMany({
        where: {
          OR: [
            { originalFilename: { startsWith: 'TST9_' } },
            { originalFilename: { startsWith: 'TST8_' } },
            { originalFilename: { startsWith: 'BAD_' } },
          ],
        },
        select: { storageKey: true, thumbnailKey: true },
      });

      await Promise.all(
        photos.flatMap((photo) => [
          storage.delete(photo.storageKey).catch(() => undefined),
          storage.delete(photo.thumbnailKey).catch(() => undefined),
        ]),
      );

      await prisma.photo.deleteMany({
        where: {
          OR: [
            { originalFilename: { startsWith: 'TST9_' } },
            { originalFilename: { startsWith: 'TST8_' } },
            { originalFilename: { startsWith: 'BAD_' } },
          ],
        },
      });
      await prisma.lineListItem.deleteMany({
        where: { styleCode: { in: [STYLE_AFTER_PHOTO, STYLE_BEFORE_PHOTO] } },
      });
    }

    await app?.close();
  });

  it('importa i file validi e restituisce errori dettagliati per gli altri', async () => {
    const jpeg = await sharp({
      create: {
        width: 800,
        height: 1200,
        channels: 3,
        background: '#ddd8cf',
      },
    })
      .jpeg({ quality: 90 })
      .withExif({
        IFD0: { Make: 'Canon', Model: 'EOS R5' },
        IFD2: { DateTimeOriginal: '2026:11:28 10:15:00' },
      })
      .toBuffer();

    const png = await sharp({
      create: {
        width: 600,
        height: 900,
        channels: 3,
        background: '#3d4435',
      },
    })
      .png()
      .toBuffer();

    const response = await request(app.getHttpServer())
      .post('/api/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('files', jpeg, {
        filename: 'TST9_QLI_IMG_9001.JPG',
        contentType: 'image/jpeg',
      })
      .attach('files', png, {
        filename: 'TST9_QLI_IMG_9002.PNG',
        contentType: 'image/png',
      })
      .attach('files', Buffer.from('raw-canon'), {
        filename: 'BAD_QLI_RAW_9003.CR2',
        contentType: 'application/octet-stream',
      })
      .attach('files', Buffer.from('not-an-image'), {
        filename: 'BAD_QLI_CORROTTA_9004.jpg',
        contentType: 'image/jpeg',
      })
      .attach('files', Buffer.alloc(MAX_UPLOAD_BYTES + 1), {
        filename: 'BAD_QLI_GRANDE_9005.jpg',
        contentType: 'image/jpeg',
      })
      .expect(200);

    expect(response.body.successCount).toBe(2);
    expect(response.body.errorCount).toBe(3);
    expect(response.body.uploaded[1].originalFilename).toBe(
      'TST9_QLI_IMG_9002.PNG',
    );
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          filename: 'BAD_QLI_RAW_9003.CR2',
          code: 'RAW_NOT_SUPPORTED',
        }),
        expect.objectContaining({
          filename: 'BAD_QLI_CORROTTA_9004.jpg',
          code: 'INVALID_IMAGE',
        }),
        expect.objectContaining({
          filename: 'BAD_QLI_GRANDE_9005.jpg',
          code: 'FILE_TOO_LARGE',
        }),
      ]),
    );

    firstPhotoId = response.body.uploaded[0].id as string;
    secondPhotoId = response.body.uploaded[1].id as string;
    const firstPhoto = response.body.uploaded[0];
    const secondPhoto = response.body.uploaded[1];

    expect(firstPhoto.originalFilename).toBe('TST9_QLI_IMG_9001.JPG');
    expect(firstPhoto.width).toBe(800);
    expect(firstPhoto.height).toBe(1200);
    expect(firstPhoto.cameraModel).toBe('Canon EOS R5');
    expect(firstPhoto.takenAt).toBeTruthy();
    expect(firstPhoto.styleCode).toBe(STYLE_AFTER_PHOTO);
    expect(firstPhoto.colorCode).toBe(COLOR);
    expect(firstPhoto.lineListItem).toBeNull();
    expect(secondPhoto.width).toBe(600);
    expect(secondPhoto.height).toBe(900);
    expect(secondPhoto.takenAt).toBeNull();
    expect(secondPhoto.cameraModel).toBeNull();
    expect(secondPhoto.lineListItem).toBeNull();

    const thumbnail = await request(app.getHttpServer())
      .get(`/api/photos/${firstPhotoId}/file/thumbnail`)
      .set('Authorization', `Bearer ${token}`)
      .expect('Content-Type', /image\/webp/)
      .expect(200);

    const thumbnailMetadata = await sharp(thumbnail.body as Buffer).metadata();
    expect(thumbnailMetadata.width).toBe(400);
  });

  it('collega le foto esistenti importando la Line List (Excel dopo foto)', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('CHECK LIST');
    sheet.addRow([
      'season',
      'division description',
      'style code',
      'color code',
      'gender',
      'EMEA',
      'style name',
      'colonna ignorata',
    ]);
    sheet.addRow([
      'FW26',
      'WOMAN',
      STYLE_AFTER_PHOTO,
      COLOR,
      'WOMAN',
      'EU',
      'Camicia in lino',
      'ignorata',
    ]);
    sheet.addRow([
      'FW26',
      'WOMAN',
      STYLE_BEFORE_PHOTO,
      COLOR,
      'WOMAN',
      'EU',
      'Pantalone in lana',
      'ignorata',
    ]);

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const response = await request(app.getHttpServer())
      .post('/api/line-list/import')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', buffer, {
        filename: 'CHECK LIST.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(200);

    expect(response.body.created).toBe(2);
    expect(response.body.photosLinked).toBe(2);

    const detail = await request(app.getHttpServer())
      .get(`/api/photos/${firstPhotoId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(detail.body.lineListItem.styleName).toBe('Camicia in lino');

    const secondDetail = await request(app.getHttpServer())
      .get(`/api/photos/${secondPhotoId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(secondDetail.body.lineListItem.styleName).toBe('Camicia in lino');
  });

  it('collega una nuova foto a una Line List già importata (foto dopo Excel)', async () => {
    const jpeg = await sharp({
      create: {
        width: 700,
        height: 1000,
        channels: 3,
        background: '#f4f3ef',
      },
    })
      .jpeg()
      .toBuffer();

    const response = await request(app.getHttpServer())
      .post('/api/photos/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('files', jpeg, {
        filename: 'TST8_QLI_IMG_9003.JPG',
        contentType: 'image/jpeg',
      })
      .expect(200);

    expect(response.body.successCount).toBe(1);
    thirdPhotoId = response.body.uploaded[0].id as string;
    expect(response.body.uploaded[0].lineListItem.styleName).toBe(
      'Pantalone in lana',
    );

    await request(app.getHttpServer())
      .get(`/api/photos/${thirdPhotoId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.lineListItem.styleCode).toBe(STYLE_BEFORE_PHOTO);
        expect(body.lineListItem.divisionDescription).toBe('WOMAN');
      });
  });

  it('rifiuta un file Excel non valido con 400', async () => {
    await request(app.getHttpServer())
      .post('/api/line-list/import')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('non-importare'), {
        filename: 'CHECK LIST.xlsx',
      })
      .expect(400);
  });

  it('aggiorna lo stato e applica i filtri combinati', async () => {
    await request(app.getHttpServer())
      .patch(`/api/photos/${firstPhotoId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'Approvata' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('APPROVED');
        expect(body.statusLabel).toBe('Approvata');
      });

    await request(app.getHttpServer())
      .get('/api/photos?status=APPROVED&search=TST9')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.total).toBe(1);
        expect(body.items[0].id).toBe(firstPhotoId);
      });
  });

  it('esporta CSV con BOM UTF-8, separatore ; e stato italiano', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/photos/export.csv?status=APPROVED')
      .set('Authorization', `Bearer ${token}`)
      .expect('Content-Type', /text\/csv/)
      .expect(200);

    const text = response.text;
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain(
      'nome file;tag;descrizione;stato\r\nTST9_QLI_IMG_9001.JPG;;;Approvata',
    );
  });
});
