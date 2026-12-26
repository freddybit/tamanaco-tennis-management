# [SPEC-019] Esquema DAG de Torneos, CRUD, Inscripciones Singles/Dobles y Cargo Automático 50/50

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd44813684d6d9f385715290
- **Rama objetivo**: `feature/SPEC-019-022-tournaments-engine`

---

## 1. Problema y Objetivo
El módulo actual de torneos (`api-tamanaco/src/tournaments/`) solo expone un CRUD incompleto sobre `Tournament` (`update()` vacío, DTOs sin `class-validator`, sin `ParseIntPipe`), y el esquema PostgreSQL actual (`sql/create.sql`) carece de metadatos mínimos en `Tournament`, `TournamentStage`, `StageParticipation`, `Match` y `PlayerMatch` para representar topologías arbitrarias (multi-fase DAG, *byes*, entradas escalonadas, consola/doble eliminación y modos `AUTO`/`SEMI_MANUAL`/`MANUAL`).

Además, `Charge` impone hoy `UNIQUE (Participation_parKey)`, lo que impide dividir automáticamente una inscripción de **Dobles** en **2 cargos 50/50** (uno en la cuenta de cada jugador).

Esta especificación establece la base de datos definitiva (sincronizada 1:1 en `sql/create.sql`, `sql/alter.sql`, semillas y TypeORM), el CRUD validado de `Tournament` y la gestión de inscripciones Singles/Dobles con **cargo automático integrado a `FinancesLedgerService`** y **alerta visual no bloqueante para jugadores `Moroso`**.

## 2. Alcance
### Incluido (In Scope)
- **Evolución DDL (`sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`) y TypeORM 1:1**:
  - `Tournament`: columnas `status` (`DRAFT` | `OPEN` | `IN_PROGRESS` | `COMPLETED` | `CANCELLED`), `modality` (`SINGLES` | `DOUBLES`), `defaultFee` (`NUMERIC(10,2)` nullable o default `0.00`).
  - `TournamentStage`: columnas `stageOrder` (`INT`), `format` (`ROUND_ROBIN` | `SINGLE_ELIMINATION` | `DOUBLE_ELIMINATION` | `SWISS` | `CUSTOM`), `controlMode` (`AUTO` | `SEMI_MANUAL` | `MANUAL`), `stageConfig` (`JSONB` nullable/default `{}`), `status` (`DRAFT` | `READY` | `IN_PROGRESS` | `COMPLETED`).
  - Nueva tabla de aristas del grafo `TournamentStageLink` (o mecanismo equivalente que Equipo 2 defina en diseño) para conectar fases en DAG sin ciclos, indicando origen, destino, tipo de transición (`QUALIFIERS`, `LOSERS`, `BEST_RUNNERS_UP`, `MANUAL`) y regla JSON.
  - `StageParticipation`: columnas `seedNumber` (`INT` nullable), `entryType` (`RANKING_BYE` | `WILDCARD` | `QUALIFIED` | `MANUAL`), `manualSlot` (`INT` nullable).
  - `Match`: columnas `roundNumber` (`INT`), `matchOrder` (`INT`), `isBye` (`BOOLEAN`), `isWalkover` (`BOOLEAN`), `isRetired` (`BOOLEAN`), `nextWinnerMatchKey` (FK nullable a `Match`), `nextWinnerSlot` (`SMALLINT` `1`|`2` nullable), `nextLoserMatchKey` (FK nullable a `Match`), `nextLoserSlot` (`SMALLINT` `1`|`2` nullable), `winnerParticipationKey` (FK nullable a `Participation`).
  - `PlayerMatch`: columna `slotNumber` (`SMALLINT` `1` | `2`) para mapear sin ambigüedad `Set.gamesPlayerOne`/`gamesPlayerTwo`.
  - `Charge`: reemplazar `CONSTRAINT Charge_Participation_UQ UNIQUE (Participation_parKey)` por **`CONSTRAINT Charge_Participation_Account_UQ UNIQUE (Participation_parKey, Account_accountKey)`**.
- **Semillas SQL idempotentes**:
  - `sql/insert-match-statuses.sql`: estados iniciales de partido (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `WALKOVER`, `RETIRED`, `BYE`, `CANCELLED`).
  - `sql/insert-rbac.sql`: nuevo permiso **`tournaments:read_self`** (total **26 permisos**), asignado a `ADMIN` y `PLAYER`.
  - Actualización de `.agents/scripts/init-test-db.js` para ejecutar la nueva semilla.
- **CRUD validado de `Tournament` (`/tournaments`)**:
  - DTOs con `class-validator`, `ParseIntPipe` en `:id`, implementación real de `PATCH /tournaments/:id`, `DELETE /tournaments/:id` con `404` cuando no existe, filtros opcionales en `GET /tournaments` (`status`, `modality`, `categoryKey`).
- **Inscripciones Singles/Dobles y parejas (`Double`/`PlayerDouble`)**:
  - Alta de `Participation` en Singles (`player_profileKey`) y Dobles (`double_doubleKey`, reutilizando `Double` existente para el mismo par de jugadores o creándola atómicamente).
  - **Generación automática de `Charge`** dentro de la misma transacción usando `FinancesLedgerService`:
    - Singles: 1 cargo por `tournamentAmount` en la `Account` del jugador.
    - Dobles: 2 cargos divididos **50/50** (aritmética exacta en centavos; el centavo sobrante en montos impares va al Jugador 1).
    - Auto-aplicación FIFO de saldo a favor existente y recálculo de `Account.balance` y `PlayerStatus` (`Al día` ↔ `Moroso`).
  - Detección y respuesta de advertencias (`warnings[]`) cuando un jugador (o alguno de los 2 integrantes en Dobles) está en estado `Moroso` — **sin bloquear la inscripción**.
  - Baja de inscripción (`DELETE /tournaments/:id/participations/:parKey`) con reversión atómica/anulación de cargos asociados si no están comprometidos en partidos jugados (o advertencia controlada `409`).

### Excluido (Out of Scope)
- Motor de generación de fases, grupos, llaves, *byes* y modos `AUTO`/`SEMI_MANUAL`/`MANUAL` (ver `SPEC-020`).
- Carga de resultados/sets, cálculo de posiciones y avance automático en el grafo (ver `SPEC-021`).
- Programación de canchas (`PitchMatch`) y actualización de `Stats` globales (módulo futuro de Partidos).
- Pantallas Angular (ver `SPEC-022`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | CRUD completo de torneos e inscripciones (`tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete`), `tournaments:read_self` | — |
| `STAFF` | CRUD completo de torneos e inscripciones (`tournaments:read`, `tournaments:create`, `tournaments:update`, `tournaments:delete`) | Sin acceso a gestión de pagos directos (`payments:read` solo lectura; los cargos los genera automáticamente la inscripción del torneo) |
| `PLAYER` | Solo lectura de sus propios torneos (`tournaments:read_self`, ver `SPEC-021`) | `403 Forbidden` en endpoints de gestión (`/tournaments`, inscripciones, mutaciones) |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN` o `STAFF`, quiero crear, editar, listar y eliminar torneos con modalidad (`SINGLES`/`DOUBLES`), categoría, fechas, estado y cuota por defecto, para organizar cualquier evento del Club Tamanaco.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero inscribir un jugador individual (Singles) y que el sistema genere automáticamente su cargo financiero en su cuenta corriente, evitando olvidar el cobro.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero inscribir una pareja (Dobles) y que el sistema divida automáticamente el monto 50/50 en la cuenta de cada integrante, manejando exactamente los centavos.
- **HU-4**: Como `ADMIN` o `STAFF`, quiero ver una alerta visual cuando inscriba a un jugador en estado `Moroso` sin que el sistema me bloquee, para tomar una decisión operativa informada.

## 5. Reglas de Negocio
1. **RN-1 (Arco XOR y unicidad)**: `Participation` mantiene el `CHECK` XOR entre `player_profileKey` y `double_doubleKey`; un mismo jugador o una misma pareja no puede inscribirse dos veces en el mismo torneo (`409 Conflict`).
2. **RN-2 (Validación de modalidad)**: en torneos `SINGLES` solo se admiten inscripciones individuales; en torneos `DOUBLES` solo se admiten parejas de exactamente 2 jugadores distintos (`400 Bad Request`).
3. **RN-3 (Reutilización de `Double`)**: si los 2 jugadores indicados en Dobles ya tienen una entidad `Double` compartida en `PlayerDouble`, se reutiliza; en caso contrario se crea `Double` + 2 `PlayerDouble` dentro de la misma transacción.
4. **RN-4 (Cargo automático Singles 100%)**: al crear una `Participation` Singles con `tournamentAmount > 0`, se genera automáticamente 1 `Charge` en la `Account` del jugador vinculado a `participation_parkey`, ejecutando auto-aplicación FIFO de saldo a favor y recálculo de `balance`/`PlayerStatus` vía `FinancesLedgerService`. Si `tournamentAmount = 0`, no se genera cargo.
5. **RN-5 (Cargo automático Dobles 50/50 exacto)**: al crear una `Participation` Dobles con `tournamentAmount > 0`, se calculan en centavos: `totalCents = round(amount * 100)`, `half = floor(totalCents / 2)`, `remainder = totalCents % 2`. Jugador 1 recibe `(half + remainder) / 100` y Jugador 2 recibe `half / 100`. Se insertan 2 `Charge` en la misma transacción respetando `UNIQUE (Participation_parKey, Account_accountKey)`.
6. **RN-6 (Alerta no bloqueante para `Moroso`)**: si alguno de los jugadores inscritos tiene estado `Moroso` al momento de la inscripción, la operación **sí se ejecuta** y la respuesta incluye `warnings: [{ code: 'PLAYER_DELINQUENT', playerKey, playerName, message }]`.
7. **RN-7 (Eliminación segura de inscripción)**: al eliminar una `Participation` que aún no tiene partidos finalizados/jugados, se revierten atómicamente sus `Charge` y `PaymentAllocation` asociados y se recalcula `Account.balance` y `PlayerStatus` de los jugadores afectados. Si ya tiene partidos disputados, retorna `409 Conflict`.
8. **RN-8 (Integridad DDL y errores PG)**: cualquier `QueryFailedError` de unicidad (`23505`) retorna `409`, FK inválida (`23503`) o rango inválido (`22P02`/`22003`) retorna `400`, y recurso inexistente retorna `404`.
9. **RN-9 (Compatibilidad con `FinancesLedgerService`)**: en `Charge` con `Participation_parKey`, `Charge_Participation_Account_UQ` garantiza a lo sumo 1 cargo por cuenta y participación; las consultas de finanzas existentes (`/finances/accounts/**`, `/finances/my-account`) siguen funcionando sin duplicar ni omitir cargos.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: CRUD completo de torneo con validación
- **Given** un usuario autenticado con rol `ADMIN` o `STAFF` y una `TennisCategory` válida
- **When** envía `POST /tournaments` con `{ tourName, modality: 'DOUBLES', categoryKey, defaultFee: 50, startDate, endDate }` y luego `PATCH /tournaments/:id`
- **Then** el torneo se persiste con `status: 'DRAFT'` y se actualiza correctamente; enviar `modality` inválida o `endDate < startDate` retorna `400 Bad Request`; consultar o eliminar un `:id` inexistente retorna `404`.

### Escenario 2: Inscripción Singles con cargo automático y saldo a favor
- **Given** un torneo `SINGLES` con `defaultFee = 40.00` y un jugador cuya `Account` tiene `$15.00` de saldo a favor
- **When** se ejecuta `POST /tournaments/:id/participations` con `{ playerKey }`
- **Then** se crea la `Participation` (`tournamentAmount: 40.00`), se genera automáticamente 1 `Charge` por `$40.00`, se auto-aplica `$15.00` vía FIFO dejando `balanceRemaining = 25.00` (`chargeStatus = 'PARTIAL'`) y se recalcula `Account.balance` y `PlayerStatus`.

### Escenario 3: Inscripción Dobles con split 50/50 exacto en monto impar
- **Given** un torneo `DOUBLES` con `tournamentAmount = 50.01` y dos jugadores distintos (`P1` y `P2`)
- **When** se ejecuta `POST /tournaments/:id/participations` con `{ playerOneKey: P1, playerTwoKey: P2, tournamentAmount: 50.01 }`
- **Then** se reutiliza o crea la entidad `Double` con ambos jugadores, se crea 1 `Participation` y se generan **2 `Charge` en la misma transacción**: `$25.01` en la cuenta de `P1` y `$25.00` en la cuenta de `P2`, ambos cumpliendo `Charge_Participation_Account_UQ`.

### Escenario 4: Inscripción con jugador en estado `Moroso` (no bloqueante)
- **Given** un jugador `P1` con `PlayerStatus = 'Moroso'`
- **When** `STAFF` o `ADMIN` lo inscribe en un torneo Singles o Dobles
- **Then** la API responde `201 Created`, persiste la inscripción y los cargos automáticos, e incluye `warnings` con `code: 'PLAYER_DELINQUENT'` identificando a `P1`.

### Escenario 5: Rechazo por duplicidad o modalidad incompatible
- **Given** un torneo `SINGLES` donde `P1` ya está inscrito
- **When** se intenta inscribir nuevamente a `P1` o se envía una pareja de dobles (`playerOneKey` + `playerTwoKey`)
- **Then** la duplicidad retorna `409 Conflict` y la modalidad incompatible retorna `400 Bad Request` sin generar cargos huérfanos.

### Escenario 6: Control de permisos RBAC y sincronización DDL
- **Given** la base de datos de pruebas inicializada con `sql/create.sql`, `sql/alter.sql`, `sql/insert-rbac.sql` y `sql/insert-match-statuses.sql`
- **When** se ejecuta `node .agents/scripts/verify-schema-sync.js` y un usuario `PLAYER` llama `POST /tournaments`
- **Then** `verify-schema-sync.js` reporta `0` diferencias y `POST /tournaments` retorna `403 Forbidden`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: `create.sql`, `alter.sql`, `drop.sql`, nueva semilla `insert-match-statuses.sql`, actualización de `insert-rbac.sql` (26 permisos con `tournaments:read_self`), `.agents/scripts/init-test-db.js`.
- **Backend (`api-tamanaco/`)**: actualización de entidades TypeORM (`Tournament`, `TournamentStage`, `StageParticipation`, `Match`, `PlayerMatch`, `Charge`, más nueva entidad de enlaces DAG si aplica), `tournaments/` (DTOs `class-validator`, `ParseIntPipe`, `TournamentsController`/`Service`, `ParticipationsController`/`Service`), integración transaccional con `payments/FinancesLedgerService` y `players/` (`Double`, `PlayerDouble`).
- **Frontend (`front-tamanaco/`)**: consumido por `SPEC-022` (no requiere cambios visuales en esta spec).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (cargo automático 100%/50-50, centavo sobrante al Jugador 1, alerta no bloqueante para `Moroso`, permiso `tournaments:read_self`).
- [x] Sincronizado con Notion (`Pendiente Gate 1`).
- [x] **Aprobado por el usuario (Gate 1)**.
