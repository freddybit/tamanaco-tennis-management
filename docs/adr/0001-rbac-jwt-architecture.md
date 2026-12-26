# ADR-0001: Arquitectura de Autenticación JWT y RBAC Básico

- **Fecha**: 2026-12-25
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-013-rbac-schema-seeds-and-auth-backend/`, `docs/specs/SPEC-014-rbac-guards-permissions-and-accounts-api/`, `docs/specs/SPEC-015-frontend-auth-session-interceptor-and-guards/`

## Contexto
Tamanaco Tennis Management ya cuenta con 5 tablas de seguridad (`Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`) y sus entidades TypeORM sincronizadas en `api-tamanaco/`, pero los endpoints REST y el backoffice Angular 21 (`front-tamanaco/`) carecen de autenticación y control de acceso. Necesitamos una arquitectura RBAC segura, mantenible, compatible con Windows + Docker Linux + Angular 21 SSR (`RenderMode.Client` en `backoffice/**`) y extensible a futuros roles (ej. `FINANZAS`, `ARBITRO`) sin modificar el código de autorización.

## Opciones Consideradas
1. **Opción A — JWT Bearer (8h) en `localStorage` + `bcryptjs` + Guards globales NestJS (`APP_GUARD`) con revalidación de permisos en BD + Semilla SQL (`insert-rbac.sql`) + Bootstrap Admin desde `.env`**:
   - *Ventajas*: Cero dependencias nativas `node-gyp` (`bcryptjs`), compatibilidad directa con `RenderMode.Client` en Angular 21 sin CORS de cookies cross-site, protección *secure-by-default* en NestJS, revocación inmediata al cambiar roles o eliminar perfiles, sin secretos ni hashes en Git.
   - *Desventajas*: Almacenar el token en `localStorage` requiere disciplina contra XSS; no incluye refresh tokens ni rotación en esta fase.
2. **Opción B — Cookies `HttpOnly` + Access Token corto (30m) + Refresh Token + `passport-jwt` + `bcrypt` nativo**:
   - *Ventajas*: Menor exposición de tokens a scripts en navegador y renovación silenciosa.
   - *Desventajas*: Mayor complejidad inicial (endpoint de refresh, CSRF/SameSite en entornos locales y PaaS con dominios separados, tabla/estado de refresh tokens y compilación nativa de `bcrypt` en Windows).

## Decisión
Se adopta la **Opción A** para esta fase de **RBAC básico**:
- **Hashing**: `bcryptjs` (factor de costo `10` por defecto) para compatibilidad sin compilación nativa entre Windows y contenedores Linux.
- **Tokens**: `@nestjs/jwt` emitiendo JWT `Bearer` (`HS256`) firmado con `JWT_SECRET` y expiración por defecto `8h` (`JWT_EXPIRES_IN`).
- **Autorización *secure-by-default***: `JwtAuthGuard` y `PermissionsGuard` registrados como `APP_GUARD` globales en `AuthModule`. Solo rutas marcadas explícitamente con `@Public()` omiten JWT. `JwtAuthGuard` revalida la existencia del `Profile` y carga sus roles/permisos actuales desde PostgreSQL para reflejar cambios de roles en tiempo real.
- **Semillas y Bootstrap**: Roles (`ADMIN`, `STAFF`, `PLAYER`) y 24 permisos en `sql/insert-rbac.sql` (idempotente con `ON CONFLICT DO NOTHING`) + `AuthBootstrapService` (`OnApplicationBootstrap`) que asegura el primer `ADMIN` leyendo `ADMIN_EMAIL` y `ADMIN_PASSWORD` desde `.env`.
- **Frontend**: `AuthService` con Angular Signals + persistencia `localStorage` protegida con `isPlatformBrowser`, `authInterceptor` funcional y guards `authGuard`, `guestGuard` y `permissionGuard`.

## Consecuencias
- **Positivas**:
  - Implementación rápida, limpia y 100% trazable sobre las 5 tablas RBAC existentes sin crear nuevas tablas.
  - Agregar nuevos roles en el futuro requiere únicamente registros en `Role` y `RolePermission`, sin tocar código.
  - Compatible con `ng build` SSR y pruebas E2E aisladas (`docker-compose.test.yml`).
- **Negativas / Trade-offs**:
  - Cada petición autenticada realiza una consulta liviana indexada por PK (`profilekey`) para obtener roles y permisos vigentes (aceptable para la escala del club; optimizable con caché en memoria si crece).
  - En una fase futura de endurecimiento se podrá migrar a cookies `HttpOnly` + refresh tokens sin alterar el modelo RBAC.
- **Acciones requeridas**:
  - Documentar `JWT_SECRET`, `JWT_EXPIRES_IN`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `api-tamanaco/.env.example`.
  - Mantener `sql/create.sql`, `sql/insert-rbac.sql`, `.agents/scripts/init-test-db.js` y TypeORM 100% sincronizados (`verify-schema-sync.js`).
