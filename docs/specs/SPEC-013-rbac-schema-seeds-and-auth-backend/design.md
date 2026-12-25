# [DESIGN-013] Diseño Técnico — Esquema RBAC, Semillas, Bootstrap Admin y Autenticación JWT

- **Spec asociado**: `docs/specs/SPEC-013-rbac-schema-seeds-and-auth-backend/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0001-rbac-jwt-architecture.md`

---

## 1. Arquitectura General y Flujo

El nuevo módulo `AuthModule` en `api-tamanaco/src/auth/` sigue la separación `controllers/` → `services/` → `repositories/` → `dto/` sobre las entidades RBAC ya registradas en `SharedModule` (`Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`, `Email`, `IdentityDocument`).

```mermaid
sequenceDiagram
    participant Client as Cliente / Angular UI
    participant Ctrl as AuthController
    participant Svc as AuthService
    participant Repo as AuthRepository
    participant DB as PostgreSQL

    Client->>Ctrl: POST /auth/login { identifier, password }
    Ctrl->>Svc: login(dto)
    alt identifier contiene '@'
        Svc->>Repo: findProfileByEmail(normalizedEmail)
        Repo->>DB: SELECT profile + email + player + roles + permissions
    else identifier es cédula (sin '@')
        Svc->>Repo: findProfilesByDocNumber(normalizedDoc)
        Repo->>DB: SELECT identitydocument -> player -> profile + roles + permissions
    end
    DB-->>Repo: Profile | null
    Repo-->>Svc: Profile | null
    Svc->>Svc: bcrypt.compare(password, profile.hashPassword)
    alt válido
        Svc->>Svc: jwtService.signAsync(payload, { expiresIn })
        Svc-->>Ctrl: { accessToken, expiresIn, user }
        Ctrl-->>Client: 200 OK
    else inválido / ausente / ambiguo
        Svc-->>Ctrl: UnauthorizedException("Credenciales inválidas")
        Ctrl-->>Client: 401 Unauthorized
    end
```

### Flujo de Bootstrap Idempotente (`AuthBootstrapService`)
Al arrancar NestJS (`onApplicationBootstrap()`):
1. Lee `ADMIN_EMAIL` y `ADMIN_PASSWORD` desde `ConfigService`. Si alguno falta o está vacío, registra `Logger.warn` y termina sin lanzar error.
2. Verifica que el rol `ADMIN` exista en `role` (si no existe, registra `Logger.warn` indicando ejecutar `sql/insert-rbac.sql` y sale sin romper el arranque).
3. Abre una transacción (`DataSource.createQueryRunner()`):
   - Normaliza `email = ADMIN_EMAIL.trim().toLowerCase()`.
   - Busca `Email` por `address`. Si no existe, inserta `Email(address, Player_profileKey = null)`.
   - Busca `Profile` por `email_emailKey`. Si no existe, hashea `ADMIN_PASSWORD` con `bcryptjs` (salt rounds = `10`) e inserta `Profile(hashPassword, profileCreationDate = new Date(), email_emailKey, player_profileKey = null)`.
   - Garantiza la existencia de `ProfileRole(profile_profileKey, role_roleKey = ADMIN.roleKey)` (evitando duplicados).
   - Commit y log informativo (nunca loguea `ADMIN_PASSWORD` ni `hashPassword`).

---

## 2. Diseño de Base de Datos (`sql/`)

### Cambios en `sql/create.sql`
Se añaden únicamente 3 restricciones `UNIQUE` sobre las tablas RBAC existentes (sin crear ni eliminar tablas, manteniendo 38 tablas y 51 FKs):

| Tabla | Restricción agregada | Propósito |
| :--- | :--- | :--- |
| `Profile` | `CONSTRAINT Profile_Email_UQ UNIQUE (Email_EmailKey)` | Un `Email` solo puede vincularse a un `Profile` |
| `Role` | `CONSTRAINT Role_Name_UQ UNIQUE (roleName)` | Evitar roles duplicados y permitir `ON CONFLICT (roleName)` |
| `Permission` | `CONSTRAINT Permission_Slug_UQ UNIQUE (slug)` | Evitar permisos duplicados y permitir `ON CONFLICT (slug)` |

### Cambios en `sql/alter.sql` y `sql/drop.sql`
- Sin cambios (`51` FKs y `38` `DROP TABLE IF EXISTS` permanecen intactos).

### Nueva Semilla `sql/insert-rbac.sql`
Script 100% idempotente (sin PKs fijas hardcodeadas):
1. **3 Roles** (`ON CONFLICT (roleName) DO NOTHING`):
   - `ADMIN` — Administrador general del club con acceso total al backoffice y gestión de cuentas.
   - `STAFF` — Personal operativo / coordinador con gestión de jugadores, torneos y partidos, y lectura de pagos y categorías.
   - `PLAYER` — Jugador afiliado con acceso restringido a su propia información.
2. **24 Permisos** (`ON CONFLICT (slug) DO NOTHING`):
   - `backoffice`: `backoffice:access`
   - `accounts`: `accounts:read`, `accounts:manage`
   - `players`: `players:read`, `players:create`, `players:update`, `players:delete`, `players:read_self`
   - `payments`: `payments:read`, `payments:create`, `payments:update`, `payments:delete`
   - `categories`: `categories:read`, `categories:create`, `categories:update`, `categories:delete`
   - `tournaments`: `tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete`
   - `matches`: `matches:read`, `matches:create`, `matches:update`, `matches:delete`
3. **Asignaciones `RolePermission`** (`ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING`):
   - `ADMIN`: los **24 permisos**.
   - `STAFF`: **15 permisos** (`backoffice:access`, `players:read`, `players:create`, `players:update`, `players:delete`, `tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete`, `matches:read`, `matches:create`, `matches:update`, `matches:delete`, `payments:read`, `categories:read`).
   - `PLAYER`: **1 permiso** (`players:read_self`).

### Infraestructura de BD de pruebas (`.agents/scripts/init-test-db.js`)
- Añadir `'sql/insert-rbac.sql'` al array `scripts` después de `'sql/insert-status.sql'`.
- También actualizar `api-tamanaco/src/app.module.ts` para desactivar SSL cuando `DATABASE_URL` apunte a `localhost`/`127.0.0.1` (deuda técnica #3 en `PROJECT_CONTEXT.md`, necesaria para correr `jest-e2e` contra `docker-compose.test.yml`).

### Impacto en Entidades TypeORM (`api-tamanaco/src/shared/entities/`)
- `profile.entity.ts`: añadir `unique: true` en `@Column({ name: 'email_emailkey', type: 'int', unique: true })`.
- `role.entity.ts`: añadir `unique: true` en `@Column({ name: 'rolename', type: 'varchar', length: 100, unique: true })`.
- `permission.entity.ts`: añadir `unique: true` en `@Column({ name: 'slug', type: 'text', unique: true })`.
- Verificación obligatoria: `node .agents/scripts/verify-schema-sync.js` debe reportar `38/38` tablas, `51/51` FKs y `0` errores.

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### Dependencias y Configuración
- Instalar en `api-tamanaco/`: `@nestjs/jwt`, `bcryptjs`, y devDependency `@types/bcryptjs`.
- Variables de entorno documentadas en `api-tamanaco/.env.example`:
  - `JWT_SECRET` (requerida para firma/verificación JWT; si falta, lanzar error explícito al inicializar `JwtModule`).
  - `JWT_EXPIRES_IN=8h` (default `'8h'`).
  - `ADMIN_EMAIL` (opcional en dev/test; si presente junto con `ADMIN_PASSWORD`, dispara bootstrap).
  - `ADMIN_PASSWORD` (mínimo 8 caracteres recomendado).

### Endpoints (`AuthController` — prefijo `/auth`)
| Método | Ruta | Auth / Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | `@Public()` | `LoginDto` | `LoginResponseDto` | `200`, `400`, `401` |
| `GET` | `/auth/me` | JWT requerido | — | `AuthUserDto` | `200`, `401` |

### DTOs y Tipos (`api-tamanaco/src/auth/dto/` & `interfaces/`)
- **`LoginDto`**:
  ```ts
  export class LoginDto {
    @IsString()
    @IsNotEmpty()
    identifier!: string; // correo electrónico o número de cédula

    @IsString()
    @IsNotEmpty()
    password!: string;
  }
  ```
- **`AuthUserDto`** (nunca expone `hashPassword`):
  ```ts
  export interface AuthPlayerSummary {
    profileKey: number;
    firstName: string;
    firstLastname: string;
  }

  export interface AuthUserDto {
    profileKey: number;
    email: string;
    playerKey: number | null;
    displayName: string; // "firstName firstLastname" si tiene Player; si no, parte local del email
    roles: string[];
    permissions: string[];
    player: AuthPlayerSummary | null;
  }
  ```
- **`LoginResponseDto`**:
  ```ts
  export interface LoginResponseDto {
    accessToken: string;
    expiresIn: string;
    user: AuthUserDto;
  }
  ```
- **`JwtPayload`**:
  ```ts
  export interface JwtPayload {
    sub: number;
    email: string;
    playerKey: number | null;
    roles: string[];
    permissions: string[];
  }
  ```

### Estructura de Archivos (`api-tamanaco/src/auth/`)
- `auth.module.ts`
- `controllers/auth.controller.ts`
- `services/auth.service.ts`
- `services/auth-bootstrap.service.ts`
- `repositories/auth.repository.ts`
- `dto/login.dto.ts`
- `interfaces/auth.interfaces.ts`

### Validaciones y Reglas Técnicas
- **Resolución de `identifier`**:
  - Contiene `'@'` → `identifier.trim().toLowerCase()` → búsqueda insensible a mayúsculas `LOWER(email.address) = :address` en `Profile`.
  - No contiene `'@'` → `identifier.trim()` → búsqueda `LOWER(TRIM(doc.docnumber)) = LOWER(:docNumber)` en `IdentityDocument` con relación a `player` y `player.profile`. Si devuelve `> 1` perfiles distintos, registra `Logger.warn` por cédula ambigua y lanza `UnauthorizedException('Credenciales inválidas')`.
- **Seguridad**:
  - `bcryptjs.compare` ejecutado sobre `profile.hashPassword`.
  - Misma excepción `UnauthorizedException('Credenciales inválidas')` para usuario inexistente, jugador sin `Profile` o contraseña errónea.
  - En `GET /auth/me`, se recarga el `Profile` desde BD con `AuthRepository.findProfileById(profileKey)`; si fue eliminado tras emitir el JWT, responde `401 Unauthorized`.

---

## 4. Diseño Frontend (`front-tamanaco/`)
Sin cambios en `SPEC-013` (cubierto en `DESIGN-015`).

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**:
  - `node .agents/scripts/verify-schema-sync.js` → `38/38` tablas, `51/51` FKs, `0` errores.
  - `nest build` y auditoría estática verificando que no existan secretos hardcodeados ni `hashPassword` serializado.
- **Unitarias (`api-tamanaco/src/auth/**/*.spec.ts`)**:
  - `auth.service.spec.ts`: login por correo (case-insensitive), login por cédula, cédula ambigua (`401`), jugador sin `Profile` (`401`), contraseña errónea (`401`), `getMe` con perfil existente y con perfil eliminado (`401`), verificación de ausencia de `hashPassword`.
  - `auth-bootstrap.service.spec.ts`: creación idempotente del primer `ADMIN`, omisión con `warn` sin env vars, no duplicación en segunda ejecución.
- **API E2E (`api-tamanaco/test/auth.e2e-spec.ts`)**:
  - Escenarios 1–5 del `spec.md` contra BD de pruebas inicializada con `init-test-db.js` (verificando 3 roles, 24 permisos, login correo/cédula, `401` uniforme y `GET /auth/me`).

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `sql/AGENTS.md` y `api-tamanaco/AGENTS.md`.
- [x] Contratos BD ↔ TypeORM ↔ API consistentes y 3 roles (`ADMIN`, `STAFF`, `PLAYER`) completos.
- [x] **Aprobado por el usuario (Gate 2)**.
