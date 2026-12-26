#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente el delta de SPEC-019 en BD existentes:
 *   1. sql/apply-tournaments-update.sql  (columnas, tabla TournamentStageLink, índices, checks y 5 FKs)
 *   2. sql/insert-match-statuses.sql     (7 estados de partido)
 *   3. sql/insert-rbac.sql               (3 roles, 26 permisos incluyendo *_self)
 *
 * Uso:
 *   node .agents/scripts/apply-tournaments-db.js               -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-tournaments-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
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

    const ddlSql = fs.readFileSync(path.join(repoRoot, 'sql', 'apply-tournaments-update.sql'), 'utf8');
    const matchStatusSql = fs.readFileSync(path.join(repoRoot, 'sql', 'insert-match-statuses.sql'), 'utf8');
    const rbacSql = fs.readFileSync(path.join(repoRoot, 'sql', 'insert-rbac.sql'), 'utf8');

    await client.query('BEGIN');
    await client.query(ddlSql);
    await client.query(matchStatusSql);
    await client.query(rbacSql);
    await client.query('COMMIT');

    const { rows: summary } = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS tables,
        (SELECT COUNT(*)::int FROM pg_constraint WHERE contype = 'f') AS foreign_keys,
        (SELECT COUNT(*)::int FROM matchstatus) AS match_statuses,
        (SELECT COUNT(*)::int FROM permission) AS permissions,
        (SELECT COUNT(*)::int FROM tournament) AS tournaments,
        (SELECT COUNT(*)::int FROM charge) AS charges
    `);

    const { rows: rolesDetail } = await client.query(`
      SELECT r.rolename, COUNT(rp.rolepermissionkey)::int AS permission_count
      FROM role r
      LEFT JOIN rolepermission rp ON rp.role_rolekey = r.rolekey
      GROUP BY r.rolename
      ORDER BY r.rolename
    `);

    const { rows: tourCols } = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'tournament'
        AND column_name IN ('status', 'modality', 'defaultfee')
      ORDER BY column_name
    `);

    console.log('TOURNAMENTS_UPDATE_OK:', summary[0]);
    console.log('  - tournament columns:', tourCols.map((r) => r.column_name).join(', '));
    for (const row of rolesDetail) {
      console.log(`  - ${row.rolename}: ${row.permission_count} permisos`);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('TOURNAMENTS_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
