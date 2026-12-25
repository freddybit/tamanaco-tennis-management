---
name: team-3-implement
description: >-
  Team 3 Implementation (DB, Backend NestJS/TypeORM, Frontend Angular 21) for
  tamanaco-tennis-management. Use after Gate 2 approval to implement changes on
  a feature branch from dev following layer AGENTS.md rules.
---

# Equipo 3 — Implementación (BD, Backend y Frontend)

Ejecuta el `design.md` aprobado (Gate 2) con disciplina de ingeniería, respetando la fuente única de verdad y la gobernanza Git.

## Roles y Modelos Recomendados
- **DB Implementer** (`model: "inherit"`): cambios en `sql/`.
- **Backend Implementer** (`model: "inherit"` para lógica compleja / `"flash"` para boilerplate): NestJS + TypeORM en `api-tamanaco/`.
- **Frontend Implementer** (`model: "inherit"` / `"flash"`): Angular 21 en `front-tamanaco/`.

## Procedimiento Obligatorio
1. **Preparar rama Git**:
   - Verifica que estás sincronizado con `dev` y crea la rama `feature/SPEC-XXX-<slug>` (o `fix/...`).
   - **Nunca** hagas push directo a `dev` ni a `main`.
2. **Orden estricto de implementación**:
   1. **Capa BD (`sql/`)**: actualiza `drop.sql`, `create.sql`, `alter.sql` y `insert-*.sql` siguiendo `sql/AGENTS.md`.
   2. **Capa Backend (`api-tamanaco/`)**:
      - Actualiza/crea entidades TypeORM 1:1 con el DDL y regístralas en `TypeOrmModule.forFeature([...])`.
      - Implementa DTOs (`class-validator`), repositorios, servicios (con transacciones donde aplique) y controladores.
      - Ejecuta `nest build` y `node .agents/scripts/verify-schema-sync.js` (debe dar `0` diferencias).
   3. **Capa Frontend (`front-tamanaco/`)**:
      - Actualiza modelos en `shared/models/`, servicios HTTP y componentes standalone con signals.
      - Ejecuta `tsc -p tsconfig.app.json --noEmit` (debe dar `0` errores).
3. **Pruebas iniciales del desarrollador**:
   - Agrega o actualiza tests unitarios y E2E mínimos que cubran el código nuevo.
4. **Commits limpios**:
   - Usa Conventional Commits (`feat(players): ...`, `fix(payments): ...`).
5. **Pasar a Verificadores**:
   - Activa inmediatamente `team-3-verify` ejecutando `.agents/workflows/verify_implementation.py`.
   - Si algún verificador devuelve `FAIL`, corrige **todos** los `blocking_issues` y vuelve a ejecutar la verificación hasta obtener `PASS` en las 3 capas.
6. **Bitácora**: al pasar Verificación + SQA, actualiza `docs/BITACORA.md` (y `docs/PROJECT_CONTEXT.md` si cambió la arquitectura/módulos/entidades).
