# [SPEC-006] Incluir `playerStatus` y `account` en `GET /players/details` y `GET /players/:id`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd448103bd22fbd058ec970a?pvs=204
- **Rama objetivo**: `fix/SPEC-006-player-details-relations`

---

## 1. Problema y Objetivo
`PlayerRepository.findAllWithRelations()` (`GET /players/details`) omite las relaciones `playerStatus` y `account`, y `findById()` (`GET /players/:id`) omite `account`. El objetivo es alinear ambos endpoints para que el frontend cuente con el estado de solvencia y el resumen de cuenta del jugador.

## 2. Alcance
### Incluido (In Scope)
- Añadir `playerStatus: { status: true }` y `account: true` en `PlayerRepository.findAllWithRelations()`.
- Añadir `account: true` en `PlayerRepository.findById()`.

### Excluido (Out of Scope)
- Paginación o filtrado server-side en `GET /players/details`.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Consultar listado y ficha detallada de jugadores | Permiso futuro `players:read` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero ver el estado (`Al día` / `Moroso`) y la cuenta asociada de cada jugador tanto en el listado detallado como en su ficha individual.

## 5. Reglas de Negocio
1. **RN-1**: `GET /players/details` y `GET /players/:id` deben devolver un conjunto coherente de relaciones (`identityDocument`, `emails`, `phones`, `playerClubs.club`, `playerTennisCategories.tennisCategory`, `playerStatus.status`, `account`, `stats`, `place`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Listado detallado completo
- **Given** existen jugadores con `Account` y `PlayerStatus`.
- **When** se llama a `GET /players/details`.
- **Then** cada jugador retornado incluye `playerStatus` (con `status.statusName`) y `account`.

### Escenario 2: Detalle por ID completo
- **Given** existe un jugador con `profileKey = X`.
- **When** se llama a `GET /players/X`.
- **Then** el objeto incluye `account` junto al resto de relaciones.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: `players/repositories/player.repository.ts`.
- **Frontend (`front-tamanaco/`)**: tipado alineado en `SPEC-011`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
