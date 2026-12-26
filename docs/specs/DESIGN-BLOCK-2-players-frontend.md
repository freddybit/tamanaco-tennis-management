# [DESIGN-BLOCK-2] Diseño Técnico — Bloque 2 Frontend (`SPEC-007` a `SPEC-012`)

- **Specs cubiertos**: `SPEC-007`, `SPEC-008`, `SPEC-009`, `SPEC-010`, `SPEC-011`, `SPEC-012`
- **Estado**: `Pendiente Gate 2`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **Rama de implementación**: `fix/SPEC-007-012-players-frontend` desde `dev` (o continuando sobre la rama tras Bloque 1, con 1 commit convencional por cada `SPEC-XXX`)

---

## 1. Arquitectura y Flujo de Pantallas (Angular 21)

```mermaid
flowchart LR
    MP["ManagePlayers (/backoffice/players)"] -->|"Editar"| EP["CreatePlayers modo edición (/backoffice/players/:id/edit)"]
    MP -->|"Ver detalles"| DP["DetailsPlayer (/backoffice/players/:id)"]
    MP -->|"Eliminar (confirm)"| API_DEL["DELETE /players/:id"]
    MP -->|"Agregar jugador"| CP["CreatePlayers modo alta (/backoffice/players/new)"]
    DP -->|"GET /players/:id"| API_GET["PlayersService.findById()"]
    DP -->|"Editar"| EP
    EP -->|"PATCH /players/:id"| API_PATCH["PlayersService.update()"]
```

- **Hallazgo crítico adicional en `app.config.ts`**: `provideRouter(routes)` no incluía `withComponentInputBinding()`, lo que rompe `@Input`/signal `input.required<string>()` para `:id` en rutas. Se añadirá `withComponentInputBinding()` en `app.config.ts`.

---

## 2. Diseño Detallado por Spec (1 Commit por Spec)

### `SPEC-011` — Alinear modelo `Player` y corregir `PlayersTable` (`@empty` y `pageSize`)
*(Se implementa primero dentro del bloque porque tipa correctamente `Player` para los demás specs del frontend.)*
- **Archivos**:
  - `front-tamanaco/src/app/shared/models/player.model.ts`: definir interfaces tipadas para las relaciones reales devueltas por `api-tamanaco`:
    - `identityDocument?: IdentityDocument | null`
    - `emails?: Email[]`
    - `phones?: Phone[]`
    - `playerClubs?: { playerClubKey: number; Player_profileKey: number; Club_clubKey: number; club?: Club }[]`
    - `playerTennisCategories?: { plaTenCatKey: number; rankingPosition: number; lastUpdate: string; tennisCategory_catKey: number; tennisCategory?: TennisCategory }[]`
    - `playerStatus?: { playerStatusKey: number; playerStatusDate: string; Status_statusKey: number; status?: { statusKey: number; statusName: string; statusDescription?: string | null } }[]`
    - `account?: { accountKey: number; accountNumber: number; statusAccount: string; balance: number; creditLimit: number; currency: string } | null`
    - `stats?: { matchesPlayed: number; matchesWon: number; matchesLost: number; averageMatchesWon: number; setsWon: number; setsLost: number; gamesWon: number; gamesLost: number } | null`
    - `place?: Place & { place?: Place & { place?: Place | null } | null } | null`
  - `front-tamanaco/src/app/features/players/components/players-table/players-table.ts`: eliminar `player: any`, cambiar `pageSize` inicial de `7` a `10` (coincidiendo con el `<select>` `5 / 10 / 20`).
  - `front-tamanaco/src/app/features/players/components/players-table/players-table.html`: mover `@empty` al bucle `@for (row of table.getRowModel().rows; track row.id)` para que se muestre cuando no haya resultados.

### `SPEC-010` — Corregir `ManagePlayers` (quitar `express`, conteo clubes únicos y errores)
- **Archivos**: `manage-players.ts`, `manage-players.html`.
- **Cambio**:
  - Eliminar `import { Router } from 'express'`.
  - Reemplazar `playersCount`/`clubsCount` mutables por `computed()`:
    - `playersCount = computed(() => this.players().length)`
    - `clubsCount = computed(() => { const ids = new Set<number>(); for (const p of this.players()) for (const pc of p.playerClubs ?? []) ids.add(pc.Club_clubKey ?? pc.club?.clubKey ?? 0); ids.delete(0); return ids.size; })`
  - Agregar `errorMessage = signal<string | null>(null)` y renderizar estados de carga y error (con botón "Reintentar") en `manage-players.html`.

### `SPEC-008` — Navegación a detalle real desde API en `PlayersTable` → `DetailsPlayer`
- **Archivos**: `app.config.ts`, `players-table.ts`, `players-table.html`, `details-player.ts`.
- **Cambio**:
  - Añadir `withComponentInputBinding()` a `provideRouter(routes, withComponentInputBinding())` en `app.config.ts`.
  - En `PlayersTable.detailsPlayer(profileKey: number)`: navegar a `['/backoffice/players', profileKey]` sin pasar `PlayerTable` por `history.state`.
  - En `DetailsPlayer`: siempre consultar `PlayersService.findById(playerId)` validando `Number.isInteger(playerId) && playerId > 0`, manejando `isLoading` y `errorMessage` (incluyendo `404`).

### `SPEC-007` — Blindar `DetailsPlayer` contra `null`, foto real y ficha completa
- **Archivos**: `details-player.html`, `details-player.css`, `details-player.ts`.
- **Cambio**:
  - Renderizado protegido con `@if (isLoading())`, `@else if (errorMessage())`, `@else if (player(); as p)`.
  - Eliminar `<img src="path/to/image.jpg">`; usar `p.photoOne` con fallback avatar de iniciales (y mostrar `p.photoTwo` si existe).
  - Mostrar secciones limpias: Datos personales, Documento de identidad, Ubicación, Contacto (correos `address` y teléfonos), Clubes, Categorías y Ranking, Estado / Cuenta corriente y Estadísticas, más botones "Volver" y "Editar jugador".

### `SPEC-009` — Conectar Editar/Eliminar en `PlayersTable`, modo edición y limpiar `app.routes.ts`
- **Archivos**: `players.service.ts`, `players-table.ts`, `players-table.html`, `manage-players.ts`, `manage-players.html`, `create-players.ts`, `create-players.html`, `player-create-form.ts`, `player-create-form.html`, `app.routes.ts`.
- **Cambio**:
  - `PlayersService`: agregar `update(profileKey: number, payload: Partial<CreatePlayerPayload>): Observable<Player>` llamando a `PATCH /players/:id`.
  - `PlayersTable`:
    - Corregir `"Elimar"` → `"Eliminar"`.
    - Conectar botón Editar → navega a `['/backoffice/players', row.profileKey, 'edit']`.
    - Conectar botón Eliminar → emite `deletePlayer = output<PlayerTable>()` para que `ManagePlayers` confirme (`window.confirm`), llame a `playersService.delete(profileKey)` y actualice `players` signal en memoria (con manejo de error).
  - `CreatePlayers` + `PlayerCreateForm`:
    - Soportar `readonly id = input<string>()` en `CreatePlayers` (modo edición si `id()` está presente).
    - En modo edición, cargar `playersService.findById(Number(id))` y pasarlo como `initialPlayer = input<Player | null>(null)` a `PlayerCreateForm`.
    - En `PlayerCreateForm`, usar `effect()` para precargar los controles del formulario, arrays dinámicos (`emails`, `phones`, `clubsKeys`) y cascadas (`countryKey` → `stateKey` → `place_placeKey`, `rankingKey` → `tennisCategory_catKey`), cambiando título/botón a "Guardar Cambios" y enviando `PATCH /players/:id`.
  - `app.routes.ts`: eliminar `{ path: 'tournaments/new', component: CreatePlayers }`.

### `SPEC-012` — Corregir SSR `RenderMode` en rutas dinámicas `:id`
- **Archivos**: `front-tamanaco/src/app/core/app.routes.server.ts`.
- **Cambio**:
  ```ts
  export const serverRoutes: ServerRoute[] = [
    { path: 'backoffice/**', renderMode: RenderMode.Client },
    { path: '**', renderMode: RenderMode.Prerender },
  ];
  ```
- Garantiza que `backoffice/players/:id`, `backoffice/players/:id/edit` y futuras rutas dinámicas del backoffice no rompan el prerenderizado estático en `ng build`.

---

## 3. Estrategia de Pruebas (Equipo 4 — SQA)
- **Estáticas**: `tsc -p tsconfig.app.json --noEmit` (0 errores) y `ng build --configuration development` (exit code 0, sin errores de prerenderizado).
- **Dinámicas**: pruebas de flujo completo en navegador / componentes (crear, listar con conteo real de clubes, ver detalle directo por URL sin crash, editar precargado y eliminar con confirmación).
