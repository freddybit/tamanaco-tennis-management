#!/usr/bin/env node
/**
 * Smoke test end-to-end contra una instancia corriendo de api-tamanaco
 * (funciona igual contra Neon dev o contra Docker Postgres local).
 *
 * Uso:
 *   node .agents/scripts/smoke-test-rbac.js
 *
 * Lee API_URL (default http://localhost:3000), ADMIN_EMAIL y ADMIN_PASSWORD
 * desde variables de entorno o desde api-tamanaco/.env.
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const envPath = path.join(repoRoot, 'api-tamanaco', '.env');

function readEnvValue(key) {
  if (process.env[key]) return process.env[key].trim();
  if (!fs.existsSync(envPath)) return '';
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(new RegExp(`^${key}=(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : '';
}

const apiUrl = (process.env.API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const adminEmail = readEnvValue('ADMIN_EMAIL');
const adminPassword = readEnvValue('ADMIN_PASSWORD');

if (!adminEmail || !adminPassword) {
  console.error('ERROR: Define ADMIN_EMAIL y ADMIN_PASSWORD en api-tamanaco/.env o en el entorno.');
  process.exit(1);
}

async function req(method, endpoint, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${apiUrl}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
  console.log(`  [PASS] ${message}`);
}

(async () => {
  try {
    console.log(`Ejecutando smoke test RBAC contra ${apiUrl}...`);

    // 1. Endpoint protegido sin token -> 401
    const unauth = await req('GET', '/players');
    assert(unauth.status === 401, 'GET /players sin token responde 401 Unauthorized');

    // 2. Login con contraseña errónea -> 401
    const badLogin = await req('POST', '/auth/login', {
      body: { identifier: adminEmail, password: 'WrongPassword!123' },
    });
    assert(badLogin.status === 401, 'POST /auth/login con contraseña inválida responde 401');

    // 3. Login como ADMIN -> 200 + accessToken + sin hashPassword
    const login = await req('POST', '/auth/login', {
      body: { identifier: adminEmail, password: adminPassword },
    });
    assert(login.status === 200, 'POST /auth/login con ADMIN válido responde 200');
    assert(Boolean(login.body?.accessToken), 'Devuelve accessToken JWT');
    assert(login.body?.user?.roles?.includes('ADMIN'), 'Usuario autenticado tiene rol ADMIN');
    assert(login.body?.user?.hashPassword === undefined, 'No expone hashPassword');

    const token = login.body.accessToken;

    // 4. GET /auth/me con Bearer token -> 200
    const me = await req('GET', '/auth/me', { token });
    assert(me.status === 200, 'GET /auth/me con Bearer token responde 200');
    assert(me.body?.permissions?.includes('backoffice:access'), 'GET /auth/me incluye backoffice:access');

    // 5. GET /accounts/roles -> 200 con los 3 roles
    const roles = await req('GET', '/accounts/roles', { token });
    assert(roles.status === 200, 'GET /accounts/roles responde 200');
    const roleNames = Array.isArray(roles.body) ? roles.body.map((r) => r.roleName) : [];
    assert(
      roleNames.includes('ADMIN') && roleNames.includes('STAFF') && roleNames.includes('PLAYER'),
      `Los 3 roles existen en BD (${roleNames.join(', ')})`,
    );

    // 6. GET /players con token ADMIN -> 200
    const players = await req('GET', '/players', { token });
    assert(players.status === 200, 'GET /players con Bearer ADMIN responde 200');

    console.log('\nSMOKE_TEST_RBAC_PASS');
  } catch (err) {
    console.error('\nSMOKE_TEST_RBAC_FAIL:', err.message);
    process.exit(1);
  }
})();
