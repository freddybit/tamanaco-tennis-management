# [SPEC-007] Corregir crash `null`, imagen rota y vista completa en `DetailsPlayer`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481b5828ee0fdb41b3020?pvs=204
- **Rama objetivo**: `fix/SPEC-007-player-details-view`

---

## 1. Problema y Objetivo
`details-player.html` accede directamente a `player()!` sin verificar si es `null`, provocando un error en tiempo de ejecución al abrir `/backoffice/players/:id` directamente. Además, la imagen está fija a `src="path/to/image.jpg"` y la vista omite casi toda la ficha del jugador. El objetivo es blindar el renderizado con estados de carga/error, mostrar la foto real con fallback y renderizar todos los datos del jugador.

## 2. Alcance
### Incluido (In Scope)
- Proteger `details-player.html` con `@if (isLoading())`, `@else if (errorMessage())`, `@else if (player(); as p)`.
- Renderizar `p.photoOne` (y `p.photoTwo` si existe) con un placeholder/avatar limpio cuando no haya foto.
- Mostrar: nombre completo, documento de identidad (`type` + `docNumber`), fecha de nacimiento, sexo, ubicación (`place`), correos (`address`), teléfonos, clubes (`playerClubs`), categorías y posición (`playerTennisCategories`), estado actual (`playerStatus`), resumen de cuenta (`account`) y estadísticas (`stats`).
- Botones de navegación: volver a `/backoffice/players` e ir a `/backoffice/players/:id/edit`.

### Excluido (Out of Scope)
- Edición inline dentro de la vista de detalle.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Consultar la ficha completa de un jugador | Permiso futuro `players:read` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero abrir la ficha de cualquier jugador (incluso pegando la URL directa) y ver toda su información sin crashes ni imágenes rotas.

## 5. Reglas de Negocio
1. **RN-1**: Ninguna propiedad opcional (`secondName`, `birthday`, `photoOne`, `stats`, etc.) puede provocar excepciones de plantilla si es `null` o vacía.
2. **RN-2**: Si el jugador no tiene foto, se muestra un avatar con iniciales sin emitir peticiones HTTP rotas (`404`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Acceso directo por URL
- **Given** existe el jugador con `profileKey = 1`.
- **When** el usuario navega directamente a `/backoffice/players/1`.
- **Then** se muestra el estado de carga y luego la ficha completa sin errores en consola.

### Escenario 2: Jugador sin fotografía
- **Given** el jugador tiene `photoOne = null`.
- **When** se renderiza `DetailsPlayer`.
- **Then** se muestra un avatar placeholder y no existe ningún `<img>` apuntando a `path/to/image.jpg`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: consume `GET /players/:id` (ver `SPEC-006`).
- **Frontend (`front-tamanaco/`)**: `features/players/pages/details-player/*`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
