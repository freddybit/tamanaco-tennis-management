# [DESIGN-BLOCK-1] Diseño Técnico — Bloque 1 Backend (`SPEC-001` a `SPEC-006`)

- **Specs cubiertos**: `SPEC-001`, `SPEC-002`, `SPEC-003`, `SPEC-004`, `SPEC-005`, `SPEC-006`
- **Estado**: `Pendiente Gate 2`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **Rama de implementación**: `fix/SPEC-001-006-players-backend` desde `dev` (1 commit convencional trazado por cada `SPEC-XXX`)

---

## 1. Arquitectura y Flujo Transaccional (`POST` y `PATCH /players`)

```mermaid
sequenceDiagram
    participant Client as Angular / API Client
    participant Pipe as ValidationPipe (main.ts)
    participant Ctrl as PlayersController
    participant Svc as PlayersService
    participant DB as PostgreSQL (QueryRunner)

    Client->>Pipe: POST / PATCH /players
    Pipe-->>Client: 400 Bad Request (si DTO inválido)
    Pipe->>Ctrl: DTO validado y transformado
    Ctrl->>Svc: create() / update()
    Svc->>DB: BEGIN Transaction
    Svc->>DB: Save Player + IdentityDocument + Emails + Phones + Clubs + Categories
    Svc->>DB: Save Stats + Account (1:1) + PlayerStatus (Al día)
    alt Error PG 23505 (UNIQUE)
        DB-->>Svc: code 23505
        Svc->>DB: ROLLBACK
        Svc-->>Client: 409 Conflict
    else Error PG 23503 (FK)
        DB-->>Svc: code 23503
        Svc->>DB: ROLLBACK
        Svc-->>Client: 400 Bad Request
    else Éxito
        Svc->>DB: COMMIT
        Svc-->>Client: 201 / 200 Player con relaciones
    end
```

---

## 2. Diseño Detallado por Spec (1 Commit por Spec)

### `SPEC-001` — Alta de `PlayerTennisCategory` (`NOT NULL` + deduplicación)
- **Archivos**: `api-tamanaco/src/players/services/players.service.ts`, `api-tamanaco/src/players/players.module.ts`.
- **Cambio**:
  - Importar `PlayerTennisCategory` desde `../../tennis-categories/entities/player-tennis-category.entity`.
  - Deduplicar `Array.from(new Set(createPlayerDto.tennisCategoriesKeys))` (y también `clubsKeys`).
  - Instanciar `new PlayerTennisCategory({ player_profileKey: savedPlayer.profileKey, tennisCategory_catKey: catKey, rankingPosition: 0, lastUpdate: new Date() })` y guardar vía `queryRunner.manager.save(PlayerTennisCategory, entity)`.

### `SPEC-002` — Alta automática de `Account` (1:1) y `PlayerStatus` (`Al día`)
- **Archivos**: `api-tamanaco/src/players/players.module.ts`, `api-tamanaco/src/players/services/players.service.ts`.
- **Cambio**:
  - Registrar `Account`, `PlayerStatus`, `Status` y `PlayerTennisCategory` en `TypeOrmModule.forFeature([...])` de `PlayersModule` si aplica.
  - Dentro de la misma transacción `QueryRunner` de `PlayersService.create()`:
    1. Crear `Account`:
       - `accountNumber`: `100000 + savedPlayer.profileKey` (entero único determinista derivado del `profileKey`, evitando colisiones en concurrencia).
       - `statusAccount`: `'ACTIVE'`, `balance`: `0`, `creditLimit`: `0`, `currency`: `'USD'`.
       - `lastPaymentDate`: `now`, `lastChargeDate`: `null`, `createdAt`: `now`, `updatedAt`: `now`, `player_profileKey`: `savedPlayer.profileKey`.
    2. Buscar el estado semilla `Al día` (`statusName: 'Al día'`, fallback `statusKey: 1`); si no existe lanzar `InternalServerErrorException` disparando `rollback`.
    3. Crear `PlayerStatus`: `playerStatusDate: now`, `Player_profileKey: savedPlayer.profileKey`, `Status_statusKey: activeStatus.statusKey`.

### `SPEC-003` — Clases DTO con `class-validator`, `ValidationPipe` y mapeo de errores `400`/`409`
- **Hallazgo crítico adicional en `main.ts`**: `app.useGlobalPipes(...)` estaba invocado **después** de `await app.listen(...)`, por lo que nunca se aplicaba a las rutas. Se moverá **antes** de `await app.listen(...)`.
- **Archivos**:
  - `api-tamanaco/src/main.ts`
  - `api-tamanaco/src/shared/dto/create-email.dto.ts` → clase con `@IsEmail()`, `@MaxLength(255)`, `@IsOptional() @IsInt()` en `Player_profileKey`.
  - `api-tamanaco/src/shared/dto/create-phone.dto.ts` → clase con `@IsString() @IsNotEmpty()` en `areaCode`, `operatorCode`, `phoneNumber`, `@IsOptional() @IsInt()` en `Player_profileKey`.
  - `api-tamanaco/src/shared/dto/create-identity-document.dto.ts` → clase con `@IsString() @IsNotEmpty()` en `type`, `docNumber`, `@IsOptional() @IsInt()` en `Player_profileKey`.
  - `api-tamanaco/src/shared/dto/create-stats.dto.ts` → clase con validadores `@IsNumber()`/`@IsInt()`.
  - `api-tamanaco/src/players/dto/create-player.dto.ts` → clase con `@IsString()`, `@IsNotEmpty()`, `@IsOptional()`, `@IsInt()`, `@IsDateString()`/`@Type(() => Date)`, `@ValidateNested()`, `@IsArray()`, `@ArrayUnique()` (permitiendo `null` en opcionales como `secondName`, `birthday`, `photoOne`, `photoTwo`).
  - `api-tamanaco/src/players/dto/update-player.dto.ts` → `export class UpdatePlayerDto extends PartialType(CreatePlayerDto) {}`.
  - `api-tamanaco/src/players/controllers/players.controller.ts` → cambiar `import type` por imports de clase reales para que los metadatos de reflexión lleguen a `ValidationPipe`.
  - `api-tamanaco/src/players/services/players.service.ts` → helper `handleDbError(error)`:
    - `QueryFailedError` con `driverError.code === '23505'` → `ConflictException` (`409`, indicando si el conflicto es de correo electrónico u otra restricción única).
    - `QueryFailedError` con `driverError.code === '23503'` → `BadRequestException` (`400`, referencia inexistente: ubicación, club o categoría).
    - Preservar `HttpException` existentes sin envolverlas en `500`.

### `SPEC-004` — Completar `PATCH /players/:id`
- **Archivos**: `api-tamanaco/src/players/services/players.service.ts`, `api-tamanaco/src/players/repositories/player.repository.ts`.
- **Cambio**:
  - `PlayersService.update(id, updatePlayerDto)` corre dentro de un `QueryRunner`:
    1. Verificar existencia del jugador (`findOne`); si no existe → `NotFoundException (404)`.
    2. Actualizar solo campos escalares definidos en `updatePlayerDto` (incluyendo **`sex`**, `firstName`, `secondName`, `firstLastname`, `secondLastname`, `birthday`, `place_placeKey`, `photoOne`, `photoTwo`).
    3. Si `identityDocuments` viene definido: actualizar el `IdentityDocument` existente o crearlo si no tenía.
    4. Si `emails` viene definido: sincronizar por dirección (eliminar correos removidos, insertar nuevos evitando conflicto consigo mismo).
    5. Si `phones` viene definido: reemplazar lista de teléfonos del jugador.
    6. Si `clubsKeys` viene definido: deduplicar y sincronizar filas en `PlayerClub` (eliminar quitados, agregar nuevos).
    7. Si `tennisCategoriesKeys` viene definido: deduplicar y sincronizar `PlayerTennisCategory` **preservando `rankingPosition`** de las categorías que ya tenía e inicializando `rankingPosition: 0, lastUpdate: new Date()` para nuevas.
    8. Tras `commitTransaction()`, retornar `this.playerRepository.findById(id)` (jugador completo con relaciones).

### `SPEC-005` — Validar existencia en `DELETE /players/:id`
- **Archivos**: `api-tamanaco/src/players/repositories/player.repository.ts`, `api-tamanaco/src/players/services/players.service.ts`.
- **Cambio**:
  - `PlayerRepository.deleteById()` retorna `DeleteResult`.
  - `PlayersService.deleteById(id)` verifica `if (!result.affected) throw new NotFoundException(...)` y devuelve `{ deleted: true, profileKey: id }`.

### `SPEC-006` — Incluir `playerStatus` y `account` en `GET /players/details` y `GET /players/:id`
- **Archivos**: `api-tamanaco/src/players/repositories/player.repository.ts`.
- **Cambio**:
  - Agregar `playerStatus: { status: true }` y `account: true` a `findAllWithRelations()`.
  - Agregar `account: true` y `place: { place: { place: true } }` (para poder precargar país → estado → ciudad en edición `SPEC-009`!) a `findById()`.

---

## 3. Impacto en Base de Datos (`sql/`)
- **Sin cambios al DDL**: las 38 tablas y 51 FKs actuales ya soportan los 6 specs. Se ejecutará `node .agents/scripts/verify-schema-sync.js` para confirmar `0` diferencias.

## 4. Estrategia de Pruebas (Equipo 4 — SQA)
- **Estáticas**: `nest build`, `verify-schema-sync.js`, auditoría de seguridad/DTOs.
- **Unitarias (`jest`)**: pruebas unitarias de `PlayersService` (validando creación con `Account`/`PlayerStatus`/`PlayerTennisCategory`, rollback, mapeo `23505`→`409` y `23503`→`400`, `update` parcial con `sex` y `delete` con `404`).
- **API E2E (`supertest` contra BD de pruebas aislada)**: flujo completo `POST` → `GET /players/details` → `GET /players/:id` → `PATCH /players/:id` → `DELETE /players/:id` + casos `400`, `404` y `409`.
