# [SPEC-022] Workspace Visual de Torneos, Constructor de Fases, Grupos y Árbol de Llaves SVG

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481d481bffb487d714b6f
- **Rama objetivo**: `feature/SPEC-019-022-tournaments-engine`

---

## 1. Problema y Objetivo
La vista actual de torneos (`front-tamanaco/src/app/features/tournaments/pages/manage-tournaments/`) solo muestra tarjetas en solo lectura de `GET /tournaments`. Un motor de torneos con posibilidades infinitas necesita una **representación gráfica atractiva, clara e interactiva** para que el organizador pueda construir fases, visualizar cómo se conectan entre sí, editar grupos/cruces en modo `SEMI_MANUAL`/`MANUAL`, seguir un árbol de llaves estilo profesional y registrar resultados sin salir del contexto.

## 2. Alcance
### Incluido (In Scope)
- **Listado de Torneos (`ManageTournaments`, `/backoffice/tournaments`)**:
  - Filtros por estado (`DRAFT`, `OPEN`, `IN_PROGRESS`, `COMPLETED`), modalidad (`SINGLES`/`DOUBLES`), categoría y buscador.
  - Modal in-place para **Crear / Editar Torneo** (reutilizando el patrón `FinanceModal` con paleta Club Tamanaco).
  - Tarjetas con badges de estado/modalidad, conteo de inscritos/fases y acceso directo al Workspace (`/backoffice/tournaments/:id`).
- **Workspace del Torneo (`/backoffice/tournaments/:id`, `RenderMode.Client`, `permissionGuard`)** con 4 pestañas visuales:
  1. **Resumen e Inscripciones**:
     - Alta Singles/Dobles con selector buscable de jugadores.
     - **Preview en vivo del cargo automático** (`100%` en Singles, **`50% / 50%` exacto en Dobles**).
     - **Alerta visual destacada (banner/badge amarillo-rojo no bloqueante)** cuando cualquiera de los jugadores seleccionados está en estado `Moroso`.
     - Lista de inscritos con seeds, tipo de entrada y eliminación segura.
  2. **Mapa de Fases (Pipeline / DAG)**:
     - Diagrama visual de nodos conectados (tarjetas por fase con flechas SVG según `TournamentStageLink`), mostrando formato, modo (`AUTO` | `SEMI_MANUAL` | `MANUAL`), estado, participantes y cupos.
     - Modal para **agregar fase desde plantilla rápida** (Grupos Round-Robin, Eliminación Directa + 3er puesto, Doble Eliminación/Consolación, Sistema Suizo, Qualy → Cuadro Principal, Personalizado) o crear fase libre y enlazar nodos.
  3. **Fase de Grupos**:
     - Tarjetas por grupo con **tabla de posiciones** (PJ, PG, PP, Sets, Games, Dif., Puntos, indicador de clasificado / empate).
     - **Matriz cruzada** (enfrentamientos todos contra todos con marcador resumido y clic para editar).
     - **Configurador de reglas** por fase (`stageConfig`: puntos, orden reordenable de desempates, cupos por grupo, mejores 2dos/3ros).
     - Editor **semi-manual / manual**: intercambio (*swap*) de participantes entre grupos, cambio de *seed*, resolución de empate manual y botón **Promover clasificados a siguiente fase**.
  4. **Árbol de Llaves (Bracket SVG interactivo)**:
     - Renderizado SVG/Flex con **conectores ortogonales nítidos** de ganador y líneas diferenciadas para consolación/3er puesto.
     - Controles de **zoom (`+` / `-` / ajustar) y pan** para cuadros grandes sin desbordar el viewport.
     - Cada nodo de partido muestra *seed*, nombre (o pareja en Dobles), etiquetas **`BYE`** / **`Pase directo`**, estado, sets ganados/parciales y resaltado del ganador.
     - Clic en partido abre **modal in-place** para cargar/editar sets (con tie-break y super tie-break), marcar `WO`/`Retiro`, o en modo `SEMI_MANUAL`/`MANUAL` asignar/intercambiar jugadores directamente en los slots.
- **Autoservicio `PLAYER` en `/my-profile` (`PlayerSelfProfile`)**:
  - Nueva pestaña/sección **Mis Torneos** en solo lectura (consumiendo `GET /tournaments/my-tournaments`), mostrando torneos inscritos, posición en grupos y vista compacta de llaves SVG sin botones de edición.
- **Calidad visual y responsividad**:
  - Estética unificada Club Tamanaco (Royal Navy `#041162`, Royal Blue `#1c47c6`, superficies blancas, badges semánticos).
  - Contención estricta de overflow (`overflow-x: clip`, `min-width: 0`, scroll interno en contenedores de bracket y matrices).

### Excluido (Out of Scope)
- Programación visual de canchas/horarios en calendario (`PitchMatch`).
- Transmisión en tiempo real vía WebSockets (refresco inmediato tras mutaciones y botón de recarga).
- Edición de resultados o llaves por parte de `PLAYER`.

## 3. Actores y Permisos (RBAC)
| Rol | Vistas accesibles | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | `/backoffice/tournaments`, `/backoffice/tournaments/:id` (control completo) y `/my-profile` | — |
| `STAFF` | `/backoffice/tournaments`, `/backoffice/tournaments/:id` (control completo) | — |
| `PLAYER` | Sección **Mis Torneos** (solo lectura) en `/my-profile` | Sin acceso a `/backoffice/tournaments/**` (`authGuard` + `permissionGuard`) |

## 4. Historias de Usuario
- **HU-1**: Como organizador, quiero crear y filtrar torneos desde modales in-place y abrir un workspace unificado para gestionar todo el evento desde un solo lugar.
- **HU-2**: Como organizador, quiero ver de un vistazo el mapa de fases conectadas, con etiquetas claras de `AUTO` / `SEMI_MANUAL` / `MANUAL`, y agregar nuevas fases con plantillas o manualmente.
- **HU-3**: Como organizador, quiero visualizar un árbol de llaves SVG limpio con zoom/pan, *seeds*, `BYE` y pases directos, y cargar marcadores o hacer *swap* con un solo clic.
- **HU-4**: Como `PLAYER`, quiero revisar mis torneos, grupos y llaves desde `/my-profile` en modo solo lectura desde computadora o móvil.

## 5. Reglas de Negocio
1. **RN-1 (SSR seguro)**: `/backoffice/tournaments/:id` y `/my-profile` usan `RenderMode.Client` en `app.routes.server.ts`; ningún componente accede a `window`/`document` sin protección.
2. **RN-2 (Preview financiero transparente)**: al seleccionar jugadores en el modal de inscripción, la UI calcula en vivo el cargo (100% Singles / 50-50 exacto en centavos Dobles) y muestra alerta visual no bloqueante si el jugador tiene `PlayerStatus = 'Moroso'`.
3. **RN-3 (Reutilización del sistema de diseño)**: reutiliza el modal accesible (foco/Escape/backdrop) y tokens CSS de `src/styles.css`, evitando duplicar estilos o provocar desbordamientos horizontales.
4. **RN-4 (Contención de Bracket y Matrices)**: el Bracket SVG y las matrices de grupo viven dentro de viewports con `overflow: auto` controlado y controles de zoom/ajuste, nunca estirando el layout principal ni el sidebar.
5. **RN-5 (Sin mutaciones para `PLAYER`)**: la vista `Mis Torneos` oculta completamente botones de edición, configuración, swap, promoción o carga de resultados.
6. **RN-6 (Feedback y resiliencia)**: todas las acciones asíncronas muestran estado de carga (`isSubmitting`), deshabilitan doble envío y presentan errores claros del backend (incluyendo `409 Conflict` al intentar editar resultados con partidos dependientes ya jugados).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Creación de torneo e ingreso al Workspace
- **Given** un usuario `ADMIN` o `STAFF` en `/backoffice/tournaments`
- **When** abre el modal **Nuevo torneo**, guarda un torneo `DOUBLES` y hace clic en su tarjeta
- **Then** navega a `/backoffice/tournaments/:id`, carga el workspace con sus 4 pestañas y no produce errores en SSR ni consola.

### Escenario 2: Inscripción Dobles con preview 50/50 y alerta `Moroso`
- **Given** un torneo `DOUBLES` con cuota `$50.01` y un jugador `P1` en estado `Moroso`
- **When** el organizador selecciona a `P1` y `P2` en el modal de inscripción
- **Then** la UI muestra el desglose exacto (`P1: $25.01`, `P2: $25.00`) y una alerta visual indicando que `P1` está `Moroso`, permitiendo confirmar la inscripción.

### Escenario 3: Construcción visual del Pipeline DAG
- **Given** el workspace de un torneo en la pestaña **Mapa de Fases**
- **When** el organizador agrega *Fase de Grupos (`AUTO`)* y *Cuadro Principal (`SEMI_MANUAL`)* y las conecta
- **Then** ambas fases aparecen como nodos conectados por flecha SVG reflejando su formato, modo y cantidad de cupos.

### Escenario 4: Edición de grupos y orden de desempates
- **Given** una fase de grupos generada
- **When** el organizador reordena `HEAD_TO_HEAD` por encima de `GAMES_DIFF` y realiza un *swap* entre un jugador del Grupo A y uno del Grupo B
- **Then** la tabla de posiciones y la matriz cruzada se actualizan inmediatamente sin recargar la página.

### Escenario 5: Bracket SVG interactivo y carga de marcador in-place
- **Given** una llave de eliminación directa con partidos `BYE`, `Pase directo` y partidos pendientes
- **When** el organizador hace zoom/pan, pulsa un partido pendiente y guarda `6-3, 6-4` en el modal
- **Then** el ganador se resalta en el nodo y aparece inmediatamente en el slot destino del siguiente partido conectado por SVG.

### Escenario 6: Vista `Mis Torneos` de `PLAYER` en solo lectura
- **Given** un usuario `PLAYER` autenticado en `/my-profile`
- **When** selecciona la pestaña **Mis Torneos**
- **Then** visualiza sus torneos, posiciones de grupo y llaves SVG sin ningún botón de creación, edición o carga de resultados.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios adicionales (usa `SPEC-019`).
- **Backend (`api-tamanaco/`)**: consume endpoints de `SPEC-019`, `SPEC-020` y `SPEC-021`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/features/tournaments/`: `models/`, `services/` (ampliado), `pages/manage-tournaments/` (filtros + modal CRUD), `pages/tournament-workspace/` (4 pestañas), `components/stage-pipeline-map/`, `components/groups-board/`, `components/bracket-tree-svg/`, `components/match-result-modal/`, `components/inscription-modal/`.
  - `src/app/features/finances/pages/player-self-profile/` (o subcomponente compartido): pestaña **Mis Torneos** en solo lectura.
  - `src/app/app.routes.ts` y `src/app/app.routes.server.ts`: ruta `/backoffice/tournaments/:id` con `permissionGuard` y `RenderMode.Client`.
  - Pruebas unitarias Vitest para componentes clave (workspace, inscripciones 50/50 + alerta Moroso, cálculo/render de bracket SVG, vista solo lectura `PLAYER`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (enfoque visual confirmado: Mapa de fases + Tablas/matrices de grupos + Bracket SVG interactivo + `Mis Torneos` para `PLAYER`).
- [x] Sincronizado con Notion (`Pendiente Gate 1`).
- [x] **Aprobado por el usuario (Gate 1)**.
