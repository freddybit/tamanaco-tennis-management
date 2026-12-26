import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

/**
 * Suite E2E completa del Módulo de Pagos / Finanzas contra PostgreSQL aislado
 * (DATABASE_URL_TEST / docker-compose.test.yml).
 * Ejecutar previo: node .agents/scripts/init-test-db.js
 */
describe('Payments & Finances API (e2e - SPEC-016 & SPEC-017)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let staffToken: string;
  let playerToken: string;
  let playerKey: number;
  let accountKey: number;
  let productKey: number;
  let zelleMethodKey: number;
  const suffix = Date.now();
  const staffEmail = `fin.staff.${suffix}@tamanaco.test`;
  const playerEmail = `fin.player.${suffix}@tamanaco.test`;
  const playerDoc = `28${String(suffix).slice(-6)}`;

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

    const adminLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        identifier: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      })
      .expect(200);
    adminToken = adminLogin.body.accessToken as string;

    await request(app.getHttpServer())
      .post('/accounts/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: staffEmail,
        password: 'StaffPass123!',
        roleNames: ['STAFF'],
      })
      .expect(201);

    const staffLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: staffEmail, password: 'StaffPass123!' })
      .expect(200);
    staffToken = staffLogin.body.accessToken as string;

    const playerRes = await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Rafael',
        firstLastname: 'Finanzas',
        sex: 'M',
        place_placeKey: 2,
        emails: [{ address: playerEmail }],
        identityDocuments: { type: 'V', docNumber: playerDoc },
      })
      .expect(201);
    playerKey = playerRes.body.profileKey as number;
    accountKey = playerRes.body.account.accountKey as number;

    await request(app.getHttpServer())
      .post('/accounts/profiles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        playerKey,
        password: 'PlayerPass123!',
      })
      .expect(201);

    const playerLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: playerDoc, password: 'PlayerPass123!' })
      .expect(200);
    playerToken = playerLogin.body.accessToken as string;
  });

  afterAll(async () => {
    if (playerKey && adminToken) {
      await request(app.getHttpServer())
        .delete(`/players/${playerKey}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    if (productKey && adminToken) {
      await request(app.getHttpServer())
        .delete(`/products/${productKey}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
    await app.close();
  });

  it('SPEC-016: exposes seeded payment methods and enforces uniqueness (409)', async () => {
    const methodsRes = await request(app.getHttpServer())
      .get('/payment-methods')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const zelle = (methodsRes.body as Array<{ payMetKey: number; typeMethod: string }>).find(
      (m) => m.typeMethod === 'Zelle',
    );
    expect(zelle).toBeDefined();
    zelleMethodKey = zelle!.payMetKey;

    await request(app.getHttpServer())
      .post('/payment-methods')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ typeMethod: 'Zelle' })
      .expect(409);
  });

  it('SPEC-016: validates Product CRUD and ParseIntPipe (400/404)', async () => {
    await request(app.getHttpServer())
      .get('/products/abc')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productDescription: 'Invalid', productPrice: -10 })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productDescription: `Cancha E2E ${suffix}`, productPrice: 20 })
      .expect(201);
    productKey = created.body.productKey as number;

    await request(app.getHttpServer())
      .patch(`/products/${productKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productPrice: 25 })
      .expect(200);

    await request(app.getHttpServer())
      .get('/products/999999')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('SPEC-016: enforces STAFF read-only and PLAYER self-only access', async () => {
    await request(app.getHttpServer())
      .get('/finances/summary')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/finances/accounts/${accountKey}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ creditLimit: 50 })
      .expect(403);

    await request(app.getHttpServer())
      .get('/finances/my-account')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/finances/accounts/player/${playerKey + 999}`)
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(403);
  });

  it('SPEC-017: creates charge with overridden price, pays with surplus, auto-applies credit, edits and deletes atomically', async () => {
    // 1. Charge XOR validation
    await request(app.getHttpServer())
      .post('/charges')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ account_accountKey: accountKey })
      .expect(400);

    // 2. Create Charge A ($35 overriding product base price $25) -> Moroso
    const chargeA = await request(app.getHttpServer())
      .post('/charges')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        product_productKey: productKey,
        chargeAmount: 35,
        chargeDate: '2026-12-01T10:00:00Z',
      })
      .expect(201);
    expect(chargeA.body.chargeAmount).toBe(35);
    expect(chargeA.body.chargeStatus).toBe('PENDING');

    const accAfterChargeA = await request(app.getHttpServer())
      .get(`/finances/accounts/${accountKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(accAfterChargeA.body.balance).toBe(-35);
    expect(accAfterChargeA.body.delinquencyStatus).toBe('Moroso');

    // 3. Payment in VES: 3412.50 / 52.50 = $65 USD (surplus $30 credit balance) -> FIFO pays Charge A -> Al día
    const paymentRes = await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        originalAmount: 3412.5,
        bolivarExchange: 52.5,
        badge: 'VES',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
      })
      .expect(201);
    const paymentKey = paymentRes.body.paymentKey as number;
    expect(paymentRes.body.originalAmount).toBe(3412.5);
    expect(paymentRes.body.paymentAmount).toBe(65);
    expect(paymentRes.body.allocatedAmount).toBe(35);
    expect(paymentRes.body.unallocatedAmount).toBe(30);

    // 4. Create Charge B ($40) -> auto-applies $30 credit -> PARTIAL ($10 remaining) -> Moroso
    const chargeB = await request(app.getHttpServer())
      .post('/charges')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        product_productKey: productKey,
        chargeAmount: 40,
      })
      .expect(201);
    expect(chargeB.body.paidAmount).toBe(30);
    expect(chargeB.body.balanceRemaining).toBe(10);
    expect(chargeB.body.chargeStatus).toBe('PARTIAL');

    // 5. PLAYER sees pending (Charge B) and completed (Charge A) in /finances/my-account
    const myAcc = await request(app.getHttpServer())
      .get('/finances/my-account')
      .set('Authorization', `Bearer ${playerToken}`)
      .expect(200);
    expect(myAcc.body.pendingCharges).toHaveLength(1);
    expect(myAcc.body.completedCharges).toHaveLength(1);

    // 6. Delete payment -> reopens Charge A and B -> balance -75 -> Moroso
    const delPay = await request(app.getHttpServer())
      .delete(`/payments/${paymentKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(delPay.body.accountBalance).toBe(-75);
    expect(delPay.body.delinquencyStatus).toBe('Moroso');

    // 7. Cancel Charge A and Delete Charge B -> balance 0 -> Al día
    await request(app.getHttpServer())
      .patch(`/charges/${chargeA.body.chargeKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ chargeStatus: 'CANCELLED' })
      .expect(200);

    const delChargeB = await request(app.getHttpServer())
      .delete(`/charges/${chargeB.body.chargeKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(delChargeB.body.accountBalance).toBe(0);
    expect(delChargeB.body.delinquencyStatus).toBe('Al día');
  });

  it('SPEC-023 & SPEC-024: exports CSV/XLSX/PDF and enforces strict anti-IDOR between PLAYER A and PLAYER B', async () => {
    const suffixB = Date.now() + 1;
    const playerBEmail = `fin.playerb.${suffixB}@tamanaco.test`;
    const playerBDoc = `29${String(suffixB).slice(-6)}`;

    const playerBRes = await request(app.getHttpServer())
      .post('/players')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Novak',
        firstLastname: 'Segundo',
        sex: 'M',
        place_placeKey: 2,
        emails: [{ address: playerBEmail }],
        identityDocuments: { type: 'V', docNumber: playerBDoc },
      })
      .expect(201);
    const playerBKey = playerBRes.body.profileKey as number;
    const accountBKey = playerBRes.body.account.accountKey as number;

    try {
      await request(app.getHttpServer())
        .post('/accounts/profiles')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ playerKey: playerBKey, password: 'PlayerPass123!' })
        .expect(201);

      // Seed charges/payments on Player A and Player B
      await request(app.getHttpServer())
        .post('/charges')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ account_accountKey: accountKey, product_productKey: productKey, chargeAmount: 25 })
        .expect(201);

      await request(app.getHttpServer())
        .post('/charges')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ account_accountKey: accountBKey, product_productKey: productKey, chargeAmount: 45 })
        .expect(201);

      await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          account_accountKey: accountKey,
          paymentMethod_payMetKey: zelleMethodKey,
          originalAmount: 1050,
          bolivarExchange: 52.5,
          badge: 'VES',
          transmitter: '=CMD|calc',
          receptor: 'Club Tamanaco',
        })
        .expect(201);

      // Backoffice exports (ADMIN & STAFF allowed)
      const chargesCsv = await request(app.getHttpServer())
        .get(`/charges/export?format=csv&accountKey=${accountKey}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200);
      expect(chargesCsv.headers['cache-control']).toBe('no-store');
      expect(chargesCsv.text.startsWith('\uFEFF')).toBe(true);

      const paymentsCsv = await request(app.getHttpServer())
        .get(`/payments/export?format=csv&accountKey=${accountKey}&badge=VES`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(paymentsCsv.text).toContain("'=CMD|calc");
      expect(paymentsCsv.text).toContain('1050.00');

      await request(app.getHttpServer())
        .get('/payments/export?format=xlsx')
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200);

      // PLAYER A own statement JSON/CSV/PDF (strictly isolated)
      const ownStmt = await request(app.getHttpServer())
        .get('/finances/my-account/statement')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);
      expect(ownStmt.body.player.profileKey).toBe(playerKey);
      expect(JSON.stringify(ownStmt.body)).not.toContain('Novak');

      const ownCsv = await request(app.getHttpServer())
        .get('/finances/my-account/statement/export?format=csv')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);
      expect(ownCsv.text.startsWith('\uFEFF')).toBe(true);

      await request(app.getHttpServer())
        .get('/finances/my-account/statement/export?format=pdf')
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(200);

      // Anti-IDOR: query injection rejected with 400
      await request(app.getHttpServer())
        .get(`/finances/my-account/statement?playerKey=${playerBKey}`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(400);
      await request(app.getHttpServer())
        .get(`/finances/my-account/statement/export?format=csv&accountKey=${accountBKey}`)
        .set('Authorization', `Bearer ${playerToken}`)
        .expect(400);

      // Anti-IDOR: all admin & Player B endpoints blocked with 403
      const forbiddenPaths = [
        '/finances/summary',
        '/finances/accounts',
        `/finances/accounts/${accountBKey}`,
        `/finances/accounts/${accountBKey}/statement/export?format=pdf`,
        `/finances/accounts/player/${playerBKey}`,
        `/charges?accountKey=${accountBKey}`,
        '/charges/export?format=csv',
        `/payments?accountKey=${accountBKey}`,
        '/payments/export?format=xlsx',
      ];
      for (const path of forbiddenPaths) {
        await request(app.getHttpServer())
          .get(path)
          .set('Authorization', `Bearer ${playerToken}`)
          .expect(403);
      }

      // ADMIN without linked player -> 404 on my-account/statement
      await request(app.getHttpServer())
        .get('/finances/my-account/statement')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    } finally {
      await request(app.getHttpServer())
        .delete(`/players/${playerBKey}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }
  });

  it('SPEC-026: enforces multicurrency server conversion, rejects paymentAmount in body, and recalculates on PATCH', async () => {
    // Rejects legacy paymentAmount field via forbidNonWhitelisted
    await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        paymentAmount: 50,
        badge: 'USD',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
      })
      .expect(400);

    // Rejects converted USD < $0.01
    await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        originalAmount: 0.1,
        bolivarExchange: 50,
        badge: 'VES',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
      })
      .expect(400);

    // Creates EUR payment with 4-decimal rate (50 * 1.0854 = 54.27 USD)
    const eurPay = await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        originalAmount: 50,
        bolivarExchange: 1.0854,
        badge: 'EUR',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
      })
      .expect(201);
    expect(eurPay.body.originalAmount).toBe(50);
    expect(eurPay.body.bolivarExchange).toBe(1.0854);
    expect(eurPay.body.paymentAmount).toBe(54.27);

    // PATCH changing badge to VES without rate -> 400
    await request(app.getHttpServer())
      .patch(`/payments/${eurPay.body.paymentKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ badge: 'VES' })
      .expect(400);

    // PATCH updating VES payment rate -> recalculates USD atomically
    const vesPay = await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        originalAmount: 2625,
        bolivarExchange: 52.5,
        badge: 'VES',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
      })
      .expect(201);
    expect(vesPay.body.paymentAmount).toBe(50);

    const patchedVes = await request(app.getHttpServer())
      .patch(`/payments/${vesPay.body.paymentKey}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bolivarExchange: 65.625 })
      .expect(200);
    expect(patchedVes.body.paymentAmount).toBe(40);
    expect(patchedVes.body.bolivarExchange).toBe(65.625);

    // Rejects manual allocations exceeding converted USD amount
    await request(app.getHttpServer())
      .post('/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        account_accountKey: accountKey,
        paymentMethod_payMetKey: zelleMethodKey,
        originalAmount: 2625,
        bolivarExchange: 52.5,
        badge: 'VES',
        transmitter: 'Rafael',
        receptor: 'Club Tamanaco',
        allocations: [{ chargeKey: 1, amountApplied: 60 }],
      })
      .expect(400);

    // Cleanup created payments
    await request(app.getHttpServer())
      .delete(`/payments/${eurPay.body.paymentKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
    await request(app.getHttpServer())
      .delete(`/payments/${vesPay.body.paymentKey}`)
      .set('Authorization', `Bearer ${adminToken}`);
  });
});
