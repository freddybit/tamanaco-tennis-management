# ADR-0003: Motor DAG Multi-Fase de Torneos, Split Financiero 50/50 y Bracket SVG Nativo

- **Fecha**: 2026-12-25
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-019..022`

## Contexto
El módulo de **Torneos** del Club Tamanaco debe soportar una variedad virtualmente ilimitada de estructuras: eliminación directa (con *byes* por ranking o manuales), grupos Round-Robin (1 o 2 vueltas), *qualy* → cuadro principal, doble eliminación / consolación, partido por 3er puesto, sistema suizo y cuadros libres armados a mano. Además, cada fase debe operar en modo `AUTO`, `SEMI_MANUAL` o `MANUAL`, las inscripciones de **Dobles** deben dividir automáticamente el cargo **50/50** en las cuentas de ambos jugadores sin deadlocks ni pérdida de centavos, y la UI debe representar cualquier árbol/flujo gráficamente de forma atractiva y responsiva.

Restricciones existentes:
- `sql/create.sql` y `sql/alter.sql` son la única fuente de verdad (`synchronize: false`).
- `verify-schema-sync.js` exige sincronización 1:1 de tablas, columnas, nulabilidad, PKs y FKs/`ON DELETE`.
- `Charge` tenía `CONSTRAINT Charge_Participation_UQ UNIQUE (Participation_parKey)`, bloqueando 2 cargos por pareja en Dobles.
- Angular 21 con SSR (`RenderMode.Client` en rutas protegidas/dinámicas) y presupuesto CSS de `4 kB` warning por componente.

## Opciones Consideradas
### 1. Modelo de datos de torneos
- **Opción A — Tablas separadas por formato** (`Group`, `GroupStanding`, `BracketSlot`, `ConsolationMatch`): rígida, duplica lógica entre formatos y complica combinaciones libres (ej. *Qualy → Grupos → Doble Eliminación*).
- **Opción B — Grafo Acíclico Dirigido (DAG) unificado**: reutilizar `TournamentStage` recursiva + nueva tabla `TournamentStageLink` (aristas dirigidas anti-ciclos) + punteros explícitos `Match.nextWinnerMatchKey` / `nextLoserMatchKey` + `stageConfig` (`JSONB` validado por DTO).

### 2. Split financiero 50/50 en Dobles
- **Opción A — Cobrar 100% al jugador representante**: no cumple el requisito confirmado por el Product Owner.
- **Opción B — `Charge_Participation_Account_UQ UNIQUE (Participation_parKey, Account_accountKey)`**: permite exactamente 1 cargo por cuenta por participación, reutiliza `FinancesLedgerService` exportado desde `PaymentsModule` y bloquea cuentas en orden ascendente de `accountKey` para eliminar riesgo de *deadlocks*.

### 3. Renderizado gráfico de llaves (Bracket)
- **Opción A — Librería externa de brackets** (React/jQuery wrappers o bundles pesados): incompatible con Angular 21 Signals/SSR o infla el bundle inicial (>500 kB).
- **Opción B — Renderizador nativo SVG + utilidad determinista (`bracket-layout.util.ts`)**: cero dependencias externas, control total de conectores ortogonales (ganador/consolación/3er puesto), zoom/pan, *seeds*, etiquetas `BYE`/`Pase directo`, y reutilizable en modo solo lectura para `PLAYER` (`/my-profile`).

## Decisión
Adoptar la **Opción B** en los tres ejes:
1. **Motor DAG unificado** (`TournamentStage` recursiva + `TournamentStageLink` + `Match` con punteros `nextWinner`/`nextLoser` + `stageConfig` JSONB tipado y validado con `class-validator`).
2. **3 modos independientes por fase**: `AUTO` (siembra/generación/promoción automática), `SEMI_MANUAL` (persistido en `DRAFT` para `swap`/edición antes de confirmar) y `MANUAL` (creación libre sin restricción de potencia de 2).
3. **Split financiero 50/50 exacto en centavos** con `Charge_Participation_Account_UQ`, `FinancesLedgerService` exportado desde `PaymentsModule` y bloqueo pesimista ordenado (`accountKey ASC`).
4. **Bracket SVG nativo en Angular 21** con cálculo de coordenadas puro y determinista (`bracket-layout.util.ts`) reutilizado entre el workspace administrativo y la vista `Mis Torneos` de `PLAYER`.

## Consecuencias
- **Positivas**:
  - Soporta cualquier topología combinada sin cambiar el esquema DDL.
  - Previene ciclos en fases mediante DFS antes de persistir enlaces.
  - Aritmética exacta en centavos y prevención de *deadlocks* en inscripciones Dobles.
  - UI ligera, responsiva, 100% SSR-safe (`RenderMode.Client`) y con estética unificada Club Tamanaco.
- **Negativas / Trade-offs**:
  - `stageConfig` en `JSONB` requiere validación estricta en la capa de aplicación (`StageConfigDto`) para evitar configuraciones inconsistentes.
  - El layout SVG nativo requiere lógica matemática propia y pruebas unitarias de coordenadas (`bracket-layout.util.spec.ts`).
  - La edición de resultados en llaves exige guarda de integridad (`409 Conflict`) cuando un partido dependiente ya tiene resultado registrado.
- **Acciones requeridas**:
  - Actualizar `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` (26 permisos), crear `sql/insert-match-statuses.sql` y actualizar `.agents/scripts/init-test-db.js`.
  - Mantener `verify-schema-sync.js` en verde (`39/39` tablas, `56/56` FKs).
