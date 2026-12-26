# [SPEC-020] Motor Multi-Fase (DAG): Grupos, Llaves, Byes y Modos Auto / Semi-Manual / Manual

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481eca99ce245c1c7af8b
- **Rama objetivo**: `feature/SPEC-019-022-tournaments-engine`

---

## 1. Problema y Objetivo
Los torneos de tenis del Club Tamanaco pueden adoptar **una cantidad virtualmente infinita de formatos y combinaciones**: desde un simple cuadro de eliminación directa hasta torneos con *qualy* → fase de grupos (1 o 2 vueltas) → llaves con *byes* por ranking o decisión del organizador → consolación / doble eliminación → partido por 3er puesto → sistema suizo.

Esta especificación define el **motor universal de fases en grafo acíclico dirigido (DAG)** y los **3 modos de control independientes por fase** (`AUTO`, `SEMI_MANUAL`, `MANUAL`), garantizando libertad absoluta para el organizador tanto para automatizar todo con plantillas rápidas como para ajustar o construir cualquier cruce manualmente.

## 2. Alcance
### Incluido (In Scope)
- **Gestión de fases (`TournamentStage`) y enlaces DAG (`TournamentStageLink` o equivalente)**:
  - Árbol jerárquico (fase padre → sub-fases, ej. *Fase de Grupos → Grupo A, B, C, D*; *Cuadro Principal → Octavos, Cuartos, Semis, Final*).
  - Aristas dirigidas entre fases con validación estricta **anti-ciclos** (DAG).
  - Propiedades configurables por fase: `stageOrder`, `format`, `controlMode` (`AUTO` | `SEMI_MANUAL` | `MANUAL`), `stageConfig` (`JSONB`).
- **Formatos y plantillas de primera clase (día 1)**:
  - `ROUND_ROBIN` (Grupos todos contra todos, 1 o 2 vueltas).
  - `SINGLE_ELIMINATION` (Eliminación directa con *byes* y 3er puesto opcional).
  - `DOUBLE_ELIMINATION` (Cuadro de ganadores + cuadro de perdedores/consolación + gran final opcional).
  - `SWISS` (Sistema Suizo ronda por ronda evitando repetición de enfrentamientos).
  - **Qualy → Cuadro Principal** (plantilla compuesta que encadena fase clasificatoria con cuadro final).
  - `CUSTOM` (Personalizado / Libre: el organizador crea grupos, rondas y partidos manualmente y conecta `nextWinnerMatchKey`/`nextLoserMatchKey`).
- **3 modos de control por fase**:
  - **`AUTO`**: siembra automática por ranking, distribución serpentina de grupos o bracket estándar (1 vs 8, 4 vs 5, etc.), *byes* automáticos a los mejores sembrados y enlaces automáticos de avance.
  - **`SEMI_MANUAL`**: el sistema genera un borrador editable; el organizador puede intercambiar participantes (*swap*), mover de grupo, cambiar *seeds*, agregar/quitar *byes*, insertar jugadores directos en rondas avanzadas y luego **confirmar/bloquear** o regenerar.
  - **`MANUAL`**: el organizador crea manualmente sub-fases/grupos, asigna participantes, define cruces/slots `1` vs `2`, marca *byes* y cablea destinos ganador/perdedor a voluntad.
- **Siembra, *Byes* y saltos de fase**:
  - Ranking base tomado de `PlayerTennisCategory.rankingPosition` de la categoría del torneo (en Dobles: configurable `SUM` | `AVG` | `MANUAL`).
  - **Override total del organizador**: modificar *seeds*, asignar `WILDCARD`, otorgar `RANKING_BYE` o insertar cualquier `Participation` **directamente en una fase/ronda avanzada** (ej. saltándose la fase de grupos o entrando directo en Cuartos/Semis).
- **Configuración por organizador en Fase de Grupos (`stageConfig`)**:
  - Puntos por victoria, derrota jugada, walkover a favor/en contra y empate (si aplica).
  - Lista ordenada y editable de **criterios de desempate**: `POINTS`, `WINS`, `HEAD_TO_HEAD`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON`, `RANKING`, `MANUAL`.
  - Cupos de clasificación directa por grupo (`advanceCount`) y configuración opcional de **"mejores 2dos / mejores 3ros"** (`bestRunnersUpCount`).
- **Operaciones de manipulación del grafo/cuadro**:
  - Intercambio (*swap*) de participantes entre slots de partidos o entre grupos.
  - Alta/edición/eliminación de partidos manuales (`Match` + `PlayerMatch` con `slotNumber`).
  - Regeneración segura (solo si la fase no tiene partidos finalizados, o con flag explícito de confirmación si el organizador decide resetear).

### Excluido (Out of Scope)
- Carga de resultados de sets, cálculo de tablas en vivo y ejecución del avance al cerrar un partido (ver `SPEC-021`).
- Asignación de canchas (`PitchMatch`) y horarios físicos de pista.
- Interfaz gráfica Angular / Bracket SVG (ver `SPEC-022`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | CRUD de fases, plantillas, enlaces DAG, siembra, *byes*, swap y partidos (`tournaments:*`, `matches:*`) | — |
| `STAFF` | Mismas facultades operativas que `ADMIN` en gestión de fases, grupos y llaves (`tournaments:*`, `matches:*`) | — |
| `PLAYER` | Ninguna de configuración (solo lectura de sus fases vía `SPEC-021`) | `403 Forbidden` |

## 4. Historias de Usuario
- **HU-1**: Como organizador (`ADMIN`/`STAFF`), quiero aplicar una plantilla rápida (ej. *Grupos + Eliminación Directa*) o armar mi propio grafo de fases encadenadas, para adaptarme a cualquier formato de torneo sin límites del sistema.
- **HU-2**: Como organizador, quiero elegir en cada fase si funciona en modo `AUTO`, `SEMI_MANUAL` o `MANUAL`, pudiendo por ejemplo generar grupos en `AUTO` y ajustar las llaves de Cuartos en `SEMI_MANUAL`.
- **HU-3**: Como organizador, quiero que los mejores rankeados puedan recibir *byes* automáticos o saltarse la fase de grupos para entrar directo a una ronda posterior, y poder hacer lo mismo manualmente con cualquier jugador (*wildcard*).
- **HU-4**: Como organizador, quiero definir en cada fase de grupos qué criterios de desempate aplican, en qué orden, cuántos puntos da cada resultado y cuántos avanzan (incluyendo mejores 2dos/3ros).

## 5. Reglas de Negocio
1. **RN-1 (DAG sin ciclos)**: al crear o actualizar un enlace entre fases (`sourceStageKey → targetStageKey`), ambas deben pertenecer al mismo torneo y el grafo resultante debe permanecer acíclico (`400 Bad Request` si introduce un ciclo).
2. **RN-2 (Integridad de pertenencia al torneo)**: solo se pueden asignar a `StageParticipation` o `PlayerMatch` inscripciones (`Participation`) que pertenezcan al mismo `Tournament_tourKey` (`400 Bad Request`).
3. **RN-3 (Modo `AUTO`)**:
   - Ordena participantes por `seedNumber` manual si existe, o por `PlayerTennisCategory.rankingPosition` ascendente (en Dobles: `SUM` o `AVG` según `stageConfig`, con jugadores sin ranking al final).
   - En `ROUND_ROBIN`: distribuye por método serpentina en `groupCount` grupos y genera todos los emparejamientos (1 o 2 vueltas según `roundsPerPair`).
   - En `SINGLE_ELIMINATION`: calcula la potencia de 2 siguiente (`N = 2^k`), ubica *seeds* en posiciones estándar de tenis (1 en top, 2 en bottom, 3–4 en extremos opuestos, etc.), asigna `BYE` a los mejores *seeds* cuando el número de participantes `< N`, crea los partidos de todas las rondas conectados por `nextWinnerMatchKey`/`nextWinnerSlot`, y opcionalmente partido por 3er puesto (`hasThirdPlaceMatch`) alimentado por `nextLoserMatchKey` de semifinales.
   - En `DOUBLE_ELIMINATION`: genera cuadro de ganadores y cuadro de perdedores/consolación cableando `nextLoserMatchKey` desde cada ronda definida.
   - En `SWISS`: genera la ronda 1 por sembrado y permite generar cada ronda siguiente emparejando participantes con puntuación similar sin repetir cruces previos cuando sea factible.
4. **RN-4 (Entradas directas / Saltar fases)**: una `Participation` puede existir simultáneamente en una fase avanzada (ej. `Cuadro Principal` o `Semifinales`) con `entryType: 'RANKING_BYE' | 'WILDCARD' | 'MANUAL'` sin haber pasado por fases previas (ej. `Fase de Grupos`).
5. **RN-5 (Modos `SEMI_MANUAL` y `MANUAL`)**: en `SEMI_MANUAL` el motor devuelve/persiste el cuadro en estado `DRAFT` editable para `swap`/edición antes de pasar a `READY`/`IN_PROGRESS`. En `MANUAL` no se exige potencia de 2 ni algoritmo serpentina; el organizador tiene control total sobre grupos, partidos, slots y *byes*.
6. **RN-6 (Protección contra regeneración destructiva)**: regenerar una fase que ya posee partidos con estado `COMPLETED`/`WALKOVER`/`RETIRED` es rechazado con `409 Conflict` salvo que se envíe confirmación explícita (`forceReset: true`).
7. **RN-7 (Configuración válida de `stageConfig`)**: la API valida con `class-validator` el esquema tipado de `stageConfig` (valores numéricos no negativos, criterios de desempate pertenecientes al catálogo permitido y sin duplicados).
8. **RN-8 (Byes en árbol)**: en un partido marcado como `isBye: true` con exactamente un participante real, el motor permite marcarlo resuelto automáticamente avanzando a ese participante al `nextWinnerMatchKey`/`nextWinnerSlot` (con estado `BYE`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Creación de pipeline multi-fase y validación anti-ciclos
- **Given** un torneo con fases `F1 (Qualy)` y `F2 (Cuadro Principal)`
- **When** se enlaza `F1 → F2` y luego se intenta enlazar `F2 → F1`
- **Then** el enlace `F1 → F2` se guarda correctamente y `F2 → F1` se rechaza con `400 Bad Request` por ciclo en el grafo.

### Escenario 2: Eliminación Directa `AUTO` con *byes* para 11 participantes
- **Given** una fase `SINGLE_ELIMINATION` en modo `AUTO` con `11` inscripciones y rankings distintos
- **When** se solicita generar la fase
- **Then** se crea un cuadro de `16` slots (`R16 → QF → SF → F`), los `5` mejores rankeados reciben `BYE` y avanzan directamente a `QF`, y todos los partidos tienen `nextWinnerMatchKey` y `nextWinnerSlot` correctamente enlazados.

### Escenario 3: Salto de fase (entrada directa a Cuartos de Final)
- **Given** un torneo con `Fase de Grupos` (8 jugadores) y `Cuadro Principal` (Cuartos de Final)
- **When** el organizador agrega a 2 jugadores sembrados directamente a `Cuadro Principal` con `entryType: 'RANKING_BYE'` (o `'WILDCARD'`)
- **Then** esos 2 jugadores aparecen asignados en sus slots de Cuartos sin haber jugado en grupos, y los 6 slots restantes se reservan para clasificados de grupos o asignación manual.

### Escenario 4: Modo `SEMI_MANUAL` con intercambio (*swap*) de participantes
- **Given** una fase de grupos generada en modo `SEMI_MANUAL` (estado `DRAFT`)
- **When** el organizador intercambia a un jugador del Grupo A con uno del Grupo B
- **Then** las `StageParticipation` y los partidos pendientes de ambos grupos se actualizan consistentemente manteniendo `Slot 1`/`Slot 2` válidos.

### Escenario 5: Configuración personalizada de reglas de grupo y desempate
- **Given** una fase `ROUND_ROBIN`
- **When** el organizador actualiza `stageConfig` con `pointsWin: 3, pointsLoss: 1, pointsWalkoverLoss: 0, tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF', 'RANKING'], bestRunnersUpCount: 2`
- **Then** la configuración queda validada y persistida en `TournamentStage.stageConfig`.

### Escenario 6: Protección ante regeneración destructiva
- **Given** una fase que ya tiene al menos un partido con resultado `COMPLETED`
- **When** se llama a regenerar la fase sin `forceReset: true`
- **Then** la API responde `409 Conflict` preservando los resultados existentes.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: utiliza las columnas y tabla de enlaces DAG introducidas en `SPEC-019` (sin DDL adicional requerido fuera de `SPEC-019`).
- **Backend (`api-tamanaco/`)**: nuevos servicios y controladores en `api-tamanaco/src/tournaments/` (`StagesController`/`StagesService`, `StageEngineService`, `TemplateGeneratorService`, `SeedingService`, DTOs validados de `stageConfig` y enlaces DAG), más pruebas unitarias de algoritmos (serpentina, potencias de 2, *seeds*, *byes*, doble eliminación, suizo, detección de ciclos).
- **Frontend (`front-tamanaco/`)**: consumido por `SPEC-022` (mapa DAG, editor semi-manual/manual y Bracket SVG).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (DAG universal, 3 modos por fase, plantillas día 1, *byes*/saltos por ranking o decisión del organizador, reglas de grupo configurables).
- [x] Sincronizado con Notion (`Pendiente Gate 1`).
- [x] **Aprobado por el usuario (Gate 1)**.
