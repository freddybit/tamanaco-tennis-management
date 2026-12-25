import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

/**
 * Suite E2E completa de Auth & RBAC contra PostgreSQL aislado (DATABASE_URL_TEST / docker-compose.test.yml).
 * Ejecutar previo: node .agents/scripts/init-test-db.js
 */
describe('Auth & RBAC API (e2e - SPEC-013 & SPEC-014)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let adminProfileKey: number;
  let staffToken: string;
  let playerToken: string;
  let createdPlayerId: number | null = null;
  const suffix = Date.now();
  const staffEmail = `staff.${suffix}@tamanaco.test`;
  const playerEmail = `player.${suffix}@tamanaco.test`;
  const playerDoc = `29${String(suffix).slice(-6)}`;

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
  });

  afterAll(async () => {
    if (createdPlayerId && adminToken) {
      await request(app.getHttpServer())
        .delete(`/players/${createdPlayerId}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    await app.close();
  });

  it('SPEC-013: logs in bootstrapped ADMIN by email and returns JWT + /auth/me', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        identifier: process.env.ADMIN_EMAIL!.toUpperCase(),
        password: process.env.ADMIN_PASSWORD,
      })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user.roles).toContain('ADMIN');
    expect(loginRes.body.user.permissions).toContain('backoffice:access');
    expect(loginRes.body.user.hashPassword).toBeUndefined();

    adminToken = loginRes.body.accessToken as string;
    adminProfileKey = loginRes.body.user.profileKey as number;

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(meRes.body.profileKey).toBe(adminProfileKey);
    expect(meRes.body.roles).toContain('ADMIN');
  });

  it('SPEC-013: returns uniform 401 on wrong credentials', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        identifier: process.env.ADMIN_EMAIL,
        password: 'WrongPassword!',
      })
      .expect(401);
  });

  it('SPEC-014: lists 3 seeded roles (ADMIN, STAFF, PLAYER) and creates STAFF account without Player', async () => {
    const rolesRes = await request(app.getHttpServer())
      .get('/accounts/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const roleNames = (rolesRes.body as Array<{ roleName: string }>).map((r) => r.roleName);
    expect(roleNames).toEqual(expect.arrayContaining(['ADMIN', 'STAFF', 'PLAYER']));

    const createStaffRes = await request(app.getHttpServer())
      .post('/accounts/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: staffEmail,
        password: 'StaffPass123!',
        roleNames: ['STAFF'],
      })
      .expect(201);

    expect(createStaffRes.body.playerKey).toBeNull();
    expect(createStaffRes.body.roles).toEqual(['STAFF']);

    const staffLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: staffEmail, password: 'StaffPass123!' })
      .expect(200);

    staffToken = staffLogin.body.accessToken as string;
  });

  it('SPEC-014: enforces granular STAFF permissions (200 on players/payments read, 403 on accounts & payment write)', async () => {
    await request(app.getHttpServer())
      .get('/players')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/payments')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/accounts/profiles')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({})
      .expect(403);
  });

  it('SPEC-013 & SPEC-014: activates PLAYER account, allows login by docNumber and self-read only', async () => {
    const playerRes = await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Sofia',
        firstLastname: 'Rbac',
        sex: 'F',
        place_placeKey: 2,
        emails: [{ address: playerEmail }],
        identityDocuments: { type: 'V', docNumber: playerDoc },
      })
      .expect(201);

    createdPlayerId = playerRes.body.profileKey as number;

    await request(app.getHttpServer())
      .post('/accounts/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playerKey: createdPlayerId,
        password: 'PlayerPass123!',
      })
      .expect(201);

    // Duplicate activation returns 409 Conflict
    await request(app.getHttpServer())
      .post('/accounts/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playerKey: createdPlayerId,
        password: 'PlayerPass123!',
      })
      .expect(409);

    // Login by cédula (IdentityDocument.docNumber)
    const loginByDoc = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: playerDoc, password: 'PlayerPass123!' })
      .expect(200);

    playerToken = loginByDoc.body.accessToken as string;
    expect(loginByDoc.body.user.roles).toEqual(['PLAYER']);
    expect(loginByDoc.body.user.playerKey).toBe(createdPlayerId);

    // Self-read allowed
    await request(app.getHttpServer())
      .get(`/players/${createdPlayerId}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);

    // Other player or full list blocked with 403
    await request(app.getHttpServer())
      .get(`/players/${createdPlayerId + 9999}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/players')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(403);
  });

  it('SPEC-014: prevents removing ADMIN role from the last administrator (anti-lockout)', async () => {
    await request(app.getHttpServer())
      .put(`/accounts/profiles/${adminProfileKey}/roles`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roleNames: ['STAFF'] })
      .expect(400);
  });
});
