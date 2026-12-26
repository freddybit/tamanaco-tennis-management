# [DESIGN-022] Diseño Técnico — Workspace Visual de Torneos, Constructor de Fases, Grupos y Árbol de Llaves SVG

- **Spec asociado**: `docs/specs/SPEC-022-frontend-tournaments-workspace-and-bracket-ui/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`

---

## 1. Arquitectura General y Flujo
Se diseña un **Workspace unificado del torneo** en Angular 21 (standalone + Signals) con una estética cohesiva Club Tamanaco (Royal Navy `#041162` / Royal Blue `#1c47c6`), renderizado **Bracket SVG nativo sin librerías externas** y contención estricta de overflow (`overflow-x: clip`, `min-width: 0`, scroll interno en matrices y bracket).

```mermaid
flowchart TD
    MT["ManageTournaments (/backoffice/tournaments)"] -->|"Crear/Editar modal"| TM["TournamentFormModal"]
    MT -->|"Abrir Workspace"| TW["TournamentWorkspace (/backoffice/tournaments/:id)"]
    TW --> T1["Tab 1: Resumen e Inscripciones"]
    T1 --> IM["InscriptionModal (preview 50/50 + alerta Moroso)"]
    TW --> T2["Tab 2: StagePipelineMap (DAG SVG)"]
    TW --> T3["Tab 3: GroupsBoard (tablas + matriz + swap + config)"]
    TW --> T4["Tab 4: BracketTreeSvg (zoom/pan + conectores SVG)"]
    T3 --> MRM["MatchResultModal (Sets / Tie-break / WO / Slots)"]
    T4 --> MRM
    PSP["PlayerSelfProfile (/my-profile)"] -->|"Tab Mis Torneos (readOnly=true)"| T4
```

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios adicionales; consume los contratos REST de `SPEC-019`, `SPEC-020` y `SPEC-021`.

## 3. Contratos de API Backend (`api-tamanaco/`)
Consume `TournamentsService` ampliado con métodos tipados para:
- CRUD de torneos (`/tournaments`, `/tournaments/:id`).
- Inscripciones Singles/Dobles (`/tournaments/:id/participations`).
- Fases, plantillas, enlaces DAG, participantes, `generate`, `confirm`, `swap`, partidos manuales y rondas Suizas.
- Resultados, estados, tablas de posiciones (`standings`), desempate manual y promoción (`promote`).
- Autoservicio `GET /tournaments/my-tournaments` para `PLAYER`.

## 4. Diseño Frontend (`front-tamanaco/`)
### Rutas (`front-tamanaco/src/app/core/app.routes.ts`)
| Ruta | Componente | Guard / Permisos | `RenderMode` (`app.routes.server.ts`) |
| :--- | :--- | :--- | :--- |
| `/backoffice/tournaments` | `ManageTournaments` | `permissionGuard` (`['tournaments:read']`) | `RenderMode.Client` (`backoffice/**`) |
| `/backoffice/tournaments/:id` | `TournamentWorkspace` | `permissionGuard` (`['tournaments:read']`) | `RenderMode.Client` (`backoffice/**`) |
| `/my-profile` | `PlayerSelfProfile` (pestaña **Mis Torneos**) | `playerSelfGuard` | `RenderMode.Client` |

### Archivos nuevos / actualizados en `front-tamanaco/src/app/features/tournaments/`
- **Modelos**: `models/tournament.model.ts` (interfaces tipadas de torneo, inscripción + `warnings[]`, `TournamentStage`, `TournamentStageLink`, `StageConfig`, `MatchNode`, `SetScore`, `GroupStandings`, `PlayerTournamentView`).
- **Utilidades puras**:
  - `utils/bracket-layout.util.ts`: calcula coordenadas `(x, y)` de cada nodo de partido por ronda, rutas SVG ortogonales (`M ... H ... V ... H ...`) para ganador y consolación/3er puesto, y tamaño total del canvas SVG.
  - `utils/tournament-labels.util.ts`: etiquetas en español para estados, formatos, modos (`AUTO`/`SEMI_MANUAL`/`MANUAL`), tipos de entrada (`RANKING_BYE`/`WILDCARD`/`QUALIFIED`/`MANUAL`) y desempates.
- **Servicio**: `services/tournaments.service.ts` (ampliado manteniendo compatibilidad con `findAll()`).
- **Modal compartido**: promover o reutilizar `FinanceModal` (moviendo/reexportando desde `shared/ui/molecules/app-modal` **o** importándolo limpiamente sin acoplar lógica financiera) para los modales de torneos.
- **Páginas y componentes standalone (Signals + `ChangeDetectionStrategy` compatible)**:
  1. `pages/manage-tournaments/`: barra de filtros (`status`, `modality`, `category`, búsqueda), KPIs rápidos, botón **Nuevo torneo** (`tournaments:create`), tarjetas con badges y botón **Abrir workspace**.
  2. `pages/tournament-workspace/`: header hero con estado/modalidad/fechas/contadores, navegación por 4 pestañas (**Resumen e Inscripciones**, **Mapa de Fases**, **Fase de Grupos**, **Árbol de Llaves**), estados `loading`/`empty`/`error` con reintento.
  3. `components/inscription-modal/`: selector Singles o Dobles (2 jugadores distintos con búsqueda), **preview en vivo** (`100%` o **`50% / 50%` exacto en centavos**), **banner/badge de alerta visual no bloqueante** cuando algún jugador tiene `status === 'Moroso'`.
  4. `components/stage-pipeline-map/`: canvas responsivo con nodos de fase posicionados por nivel topológico (orden DAG), flechas SVG entre `sourceStageKey → targetStageKey`, badges de formato/modo/estado, modal para **aplicar plantilla rápida** o **crear fase libre + enlazar nodos**.
  5. `components/groups-board/`: selector de fase `ROUND_ROBIN`, tarjetas por grupo con tabla de posiciones (`PJ, PG, PP, Sets, Games, Dif, Pts`, badge clasificado/empate), matriz cruzada editable, modal/panel **Configurar reglas** (puntos, orden reordenable de `tiebreakers` con botones ↑/↓, `advanceCount`, `bestRunnersUpCount`), editor **swap** entre grupos en `SEMI_MANUAL`/`MANUAL`, resolución de empate manual y botón **Promover clasificados**.
  6. `components/bracket-tree-svg/`: viewport con `overflow: auto`, controles zoom (`-` / `100%` / `+` / `Ajustar`), drag-to-pan seguro (guardado con `isPlatformBrowser`), nodos de partido (`seed`, nombre/pareja, `BYE`/`Pase directo`, sets ganados/parciales, resaltado ganador), conectores SVG diferenciados (línea sólida azul para ganador, discontinua ámbar para consolación/3er puesto), y prop `readOnly = input<boolean>(false)`.
  7. `components/match-result-modal/`: carga/edición de sets dinámicos (con checkboxes `Tie-break` y `Super Tie-break`), selector de estado (`COMPLETED`, `WALKOVER`, `RETIRED`), selector `winnerSlot` para WO/Retiro, y pestaña/sección de **Asignación manual de slots** cuando la fase está en `SEMI_MANUAL`/`MANUAL`.
- **Integración en `PlayerSelfProfile` (`/my-profile`)**:
  - Agregar pestaña **Mis Torneos** junto a `Cargos Pendientes` y `Cargos Completados` (lazy fetch de `GET /tournaments/my-tournaments` al abrirla o en paralelo sin bloquear Finanzas).
  - Reutiliza `BracketTreeSvg` con `[readOnly]="true"` y tabla de grupo simplificada sin ningún botón de mutación.

### Reglas CSS y Presupuesto
- `:host { display: block; width: 100%; min-width: 0; max-width: 100%; }`.
- Contenedores de Bracket SVG, Mapa DAG y Matriz cruzada con scroll interno (`overflow: auto; -webkit-overflow-scrolling: touch;`) para no estirar el layout ni el sidebar.
- Mantener cada hoja CSS de componente concisa (**< 4 kB**) para evitar nuevos warnings de presupuesto en `ng build --configuration production`.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration production` (0 errores, rutas `RenderMode.Client` intactas).
- **Unitarias (Vitest)**:
  - `bracket-layout.util.spec.ts`: coordenadas para `2`, `4`, `8` y `16` slots, conectores `nextWinner` y `nextLoser`, cero NaN.
  - `inscription-modal.spec.ts`: cálculo 50/50 exacto en `$50.01` (`$25.01` / `$25.00`) y alerta visual no bloqueante para `Moroso`.
  - `bracket-tree-svg.spec.ts`: render de *seeds*, etiquetas `BYE`, supresión de edición cuando `readOnly = true`.
  - `manage-tournaments.spec.ts`: filtros y apertura de modal Crear/Editar.
  - `player-self-profile.spec.ts`: nueva pestaña **Mis Torneos** en solo lectura sin regresiones en pestañas financieras.
- **UI E2E (Equipo 4)**: flujo crítico completo (Crear torneo → Inscribir Dobles con alerta Moroso → Aplicar plantilla Grupos + Llave → Cargar resultado → Ver avance en SVG → Validar solo lectura en `/my-profile`).

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `ADR-0003` y reglas de `front-tamanaco/AGENTS.md`.
- [x] Contratos TypeScript ↔ API ↔ `RenderMode.Client` consistentes.
- [x] Reutilización del renderizador SVG para admin y `PLAYER` (`readOnly`).
- [x] **Aprobado por el usuario (Gate 2)**.
