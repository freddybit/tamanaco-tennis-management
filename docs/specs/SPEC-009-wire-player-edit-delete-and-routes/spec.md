# [SPEC-009] Conectar Editar/Eliminar en `PlayersTable`, modo edición y corregir ruta `tournaments/new`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd448112a340d16bb6a8e557?pvs=204
- **Rama objetivo**: `fix/SPEC-009-player-edit-delete-routes`

---

## 1. Problema y Objetivo
En `players-table.html`, los botones de **Editar** y **Eliminar** (con typo `"Elimar"`) no ejecutan ninguna acción. Además, la ruta `/backoffice/players/:id/edit` apunta a `CreatePlayers` que no soporta precarga ni actualización (`PATCH`), y `tournaments/new` en `app.routes.ts` apunta por error a `CreatePlayers`. El objetivo es completar las acciones CRUD de Editar y Eliminar en frontend y limpiar las rutas.

## 2. Alcance
### Incluido (In Scope)
- Corregir el `title` `"Elimar"` → `"Eliminar"` en `players-table.html`.
- Conectar botón **Editar** → navega a `/backoffice/players/:id/edit`.
- Conectar botón **Eliminar** → emite evento al padre (`ManagePlayers`), pide confirmación explícita, ejecuta `PlayersService.delete(id)` y actualiza el signal `players()` al completar.
- Agregar método `update(id, payload)` en `PlayersService` llamando a `PATCH /players/:id`.
- Soportar modo edición en `CreatePlayers` + `PlayerCreateForm` (o página dedicada `EditPlayer`) cuando exista parámetro `:id`: cargar datos actuales (`findById`), precargar cascadas (`countryKey` → `stateKey` → `place_placeKey`, `rankingKey` → `tennisCategory_catKey`, `emails`, `phones`, `clubsKeys`, `identityDocuments`) y enviar `PATCH /players/:id` (depende de `SPEC-004` y `SPEC-005`).
- Quitar el mapeo erróneo `{ path: 'tournaments/new', component: CreatePlayers }` en `app.routes.ts`.

### Excluido (Out of Scope)
- Formulario de creación de torneos (se hará en el prototipo de Torneos).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Editar y eliminar jugadores existentes | Permisos futuros `players:update` y `players:delete` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero pulsar "Editar" en un jugador, ver sus datos precargados, guardar cambios y regresar al listado actualizado.
- **HU-2**: Como administrador, quiero pulsar "Eliminar" con confirmación y que el jugador desaparezca inmediatamente de la tabla.

## 5. Reglas de Negocio
1. **RN-1**: Nunca eliminar sin confirmación previa del usuario.
2. **RN-2**: Si falla `DELETE` o `PATCH`, mostrar el error en pantalla sin alterar silenciosamente el listado.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Edición de jugador
- **Given** existe un jugador registrado en la tabla.
- **When** el usuario pulsa "Editar", modifica su nombre o correo y pulsa guardar.
- **Then** se llama a `PATCH /players/:id`, se persisten los cambios y redirige a `/backoffice/players`.

### Escenario 2: Eliminación con confirmación
- **Given** existe un jugador en la tabla.
- **When** el usuario pulsa "Eliminar" y confirma la acción.
- **Then** se llama a `DELETE /players/:id`, el jugador desaparece de la tabla y se actualizan los contadores.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: depende de `SPEC-004` y `SPEC-005`.
- **Frontend (`front-tamanaco/`)**: `players-table.*`, `manage-players.*`, `create-players.*`, `player-create-form.*`, `players.service.ts`, `app.routes.ts`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
