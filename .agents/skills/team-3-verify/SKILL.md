---
name: team-3-verify
description: >-
  Team 3 Read-Only Verifiers (Database, Backend, Frontend) for
  tamanaco-tennis-management. Use after implementation to audit all three
  layers independently in parallel via run_workflow before SQA.
---

# Equipo 3b — Verificadores Independientes Solo-Lectura (BD, Backend y Frontend)

Los verificadores **NUNCA editan código ni SQL**. Su único trabajo es auditar la implementación contra `spec.md`, `design.md` y las reglas `AGENTS.md`, emitiendo un veredicto estructurado (`PASS` o `FAIL`).

## Modo de Ejecución Recomendado
Ejecuta el workflow paralelo con `run_workflow`:
- **Script**: `.agents/workflows/verify_implementation.py`
- **Args**: `{ "spec_path": "docs/specs/SPEC-XXX-<slug>/spec.md", "design_path": "docs/specs/SPEC-XXX-<slug>/design.md", "base_branch": "dev" }`
- **Modelo**: `"pro"` para los 3 verificadores; con tope `with_budget`.

## Checklist por Verificador

### 1. DB Verifier (Solo-Lectura)
- Todas las tablas de `sql/create.sql` están en `sql/drop.sql`.
- Todas las FKs viven en `sql/alter.sql` y apuntan a tablas/columnas válidas con `ON DELETE` coherente.
- PKs simples en tablas con clave subrogada, `UNIQUE` en pares asociativos y relaciones 1:1, arcos `CHECK` (XOR) correctos.
- Cambios fieles a `design.md` y semillas actualizadas.

### 2. Backend Verifier (Solo-Lectura)
- `node .agents/scripts/verify-schema-sync.js` reporta `0` diferencias entre `sql/` y TypeORM.
- `nest build` pasa con `0` errores.
- Separación estricta `controller → service → repository → entity`.
- Validación de entradas/DTOs, manejo de errores HTTP, transacciones seguras y `synchronize: false`.
- Cumplimiento exacto de los contratos API de `design.md`.

### 3. Frontend Verifier (Solo-Lectura)
- `tsc -p tsconfig.app.json --noEmit` pasa con `0` errores.
- Modelos TypeScript alineados con los DTOs reales del backend.
- Componentes standalone + signals, sin imports de servidor (`express`, etc.) en código de cliente, sin warnings nuevos de plantilla.
- Formularios validan los mismos campos obligatorios/formatos que el backend y cumplen el `design.md`.

## Contrato de Veredicto
Cada verificador debe devolver estrictamente:
```json
{
  "verifier": "db | backend | frontend",
  "status": "PASS | FAIL",
  "blocking_issues": ["[archivo:linea] descripción accionable"],
  "warnings": ["observaciones no bloqueantes"]
}
```
Si alguno retorna `FAIL`, el ciclo regresa automáticamente a `team-3-implement` (máx. 3 rondas) antes de pasar a `team-4-sqa`.
