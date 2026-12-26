# [SPEC-010] Corregir `ManagePlayers` (import `express`, conteo de clubes y manejo de errores)

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481228d58e75c22ad2aa6?pvs=204
- **Rama objetivo**: `fix/SPEC-010-manage-players-fixes`

---

## 1. Problema y Objetivo
`manage-players.ts` tiene un `import { Router } from 'express'` (importación de servidor dentro de un componente de navegador), calcula `clubsCount` leyendo `player.clubs` (que el backend no devuelve; el campo real es `player.playerClubs`), por lo que siempre muestra `0`, y no muestra feedback visual de carga ni de error en `manage-players.html`. El objetivo es corregir los tres problemas.

## 2. Alcance
### Incluido (In Scope)
- Eliminar `import { Router } from 'express'` de `manage-players.ts`.
- Calcular `playersCount` y `clubsCount` con `computed()` sobre el signal `players()`, contando clubes únicos a partir de `player.playerClubs`.
- Agregar signal `errorMessage` y renderizar estados de carga (`isLoading()`) y error (con botón "Reintentar") en `manage-players.html`.

### Excluido (Out of Scope)
- Refactor de `FinancesPlayerTable` (pertenece al módulo de Pagos).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Visualizar resumen y listado de jugadores | Permiso futuro `players:read` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero ver el conteo real de jugadores y clubes únicos en el encabezado de `/backoffice/players`, así como un aviso claro si falla la conexión con el servidor.

## 5. Reglas de Negocio
1. **RN-1**: `clubsCount` cuenta clubes **únicos** (usando un `Set` de `Club_clubKey` / `club.clubKey`), no la suma de membresías repetidas.
2. **RN-2**: Los contadores deben reaccionar automáticamente al eliminarse o recargarse jugadores (`computed()`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Conteo real de clubes únicos
- **Given** 2 jugadores pertenecen al Club A y 1 jugador al Club B.
- **When** se renderiza `/backoffice/players`.
- **Then** muestra `Nº de jugadores: 3` y `Nº de clubes: 2`.

### Escenario 2: Error al consultar el API
- **Given** el endpoint `GET /players/details` falla con error de red o `500`.
- **When** carga `/backoffice/players`.
- **Then** desaparece el indicador de carga y se muestra un mensaje de error con botón para reintentar.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: sin cambios.
- **Frontend (`front-tamanaco/`)**: `features/players/pages/manage-players/manage-players.ts` y `.html`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
