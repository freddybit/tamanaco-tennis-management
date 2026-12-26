# [SPEC-003] Validar DTOs de Players con `class-validator` y mapear errores `400` / `409`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481029e3afea60ffa8a31?pvs=204
- **Rama objetivo**: `fix/SPEC-003-player-dtos-validation`

---

## 1. Problema y Objetivo
`CreatePlayerDto` y `UpdatePlayerDto` son actualmente `interface` de TypeScript (`import type`), por lo que NestJS no ejecuta ninguna validación en tiempo de ejecución. Además, errores de PostgreSQL como correo duplicado (`23505`) o `place_placeKey` inexistente (`23503`) devuelven `500 Internal Server Error` genéricos. El objetivo es validar las entradas con `class-validator` + `ValidationPipe` y responder códigos HTTP semánticos (`400` / `409`).

## 2. Alcance
### Incluido (In Scope)
- Convertir `CreatePlayerDto`, `UpdatePlayerDto` y DTOs anidados (`CreateEmailDto`, `CreatePhoneDto`, `CreateIdentityDocumentDto`, `CreateStatsDto`) a clases con decoradores `class-validator` y `class-transformer` (`@ValidateNested`, `@Type`, `@IsEmail`, `@IsInt`, `@IsNotEmpty`, `@IsOptional`).
- Configurar `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` en `api-tamanaco/src/main.ts`.
- Traducir errores de driver PostgreSQL en `PlayersService`: `23505` → `ConflictException (409)` y `23503` → `BadRequestException (400)`.

### Excluido (Out of Scope)
- Conversión de DTOs de otros módulos (`tournaments`, `payments`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador / Cliente API | Enviar payloads a `/players` | Rechazar campos inválidos o desconocidos con `400` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero recibir mensajes claros cuando un formulario tenga un correo repetido o un dato inválido, en lugar de un error genérico `500`.

## 5. Reglas de Negocio
1. **RN-1**: Campos obligatorios del DDL (`firstName`, `firstLastname`, `sex`, `place_placeKey`, `email.address`) deben validarse antes de abrir transacción.
2. **RN-2**: Un correo electrónico duplicado (`Email_Address_UQ`) devuelve HTTP `409 Conflict`.
3. **RN-3**: Una referencia foránea inexistente (`place_placeKey`, `clubKey`, `tennisCategoryKey`) devuelve HTTP `400 Bad Request`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Payload inválido
- **Given** un payload sin `firstName` o con `email.address = "no-es-correo"`.
- **When** se llama a `POST /players`.
- **Then** responde HTTP `400 Bad Request` detallando los errores de validación sin abrir transacción en BD.

### Escenario 2: Correo duplicado
- **Given** ya existe un registro en `email` con `address = "ana@club.com"`.
- **When** se intenta crear otro jugador con `address = "ana@club.com"`.
- **Then** responde HTTP `409 Conflict` con mensaje legible.

### Escenario 3: Ubicación inexistente
- **Given** no existe `placeKey = 999999`.
- **When** se envía `POST /players` con `place_placeKey: 999999`.
- **Then** responde HTTP `400 Bad Request`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: `main.ts`, `players/dto/*`, `shared/dto/*`, `players/controllers/players.controller.ts`, `players/services/players.service.ts`.
- **Frontend (`front-tamanaco/`)**: sin cambios (los mensajes de `err.error?.message` ya se muestran en `CreatePlayers`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
