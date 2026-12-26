import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Tournaments DAG Engine E2E (SPEC-019..021)', () => {
  let app: INestApplication;
  let adminToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        identifier: process.env.ADMIN_EMAIL || 'admin@tamanaco.com',
        password: process.env.ADMIN_PASSWORD || 'Admin123!',
      });
    adminToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('rejects unauthenticated access to /tournaments with 401', async () => {
    await request(app.getHttpServer()).get('/tournaments').expect(401);
  });

  it('lists tournaments and resolves /tournaments/my-tournaments before :id', async () => {
    await request(app.getHttpServer())
      .get('/tournaments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });
});
