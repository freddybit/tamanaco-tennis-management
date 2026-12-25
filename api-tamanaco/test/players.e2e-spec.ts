import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

/**
 * Suite E2E completa de Players contra PostgreSQL aislado (DATABASE_URL_TEST / docker-compose.test.yml).
 * Ejecutar previo: node .agents/scripts/init-test-db.js
 */
describe('Players API (e2e - SPEC-001 to SPEC-006 + SPEC-014 RBAC)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let createdPlayerId: number | null = null;
  const uniqueEmail = `e2e.player.${Date.now()}@tamanaco.test`;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'e2e-test-jwt-secret-key';
    process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'e2e.admin@tamanaco.test';
    process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminE2ePass123!';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        identifier: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      })
      .expect(200);

    adminToken = loginRes.body.accessToken as string;
  });

  afterAll(async () => {
    if (createdPlayerId && adminToken) {
      await request(app.getHttpServer())
        .delete(`/players/${createdPlayerId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    await app.close();
  });

  it('SPEC-014: rejects unauthenticated GET /players with 401', async () => {
    await request(app.getHttpServer()).get('/players').expect(401);
  });

  it('SPEC-003: POST /players returns 400 on invalid DTO before touching DB', async () => {
    await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: '',
        sex: 'M',
        birthday: 'invalid-date',
        emails: [{ address: 'bad-email' }],
      })
      .expect(400);
  });

  it('SPEC-001 & SPEC-002: POST /players creates player with Account and initial PlayerStatus', async () => {
    const res = await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Carlos',
        firstLastname: 'Prueba',
        sex: 'M',
        place_placeKey: 2,
        emails: [{ address: uniqueEmail }],
        phones: [{ areaCode: '+58', operatorCode: '414', phoneNumber: '1234567' }],
        identityDocuments: { type: 'V', docNumber: '20111222' },
      })
      .expect(201);

    expect(res.body.profileKey).toBeDefined();
    createdPlayerId = res.body.profileKey;
  });

  it('SPEC-003: POST /players returns 409 Conflict on duplicate email', async () => {
    await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Duplicado',
        firstLastname: 'Email',
        sex: 'F',
        place_placeKey: 2,
        emails: [{ address: uniqueEmail }],
      })
      .expect(409);
  });

  it('SPEC-006: GET /players/details and GET /players/:id include account and playerStatus', async () => {
    const listRes = await request(app.getHttpServer())
      .get('/players/details')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const match = (listRes.body as Array<Record<string, unknown>>).find(
      (p) => p.profileKey === createdPlayerId,
    );
    expect(match).toBeDefined();
    expect(match?.account).toBeDefined();
    expect(Array.isArray(match?.playerStatus)).toBe(true);

    const detailRes = await request(app.getHttpServer())
      .get(`/players/${createdPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(detailRes.body.account).toBeDefined();
    expect(detailRes.body.playerStatus?.[0]?.status?.statusName).toBe('Al día');
  });

  it('SPEC-004: PATCH /players/:id updates sex and returns updated player', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/players/${createdPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sex: 'F' })
      .expect(200);

    expect(res.body.sex).toBe('F');
  });

  it('SPEC-005: DELETE /players/:id deletes player and returns 404 on second delete', async () => {
    await request(app.getHttpServer())
      .delete(`/players/${createdPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/players/${createdPlayerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    createdPlayerId = null;
  });
});
