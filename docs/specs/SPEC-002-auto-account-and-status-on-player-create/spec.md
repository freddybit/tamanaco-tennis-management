# [SPEC-002] Crear `Account` y `PlayerStatus` inicial automáticamente al registrar jugador

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd44814abd03f7acde59e82e?pvs=204
- **Rama objetivo**: `fix/SPEC-002-auto-account-and-status`

---

## 1. Problema y Objetivo
Actualmente `PlayersService.create()` crea `Stats` para un jugador nuevo, pero omite crear su cuenta corriente (`Account`, relación 1:1) y su estado inicial en `PlayerStatus` (`Al día`), dejando inconsistentes los módulos de Cuentas y Pagos. El objetivo es crear ambos registros dentro de la misma transacción de alta.

## 2. Alcance
### Incluido (In Scope)
- Crear `Account` (1:1) dentro del `QueryRunner` al registrar un jugador (`statusAccount: 'ACTIVE'`, `balance: 0`, `creditLimit: 0`, `currency: 'USD'`, `accountNumber` único derivado/secuencial, `lastPaymentDate`, `createdAt`, `updatedAt` inicializados).
- Crear `PlayerStatus` apuntando al estado `Al día` (`statusKey = 1` / búsqueda por `statusName = 'Al día'`) con `playerStatusDate: new Date()`.
- Rollback completo si falla alguno de los dos inserts.

### Excluido (Out of Scope)
- Creación automática de credenciales `Profile` / roles RBAC (se definirá en el plan de RBAC).
- Cobros o pagos iniciales.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Administrador | Registrar jugadores con cuenta y estado inicial | Permiso futuro `players:create` |

## 4. Historias de Usuario
- **HU-1**: Como administrador, quiero que cada jugador recién creado tenga automáticamente su cuenta financiera en `0` y estado `Al día`, para poder gestionar cargos y pagos sin pasos manuales extra.

## 5. Reglas de Negocio
1. **RN-1**: Todo jugador tiene exactamente una `Account` (`Account_Player_UQ`).
2. **RN-2**: Todo jugador inicia en estado `Al día` (semilla `sql/insert-status.sql`).
3. **RN-3**: La operación de alta de jugador + contacto + stats + account + playerStatus es atómica (transacción única).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Alta completa con Account y PlayerStatus
- **Given** existen los registros semilla de `status` (`1 = Al día`, `2 = Moroso`).
- **When** se registra un nuevo jugador mediante `POST /players`.
- **Then** existen en BD exactamente 1 `Account` vinculada al `profileKey` (con `balance = 0.00`) y 1 `PlayerStatus` vinculado a `Al día`.

### Escenario 2: Atomicidad ante error
- **Given** ocurre un fallo al crear `Account` o no existe el estado `Al día`.
- **When** falla la transacción en `POST /players`.
- **Then** se ejecuta `rollback` y no quedan filas huérfanas en `player`, `email`, `phone`, `identitydocument` ni `stats`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios (usa `Account`, `PlayerStatus` y semillas existentes).
- **Backend (`api-tamanaco/`)**: `players/players.module.ts`, `players/services/players.service.ts` y tests.
- **Frontend (`front-tamanaco/`)**: sin cambios.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
