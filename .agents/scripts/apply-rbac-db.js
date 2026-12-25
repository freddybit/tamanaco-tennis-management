#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente sql/apply-rbac-update.sql
 * (3 constraints UNIQUE + 3 roles + 24 permisos + 40 RolePermission).
 *
 * Uso:
 *   node .agents/scripts/apply-rbac-db.js              -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-rbac-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(repoRoot, 'api-tamanaco', 'node_modules', 'pg'));

const useTest = process.argv.includes('--target=test');

function readEnvValue(envPath, key) {
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(new RegExp(`^${key}=(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : null;
}

const envPath = path.join(repoRoot, 'api-tamanaco', '.env');
const targetUrl = useTest
  ? (process.env.DATABASE_URL_TEST || 'postgresql://postgres:postgres@localhost:5433/tamanaco_test').trim()
  : (process.env.DATABASE_URL || readEnvValue(envPath, 'DATABASE_URL') || '').trim();

if (!targetUrl) {
  console.error('ERROR: No se encontró DATABASE_URL (revisa api-tamanaco/.env o usa --target=test).');
  process.exit(1);
}

let isLocal = false;
let hostLabel = 'unknown';
try {
  const parsed = new URL(targetUrl);
  hostLabel = `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
} catch {
  console.error('ERROR: DATABASE_URL no es una URL válida.');
  process.exit(1);
}

const client = new Client({
  connectionString: targetUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

(async () => {
  try {
    console.log(`Conectando a ${useTest ? 'TEST' : 'DEV/NEON'} (${hostLabel})...`);
    await client.connect();
    const sql = fs.readFileSync(path.join(repoRoot, 'sql', 'apply-rbac-update.sql'), 'utf8');

    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');

    const { rows: summary } = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM role) AS roles,
        (SELECT COUNT(*)::int FROM permission) AS permissions,
        (SELECT COUNT(*)::int FROM rolepermission) AS role_permissions,
        (SELECT COUNT(*)::int FROM profile) AS profiles
    `);

    const { rows: rolesDetail } = await client.query(`
      SELECT r.rolename, COUNT(rp.rolepermissionkey)::int AS permission_count
      FROM role r
      LEFT JOIN rolepermission rp ON rp.role_rolekey = r.rolekey
      GROUP BY r.rolename
      ORDER BY r.rolename
    `);

    console.log('RBAC_UPDATE_OK:', summary[0]);
    for (const row of rolesDetail) {
      console.log(`  - ${row.rolename}: ${row.permission_count} permisos`);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('RBAC_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
