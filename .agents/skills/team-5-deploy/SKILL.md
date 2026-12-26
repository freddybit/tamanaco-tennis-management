---
name: team-5-deploy
description: >-
  Team 5 Deployment & CI/CD (Release Manager / DevOps) for
  tamanaco-tennis-management. Use when preparing releases, GitHub Actions CI/CD,
  Dockerfiles, PaaS deployment (Render/Railway/Cloud Run, Vercel/Cloudflare,
  Neon), release checklists, or post-deploy verification.
---

# Equipo 5 — Despliegue y CI/CD (Release Manager)

Gestiona la preparación de releases, pipelines CI/CD en GitHub Actions, contenedores y despliegues seguros hacia entornos de staging/producción.

## Arquitectura de Despliegue Objetivo
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) en PRs hacia `dev` y `main`.
- **Base de Datos**: Neon PostgreSQL con SSL (`verify-full`) y ramas separadas (`dev` / `test` / `prod`).
- **Backend (`api-tamanaco`)**: Contenedor Docker multi-stage en PaaS (Render / Railway / Google Cloud Run).
- **Frontend (`front-tamanaco`)**: Vercel / Cloudflare Pages / contenedor Docker SSR (previa resolución de `RenderMode` en rutas con `:id`).

## Checklist Obligatorio de Release Readiness (Pre-Gate 3)
1. **CI Verde**: todas las corridas de `.github/workflows/ci.yml` en el PR hacia `dev`/`main` están en verde (`gh run list` / `gh pr checks`).
2. **Esquema BD verificado**:
   - `node .agents/scripts/verify-schema-sync.js` en `0` diferencias.
   - Si hubo cambios DDL: **snapshot/branch backup de Neon obligatorio** antes de aplicar cambios en el entorno destino.
   - Nota de transición: antes de pasar a producción con datos reales de usuarios, reemplazar el flujo destructivo `drop.sql` por migraciones incrementales (crear ADR).
3. **Configuración y Secretos**:
   - Variables de entorno documentadas (`DATABASE_URL`, `PORT`, `CORS_ORIGIN`, `JWT_SECRET` cuando exista Auth).
   - Ningún secreto expuesto en el repo ni en logs.
4. **Salud de Contenedores y Servicios**:
   - `docker build` exitoso para `api-tamanaco` (y `front-tamanaco` si usa Docker).
   - Endpoint de healthcheck verificado y CORS restringido al dominio del frontend.
5. **Plan de Rollback**: documentar exactamente cómo revertir imagen/release y restaurar branch/snapshot de Neon si falla el smoke test.

## Quality Gate 3 (Humano — Obligatorio)
- **Detente siempre** y presenta el Release Readiness Report + Plan de Rollback al usuario.
- **Nunca** despliegues ni hagas merge/promoción a `main` sin aprobación explícita.

## Post-Despliegue
1. Ejecutar smoke tests sobre el entorno desplegado (healthcheck, lectura de catálogos, flujo crítico).
2. Registrar la versión, fecha, entorno y resultado en `docs/BITACORA.md` (y actualizar `docs/PROJECT_CONTEXT.md` con URLs/entornos si cambiaron).
