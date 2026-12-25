# [SPEC-013] Esquema RBAC, Semillas, Bootstrap Admin y Autenticación JWT (Backend)

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481e6afa5c21bc794d67f?pvs=204
- **Rama objetivo**: `feature/SPEC-013-015-rbac-basic`

---

## 1. Problema y Objetivo
Las 5 tablas de seguridad RBAC (`Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`) y sus entidades TypeORM ya existen y están sincronizadas en `sql/create.sql` y `api-tamanaco/`, pero el sistema carece todavía de:
1. Restricciones de unicidad en `Profile(Email_EmailKey)`, `Role(roleName)` y `Permission(slug)`.
2. Datos semilla idempotentes para roles y permisos del Club Tamanaco.
3. Un mecanismo seguro e idempotente para crear el primer usuario Administrador sin almacenar contraseñas ni hashes en Git.
4. Endpoints reales de autenticación (`POST /auth/login` y `GET /auth/me`) con contraseñas hasheadas y tokens JWT.

El objetivo de `SPEC-013` es establecer la base de datos, semillas, bootstrap y núcleo de autenticación JWT del Módulo de Cuentas.

## 2. Alcance
### Incluido (In Scope)
- **BD (`sql/create.sql`) y Entidades TypeORM**:
  - Agregar `CONSTRAINT Profile_Email_UQ UNIQUE (Email_EmailKey)` en `Profile`.
  - Agregar `CONSTRAINT Role_Name_UQ UNIQUE (roleName)` en `Role`.
  - Agregar `CONSTRAINT Permission_Slug_UQ UNIQUE (slug)` en `Permission`.
  - Mantener sincronía 1:1 en `profile.entity.ts`, `role.entity.ts`, `permission.entity.ts` y pasar `verify-schema-sync.js`.
- **Semilla RBAC (`sql/insert-rbac.sql`) e infraestructura de pruebas**:
  - Script SQL idempotente (`ON CONFLICT DO NOTHING`) que inserta los **3 roles iniciales** (`ADMIN`, `STAFF` y `PLAYER`), el catálogo base de **permisos** (`module:action`) y las asignaciones en `RolePermission`.
  - Actualizar `.agents/scripts/init-test-db.js` para aplicar `sql/insert-rbac.sql` y resincronizar secuencias.
- **Bootstrap idempotente del Administrador inicial**:
  - Servicio en NestJS (`OnApplicationBootstrap`) que lee `ADMIN_EMAIL` y `ADMIN_PASSWORD` desde `.env` (documentadas en `.env.example`, nunca commitear credenciales reales).
  - Crea de forma transaccional e idempotente el `Email` (`Player_profileKey = NULL`), `Profile` (`Player_profileKey = NULL`, contraseña hasheada) y `ProfileRole` (`ADMIN`).
- **Módulo de Autenticación (`api-tamanaco/src/auth/`)**:
  - Hash y verificación segura de contraseñas (`bcrypt` / `bcryptjs`, factor de costo >= 10).
  - `POST /auth/login`: autenticación mediante **correo electrónico** (`Email.address`) o **cédula** (`IdentityDocument.docNumber` → `Player` → `Profile`), emitiendo JWT Access Token (`Authorization: Bearer`, expiración por defecto `8h` configurable vía `JWT_EXPIRES_IN`).
  - `GET /auth/me`: validación del JWT y consulta del perfil vigente en BD (roles, permisos actuales y resumen de `Player` si está vinculado).

### Excluido (Out of Scope)
- Refresh tokens, cookies `HttpOnly` y revocación/lista negra de tokens en esta fase.
- Recuperación/restablecimiento de contraseña por correo electrónico.
- Aplicación de guards sobre controladores de otros módulos y API CRUD de cuentas/roles (cubiertos en `SPEC-014`).
- Interfaz de usuario en Angular (cubierta en `SPEC-015`).

## 3. Actores y Permisos (RBAC)
### Roles iniciales sembrados en `sql/insert-rbac.sql`
| Rol (`roleName`) | Descripción | Acceso Backoffice | Permisos asignados |
| :--- | :--- | :--- | :--- |
| `ADMIN` | Administrador general del Club Tamanaco con control total sobre todos los módulos | Sí (`backoffice:access`) | Todos los permisos del catálogo (24 permisos) |
| `STAFF` | Personal operativo / coordinador del club para gestión deportiva diaria | Sí (`backoffice:access`) | `backoffice:access`, `players:read/create/update/delete`, `tournaments:read/create/update/delete`, `matches:read/create/update/delete`, `payments:read`, `categories:read` (15 permisos; sin gestión de cuentas ni escritura en pagos/categorías) |
| `PLAYER` | Jugador afiliado con acceso restringido a su propia información | No | `players:read_self` (y consulta de su sesión en `GET /auth/me`) |

### Catálogo inicial de permisos (`Permission`)
| Módulo (`module`) | Slugs (`slug`) |
| :--- | :--- |
| `backoffice` | `backoffice:access` |
| `accounts` | `accounts:read`, `accounts:manage` |
| `players` | `players:read`, `players:create`, `players:update`, `players:delete`, `players:read_self` |
| `payments` | `payments:read`, `payments:create`, `payments:update`, `payments:delete` |
| `categories` | `categories:read`, `categories:create`, `categories:update`, `categories:delete` |
| `tournaments` | `tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete` |
| `matches` | `matches:read`, `matches:create`, `matches:update`, `matches:delete` |

## 4. Historias de Usuario
- **HU-1**: Como administrador del club, quiero que al desplegar o iniciar la aplicación se asegure la existencia de mi cuenta `ADMIN` a partir de variables de entorno sin exponer contraseñas en el repositorio.
- **HU-2**: Como administrador o personal `STAFF` sin registro de jugador, quiero iniciar sesión con mi correo electrónico y contraseña para obtener un JWT válido por 8 horas.
- **HU-3**: Como jugador con cuenta activa, quiero iniciar sesión indistintamente con mi correo electrónico o mi número de cédula y contraseña.
- **HU-4**: Como cliente frontend, quiero consultar `GET /auth/me` con mi Bearer token para recuperar mis datos, roles y permisos vigentes.

## 5. Reglas de Negocio
1. **RN-1 (Unicidad RBAC)**: No pueden existir dos `Role` con el mismo `roleName`, dos `Permission` con el mismo `slug`, ni dos `Profile` apuntando al mismo `Email_EmailKey` o al mismo `Player_profileKey`.
2. **RN-2 (Resolución de identificador en Login)**:
   - Si `identifier` contiene `@`, se normaliza (`trim().toLowerCase()`) y se busca en `Email.address` → `Profile`.
   - Si `identifier` no contiene `@`, se normaliza (`trim()`) y se busca en `IdentityDocument.docNumber` (comparación insensible a mayúsculas) → `Player` → `Profile` (`Profile.Player_profileKey`). Si por datos heredados existiera más de un `IdentityDocument` coincidente con el mismo `docNumber`, el login rechaza con `401` y registra una advertencia en logs para evitar ambigüedad.
3. **RN-3 (Prevención de enumeración)**: Ante correo inexistente, cédula inexistente, jugador sin `Profile` activado o contraseña incorrecta, `POST /auth/login` responde siempre HTTP `401 Unauthorized` con un mensaje genérico (`"Credenciales inválidas"`).
4. **RN-4 (Protección de credenciales)**: `hashPassword` se almacena exclusivamente como hash seguro (`bcrypt`) y nunca se incluye en respuestas JSON ni en logs.
5. **RN-5 (Bootstrap seguro e idempotente)**:
   - Si `ADMIN_EMAIL` o `ADMIN_PASSWORD` no están presentes en el entorno, el bootstrap omite la creación registrando `Logger.warn` sin detener la aplicación.
   - Si ya existe un `Profile` para `ADMIN_EMAIL`, no crea duplicados ni sobrescribe la contraseña existente; solo garantiza que tenga el rol `ADMIN` en `ProfileRole`.
6. **RN-6 (Expiración JWT)**: El Access Token usa `JWT_SECRET` (obligatorio en producción/arranque de Auth) y `JWT_EXPIRES_IN` con valor por defecto `8h`.
7. **RN-7 (Frescura en `/auth/me`)**: `GET /auth/me` lee los roles y permisos vigentes desde BD a partir del `sub` (`profileKey`) del JWT; si el `Profile` ya no existe, responde `401 Unauthorized`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Semilla RBAC y bootstrap idempotente de Admin
- **Given** una BD inicializada con `create.sql`, `alter.sql` e `insert-rbac.sql` y las variables `ADMIN_EMAIL` y `ADMIN_PASSWORD` configuradas en el entorno.
- **When** arranca `api-tamanaco` dos veces consecutivas.
- **Then** existen exactamente 3 roles (`ADMIN`, `STAFF`, `PLAYER`), los 24 permisos sembrados con sus asignaciones en `RolePermission`, un único `Email` (`Player_profileKey = NULL`), un único `Profile` (`Player_profileKey = NULL`) con `hashPassword` hasheado y un único registro en `ProfileRole` vinculándolo a `ADMIN`.

### Escenario 2: Login exitoso por correo electrónico (Admin sin Player)
- **Given** existe el perfil `ADMIN` con correo `admin@tamanaco.com` y contraseña válida.
- **When** se envía `POST /auth/login` con `{ "identifier": "ADMIN@tamanaco.com", "password": "<valida>" }`.
- **Then** responde HTTP `200` (o `201`) con `accessToken` JWT válido (expiración 8h) y `user` conteniendo `profileKey`, `email`, `playerKey: null`, `roles: ["ADMIN"]`, `permissions` (incluyendo `backoffice:access`) y sin propiedad `hashPassword`.

### Escenario 3: Login exitoso por cédula (Player con Profile vinculado)
- **Given** existe un `Player` con `IdentityDocument.docNumber = "28123456"` y un `Profile` vinculado con rol `PLAYER`.
- **When** se envía `POST /auth/login` con `{ "identifier": "28123456", "password": "<valida>" }`.
- **Then** responde con `accessToken` válido y `user` con `playerKey` igual al `profileKey` del jugador, `roles: ["PLAYER"]` y `permissions: ["players:read_self"]`.

### Escenario 4: Credenciales inválidas o jugador sin Profile
- **Given** un usuario inexistente, una contraseña errónea o un `Player` que no posee `Profile`.
- **When** se envía `POST /auth/login`.
- **Then** responde HTTP `401 Unauthorized` con mensaje genérico `"Credenciales inválidas"`.

### Escenario 5: Consulta de sesión en `GET /auth/me`
- **Given** un JWT válido emitido para un `Profile` existente.
- **When** se envía `GET /auth/me` con header `Authorization: Bearer <accessToken>`.
- **Then** responde HTTP `200` con el perfil actualizado (roles y permisos vigentes desde BD, sin `hashPassword`). Si el token falta, es inválido o está expirado, responde HTTP `401 Unauthorized`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: `sql/create.sql` (3 `UNIQUE`), nuevo `sql/insert-rbac.sql`, actualización de `.agents/scripts/init-test-db.js`.
- **Backend (`api-tamanaco/`)**: nuevas dependencias (`@nestjs/jwt`, `bcryptjs` + `@types/bcryptjs`), actualización de entidades `Profile`/`Role`/`Permission`, nuevo `api-tamanaco/src/auth/` (`AuthModule`, `AuthController`, `AuthService`, `AuthBootstrapService`, DTOs, tests), `api-tamanaco/.env.example`.
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-015`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (correo/cédula, roles `ADMIN`/`STAFF`/`PLAYER`, JWT 8h en `localStorage`, seed SQL + bootstrap `.env`, 3 constraints `UNIQUE`).
- [x] Sincronizado con Notion (https://app.notion.com/p/44139948fd4481e6afa5c21bc794d67f?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
