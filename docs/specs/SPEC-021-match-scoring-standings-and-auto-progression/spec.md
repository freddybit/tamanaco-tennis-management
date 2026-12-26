# [SPEC-021] Resultados de Partidos (Sets/WO), Tablas Configurables, Avance Automático y Autoservicio PLAYER

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd448121a724eebcca0ea017
- **Rama objetivo**: `feature/SPEC-019-022-tournaments-engine`

---

## 1. Problema y Objetivo
Un motor de torneos multi-fase solo cobra vida cuando registrar un marcador (`Set`, tie-break, super tie-break, walkover o retiro) **actualiza al instante las tablas de posiciones de grupo** (respetando el orden de desempates elegido por el organizador), **empuja automáticamente al ganador y/o perdedor hacia el siguiente partido del grafo**, permite **revertir o corregir errores con seguridad**, y ofrece al **jugador (`PLAYER`)** una vista de solo lectura de sus propios torneos y llaves.

## 2. Alcance
### Incluido (In Scope)
- **Registro y edición de resultados de partidos (`Match`, `Set`, `PlayerMatch`, `RecordStatusMatch`)**:
  - Carga de sets (`setNumber`, `gamesPlayerOne`, `gamesPlayerTwo`, `tieBreak`, `tiePlayerOne`, `tiePlayerTwo`, `superTieBreak`) alineados a `PlayerMatch.slotNumber` (`1` | `2`).
  - Determinación automática del ganador a partir de los sets ganados (con soporte de override explícito para `WALKOVER` y `RETIRED`).
  - Registro histórico en `RecordStatusMatch` en cada transición de estado (`PENDING` → `IN_PROGRESS` → `COMPLETED` | `WALKOVER` | `RETIRED`).
- **Tablas de posiciones configurables (`GET /tournaments/:tourKey/stages/:stageKey/standings`)**:
  - Cálculo dinámico a partir de los partidos cerrados de la fase/grupo.
  - Aplica los puntos (`pointsWin`, `pointsLoss`, `pointsWalkoverWin`, `pointsWalkoverLoss`) y el orden exacto de desempates definido en `stageConfig.tiebreakers` (`POINTS`, `WINS`, `HEAD_TO_HEAD`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON`, `RANKING`, `MANUAL`).
  - Resolución manual de empates residuales (el organizador fija el desempate manual por participante en la fase).
  - Cálculo transversal opcional de **"mejores 2dos / mejores 3ros"** entre grupos hermanos.
- **Propagación atómica por el grafo DAG y cierre de grupos**:
  - Al finalizar un partido de llave, coloca transaccionalmente `winnerParticipation` en `(nextWinnerMatchKey, nextWinnerSlot)` y `loserParticipation` en `(nextLoserMatchKey, nextLoserSlot)` (si existen).
  - Acción para **promover clasificados de una fase origen (ej. Grupos) a una fase destino (ej. Cuadro Principal)** siguiendo los enlaces `TournamentStageLink` (en `AUTO` automático, en `SEMI_MANUAL` como borrador editable).
  - Edición de resultado previo: si el partido siguiente aún no se ha jugado, reemplaza atómicamente al participante en el slot destino; si el partido siguiente **ya tiene resultado cargado**, rechaza con `409 Conflict` (o advierte) para evitar corrupción del cuadro.
- **Autoservicio `PLAYER`**:
  - `GET /tournaments/my-tournaments` protegido con `tournaments:read_self`: retorna únicamente los torneos en los que participa el jugador autenticado (Singles o dentro de una pareja Dobles), incluyendo su fase actual, tabla de su grupo y partidos/llave de sus fases en solo lectura.
- **Fuera de alcance (Out of Scope)**:
  - Asignación física de canchas y horarios (`PitchMatch`).
  - Recálculo de estadísticas globales (`Stats` por jugador) — queda para el bloque posterior del módulo de Partidos.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Registrar/editar resultados, resolver empates manuales, promover fases (`matches:*`, `tournaments:*`) y consultar `GET /tournaments/my-tournaments` | — |
| `STAFF` | Mismas facultades operativas de resultados, tablas y avance (`matches:*`, `tournaments:*`) | — |
| `PLAYER` | Solo lectura mediante `GET /tournaments/my-tournaments` (`tournaments:read_self`) | `403 Forbidden` en cualquier endpoint de carga de resultados, edición o gestión |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN` o `STAFF`, quiero cargar o corregir el marcador por sets (o WO/retiro) de cualquier partido para que el sistema determine el ganador y actualice la tabla o llave al instante.
- **HU-2**: Como organizador, quiero ver la tabla de posiciones y matriz cruzada de cada grupo aplicando exactamente mis reglas de puntuación y desempate, y poder desempatar manualmente si persiste la igualdad.
- **HU-3**: Como organizador, quiero promover los clasificados (incluidos mejores 2dos/3ros) desde una fase de grupos hacia el cuadro principal con un clic (o como borrador semi-manual).
- **HU-4**: Como `PLAYER`, quiero consultar en mi perfil los torneos en los que estoy inscrito, mis grupos, próximos partidos y resultados en modo solo lectura.

## 5. Reglas de Negocio
1. **RN-1 (Validación de sets)**: cada `Set` exige `setNumber >= 1` único dentro del partido, `gamesPlayerOne >= 0`, `gamesPlayerTwo >= 0`. Si `tieBreak = true` o `superTieBreak = true`, `tiePlayerOne` y `tiePlayerTwo` deben ser enteros no negativos. En cierre normal (`COMPLETED`), no se permite empate en sets ganados (`400 Bad Request`).
2. **RN-2 (WO y Retiro)**: en `WALKOVER` o `RETIRED`, el organizador indica explícitamente `winnerSlot` (`1` | `2`). `WALKOVER` no exige sets; `RETIRED` conserva los sets parcialmente jugados. Ambos disparan la propagación por el grafo igual que una victoria normal.
3. **RN-3 (Auditoría de estado)**: cada cambio de estado del partido inserta una nueva fila en `RecordStatusMatch` con timestamp actual y el `MatchStatus` correspondiente (`sql/insert-match-statuses.sql`).
4. **RN-4 (Propagación transaccional)**: la actualización de `Set`, `winnerParticipationKey`, `RecordStatusMatch` y la escritura en `nextWinnerMatchKey`/`nextLoserMatchKey` ocurren dentro de una única transacción (`QueryRunner`).
5. **RN-5 (Seguridad al editar resultados)**: si se modifica el ganador de un partido `M1` cuyos destinos `M2` (ganador o perdedor) están en estado `PENDING`/`IN_PROGRESS`, `M2` se actualiza reemplazando al participante saliente por el nuevo. Si `M2` ya está `COMPLETED`/`WALKOVER`/`RETIRED`, la operación retorna `409 Conflict` con un mensaje indicando el partido dependiente que debe revertirse primero.
6. **RN-6 (Algoritmo de desempate configurable)**:
   - Se evalúan los criterios en el orden exacto de `stageConfig.tiebreakers`.
   - `HEAD_TO_HEAD` compara únicamente los partidos jugados entre el subconjunto empatado (si es empate de 2, el ganador directo; si es triple+, una mini-tabla entre ellos).
   - Si al agotar criterios automáticos persiste el empate, se marca `isTied: true` para que el organizador resuelva con `MANUAL`.
7. **RN-7 (Aislamiento `PLAYER`)**: `GET /tournaments/my-tournaments` resuelve la identidad exclusivamente desde el JWT (`@CurrentUser()`), incluyendo tanto inscripciones Singles (`Participation.player_profileKey`) como Dobles (`PlayerDouble.player_profileKey`). Nunca expone datos de torneos ajenos ni permite mutaciones.
8. **RN-8 (No-side-effect en `Stats` globales)**: en este bloque no se altera la tabla `Stats` global del jugador ni `PitchMatch`; se deja lista la interfaz de evento/servicio para conectar el módulo de Partidos posteriormente.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Registro de marcador normal con tie-break y avance automático
- **Given** un partido de Semifinal (`PENDING`) con `slot 1 = P1`, `slot 2 = P2` y `nextWinnerMatchKey = Final (slot 1)`, `nextLoserMatchKey = TercerPuesto (slot 1)`
- **When** se registra el resultado `6-4, 7-6(5)`
- **Then** se persisten ambos `Set`, el partido pasa a `COMPLETED` con registro en `RecordStatusMatch`, `winnerParticipationKey = P1`, `P1` aparece en `Final (slot 1)` y `P2` en `TercerPuesto (slot 1)` de forma atómica.

### Escenario 2: Walkover sin sets
- **Given** un partido `PENDING` en una llave
- **When** `STAFF` registra `status: 'WALKOVER'` con `winnerSlot: 2` y sin sets
- **Then** el partido queda `WALKOVER`, `P2` es el ganador y avanza al siguiente partido de la llave.

### Escenario 3: Recálculo dinámico de tabla de posiciones al cambiar desempates
- **Given** un grupo con empate en puntos entre `P1` y `P2`, donde `P1` ganó el partido directo (H2H) pero `P2` tiene mejor diferencia de games
- **When** `stageConfig.tiebreakers` coloca `HEAD_TO_HEAD` antes de `GAMES_DIFF` (y luego se invierte)
- **Then** el primer orden ubica a `P1` primero y el segundo ubica a `P2` primero sin modificar los partidos.

### Escenario 4: Bloqueo de edición cuando el partido siguiente ya fue jugado
- **Given** un partido `QF1` cuyo ganador avanzó a `SF1`, y `SF1` ya está `COMPLETED`
- **When** se intenta cambiar el ganador de `QF1`
- **Then** la API responde `409 Conflict` indicando que `SF1` ya tiene resultado registrado, dejando intactos `QF1` y `SF1`.

### Escenario 5: Promoción de grupos a cuadro principal (incluyendo mejores 2dos/3ros)
- **Given** 3 grupos terminados con `advanceCount: 2` y `bestRunnersUpCount: 2` enlazados a una fase `Cuadro Principal (8)`
- **When** el organizador ejecuta la promoción
- **Then** se clasifican los 2 primeros de cada grupo (6) más los 2 mejores 3ros (2) siguiendo los criterios configurados en `stageConfig`.

### Escenario 6: Autoservicio `PLAYER` aislado
- **Given** un usuario autenticado con rol `PLAYER` inscrito en el torneo `T1` (en Dobles) y no inscrito en `T2`
- **When** llama `GET /tournaments/my-tournaments`
- **Then** recibe `200 OK` únicamente con `T1` (sus fases, tabla de grupo y llave); intentar llamar `POST /tournaments/:id/matches/:matchId/result` retorna `403 Forbidden`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: utiliza las columnas definidas en `SPEC-019` (`Match`, `PlayerMatch`, `Set`, `RecordStatusMatch`, `MatchStatus`, semilla `insert-match-statuses.sql`, permiso `tournaments:read_self`).
- **Backend (`api-tamanaco/`)**: `MatchesController`/`MatchesService`, `StandingsService`, `ProgressionService` y endpoint `GET /tournaments/my-tournaments` dentro de `api-tamanaco/src/tournaments/`, más suites unitarias de scoring, desempates H2H, propagación, reversión y aislamiento `PLAYER`.
- **Frontend (`front-tamanaco/`)**: consumido por `SPEC-022`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (scoring/WO/retiro incluido, `PitchMatch` y `Stats` globales diferidos, desempates configurables por el organizador, autoservicio `PLAYER` solo lectura).
- [x] Sincronizado con Notion (`Pendiente Gate 1`).
- [x] **Aprobado por el usuario (Gate 1)**.
