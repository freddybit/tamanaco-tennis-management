# [SPEC-014] Guards, Decoradores de Permisos y API de Gestión de Cuentas (Backend)

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd448131a453cefb1d1c4bfd?pvs=204
- **Rama objetivo**: `feature/SPEC-013-015-rbac-basic`

---

## 1. Problema y Objetivo
Actualmente todos los endpoints de `api-tamanaco` (`players`, `payments`, `tournaments`, `tennis-categories` y `shared`) están expuestos sin autenticación ni verificación de permisos, y no existen endpoints administrativos para crear cuentas de otros administradores o activar cuentas (`Profile`) para jugadores (`Player`) existentes.

El objetivo de `SPEC-014` es:
1. Proteger toda la API bajo una política **secure-by-default** con `JwtAuthGuard` y `PermissionsGuard`.
2. Aplicar la matriz de permisos (`@RequirePermissions`) a todos los módulos existentes y soportar la regla de autoservicio para `PLAYER` sobre su propio registro.
3. Exponer una API administrativa para gestionar perfiles (`Profile`) y sus roles (`ProfileRole`), resolviendo limpiamente tanto cuentas administrativas sin `Player` como la vinculación 1:1 `Profile ↔ Player`.

## 2. Alcance
### Incluido (In Scope)
- **Guards y Decoradores globales en `AuthModule`**:
  - `@Public()`: marca explícitamente endpoints públicos (ej. `POST /auth/login`).
  - `@RequirePermissions(...slugs)`: declara los permisos requeridos por endpoint/controlador.
  - `JwtAuthGuard` (registrado como `APP_GUARD`): exige Bearer JWT válido en toda ruta sin `@Public()`, inyectando el usuario autenticado en `request.user`.
  - `PermissionsGuard` (registrado como `APP_GUARD`): valida que `request.user.permissions` contenga los permisos declarados por `@RequirePermissions` (respondiendo `403 Forbidden` si faltan).
  - Decorador de parámetro `@CurrentUser()` para leer el usuario autenticado en controladores.
- **Protección de módulos existentes**:
  - `PlayersController`: `players:read` (`GET /players`, `GET /players/details`, `GET /players/:id`), `players:create` (`POST /players`), `players:update` (`PATCH /players/:id`), `players:delete` (`DELETE /players/:id`). Excepción controlada de autoservicio en `GET /players/:id`: permitir también si el usuario tiene `players:read_self` y `Number(id) === user.playerKey`.
  - `PaymentsController` y `ProductsController`: `payments:read`, `payments:create`, `payments:update`, `payments:delete`.
  - `TournamentsController`: `tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete`.
  - `TennisCategoriesController` (y rankings): `categories:read`, `categories:create`, `categories:update`, `categories:delete`.
  - Controladores de catálogos en `shared/` (`places`, `clubs`, `statuses`, etc.): protegidos por JWT (y permiso de escritura si exponen mutaciones `POST`/`PATCH`/`DELETE`).
- **API de Gestión de Cuentas (`AccountsController` / `AccountsService`)** bajo permiso `accounts:read` / `accounts:manage`:
  - `GET /accounts/profiles` (`accounts:read`): lista perfiles con su correo, roles, fecha de creación y resumen de `Player` vinculado (sin `hashPassword`).
  - `GET /accounts/roles` (`accounts:read`): lista roles y sus permisos asociados.
  - `POST /accounts/profiles` (`accounts:manage`): crea un `Profile` de forma transaccional en cualquiera de los dos modos:
    - **Administrador o Staff sin `Player`** (`playerKey` ausente/`null`): crea `Email(address, Player_profileKey = NULL)` + `Profile(Player_profileKey = NULL)` + `ProfileRole` (`ADMIN` o `STAFF`).
    - **Jugador existente** (`playerKey` presente): vincula `Profile(Player_profileKey = playerKey)` a un `Email` del jugador (reutilizando correo existente del jugador o creando/vinculando el correo indicado) + `ProfileRole` (por defecto `PLAYER` si no se especifican roles; también permite combinar con `STAFF` o `ADMIN`).
  - `PUT /accounts/profiles/:profileKey/roles` (`accounts:manage`): reemplaza los roles asignados (`ProfileRole`) de forma transaccional, validando existencia de roles y evitando eliminar el último `ADMIN` activo del sistema.
- **Actualización de tests**: adaptar `players.controller.spec.ts` y `test/players.e2e-spec.ts` + añadir tests unitarios/E2E de guards, permisos y endpoints de cuentas.

### Excluido (Out of Scope)
- Creación/edición dinámica de nuevos `Role` o `Permission` vía API (los 3 roles iniciales y permisos se gestionan desde `sql/insert-rbac.sql` en esta fase; roles futuros como `FINANZAS` o `ARBITRO` se podrán agregar sin cambios de código).
- Cambio de contraseña propio (`PATCH /auth/password`) y desactivación/soft-delete de perfiles (posible iteración siguiente).
- Pantalla Frontend de administración de cuentas (cubierta en una iteración futura).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Acceso a todos los módulos (`players`, `payments`, `categories`, `tournaments`, `matches`) y gestión de cuentas (`accounts:read`, `accounts:manage`) | No puede dejar el sistema sin al menos un usuario con rol `ADMIN` |
| `STAFF` | Acceso a backoffice (`backoffice:access`), CRUD completo en `players`, `tournaments` y `matches`, y lectura (`GET`) en `payments`, `categories` y catálogos `shared` | Recibe `403 Forbidden` en `/accounts/**` y en mutaciones (`POST`/`PATCH`/`DELETE`) de `payments` y `categories` |
| `PLAYER` | `GET /auth/me` y `GET /players/:id` solo cuando `:id` coincide con su propio `playerKey` | Recibe `403 Forbidden` en cualquier otro endpoint administrativo o en `GET /players/:otherId` |
| No autenticado | Solo `POST /auth/login` (`@Public()`) | Recibe `401 Unauthorized` en cualquier otra ruta |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero que todos los endpoints del club rechacen peticiones sin sesión (`401`) o sin permisos (`403`) para proteger los datos de jugadores y finanzas.
- **HU-2**: Como administrador, quiero crear cuentas para otros administradores y personal `STAFF` sin necesidad de registrarlos como jugadores (`Player_profileKey = NULL`).
- **HU-3**: Como administrador, quiero activar el acceso (`Profile`) de un jugador ya registrado vinculando su correo y asignándole el rol `PLAYER` (o combinarlo con `STAFF`/`ADMIN` si colabora en el club).
- **HU-4**: Como administrador, quiero consultar roles disponibles y actualizar los roles de una cuenta existente sin riesgo de bloquear el sistema quedándome sin administradores.
- **HU-5**: Como personal `STAFF`, quiero gestionar jugadores, torneos y partidos y consultar pagos/categorías sin poder modificar registros financieros ni gestionar cuentas de usuarios.
- **HU-6**: Como jugador autenticado, quiero consultar mi propia ficha en `GET /players/:miId`, sin poder ver ni modificar fichas de otros jugadores.

## 5. Reglas de Negocio
1. **RN-1 (Secure-by-default)**: Todo endpoint sin `@Public()` exige JWT válido (`401`). Toda ruta con `@RequirePermissions` exige que el usuario posea **todos** los slugs indicados (`403` si falta al menos uno).
2. **RN-2 (Autoservicio `PLAYER`)**: En `GET /players/:id`, se autoriza el acceso si el usuario posee `players:read` **o** si posee `players:read_self` y `user.playerKey === Number(id)`. Cualquier otra combinación responde `403 Forbidden`.
3. **RN-3 (Vinculación `Profile ↔ Player` 1:1)**:
   - Al crear un `Profile` con `playerKey`:
     - Si el `Player` no existe → `404 Not Found`.
     - Si el `Player` ya posee un `Profile` (`Profile_Player_UQ`) → `409 Conflict`.
     - Si se envía `email` y ya pertenece a otro `Player` o a otro `Profile` → `409 Conflict`.
     - Si se omite `email` y el jugador ya tiene exactamente un `Email` registrado sin `Profile`, se reutiliza ese `Email`; si el jugador tiene 0 correos (o varios y no se especificó cuál), responde `400 Bad Request` indicando que debe especificar el correo.
4. **RN-4 (Cuenta Admin/Staff sin `Player`)**:
   - Al crear un `Profile` sin `playerKey`, `email`, `password` (mínimo 8 caracteres) y al menos un rol (ej. `ADMIN` o `STAFF`) son obligatorios.
   - Si `email` ya está registrado en `Email` asociado a otro `Profile` o `Player` → `409 Conflict`.
   - `Email.Player_profileKey` y `Profile.Player_profileKey` quedan en `NULL`.
5. **RN-5 (Protección anti-lockout)**: En `PUT /accounts/profiles/:profileKey/roles`, la lista de roles no puede estar vacía (`400 Bad Request`). Si la actualización removiera el rol `ADMIN` del único perfil que actualmente tiene rol `ADMIN`, la operación se rechaza con `400 Bad Request` (o `409 Conflict`).
6. **RN-6 (No exposición de hashes)**: Ningún endpoint de `/accounts/**` devuelve `hashPassword`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Bloqueo sin token (`401`)
- **Given** un cliente sin header `Authorization`.
- **When** envía `GET /players` o `POST /players`.
- **Then** responde HTTP `401 Unauthorized`.

### Escenario 2: Bloqueo por falta de permisos (`403`)
- **Given** un usuario autenticado con rol `PLAYER` (`playerKey = 5`).
- **When** envía `GET /players`, `POST /players` o `GET /players/6`.
- **Then** responde HTTP `403 Forbidden`.

### Escenario 3: Autoservicio permitido para `PLAYER`
- **Given** un usuario autenticado con rol `PLAYER` (`playerKey = 5`, permiso `players:read_self`).
- **When** envía `GET /players/5` con su JWT válido.
- **Then** responde HTTP `200` con los datos de su jugador.

### Escenario 4: Autorización granular para rol `STAFF`
- **Given** un usuario autenticado con rol `STAFF` (permisos operativos en `players`/`tournaments`/`matches` y solo lectura en `payments`/`categories`, sin `accounts:*`).
- **When** envía `GET /players`, `GET /payments` y `POST /tournaments`, y luego intenta `POST /payments` y `GET /accounts/profiles`.
- **Then** las operaciones permitidas responden `200`/`201`, mientras que `POST /payments` y `GET /accounts/profiles` responden HTTP `403 Forbidden`.

### Escenario 5: Alta de cuenta `ADMIN` o `STAFF` sin `Player`
- **Given** un usuario autenticado con permiso `accounts:manage`.
- **When** envía `POST /accounts/profiles` con `{ "email": "staff@tamanaco.com", "password": "Password123!", "roleNames": ["STAFF"] }` (sin `playerKey`).
- **Then** responde HTTP `201`, crea `Email` (`Player_profileKey = NULL`), `Profile` (`Player_profileKey = NULL`), `ProfileRole(STAFF)` y el nuevo usuario puede autenticarse inmediatamente vía `POST /auth/login`.

### Escenario 6: Activación de cuenta para un `Player` existente y control de duplicados
- **Given** existe un `Player` (`profileKey = 10`) con correo `jugador@tamanaco.com` y cédula `25000111`, sin `Profile`.
- **When** un `ADMIN` envía `POST /accounts/profiles` con `{ "playerKey": 10, "password": "Password123!" }`.
- **Then** responde HTTP `201`, vincula `Profile` al `Player` 10 y a su `Email`, asigna rol `PLAYER` por defecto, y el jugador puede hacer login por correo o cédula. Si se repite la misma petición para el `Player` 10, responde HTTP `409 Conflict`.

### Escenario 7: Protección anti-lockout en cambio de roles
- **Given** existe un único perfil con rol `ADMIN` en la BD.
- **When** ese administrador intenta `PUT /accounts/profiles/:id/roles` con `{ "roleNames": ["STAFF"] }`.
- **Then** responde HTTP `400 Bad Request` impidiendo dejar el sistema sin administradores.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios adicionales respecto a `SPEC-013`.
- **Backend (`api-tamanaco/`)**: `auth/` (guards, decoradores), nuevo módulo/controlador `accounts` (dentro de `auth/` o `accounts/`), anotaciones `@RequirePermissions` en `players/`, `payments/`, `tournaments/`, `tennis-categories/`, `shared/`, y actualización de suites de tests.
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-015`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner.
- [x] Sincronizado con Notion (https://app.notion.com/p/44139948fd448131a453cefb1d1c4bfd?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
