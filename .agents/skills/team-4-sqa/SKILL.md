---
name: team-4-sqa
description: >-
  Team 4 Software Quality Assurance (Static & Dynamic Testing) for
  tamanaco-tennis-management. Use after all 3 Verifiers PASS to run static
  analysis, security checks, unit tests, Supertest API E2E on an isolated test
  DB, and browser UI E2E tests.
---

# Equipo 4 — SQA (Pruebas Estáticas y Dinámicas)

Garantiza calidad integral de software antes de abrir el Pull Request hacia `dev`, combinando análisis estático y pruebas dinámicas contra una base de datos aislada.

## Modo de Ejecución Recomendado
Ejecuta el workflow paralelo con `run_workflow`:
- **Script**: `.agents/workflows/run_sqa_pipeline.py`
- **Args**: `{ "spec_path": "docs/specs/SPEC-XXX-<slug>/spec.md", "run_browser_e2e": true }`

## 1. Pruebas Estáticas (Static SQA)
Ejecutadas en cada feature (modelo `"flash"` para runners, `"pro"` para auditoría de seguridad):
1. **Sincronización DDL ↔ TypeORM**: `node .agents/scripts/verify-schema-sync.js` → `0` diffs obligatorios.
2. **Compilación y tipado**:
   - Backend: `node ./node_modules/@nestjs/cli/bin/nest.js build` en `api-tamanaco/`.
   - Frontend: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` y build dev en `front-tamanaco/`.
3. **Linting y calidad de código**: ESLint en `api-tamanaco` y revisión de warnings de plantilla Angular (`NG8xxx`).
4. **Auditoría de seguridad**:
   - Revisar que no haya secretos, tokens ni credenciales en el diff (`git diff dev...HEAD`).
   - Revisar consultas SQL parametrizadas (sin concatenación insegura), validación de DTOs y permisos RBAC.
   - Revisar vulnerabilidades críticas/altas de dependencias cuando se modifiquen `package.json`.

## 2. Pruebas Dinámicas (Dynamic SQA)
**Regla de aislamiento**: NUNCA ejecutar `drop.sql` sobre Neon dev ni producción. Usar `docker-compose.test.yml` (PostgreSQL 16 en puerto `5433`) o una variable `DATABASE_URL_TEST` dedicada.
1. **Inicializar BD de pruebas**:
   - Levantar `docker compose -f docker-compose.test.yml up -d` (o usar `DATABASE_URL_TEST`).
   - Ejecutar `node .agents/scripts/init-test-db.js` (aplica `drop.sql` → `create.sql` → `alter.sql` → `insert-place.sql` → `insert-status.sql` + resync de secuencias).
2. **Unit Tests**:
   - Backend: `jest` en `api-tamanaco/`.
   - Frontend: pruebas unitarias de componentes/servicios afectados en `front-tamanaco/`.
3. **API E2E Tests**:
   - Ejecutar `jest --config ./test/jest-e2e.json` contra `DATABASE_URL_TEST`, validando cada escenario *Given/When/Then* del `spec.md` (status HTTP, persistencia en BD, validaciones y errores esperados).
4. **UI E2E Tests (Navegador)**:
   - Levantar API (apuntando a BD de pruebas) + Frontend y validar flujos críticos con el subagente `browser` (formularios, tablas, sin errores en consola ni requests 5xx).

## Criterio de Salida y Retroalimentación
- Si **Static** o **Dynamic** falla: devolver reporte reproducible (`steps`, `expected`, `actual`, `file/endpoint`) al Equipo 3 (`team-3-implement`) y repetir el ciclo.
- Si todo pasa **PASS**:
  1. Registrar resultados completos en `docs/BITACORA.md` (y actualizar `docs/PROJECT_CONTEXT.md` si aplica).
  2. Reportar al usuario y preparar/abrir el PR hacia `dev` con el resumen de Verificación + SQA.
