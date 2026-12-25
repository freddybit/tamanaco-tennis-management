---
name: team-2-design
description: >-
  Team 2 (System Architect, Database Designer, UI Specifier) for
  tamanaco-tennis-management. Use after Gate 1 approval to produce technical
  design docs, DDL plans, API contracts, Angular component designs, and ADRs.
---

# Equipo 2 — Diseño y Arquitectura (Sistema, BD y UI)

Convierte un `spec.md` aprobado (Gate 1) en un diseño técnico completo, consistente entre PostgreSQL, NestJS/TypeORM y Angular 21, antes de escribir código.

## Roles y Modelo Recomendado
- **System Architect / DB Designer / UI Specifier** (`model: "pro"` o `inherit`).

## Procedimiento
1. **Leer contexto y spec aprobado**:
   - Lee `docs/PROJECT_CONTEXT.md`, `docs/specs/SPEC-XXX-<slug>/spec.md`, y las reglas `sql/AGENTS.md`, `api-tamanaco/AGENTS.md` y `front-tamanaco/AGENTS.md`.
   - Inspecciona las tablas afectadas en `sql/create.sql` + `sql/alter.sql` y los módulos existentes en `api-tamanaco/src/` y `front-tamanaco/src/`.
2. **Diseño de Base de Datos (política actual del proyecto)**:
   - Los cambios se diseñan directamente sobre `sql/drop.sql`, `sql/create.sql`, `sql/alter.sql` y `sql/insert-*.sql` (sin migraciones incrementales en esta versión).
   - Define explícitamente columnas, tipos PostgreSQL, nulabilidad, PK simple vs compuesta, `UNIQUE`, arcos `CHECK` (XOR) y `ON DELETE` de cada FK.
3. **Diseño de Arquitectura Backend (`api-tamanaco/`)**:
   - Define módulo(s), endpoints REST, verbos, códigos HTTP, DTOs con validaciones `class-validator`, transacciones (`QueryRunner`), permisos RBAC y cambios en entidades TypeORM.
4. **Diseño Frontend (`front-tamanaco/`)**:
   - Define rutas (especificando `RenderMode` si llevan parámetros `:id`), modelos en `shared/models/`, servicios, componentes standalone con signals, formularios reactivos y estados (`loading`, `empty`, `error`).
5. **Estrategia de Pruebas**:
   - Mapea cada escenario *Given/When/Then* del `spec.md` a pruebas concretas (unitarias, API E2E y UI E2E) para el Equipo 4.
6. **Documentar entregables**:
   - Crea `docs/specs/SPEC-XXX-<slug>/design.md` siguiendo `docs/specs/_TEMPLATE_DESIGN.md` (incluye diagramas Mermaid cuando ayuden).
   - Si hay una decisión arquitectónica relevante, crea un ADR en `docs/adr/NNNN-<slug>.md` usando `docs/adr/_TEMPLATE_ADR.md`.
   - Registra el avance en `docs/BITACORA.md`.

## Quality Gate 2 (Obligatorio)
- **Detente aquí** y presenta `design.md` (y ADRs si existen) al usuario para su aprobación explícita.
- No edites código de aplicación ni scripts SQL hasta que el Gate 2 esté aprobado.
