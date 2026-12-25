# [SPEC-011] Corregir `PlayersTable` (`@empty`, `pageSize`) y nombres reales en modelo `Player`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd448112896adafdac0c00c7?pvs=204
- **Rama objetivo**: `fix/SPEC-011-players-table-and-model`

---

## 1. Problema y Objetivo
En `players-table.html`, el bloque `@empty` está colocado dentro del `@for` de celdas en lugar del `@for` de filas, por lo que nunca se muestra cuando la tabla está vacía. Además, la paginación arranca con `pageSize: 7` mientras el `<select>` ofrece `5`, `10`, `20`, y `player.model.ts` declara nombres de relaciones antiguos (`identityDocuments`, `clubs`, `tennisCategories`) que obligaron a usar `player: any`. El objetivo es corregir la tabla y tipar `Player` fielmente al contrato real del backend.

## 2. Alcance
### Incluido (In Scope)
- Mover `@empty` al bucle `@for (row of table.getRowModel().rows; track row.id)` en `players-table.html`.
- Cambiar `pageSize` inicial en `players-table.ts` a `10` para coincidir con el `<select>` (`5`, `10`, `20`).
- Actualizar `Player` en `front-tamanaco/src/app/shared/models/player.model.ts` (y tipos auxiliares necesarios) para reflejar las propiedades reales devueltas por `api-tamanaco` (`identityDocument`, `playerClubs`, `playerTennisCategories`, `playerStatus`, `account`, `stats`, `place`).
- Eliminar el cast `player: any` en `players-table.ts`.

### Excluido (Out of Scope)
- Nuevas columnas o filtros avanzados en `PlayersTable`.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Consultar, buscar y paginar el listado de jugadores | Permiso futuro `players:read` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero ver un mensaje claro cuando no haya jugadores (o mi búsqueda no coincida) y que el selector de filas por página refleje el tamaño real de la tabla.

## 5. Reglas de Negocio
1. **RN-1**: Los nombres de propiedades en `shared/models/player.model.ts` deben coincidir 1:1 con la respuesta JSON de `api-tamanaco`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Estado vacío en tabla
- **Given** la tabla tiene 0 jugadores o el texto de búsqueda no coincide con ninguno.
- **When** se renderiza `PlayersTable`.
- **Then** se muestra exactamente una fila con el mensaje `"No se encontraron jugadores que coincidan con la búsqueda."`.

### Escenario 2: Paginación sincronizada
- **Given** el usuario abre `/backoffice/players`.
- **When** observa el selector de cantidad de filas.
- **Then** está seleccionado `10 filas` y la tabla muestra como máximo 10 filas por página.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: alineado con `SPEC-006`.
- **Frontend (`front-tamanaco/`)**: `shared/models/player.model.ts`, `players-table.ts`, `players-table.html`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
