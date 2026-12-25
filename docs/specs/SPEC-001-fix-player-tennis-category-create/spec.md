# [SPEC-001] Corregir alta de `PlayerTennisCategory` (`rankingPosition` y `lastUpdate` `NOT NULL`)

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd448176a94cd277f56e9520?pvs=204
- **Rama objetivo**: `fix/SPEC-001-player-tennis-category-create`

---

## 1. Problema y Objetivo
En `api-tamanaco/src/players/services/players.service.ts`, al registrar un jugador con categorías (`tennisCategoriesKeys`), se intenta insertar en `playertenniscategory` enviando únicamente `player_profileKey` y `tennisCategory_catKey`. Como `rankingposition` y `lastupdate` son `NOT NULL` en `sql/create.sql`, PostgreSQL aborta toda la transacción de creación. El objetivo es persistir correctamente `PlayerTennisCategory` inicializando ambos campos y evitando duplicados.

## 2. Alcance
### Incluido (In Scope)
- Usar la entidad tipada `PlayerTennisCategory` en `PlayersService.create()` dentro del `QueryRunner`.
- Inicializar `rankingPosition: 0` (si no se especifica) y `lastUpdate: new Date()`.
- Deduplicar `tennisCategoriesKeys` antes de insertar para respetar `PlayerTennisCategory_UQ`.

### Excluido (Out of Scope)
- Cálculo automático de posición de ranking o historial de ascensos.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Crear jugadores y asignarles categorías iniciales | Permiso futuro `players:create` (se aplicará con RBAC) |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero registrar un jugador seleccionando una o más categorías de tenis sin que falle la base de datos por campos `NOT NULL`.

## 5. Reglas de Negocio
1. **RN-1**: Toda asignación inicial de categoría sin ranking explícito arranca con `rankingPosition = 0` y `lastUpdate = NOW()`.
2. **RN-2**: Un jugador no puede quedar duplicado en la misma categoría (`PlayerTennisCategory_UQ`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Alta exitosa con categoría válida
- **Given** existe una categoría válida con `catKey = 1` en `tenniscategory`.
- **When** se envía `POST /players` con `tennisCategoriesKeys: [1]`.
- **Then** responde HTTP `201` y existe la fila en `playertenniscategory` con `rankingposition = 0` y `lastupdate` no nulo.

### Escenario 2: Claves de categoría repetidas en el payload
- **Given** existe la categoría `catKey = 1`.
- **When** se envía `POST /players` con `tennisCategoriesKeys: [1, 1]`.
- **Then** se deduplica la lista y se inserta un único registro sin error de restricción `UNIQUE`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: `players/services/players.service.ts` y tests.
- **Frontend (`front-tamanaco/`)**: sin cambios.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
