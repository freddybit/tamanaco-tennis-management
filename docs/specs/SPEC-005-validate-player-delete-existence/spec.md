# [SPEC-005] Validar existencia en `DELETE /players/:id` (responder `404` si no existe)

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd44814885ccc1dd060b21af?pvs=204
- **Rama objetivo**: `fix/SPEC-005-validate-player-delete`

---

## 1. Problema y Objetivo
`PlayersService.deleteById()` ejecuta `delete({ profileKey })` sin comprobar si el jugador existe, devolviendo `200 OK` silencioso incluso para IDs inexistentes. El objetivo es verificar existencia y responder `404 Not Found` cuando corresponda.

## 2. Alcance
### Incluido (In Scope)
- Retornar `DeleteResult` desde `PlayerRepository.deleteById()` (o validar existencia previa).
- Lanzar `NotFoundException` (`404`) si `affected === 0`.
- Devolver confirmación clara al eliminar exitosamente.

### Excluido (Out of Scope)
- Soft delete / archivado de jugadores.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Eliminar un jugador existente | Permiso futuro `players:delete` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero que al intentar eliminar un jugador inexistente el API me devuelva `404` en lugar de fingir que la operación fue exitosa.

## 5. Reglas de Negocio
1. **RN-1**: La eliminación de un `Player` elimina en cascada sus tablas hijas según `ON DELETE CASCADE` definido en `sql/alter.sql`.
2. **RN-2**: Si el `profileKey` no existe en `player`, debe responder `404 Not Found`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Eliminación exitosa
- **Given** existe un jugador con `profileKey = X`.
- **When** se llama a `DELETE /players/X`.
- **Then** responde HTTP `200` (o `204`) y el jugador deja de existir en `player`.

### Escenario 2: ID inexistente
- **Given** no existe el `profileKey = 999999`.
- **When** se llama a `DELETE /players/999999`.
- **Then** responde HTTP `404 Not Found`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: `players/repositories/player.repository.ts`, `players/services/players.service.ts`.
- **Frontend (`front-tamanaco/`)**: consumido por `SPEC-009`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
