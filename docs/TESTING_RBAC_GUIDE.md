# Guía de Pruebas RBAC — Local (Docker) y Neon (Dev)

Esta guía te permite probar el sistema **RBAC básico (`SPEC-013`, `SPEC-014`, `SPEC-015`)** tanto contra tu base de datos **Neon (sin borrar datos)** como en un entorno **Local aislado con Docker PostgreSQL**.

---

## Paso 0 — Configurar variables de entorno en `api-tamanaco/.env`

Tu `api-tamanaco/.env` ya tiene `DATABASE_URL`, pero necesita las variables de JWT y del administrador inicial (nunca commitees `.env`; la plantilla está en `api-tamanaco/.env.example`).

1. Genera un `JWT_SECRET` seguro de 64 caracteres en PowerShell:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

2. Agrega estas líneas al final de `api-tamanaco/.env`:
```env
JWT_SECRET=<pega-aqui-el-secret-generado>
JWT_EXPIRES_IN=8h
ADMIN_EMAIL=admin@tamanaco.com
ADMIN_PASSWORD=TuPasswordSegura123!
```

---

## Escenario A — Pruebas en Neon (BD de desarrollo, NO destructivo)

> **Seguridad**: nunca ejecutes `sql/drop.sql` contra Neon. Usa `apply-rbac-db.js`, que aplica [sql/apply-rbac-update.sql](../sql/apply-rbac-update.sql) de forma idempotente dentro de una transacción.

### 1. Aplicar constraints `UNIQUE` y semilla de roles/permisos en Neon
Desde la raíz del repositorio:
```powershell
node .agents/scripts/apply-rbac-db.js
```
Resultado esperado:
- `ADMIN`: 24 permisos
- `STAFF`: 15 permisos
- `PLAYER`: 1 permiso (`players:read_self`)

### 2. Levantar el Backend (`api-tamanaco`)
Al iniciar, `AuthBootstrapService` creará automáticamente (una sola vez) el `Email`, `Profile` y `ProfileRole(ADMIN)` usando `ADMIN_EMAIL` y `ADMIN_PASSWORD`:
```powershell
cd api-tamanaco
npm.cmd run start:dev
```
Verifica en la consola el mensaje:
`[AuthBootstrapService] Administrador inicial creado para admin@tamanaco.com` (o `verificado` en reinicios posteriores).

### 3. Ejecutar el Smoke Test automatizado contra la API corriendo
En otra terminal desde la raíz:
```powershell
node .agents/scripts/smoke-test-rbac.js
```
Valida automáticamente: `401` sin token, `401` con clave inválida, `200` login `ADMIN`, `200` en `GET /auth/me`, existencia de los 3 roles (`ADMIN`, `STAFF`, `PLAYER`) en `GET /accounts/roles` y acceso `200` a `GET /players`.

### 4. Probar el Frontend Angular (`front-tamanaco`)
En otra terminal:
```powershell
cd front-tamanaco
npm.cmd start
```
Abre `http://localhost:4200`:
1. Intenta navegar directo a `http://localhost:4200/backoffice/players` → debe redirigir a `/auth/login?returnUrl=%2Fbackoffice%2Fplayers`.
2. Prueba contraseña errónea → debe mostrar `"Credenciales inválidas. Verifica tus datos."`.
3. Inicia sesión con tu `ADMIN_EMAIL` y `ADMIN_PASSWORD` → entra al backoffice, carga jugadores con `Bearer` token y muestra tu usuario/rol real (`Administrador`) en el sidebar.
4. Recarga (`F5`) → la sesión se rehidrata vía `GET /auth/me`.
5. Haz clic en **Desconectarse** → limpia `localStorage` y redirige a `/auth/login`.

---

## Escenario B — Pruebas en Local Aislado (Docker Postgres 16 + Suites E2E)

Usa este flujo para correr las pruebas destructivas (`drop.sql` → `create.sql` → `alter.sql` → semillas) y toda la suite Supertest E2E sin tocar Neon.

### 1. Levantar PostgreSQL 16 de pruebas en puerto `5433`
*(Requiere Docker Desktop abierto)*
```powershell
docker compose -f docker-compose.test.yml up -d
```

### 2. Inicializar el esquema limpio y semillas en la BD local de pruebas
```powershell
node .agents/scripts/init-test-db.js
```
*(Este script se niega a ejecutarse si detecta coincidencia con el `DATABASE_URL` de `api-tamanaco/.env`.)*

### 3. Correr pruebas Unitarias + API E2E contra Postgres local
```powershell
cd api-tamanaco

# Pruebas unitarias (45 tests)
node ./node_modules/jest/bin/jest.js

# Pruebas E2E reales (RBAC + Players) contra Postgres :5433
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5433/tamanaco_test"
$env:JWT_SECRET="local-e2e-jwt-secret"
$env:ADMIN_EMAIL="e2e.admin@tamanaco.test"
$env:ADMIN_PASSWORD="AdminE2ePass123!"
node ./node_modules/jest/bin/jest.js --config ./test/jest-e2e.json test/auth-rbac.e2e-spec.ts test/players.e2e-spec.ts
```

### 4. Correr pruebas Unitarias de Frontend (Auth, Interceptor, Guards, Sidebar)
```powershell
cd front-tamanaco
node ./node_modules/@angular/cli/bin/ng.js test --watch=false `
  --include=src/app/features/auth/pages/login/login.spec.ts `
  --include=src/app/features/auth/services/auth.service.spec.ts `
  --include=src/app/core/interceptors/auth.interceptor.spec.ts `
  --include=src/app/core/guards/auth.guard.spec.ts `
  --include=src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.spec.ts
```

### 5. Probar creación de cuentas `STAFF` y activación de `PLAYER` (PowerShell)
Con el backend corriendo (`http://localhost:3000`):
```powershell
# 1) Obtener token ADMIN
$login = Invoke-RestMethod -Method Post -Uri "http://localhost:3000/auth/login" `
  -ContentType "application/json" `
  -Body '{"identifier":"admin@tamanaco.com","password":"TuPasswordSegura123!"}'
$headers = @{ Authorization = "Bearer $($login.accessToken)" }

# 2) Crear cuenta STAFF (sin Player)
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/accounts/profiles" `
  -Headers $headers -ContentType "application/json" `
  -Body '{"email":"staff@tamanaco.com","password":"StaffPassword123!","roleNames":["STAFF"]}'

# 3) Activar cuenta para un Player existente (reemplaza playerKey por un ID real)
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/accounts/profiles" `
  -Headers $headers -ContentType "application/json" `
  -Body '{"playerKey":1,"password":"PlayerPassword123!"}'
```
- Al iniciar sesión con `staff@tamanaco.com` en el Frontend: verá el rol **Staff**, podrá gestionar Jugadores y Torneos, pero recibirá `403 Forbidden` en `/accounts/**` y en mutaciones de `/payments`.
- Al iniciar sesión con la **cédula** o correo del `PLAYER` en el Frontend: el login bloqueará el acceso al backoffice con un mensaje claro, mientras que en la API solo podrá consultar `GET /auth/me` y `GET /players/<su-id>`.
