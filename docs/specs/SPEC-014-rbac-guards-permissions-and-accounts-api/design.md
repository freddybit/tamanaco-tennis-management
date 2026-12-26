# [DESIGN-014] Diseño Técnico — Guards, Decoradores de Permisos y API de Gestión de Cuentas

- **Spec asociado**: `docs/specs/SPEC-014-rbac-guards-permissions-and-accounts-api/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0001-rbac-jwt-architecture.md`

---

## 1. Arquitectura General y Flujo

Se implementa autorización **secure-by-default** registrando `JwtAuthGuard` y `PermissionsGuard` como `APP_GUARD` globales en `AuthModule`. Además, se expone `AccountsController` (`/accounts`) respaldado por `AccountsService` y `AccountsRepository` (dentro de `AuthModule` o subcarpeta `accounts/` del dominio `auth/` para evitar dependencias circulares).

```mermaid
sequenceDiagram
    participant Client as Cliente HTTP
    participant JwtG as JwtAuthGuard (APP_GUARD)
    participant PermG as PermissionsGuard (APP_GUARD)
    participant Ctrl as Controller (@RequirePermissions)
    participant Svc as Domain Service

    Client->>JwtG: Request + Authorization: Bearer <jwt>
    alt Ruta marcada con @Public()
        JwtG-->>Ctrl: Permitido sin JWT
    else Ruta protegida
        JwtG->>JwtG: verifyAsync(token) + AuthService.validateSessionUser(sub)
        alt Token ausente / expirado / perfil borrado
            JwtG-->>Client: 401 Unauthorized
        else Sesión válida (request.user hidratado desde BD)
            JwtG->>PermG: canActivate()
            alt Sin @RequirePermissions / @RequireAnyPermission
                PermG-->>Ctrl: Permitido
            else Verifica slugs en request.user.permissions
                alt Permiso faltante
                    PermG-->>Client: 403 Forbidden
                else Permiso concedido
                    PermG-->>Ctrl: Ejecuta handler
                    Ctrl->>Svc: Operación de negocio (+ check ownership si players:read_self)
                    Svc-->>Client: 200 / 201
                end
            end
        end
    end
```

---

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios adicionales respecto a `DESIGN-013` (utiliza `Profile`, `Email`, `Player`, `Role`, `Permission`, `RolePermission`, `ProfileRole` y los constraints `Profile_Email_UQ`, `Profile_Player_UQ`, `ProfileRole_UQ`).

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### Decoradores y Guards (`api-tamanaco/src/auth/`)
- `decorators/public.decorator.ts`: `@Public()` (`SetMetadata(IS_PUBLIC_KEY, true)`).
- `decorators/require-permissions.decorator.ts`:
  - `@RequirePermissions(...permissions: string[])` (requiere **todos** los permisos — lógica AND).
  - `@RequireAnyPermission(...permissions: string[])` (requiere **al menos uno** — lógica OR, usada en `GET /players/:id` para `players:read` | `players:read_self`).
- `decorators/current-user.decorator.ts`: `@CurrentUser()` extrae `request.user` (`AuthUserDto`).
- `guards/jwt-auth.guard.ts`:
  1. Si `@Public()` está presente en handler o clase → `return true`.
  2. Extrae `Authorization: Bearer <token>`. Si falta → `401 Unauthorized`.
  3. Verifica firma y expiración con `JwtService.verifyAsync<JwtPayload>(token)`. Si falla → `401 Unauthorized`.
  4. Llama a `AuthService.getActiveUserByProfileKey(payload.sub)`. Si devuelve `null` → `401 Unauthorized`.
  5. Asigna `request.user = activeUser` y retorna `true`.
- `guards/permissions.guard.ts`:
  1. Si `@Public()` está presente → `return true`.
  2. Lee metadatos `REQUIRED_PERMISSIONS_KEY` (AND) y `REQUIRED_ANY_PERMISSIONS_KEY` (OR). Si ninguno está definido → `return true`.
  3. Evalúa contra `request.user.permissions`. Si no cumple → lanza `ForbiddenException('No tienes permisos suficientes para realizar esta acción')` (`403`).

### Matriz de Protección de Controladores Existentes (8 controladores)

| Controlador | Endpoints | Decorador de Permiso | `ADMIN` | `STAFF` | `PLAYER` |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `AuthController` | `POST /auth/login` | `@Public()` | ✅ | ✅ | ✅ |
| `AuthController` | `GET /auth/me` | Solo JWT | ✅ | ✅ | ✅ |
| `PlayersController` | `GET /players`, `GET /players/details` | `@RequirePermissions('players:read')` | ✅ | ✅ | ❌ `403` |
| `PlayersController` | `GET /players/:id` | `@RequireAnyPermission('players:read', 'players:read_self')` + check `id === user.playerKey` si carece de `players:read` | ✅ | ✅ | ✅ solo propio (`403` otros) |
| `PlayersController` | `POST /players` | `@RequirePermissions('players:create')` | ✅ | ✅ | ❌ `403` |
| `PlayersController` | `PATCH /players/:id` | `@RequirePermissions('players:update')` | ✅ | ✅ | ❌ `403` |
| `PlayersController` | `DELETE /players/:id` | `@RequirePermissions('players:delete')` | ✅ | ✅ | ❌ `403` |
| `PaymentsController` | `GET /payments`, `GET /payments/:id` | `@RequirePermissions('payments:read')` | ✅ | ✅ | ❌ `403` |
| `PaymentsController` | `POST /payments` | `@RequirePermissions('payments:create')` | ✅ | ❌ `403` | ❌ `403` |
| `PaymentsController` | `PATCH /payments/:id` | `@RequirePermissions('payments:update')` | ✅ | ❌ `403` | ❌ `403` |
| `PaymentsController` | `DELETE /payments/:id` | `@RequirePermissions('payments:delete')` | ✅ | ❌ `403` | ❌ `403` |
| `ProductsController` | `GET /products`, `GET /products/:id` | `@RequirePermissions('payments:read')` | ✅ | ✅ | ❌ `403` |
| `ProductsController` | `POST /products` | `@RequirePermissions('payments:create')` | ✅ | ❌ `403` | ❌ `403` |
| `ProductsController` | `DELETE /products/:id` | `@RequirePermissions('payments:delete')` | ✅ | ❌ `403` | ❌ `403` |
| `TournamentsController` | `GET /tournaments`, `GET /tournaments/:id` | `@RequirePermissions('tournaments:read')` | ✅ | ✅ | ❌ `403` |
| `TournamentsController` | `POST /tournaments` | `@RequirePermissions('tournaments:create')` | ✅ | ✅ | ❌ `403` |
| `TournamentsController` | `PATCH /tournaments/:id` | `@RequirePermissions('tournaments:update')` | ✅ | ✅ | ❌ `403` |
| `TournamentsController` | `DELETE /tournaments/:id` | `@RequirePermissions('tournaments:delete')` | ✅ | ✅ | ❌ `403` |
| `TennisCategoriesController` | `GET /tennis-categories`, `GET :id` | `@RequirePermissions('categories:read')` | ✅ | ✅ | ❌ `403` |
| `TennisCategoriesController` | `POST /tennis-categories` | `@RequirePermissions('categories:create')` | ✅ | ❌ `403` | ❌ `403` |
| `TennisCategoriesController` | `PATCH /tennis-categories/:id` | `@RequirePermissions('categories:update')` | ✅ | ❌ `403` | ❌ `403` |
| `TennisCategoriesController` | `DELETE /tennis-categories/:id` | `@RequirePermissions('categories:delete')` | ✅ | ❌ `403` | ❌ `403` |
| `RankingController` | `GET /ranking`, `GET /ranking/:id` | `@RequirePermissions('categories:read')` | ✅ | ✅ | ❌ `403` |
| `RankingController` | `POST /ranking` | `@RequirePermissions('categories:create')` | ✅ | ❌ `403` | ❌ `403` |
| `RankingController` | `DELETE /ranking/:id` | `@RequirePermissions('categories:delete')` | ✅ | ❌ `403` | ❌ `403` |
| `ClubController` | `GET /clubs`, `GET /clubs/:clubKey` | `@RequirePermissions('backoffice:access')` | ✅ | ✅ | ❌ `403` |
| `ClubController` | `POST /clubs` | `@RequirePermissions('accounts:manage')` | ✅ | ❌ `403` | ❌ `403` |
| `PlaceController` | `GET /place`, `GET :placeKey`, `GET parent/:parentKey` | `@RequirePermissions('backoffice:access')` | ✅ | ✅ | ❌ `403` |
| `PlaceController` | `POST /place`, `DELETE /place/:placeKey` | `@RequirePermissions('accounts:manage')` | ✅ | ❌ `403` | ❌ `403` |

### Endpoints de Gestión de Cuentas (`AccountsController` — prefijo `/accounts`)
| Método | Ruta | Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/accounts/profiles` | `accounts:read` | — | `AccountProfileDto[]` | `200`, `401`, `403` |
| `GET` | `/accounts/roles` | `accounts:read` | — | `RoleWithPermissionsDto[]` | `200`, `401`, `403` |
| `POST` | `/accounts/profiles` | `accounts:manage` | `CreateProfileDto` | `AccountProfileDto` | `201`, `400`, `401`, `403`, `404`, `409` |
| `PUT` | `/accounts/profiles/:profileKey/roles` | `accounts:manage` | `UpdateProfileRolesDto` | `AccountProfileDto` | `200`, `400`, `401`, `403`, `404` |

### DTOs de Cuentas (`api-tamanaco/src/auth/dto/`)
- **`CreateProfileDto`**:
  ```ts
  export class CreateProfileDto {
    @IsOptional()
    @IsEmail()
    email?: string;

    @IsString()
    @MinLength(8)
    password!: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    playerKey?: number | null;

    @IsOptional()
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    roleNames?: string[];
  }
  ```
- **`UpdateProfileRolesDto`**:
  ```ts
  export class UpdateProfileRolesDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    roleNames!: string[];
  }
  ```

### Transacciones y Reglas de Negocio en `AccountsService`
1. **`createProfile(dto)`** (transacción con `DataSource.createQueryRunner()`):
   - Normaliza `roleNames` (trim + uppercase + deduplicar):
     - Sin `playerKey`: `email` y `roleNames` son obligatorios (`400 Bad Request` si faltan).
     - Con `playerKey`: si `roleNames` se omite, asigna `['PLAYER']` por defecto.
   - Valida que todos los `roleNames` existan en `Role`; si alguno no existe → `400 Bad Request`.
   - **Caso A — Cuenta Admin/Staff sin `Player` (`playerKey == null`)**:
     - Normaliza `email = dto.email.trim().toLowerCase()`.
     - Verifica que no exista un `Email` con ese `address` (si ya existe → `409 Conflict`).
     - Inserta `Email(address, Player_profileKey = null)`.
     - Hashea `password` con `bcryptjs` e inserta `Profile(hashPassword, profileCreationDate = new Date(), email_emailKey, player_profileKey = null)`.
   - **Caso B — Activar `Profile` para `Player` existente (`playerKey != null`)**:
     - Busca `Player` por `profileKey` con sus `emails` y `profile`. Si no existe → `404 Not Found`.
     - Si `player.profile` ya existe → `409 Conflict` (`"El jugador ya posee una cuenta activa"`).
     - Resuelve el `Email` a vincular:
       - Si se envió `dto.email`: normaliza y busca en `Email`. Si ya existe asociado a otro `Player` o a otro `Profile` → `409 Conflict`. Si ya pertenece a este `Player`, lo reutiliza; si no existe, crea `Email(address, Player_profileKey = player.profileKey)`.
       - Si NO se envió `dto.email`: si el jugador tiene exactamente 1 `Email`, lo reutiliza; si tiene 0 o >1 correos, responde `400 Bad Request` pidiendo especificar el correo.
     - Hashea `password` e inserta `Profile(hashPassword, profileCreationDate = new Date(), email_emailKey, player_profileKey = player.profileKey)`.
   - Inserta las filas `ProfileRole` correspondientes, hace commit y retorna el perfil mapeado **sin `hashPassword`**.
   - Mapeo defensivo de códigos PostgreSQL: `23505` → `409 Conflict`, `23503`/`23502`/`22P02` → `400 Bad Request`.
2. **`updateProfileRoles(profileKey, dto)`** (transacción con `QueryRunner`):
   - Verifica que el `Profile` exista (`404 Not Found` si no existe).
   - Normaliza y deduplica `dto.roleNames`, valida que todos existan en `Role` (`400 Bad Request`).
   - **Protección anti-lockout**: si el perfil actualmente tiene rol `ADMIN` y el nuevo set de roles NO contiene `ADMIN`, cuenta cuántos perfiles tienen rol `ADMIN` en `ProfileRole`. Si el conteo es `<= 1`, rechaza con `400 Bad Request` (`"No se puede remover el rol ADMIN del último administrador del sistema"`).
   - Reemplaza los `ProfileRole` del perfil dentro de la transacción y retorna el perfil actualizado sin `hashPassword`.

---

## 4. Diseño Frontend (`front-tamanaco/`)
Sin cambios en `SPEC-014` (cubierto en `DESIGN-015`).

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Unitarias**:
  - `jwt-auth.guard.spec.ts`: ruta `@Public()`, sin header (`401`), token inválido (`401`), perfil borrado (`401`), sesión válida hidratando `request.user`.
  - `permissions.guard.spec.ts`: `@RequirePermissions` (AND), `@RequireAnyPermission` (OR), denegación `403` para `STAFF` y `PLAYER`.
  - `accounts.service.spec.ts`: alta `ADMIN`/`STAFF` sin `Player`, alta vinculada a `Player` existente, duplicado `409`, `Player` inexistente `404`, cambio de roles y bloqueo anti-lockout `400`.
  - Actualizar `players.controller.spec.ts`: probar `GET /players/:id` para `ADMIN`/`STAFF` (`players:read`), `PLAYER` propio (`200`) y `PLAYER` ajeno (`403`).
- **API E2E**:
  - `test/accounts-rbac.e2e-spec.ts` + actualizar `test/players.e2e-spec.ts` para autenticarse como `ADMIN` y cubrir los escenarios `401`, `403` (`STAFF` vs `PLAYER`), autoservicio `PLAYER`, creación de cuentas y anti-lockout.

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y `api-tamanaco/AGENTS.md`.
- [x] Todos los 8 controladores existentes + 2 nuevos controladores cubiertos en la matriz RBAC.
- [x] **Aprobado por el usuario (Gate 2)**.
