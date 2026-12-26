# [SPEC-008] Cargar detalle real desde API al navegar desde `PlayersTable`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd44812cb683fc21e81c6faf?pvs=204
- **Rama objetivo**: `fix/SPEC-008-player-details-navigation`

---

## 1. Problema y Objetivo
`PlayersTable.detailsPlayer()` recibe `cell.row.original` (un objeto `PlayerTable` resumido sin `birthday`, `emails`, `phones`, `photoOne` ni `stats`) y lo envía por `history.state.player`. Al leer `history.state`, `DetailsPlayer` omite llamar a `PlayersService.findById()` y muestra datos incompletos o vacíos. El objetivo es que `DetailsPlayer` siempre obtenga el jugador completo desde el API por su `id`.

## 2. Alcance
### Incluido (In Scope)
- Cambiar `PlayersTable.detailsPlayer(profileKey: number)` para navegar limpiamente a `['/backoffice/players', profileKey]` sin inyectar un `PlayerTable` truncado en `history.state`.
- Hacer que `DetailsPlayer` consulte siempre `PlayersService.findById(playerId)` usando el parámetro `:id` de la ruta (validando `Number.isInteger(playerId) && playerId > 0`).
- Mostrar mensaje de error amigable si el ID no es válido o el backend responde `404`.

### Excluido (Out of Scope)
- Store global o caché HTTP avanzada.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Navegar desde la tabla al detalle actualizado de un jugador | Permiso futuro `players:read` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero que al hacer clic en "Ver detalles" desde la tabla se muestren los datos completos y actualizados del jugador desde el servidor.

## 5. Reglas de Negocio
1. **RN-1**: La fuente de verdad de la pantalla `/backoffice/players/:id` es siempre `GET /players/:id`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Navegación desde `PlayersTable`
- **Given** el usuario visualiza el listado en `/backoffice/players`.
- **When** pulsa el botón "Ver detalles" de un jugador.
- **Then** navega a `/backoffice/players/:id`, dispara `GET /players/:id` y muestra la ficha completa (`birthday`, `emails`, `phones`, `stats`, etc.).

### Escenario 2: ID inexistente o inválido
- **Given** el usuario navega a `/backoffice/players/999999` o `/backoffice/players/abc`.
- **When** se resuelve la vista.
- **Then** se muestra un mensaje claro de error y un enlace para volver a `/backoffice/players`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: sin cambios.
- **Frontend (`front-tamanaco/`)**: `players-table.ts`, `players-table.html`, `details-player.ts`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
