#!/usr/bin/env node
/**
 * Valida sincronización 1:1 entre sql/create.sql + sql/alter.sql + sql/drop.sql
 * y los metadatos compilados de TypeORM en api-tamanaco/dist/.
 *
 * Uso: node .agents/scripts/verify-schema-sync.js
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const apiDir = path.join(repoRoot, 'api-tamanaco');
const distDir = path.join(apiDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('ERROR: api-tamanaco/dist no existe. Ejecuta primero nest build en api-tamanaco.');
  process.exit(1);
}

require(path.join(apiDir, 'node_modules', 'reflect-metadata'));
const { DataSource } = require(path.join(apiDir, 'node_modules', 'typeorm'));

function collectEntityFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectEntityFiles(full, acc);
    } else if (full.includes(`${path.sep}entities${path.sep}`) && entry.name.endsWith('.js')) {
      acc.push(full);
    }
  }
  return acc;
}

function parseCreateSql(sqlText) {
  const tables = {};
  for (const m of sqlText.matchAll(/CREATE TABLE\s+(\w+)\s*\(([\s\S]*?)\);/gi)) {
    const tableName = m[1].toLowerCase();
    const body = m[2];
    const cols = {};
    let pks = [];

    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.replace(/--.*/, '').trim();
      if (!line) continue;

      const pkMatch = line.match(/PRIMARY KEY\s*\(([^)]+)\)/i);
      if (pkMatch) {
        pks = pkMatch[1].split(',').map((s) => s.trim().toLowerCase());
        continue;
      }
      if (/^(CONSTRAINT|UNIQUE|CHECK|FOREIGN|\(|\))/i.test(line)) continue;

      const colMatch = line.match(/^(\w+)\s+(INT|INTEGER|BIGINT|SMALLINT|VARCHAR|CHARACTER|TEXT|DATE|TIMESTAMP|NUMERIC|DECIMAL|BOOLEAN|JSONB|UUID)/i);
      if (colMatch) {
        const colName = colMatch[1].toLowerCase();
        const notNull = /NOT NULL|GENERATED/i.test(line);
        cols[colName] = { nullable: !notNull };
      }
    }

    for (const pk of pks) {
      if (cols[pk]) cols[pk].nullable = false;
    }
    tables[tableName] = { cols, pks };
  }
  return tables;
}

function parseDropSql(sqlText) {
  const drops = new Set();
  for (const m of sqlText.matchAll(/DROP TABLE IF EXISTS\s+(\w+)/gi)) {
    drops.add(m[1].toLowerCase());
  }
  return drops;
}

function parseAlterFks(sqlText) {
  const fks = new Set();
  for (const m of sqlText.matchAll(
    /ALTER TABLE\s+(\w+)\s+ADD CONSTRAINT\s+\w+\s+FOREIGN KEY\s*\((\w+)\)\s+REFERENCES\s+(\w+)\s*\((\w+)\)(?:\s+ON DELETE\s+(CASCADE|SET NULL|RESTRICT|NO ACTION))?/gi,
  )) {
    fks.add([m[1], m[2], m[3], m[4], m[5] || 'NO ACTION'].map((x) => x.toLowerCase()).join('|'));
  }
  return fks;
}

(async () => {
  const createSql = fs.readFileSync(path.join(repoRoot, 'sql', 'create.sql'), 'utf8');
  const alterSql = fs.readFileSync(path.join(repoRoot, 'sql', 'alter.sql'), 'utf8');
  const dropSql = fs.readFileSync(path.join(repoRoot, 'sql', 'drop.sql'), 'utf8');

  const ddlTables = parseCreateSql(createSql);
  const dropTables = parseDropSql(dropSql);
  const ddlFks = parseAlterFks(alterSql);

  const entityFiles = collectEntityFiles(distDir);
  const entities = [];
  for (const file of entityFiles) {
    const mod = require(file);
    for (const val of Object.values(mod)) {
      if (typeof val === 'function') entities.push(val);
    }
  }

  const ds = new DataSource({ type: 'postgres', entities });
  await ds.buildMetadatas();

  const ormTables = {};
  const ormFks = new Set();

  for (const meta of ds.entityMetadatas) {
    const tableName = meta.tableName.toLowerCase();
    const cols = {};
    for (const col of meta.columns) {
      cols[col.databaseName.toLowerCase()] = { nullable: col.isNullable };
    }
    const pks = meta.primaryColumns.map((col) => col.databaseName.toLowerCase());
    ormTables[tableName] = { cols, pks };

    for (const fk of meta.foreignKeys) {
      const srcCol = fk.columnNames[0].toLowerCase();
      const refTable = fk.referencedTablePath.toLowerCase();
      const refCol = fk.referencedColumnNames[0].toLowerCase();
      const onDelete = (fk.onDelete || 'NO ACTION').toLowerCase();
      ormFks.add([tableName, srcCol, refTable, refCol, onDelete].join('|'));
    }
  }

  const errors = [];
  const ddlNames = new Set(Object.keys(ddlTables));
  const ormNames = new Set(Object.keys(ormTables));

  // 1. Verificar drop.sql vs create.sql
  for (const t of ddlNames) {
    if (!dropTables.has(t)) errors.push(`[DROP MISSING] Tabla '${t}' está en create.sql pero falta en drop.sql`);
  }
  for (const t of dropTables) {
    if (!ddlNames.has(t)) errors.push(`[DROP EXTRA] Tabla '${t}' está en drop.sql pero no existe en create.sql`);
  }

  // 2. Verificar tablas create.sql vs TypeORM
  for (const t of ddlNames) {
    if (!ormNames.has(t)) errors.push(`[ORM MISSING TABLE] Tabla '${t}' no tiene entidad TypeORM`);
  }
  for (const t of ormNames) {
    if (!ddlNames.has(t)) errors.push(`[ORM EXTRA TABLE] Entidad TypeORM '${t}' no existe en create.sql`);
  }

  // 3. Verificar columnas, nulabilidad y PKs
  for (const t of [...ddlNames].sort()) {
    if (!ormTables[t]) continue;
    const dCols = ddlTables[t].cols;
    const oCols = ormTables[t].cols;

    for (const c of Object.keys(dCols)) {
      if (!oCols[c]) {
        errors.push(`[ORM MISSING COL] ${t}.${c}`);
      } else if (dCols[c].nullable !== oCols[c].nullable) {
        errors.push(`[NULLABLE DIFF] ${t}.${c}: DDL=${dCols[c].nullable} vs ORM=${oCols[c].nullable}`);
      }
    }
    for (const c of Object.keys(oCols)) {
      if (!dCols[c]) {
        errors.push(`[ORM EXTRA COL] ${t}.${c}`);
      }
    }

    const dPk = ddlTables[t].pks.slice().sort().join(',');
    const oPk = ormTables[t].pks.slice().sort().join(',');
    if (dPk !== oPk) {
      errors.push(`[PK DIFF] ${t}: DDL=(${dPk}) vs ORM=(${oPk})`);
    }
  }

  // 4. Verificar FKs y ON DELETE
  for (const fk of ddlFks) {
    if (!ormFks.has(fk)) errors.push(`[FK MISSING/DIFF IN ORM] ${fk}`);
  }
  for (const fk of ormFks) {
    if (!ddlFks.has(fk)) errors.push(`[FK EXTRA/DIFF IN ORM] ${fk}`);
  }

  console.log(
    `Schema Sync Check -> DDL tables: ${ddlNames.size} | ORM entities: ${ormNames.size} | Drop tables: ${dropTables.size} | DDL FKs: ${ddlFks.size} | ORM FKs: ${ormFks.size} | Errors: ${errors.length}`,
  );

  if (errors.length > 0) {
    for (const err of errors) console.error('  -', err);
    process.exit(1);
  }
  console.log('SCHEMA_SYNC_PASS');
})();
