# [DESIGN-021] Diseño Técnico — Resultados de Partidos (Sets/WO), Tablas Configurables, Avance Automático y Autoservicio PLAYER

- **Spec asociado**: `docs/specs/SPEC-021-match-scoring-standings-and-auto-progression/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`

---

## 1. Arquitectura General y Flujo
Al registrar o corregir un marcador, `MatchesService` y `ProgressionService` ejecutan una única transacción PostgreSQL que valida los sets, persiste `RecordStatusMatch`, fija `winnerParticipationKey` y propaga (o reemplaza con guarda `409`) al ganador y al perdedor en los partidos siguientes del grafo.

```mermaid
sequenceDiagram
    participant UI as Angular UI
    participant MC as MatchesController
    participant MS as MatchesService
    participant PR as ProgressionService
    participant DB as PostgreSQL (QueryRunner)

    UI->>MC: PUT /tournaments/:tourKey/matches/:matchKey/result
    MC->>MS: recordResult(tourKey, matchKey, dto)
    MS->>DB: START TRANSACTION
    MS->>DB: Lock Match + leer PlayerMatch (slots 1 y 2)
    MS->>MS: Validar sets / tie-break / superTieBreak / WO / RETIRED
    MS->>PR: checkEditableDestinations(match)
    alt Destino siguiente ya COMPLETED/WALKOVER/RETIRED
        PR-->>MS: Throw 409 Conflict
        MS->>DB: ROLLBACK
    else Destino editable o inexistente
        MS->>DB: Reemplazar Set[] + actualizar Match + insertar RecordStatusMatch
        MS->>PR: propagateOutcome(match, winnerParKey, loserParKey)
        PR->>DB: Upsert PlayerMatch en nextWinnerMatchKey / nextLoserMatchKey
        MS->>DB: COMMIT
        MS-->>UI: 200 MatchDetailDto + affectedMatches[]
    end
```

## 2. Diseño de Base de Datos (`sql/`)
Reutiliza `Match`, `PlayerMatch` (`slotNumber` + `PlayerMatch_Match_Slot_UQ`), `Set`, `MatchStatus` (`sql/insert-match-statuses.sql`) y `RecordStatusMatch`, definidos en `SPEC-019/design.md`. No se modifica `Stats` ni `PitchMatch`.

## 3. Contratos de API Backend (`api-tamanaco/`)
### Endpoints (`MatchesController` y `TournamentsSelfController`)
| Método | Ruta | Auth / Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PUT` | `/tournaments/:tourKey/matches/:matchKey/result` | `matches:update` | `RecordMatchResultDto` | `MatchDetailDto` (`affectedMatches[]`) | `200`, `400`, `404`, `409` |
| `PATCH` | `/tournaments/:tourKey/matches/:matchKey/status` | `matches:update` | `UpdateMatchStatusDto` | `MatchDetailDto` | `200`, `400`, `404`, `409` |
| `GET` | `/tournaments/:tourKey/stages/:stageKey/standings` | `tournaments:read` | `ParseIntPipe` | `StageStandingsDto` (`groups[]`, `bestRunnersUp[]`, `appliedTiebreakers[]`) | `200`, `404` |
| `PATCH` | `/tournaments/:tourKey/stages/:stageKey/manual-tiebreak` | `tournaments:update` | `ManualTiebreakDto` | `StageStandingsDto` | `200`, `400`, `404` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/promote` | `tournaments:update` | `PromoteStageDto` (`targetStageKey`, `autoGenerate?`) | `{ promotedCount, targetStage }` | `200`, `400`, `404`, `409` |
| `GET` | `/tournaments/my-tournaments` | `tournaments:read_self` | `@CurrentUser()` | `PlayerTournamentViewDto[]` | `200`, `401`, `403` |

> **Nota de enrutamiento NestJS**: declarar `GET /tournaments/my-tournaments` **antes** de `GET /tournaments/:id` en el controlador (o en un controlador dedicado registrado antes) para evitar que `:id` capture la cadena `"my-tournaments"`.

### Validaciones de `RecordMatchResultDto`
- `status`: `'COMPLETED' | 'WALKOVER' | 'RETIRED'`.
- `winnerSlot?`: `1 | 2` (obligatorio en `WALKOVER` y `RETIRED`; en `COMPLETED` se calcula automáticamente por sets ganados y si hay empate en sets retorna `400`).
- `sets`: array de `{ setNumber, gamesPlayerOne, gamesPlayerTwo, tieBreak?, tiePlayerOne?, tiePlayerTwo?, superTieBreak? }`.
  - `setNumber` entero `>= 1`, único dentro del partido.
  - `gamesPlayerOne`, `gamesPlayerTwo` enteros `>= 0`.
  - Si `tieBreak` o `superTieBreak` es `true`, ambos `tiePlayer*` deben ser enteros `>= 0`.
  - En `WALKOVER`, `sets` puede venir vacío.

### Algoritmo de `StandingsService`
1. Construye por cada grupo (`subStage` de una fase `ROUND_ROBIN`, o la misma fase si no tiene sub-fases) las métricas base de cada `StageParticipation`:
   - `played`, `won`, `lost`, `walkoverWins`, `walkoverLosses`, `setsWon`, `setsLost`, `setsDiff`, `gamesWon`, `gamesLost`, `gamesDiff`, `points`, `rankingPosition`, `manualTiebreakRank`.
   - `points` usa los pesos de `stageConfig` (`pointsWin`, `pointsLoss`, `pointsWalkoverWin`, `pointsWalkoverLoss`).
2. Ordena recursivamente aplicando `stageConfig.tiebreakers` en orden exacto:
   - `POINTS` → desc
   - `WINS` → desc
   - `HEAD_TO_HEAD` → mini-tabla entre el subconjunto empatado (si `n === 2`, ganador del cruce directo; si `n >= 3`, puntos/dif. sets/dif. games solo entre ellos)
   - `SETS_DIFF` → desc
   - `GAMES_DIFF` → desc
   - `SETS_WON` → desc
   - `GAMES_WON` → desc
   - `RANKING` → asc (sin ranking al final)
   - `MANUAL` → `manualTiebreakRank` asc (`null` al final)
3. Si tras agotar todos los criterios un par sigue indistinguible, ambos reciben `isTied: true` para que la UI destaque la necesidad de desempate manual.
4. **Mejores 2dos / mejores 3ros (`bestRunnersUpCount > 0`)**: toma los participantes en la posición `advanceCount + 1` de cada grupo; si los grupos difieren en cantidad de partidos jugados, normaliza por **puntos por partido / % victorias**, seguido de dif. sets/partido, dif. games/partido y ranking.

### Algoritmo de `ProgressionService`
- Al propagar `(winnerParKey, loserParKey)` desde `M`:
  - Verifica si `M.nextWinnerMatchKey` existe; si ese destino ya está `COMPLETED`/`WALKOVER`/`RETIRED` y el participante cambia, lanza `409 Conflict` (`"El partido siguiente #X ya tiene resultado registrado; reviértelo primero."`).
  - Igual validación para `M.nextLoserMatchKey`.
  - Actualiza/crea el registro `PlayerMatch` del slot correspondiente (`1` o `2`) resolviendo `player_profileKey` o `double_doubleKey` desde la `Participation` (respetando el arco XOR).
- **Promoción de grupos (`POST .../promote`)**:
  - Lee los clasificados de `StandingsService` (primeros `advanceCount` de cada grupo + `bestRunnersUpCount` si aplica).
  - Inserta/actualiza `StageParticipation` en `targetStageKey` con `entryType: 'QUALIFIED'` preservando cualquier entrada directa previa (`RANKING_BYE`, `WILDCARD`, `MANUAL`).
  - Si `autoGenerate: true` y la fase destino no tiene partidos jugados, dispara `StageEngineService.generate()`.

### Autoservicio `PLAYER` (`GET /tournaments/my-tournaments`)
- Resuelve `user.playerKey` exclusivamente desde `@CurrentUser()` (nunca acepta `playerKey` por query/param).
- Busca `Participation` donde `player_profileKey = user.playerKey` **o** `double_doubleKey IN (parejas del jugador vía PlayerDouble)`.
- Retorna resumen del torneo, sus fases, tablas de sus grupos (si aplica) y partidos/llaves de esas fases en solo lectura.

## 4. Diseño Frontend (`front-tamanaco/`)
Cubierto en `SPEC-022/design.md` (`GroupsBoard`, `BracketTreeSvg`, `MatchResultModal`, `PlayerSelfProfile` → **Mis Torneos**).

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Unitarias (Jest)**:
  - `matches.service.spec.ts`: sets normales, tie-break, super tie-break, empate inválido en `COMPLETED` (`400`), `WALKOVER`, `RETIRED`, auditoría `RecordStatusMatch`.
  - `standings.service.spec.ts`: cambio dinámico de orden `HEAD_TO_HEAD` vs `GAMES_DIFF`, triple empate H2H, desempate manual `isTied`, mejores 2dos/3ros entre grupos de distinto tamaño.
  - `progression.service.spec.ts`: propagación a `nextWinner`/`nextLoser`, reemplazo cuando el siguiente partido está `PENDING`, bloqueo `409` cuando ya está `COMPLETED`.
  - `tournaments-self.service.spec.ts`: aislamiento estricto de `PLAYER` (Singles y Dobles) y `403` en mutaciones.
- **API E2E**: escenarios completos en `api-tamanaco/test/tournaments.e2e-spec.ts`.

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y `ADR-0003`.
- [x] Orden de rutas (`/tournaments/my-tournaments` antes de `/:id`) contemplado para evitar colisiones.
- [x] Integridad transaccional y reversión segura (`409`) especificadas.
- [x] **Aprobado por el usuario (Gate 2)**.
