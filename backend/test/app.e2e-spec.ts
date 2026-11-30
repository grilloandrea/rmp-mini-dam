import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('R.M.P API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  it('espone il health check pubblico', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe('ok');
        expect(body.database).toBe('up');
      });
  });

  it('protegge le rotte non pubbliche', () => {
    return request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('rifiuta credenziali demo errate', () => {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'demo@rmpsrl.it', password: 'password-sbagliata' })
      .expect(401);
  });

  it('espone la configurazione demo solo fuori produzione', () => {
    return request(app.getHttpServer())
      .get('/api/auth/config')
      .expect(200)
      .expect(({ body }) => {
        expect(body.demoEnabled).toBe(true);
      });
  });

  it('espone le credenziali demo solo fuori produzione', () => {
    return request(app.getHttpServer())
      .get('/api/auth/demo')
      .expect(200)
      .expect(({ body }) => {
        expect(body.email).toContain('@');
        expect(typeof body.password).toBe('string');
        expect(body.password.length).toBeGreaterThan(0);
      });
  });

  afterAll(async () => {
    await app.close();
  });
});
