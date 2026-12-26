#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente el delta de SPEC-026 en BD existentes:
 *   - sql/apply-multicurrency-payments-update.sql
 *     1. Amplía Payment.bolivarExchange a NUMERIC(12,4) NOT NULL
 *     2. Agrega Payment.originalAmount NUMERIC(12,2) NOT NULL
 *     3. Backfill seguro WHERE originalamount IS NULL
 *
 * Uso:
 *   node .agents/scripts/apply-multicurrency-payments-db.js               -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-multicurrency-payments-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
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

    const ddlSql = fs.readFileSync(
      path.join(repoRoot, 'sql', 'apply-multicurrency-payments-update.sql'),
      'utf8',
    );

    await client.query('BEGIN');
    await client.query(ddlSql);
    await client.query('COMMIT');

    const { rows: columns } = await client.query(`
      SELECT column_name, data_type, numeric_precision, numeric_scale, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'payment'
        AND column_name IN ('paymentamount', 'originalamount', 'bolivarexchange')
      ORDER BY column_name
    `);

    const { rows: summary } = await client.query(`
      SELECT
        COUNT(*)::int AS total_payments,
        COUNT(*) FILTER (WHERE originalamount IS NULL)::int AS null_original_amounts
      FROM payment
    `);

    console.log('MULTICURRENCY_PAYMENTS_UPDATE_OK:', summary[0]);
    for (const col of columns) {
      console.log(
        `  - payment.${col.column_name}: ${col.data_type}(${col.numeric_precision},${col.numeric_scale}) nullable=${col.is_nullable}`,
      );
    }

    if (summary[0].null_original_amounts > 0) {
      console.error('ERROR: Persisten filas con originalamount NULL.');
      process.exit(1);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('MULTICURRENCY_PAYMENTS_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
