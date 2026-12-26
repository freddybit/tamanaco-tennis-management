# [DESIGN-020] Diseño Técnico — Motor Multi-Fase (DAG): Grupos, Llaves, Byes y Modos Auto / Semi-Manual / Manual

- **Spec asociado**: `docs/specs/SPEC-020-tournament-engine-stages-groups-brackets-and-byes/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`

---

## 1. Arquitectura General y Flujo
El motor permite componer **cualquier grafo acíclico dirigido (DAG)** de fases y sub-fases. Cada fase declara de forma independiente su `format`, `controlMode` (`AUTO` | `SEMI_MANUAL` | `MANUAL`) y `stageConfig` (`JSONB`).

```mermaid
flowchart LR
    Q["Qualy (SINGLE_ELIMINATION / AUTO)"] -->|"QUALIFIERS (4)"| G["Fase de Grupos (ROUND_ROBIN / SEMI_MANUAL)"]
    G -->|"Grupo A, B, C, D"| G1["Sub-fases: Grupos"]
    G -->|"QUALIFIERS (6) + BEST_RUNNERS_UP (2)"| M["Cuadro Principal (SINGLE_ELIMINATION / SEMI_MANUAL)"]
    BYE["Seeds / Wildcards directos (RANKING_BYE / WILDCARD)"] -->|"Entrada directa a QF"| M
    M -->|"LOSERS (opcional)"| C["Consolación / Doble Elim. / 3er Puesto"]
```

### Servicios del motor (`api-tamanaco/src/tournaments/services/`)
- `StagesService`: CRUD de fases (`TournamentStage`), sub-fases, enlaces (`TournamentStageLink`) con validación DFS anti-ciclos, asignación de participantes (`StageParticipation`), y overrides manuales (*seeds*, `entryType`, `manualSlot`).
- `SeedingService`: cálculo de orden de siembra desde `PlayerTennisCategory.rankingPosition` (respetando `seedNumber` manual y `doublesSeedingMode`: `SUM` | `AVG` | `MANUAL`).
- `StageEngineService`: orquesta la generación/regeneración (`AUTO` → `READY`, `SEMI_MANUAL` → `DRAFT`, `MANUAL` → estructura libre), `swap` de participantes, confirmación de borradores y generación de rondas Suizas.
- `TemplateGeneratorService`: crea en 1 sola transacción pipelines preconfigurados (`ROUND_ROBIN`, `SINGLE_ELIMINATION`, `GROUPS_TO_KNOCKOUT`, `QUALY_TO_MAIN`, `DOUBLE_ELIMINATION`, `SWISS`).

## 2. Diseño de Base de Datos (`sql/`)
Reutiliza íntegramente las columnas y tabla `TournamentStageLink` definidas en `SPEC-019` (`design.md`), sin DDL adicional.

### Esquema tipado de `TournamentStage.stageConfig` (`StageConfigDto`)
```json
{
  "groupCount": 4,
  "roundsPerPair": 1,
  "advanceCount": 2,
  "bestRunnersUpCount": 0,
  "hasThirdPlaceMatch": true,
  "includeConsolation": false,
  "doublesSeedingMode": "AVG",
  "pointsWin": 3,
  "pointsLoss": 1,
  "pointsWalkoverWin": 3,
  "pointsWalkoverLoss": 0,
  "pointsDraw": 1,
  "tiebreakers": [
    "POINTS",
    "HEAD_TO_HEAD",
    "SETS_DIFF",
    "GAMES_DIFF",
    "RANKING",
    "MANUAL"
  ]
}
```
Catálogo permitido para `tiebreakers`: `POINTS`, `WINS`, `HEAD_TO_HEAD`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON`, `RANKING`, `MANUAL` (validado sin duplicados mediante `class-validator`).

## 3. Contratos de API Backend (`api-tamanaco/`)
### Endpoints (`StagesController`)
| Método | Ruta | Auth / Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/tournaments/:tourKey/stages` | `tournaments:read` | `ParseIntPipe` | `{ stages[], links[] }` (árbol + partidos + participantes) | `200`, `404` |
| `POST` | `/tournaments/:tourKey/templates/apply` | `tournaments:create` | `ApplyTemplateDto` | `{ stages[], links[] }` | `201`, `400`, `404` |
| `POST` | `/tournaments/:tourKey/stages` | `tournaments:create` | `CreateStageDto` | `TournamentStageDto` | `201`, `400`, `404` |
| `PATCH` | `/tournaments/:tourKey/stages/:stageKey` | `tournaments:update` | `UpdateStageDto` | `TournamentStageDto` | `200`, `400`, `404` |
| `DELETE` | `/tournaments/:tourKey/stages/:stageKey` | `tournaments:delete` | `ParseIntPipe` | `{ message }` | `200`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/links` | `tournaments:create` | `CreateStageLinkDto` | `TournamentStageLinkDto` | `201`, `400`, `404`, `409` |
| `DELETE` | `/tournaments/:tourKey/stages/links/:linkKey` | `tournaments:delete` | `ParseIntPipe` | `{ message }` | `200`, `404` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/participants` | `tournaments:update` | `AssignStageParticipantsDto` | `StageParticipationDto[]` | `200`, `400`, `404` |
| `DELETE` | `/tournaments/:tourKey/stages/:stageKey/participants/:parKey` | `tournaments:update` | `ParseIntPipe` | `{ message }` | `200`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/generate` | `tournaments:update` | `GenerateStageDto` (`forceReset?`) | `{ stage, subStages[], matches[] }` | `200`, `400`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/confirm` | `tournaments:update` | — | `TournamentStageDto` (`READY`) | `200`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/swap` | `tournaments:update` | `SwapParticipantsDto` | `{ updatedStages, updatedMatches }` | `200`, `400`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/matches` | `matches:create` | `CreateManualMatchDto` | `MatchDetailDto` | `201`, `400`, `404` |
| `PATCH` | `/tournaments/:tourKey/stages/:stageKey/matches/:matchKey` | `matches:update` | `UpdateManualMatchDto` | `MatchDetailDto` | `200`, `400`, `404`, `409` |
| `DELETE` | `/tournaments/:tourKey/stages/:stageKey/matches/:matchKey` | `matches:delete` | `ParseIntPipe` | `{ message }` | `200`, `404`, `409` |
| `POST` | `/tournaments/:tourKey/stages/:stageKey/swiss/next-round` | `tournaments:update` | `SwissRoundDto` | `{ roundNumber, matches[] }` | `201`, `400`, `409` |

### Algoritmos y Reglas de Negocio
1. **Validación DAG anti-ciclos (DFS)**: al añadir `source → target`, verificar si `source` es alcanzable desde `target` en las aristas existentes del mismo torneo; si lo es, lanzar `BadRequestException('El enlace introduce un ciclo en el grafo de fases.')`.
2. **Distribución serpentina (`ROUND_ROBIN`)**:
   - Ordenar participantes por `SeedingService`.
   - Asignar en zig-zag a `groupCount` sub-fases (`Grupo A`, `Grupo B`, …): fila par `0→G-1`, fila impar `G-1→0`.
   - Generar emparejamientos por método del círculo (con slot fantasma si el grupo es impar) para `roundsPerPair` (`1` o `2` vueltas).
3. **Eliminación Directa (`SINGLE_ELIMINATION`)**:
   - `bracketSize = 2 ** Math.ceil(Math.log2(Math.max(2, count)))`.
   - Posicionar seeds estándar recursivamente (`seedPositions(N)` coloca `1` arriba, `2` abajo, `3/4` en cuadrantes opuestos, etc.).
   - Asignar los `byes = bracketSize - count` a las posiciones opuestas de los mejores *seeds* (`isBye = true`, estado `BYE` en `RecordStatusMatch`), avanzando automáticamente al jugador sembrado a `(nextWinnerMatchKey, nextWinnerSlot)`.
   - Si `hasThirdPlaceMatch = true` y `bracketSize >= 4`, crear un partido adicional en la ronda final enlazado mediante `nextLoserMatchKey` de ambas semifinales.
4. **Doble Eliminación / Consolación (`DOUBLE_ELIMINATION`)**:
   - Construir cuadro de ganadores (Winners Bracket) y cuadro de perdedores/consolación (Losers Bracket) cableando `nextLoserMatchKey`/`nextLoserSlot` desde los partidos de Winners hacia las rondas correspondientes de Losers.
5. **Sistema Suizo (`SWISS`)**:
   - Ronda 1 por sembrado (mitad superior vs mitad inferior o adyacente).
   - Rondas siguientes: agrupar por puntaje actual, emparejar evitando revanchas ya jugadas; si el número de participantes es impar, otorgar `BYE` al mejor candidato sin *bye* previo.
6. **Saltos de fase y *Wildcards***:
   - `POST .../participants` acepta `entryType: 'RANKING_BYE' | 'WILDCARD' | 'QUALIFIED' | 'MANUAL'`, `seedNumber` y `manualSlot` sobre **cualquier fase**, permitiendo entrar directo a Cuartos/Semis sin haber pasado por grupos.
7. **Protección contra regeneración destructiva**:
   - Si la fase tiene partidos `COMPLETED`/`WALKOVER`/`RETIRED`, `/generate` exige `forceReset: true`; de lo contrario devuelve `409 Conflict`.
8. **Transacciones**: toda generación, regeneración, *swap* o aplicación de plantilla corre dentro de un `QueryRunner` único.

## 4. Diseño Frontend (`front-tamanaco/`)
Cubierto en `SPEC-022/design.md` (`StagePipelineMap`, `GroupsBoard`, `BracketTreeSvg`).

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Unitarias (Jest)**:
  - `dag-validator.util.spec.ts`: enlaces válidos, auto-bucle, ciclos directos e indirectos.
  - `bracket-generator.util.spec.ts`: potencias de 2, `11` jugadores (`5` *byes* a mejores *seeds*), 3er puesto, doble eliminación, round-robin 1/2 vueltas y ronda Suiza sin repeticiones.
  - `seeding.service.spec.ts`: Singles, Dobles (`SUM`/`AVG`/`MANUAL`), overrides manuales y jugadores sin ranking.
  - `stages.service.spec.ts`: modo `SEMI_MANUAL` (`DRAFT` + `swap`), entradas directas (`RANKING_BYE`/`WILDCARD`), `409` sin `forceReset`.
- **API E2E**: pruebas integradas en `api-tamanaco/test/tournaments.e2e-spec.ts`.

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y `ADR-0003`.
- [x] Todos los algoritmos, modos (`AUTO`/`SEMI_MANUAL`/`MANUAL`) y endpoints sin ambigüedades.
- [x] **Aprobado por el usuario (Gate 2)**.
