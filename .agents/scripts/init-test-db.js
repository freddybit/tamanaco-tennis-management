#!/usr/bin/env node
/**
 * Inicializa una base de datos de PRUEBAS aislada aplicando:
 *   sql/drop.sql -> sql/create.sql -> sql/alter.sql -> sql/insert-place.sql -> sql/insert-status.sql -> sql/insert-rbac.sql -> sql/insert-payment-methods.sql -> sql/insert-match-statuses.sql
 * y resincronizando secuencias IDENTITY.
 *
 * Seguridad: usa DATABASE_URL_TEST (por defecto Postgres local en puerto 5433)
 * y se NIEGA a ejecutarse si coincide con DATABASE_URL de api-tamanaco/.env.
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(repoRoot, 'api-tamanaco', 'node_modules', 'pg'));

const defaultTestUrl = 'postgresql://postgres:postgres@localhost:5433/tamanaco_test';
const targetUrl = (process.env.DATABASE_URL_TEST || defaultTestUrl).trim();

// Guardrail: impedir borrado accidental de la BD de desarrollo/producción
const envPath = path.join(repoRoot, 'api-tamanaco', '.env');
if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, 'utf8');
  const match = envText.match(/^DATABASE_URL=(.+)$/m);
  if (match) {
    const devUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
    if (devUrl && devUrl === targetUrl) {
      console.error('ABORTADO: DATABASE_URL_TEST coincide con DATABASE_URL de api-tamanaco/.env.');
      console.error('Usa docker-compose.test.yml (puerto 5433) o un branch de Neon dedicado para pruebas.');
      process.exit(1);
    }
  }
}

const isLocal = /localhost|127\.0\.0\.1/.test(targetUrl);
const client = new Client({
  connectionString: targetUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

const scripts = [
  'sql/drop.sql',
  'sql/create.sql',
  'sql/alter.sql',
  'sql/insert-place.sql',
  'sql/insert-status.sql',
  'sql/insert-rbac.sql',
  'sql/insert-payment-methods.sql',
  'sql/insert-match-statuses.sql',
];

(async () => {
  try {
    await client.connect();
    await client.query('BEGIN');
    for (const rel of scripts) {
      const sql = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
      await client.query(sql);
      console.log(`APPLIED: ${rel}`);
    }
    await client.query(
      `SELECT setval(pg_get_serial_sequence('place', 'placekey'), COALESCE((SELECT MAX(placekey) FROM place), 1))`,
    );
    await client.query(
      `SELECT setval(pg_get_serial_sequence('status', 'statuskey'), COALESCE((SELECT MAX(statuskey) FROM status), 1))`,
    );
    await client.query('COMMIT');

    const { rows } = await client.query(
      `SELECT COUNT(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    console.log(`TEST_DB_READY tables=${rows[0].tables}`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('TEST_DB_INIT_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
