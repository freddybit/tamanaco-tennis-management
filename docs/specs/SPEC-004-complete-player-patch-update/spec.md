# [SPEC-004] Completar `PATCH /players/:id` (`sex`, relaciones y retorno del jugador actualizado)

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481a8beccca753fe84b16?pvs=204
- **Rama objetivo**: `fix/SPEC-004-complete-player-patch`

---

## 1. Problema y Objetivo
Actualmente `PATCH /players/:id` en `PlayerRepository.update()` omite actualizar la columna `sex`, no soporta actualizar ninguna relación del jugador (`identityDocument`, `emails`, `phones`, `playerClubs`, `playerTennisCategories`) y retorna `undefined`/`UpdateResult` en vez del jugador actualizado. El objetivo es hacer que `PATCH /players/:id` actualice todos los campos editables y relaciones enviadas de forma transaccional y devuelva el `Player` actualizado.

## 2. Alcance
### Incluido (In Scope)
- Permitir actualización parcial (`PartialType(CreatePlayerDto)`).
- Actualizar todos los campos escalares incluyendo `sex`.
- Sincronizar relaciones opcionales cuando vengan en el payload (`identityDocuments`, `emails`, `phones`, `clubsKeys`, `tennisCategoriesKeys`) dentro de un `QueryRunner`.
- Devolver el jugador actualizado con sus relaciones (`findById(id)`).
- Lanzar `NotFoundException (404)` si el jugador no existe.

### Excluido (Out of Scope)
- Modificación directa de `Account`, `Stats` o `PlayerStatus` desde `PATCH /players/:id`.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Editar datos personales y asociaciones de un jugador | Permiso futuro `players:update` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero editar cualquier dato de un jugador (incluyendo sexo, correos, teléfonos, clubes y categorías) y ver inmediatamente el registro actualizado.

## 5. Reglas de Negocio
1. **RN-1**: Los campos omitidos en el `PATCH` conservan su valor actual en BD.
2. **RN-2**: Si se envía `emails`, no se puede duplicar una dirección perteneciente a otro jugador (`409 Conflict`).
3. **RN-3**: Si se envía `tennisCategoriesKeys`, las categorías nuevas se crean con `rankingPosition = 0` y `lastUpdate = NOW()`, preservando `rankingPosition` de las categorías que el jugador ya tenía.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Actualización de `sex` y relaciones
- **Given** existe un jugador `id` con `sex = 'M'` y 1 club.
- **When** se envía `PATCH /players/:id` con `{ sex: 'F', clubsKeys: [1, 2] }`.
- **Then** responde HTTP `200` con el jugador actualizado (`sex = 'F'` y ambos clubes persistidos en `playerclub`).

### Escenario 2: Jugador inexistente
- **Given** no existe el jugador `999999`.
- **When** se llama a `PATCH /players/999999`.
- **Then** responde HTTP `404 Not Found`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: `players/dto/update-player.dto.ts`, `players/services/players.service.ts`, `players/repositories/player.repository.ts`.
- **Frontend (`front-tamanaco/`)**: consumido posteriormente por `SPEC-009`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
