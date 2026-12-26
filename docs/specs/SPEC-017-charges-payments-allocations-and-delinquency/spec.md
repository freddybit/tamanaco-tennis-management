# [SPEC-017] Motor Transaccional de Cargos (XOR), Pagos, Imputaciones (FIFO/Manual) y Morosidad Automática

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481548beeed6980bace9f?pvs=204
- **Rama objetivo**: `feature/SPEC-016-018-payments-module`

---

## 1. Problema y Objetivo
El código base actual en `api-tamanaco/src/payments/` presenta deficiencias que impiden operar la contabilidad del Club Tamanaco:
1. `CreatePaymentDto` es una `interface` (eliminada en runtime) y `UpdatePaymentDto` tiene propiedades ajenas (`name`, `description`, `price`) sin decoradores `class-validator`, rompiendo la validación con el `ValidationPipe` global.
2. `PaymentsController` carece de `ParseIntPipe` en `:id`, `PaymentsService.update()` devuelve un string placeholder, y `findOne`/`remove` no devuelven `404` cuando el registro no existe.
3. No existe ninguna lógica transaccional para `Charge` (respetando el arco XOR `Product`/`Participation`), `PaymentAllocation`, imputación FIFO/manual, auto-aplicación de saldo a favor, reversión atómica en ediciones/eliminaciones, ni recálculo de `Account.balance` y `PlayerStatus` (`Al día` ↔ `Moroso`).

El objetivo de `SPEC-017` es implementar el motor contable transaccional completo en el backend, garantizando integridad referencial, aritmética decimal exacta y consistencia permanente entre cargos, pagos, imputaciones, saldos y estado de morosidad.

## 2. Alcance
### Incluido (In Scope)
- **DTOs `class-validator`, `ParseIntPipe` y manejo de errores PG**:
  - Refactor de `CreatePaymentDto` y `UpdatePaymentDto` (`class-validator` + `class-transformer`).
  - Nuevos `CreateChargeDto`, `UpdateChargeDto` y `PaymentAllocationInputDto`.
  - `ParseIntPipe` en todos los parámetros `:id` / `:chargeKey` / `:paymentKey`.
  - Mapeo explícito de errores PostgreSQL (`23505` → `409`, `23503`/`23502`/`22P02`/`23514` → `400`).
- **Gestión de Cargos (`Charge` — `/finances/charges` o `/charges`)**:
  - `POST` (`payments:create`): crea un cargo respetando el arco XOR (`product_productKey` **o** `participation_parKey`, nunca ambos ni ninguno), valida cuenta existente y `'ACTIVE'`, toma `Product.productPrice` por defecto **permitiendo sobreescribir `chargeAmount > 0`** (p. ej. distintos costos por club/cancha o marca de pelotas) o `Participation.tournamentAmount` (`UNIQUE` 1:1 con `409` si ya tiene cargo). Fija `currency = 'USD'`. Auto-aplica en orden FIFO (`paymentDate ASC, paymentKey ASC`) cualquier saldo a favor de pagos previos con monto no imputado en esa cuenta. Recalcula `Account.lastChargeDate`, `Account.balance` y `PlayerStatus`.
  - `GET` (`payments:read`): listado filtrable por `accountKey`, `chargeStatus`, origen (`product` | `participation`) y rango de fechas.
  - `GET /:id` (`payments:read`): detalle de cargo con sus `PaymentAllocation` y pagos asociados (`404` si no existe).
  - `PATCH /:id` (`payments:update`): ajuste de `chargeAmount`, `chargeDate` o `chargeStatus` (incluido `'CANCELLED'`), ejecutando en transacción la reversión/reconciliación atómica de sus `PaymentAllocation` y recalculando `Account.balance`, `lastChargeDate` y `PlayerStatus`.
  - `DELETE /:id` (`payments:delete`): `404` si no existe; elimina el cargo revirtiendo atómicamente sus `PaymentAllocation`, recalcula `Account.balance`, `lastChargeDate` y `PlayerStatus`.
- **Gestión de Pagos (`Payment` — `/payments`)**:
  - `POST /payments` (`payments:create`): registra `paymentAmount > 0` (siempre en `USD`), `bolivarExchange > 0` (tasa ingresada por el `ADMIN`), `badge` (divisa del pago: `'USD' | 'VES' | 'EUR'`), `transmitter`, `receptor`, `paymentDate`, `paymentMethod_payMetKey`, `account_accountKey` y opcionalmente `allocations?: [{ chargeKey, amountApplied }]`.
    - Si se envía `allocations` no vacío: imputación manual validando pertenencia a la misma cuenta, cargos abiertos (`PENDING`/`PARTIAL`), sin duplicados de `chargeKey`, `amountApplied <= balanceRemaining` y `SUM(amountApplied) <= paymentAmount`.
    - Si no se envía `allocations` (o está vacío): imputación automática **FIFO** (`chargeDate ASC, chargeKey ASC`) sobre cargos `PENDING`/`PARTIAL`.
    - Si queda monto sin imputar (excedente / pago adelantado): permanece como **saldo a favor** (`Account.balance > 0`) disponible para auto-aplicación en futuros cargos.
  - `GET /payments` (`payments:read`): listado global filtrable por `accountKey`, `paymentMethodKey`, `badge` y rango de fechas, incluyendo relación con `paymentMethod`, `account.player` y `paymentAllocations`.
  - `GET /payments/:id` (`payments:read`): detalle completo con imputaciones (`404` si no existe).
  - `PATCH /payments/:id` (`payments:update`): revierte atómicamente las `PaymentAllocation` previas del pago, actualiza los campos del pago, vuelve a imputar (manual o FIFO si cambia monto o allocations) y recalcula los cargos afectados, `Account.balance`, `lastPaymentDate` y `PlayerStatus`.
  - `DELETE /payments/:id` (`payments:delete`): `404` si no existe; revierte atómicamente sus `PaymentAllocation` (reabriendo cargos `PAID`/`PARTIAL` → `PARTIAL`/`PENDING`), elimina el pago y recalcula `Account.balance`, `lastPaymentDate` y `PlayerStatus`.
- **Motor transaccional y aritmética decimal**:
  - Todas las mutaciones corren dentro de una transacción TypeORM (`QueryRunner` con bloqueo pesimista `pessimistic_write` sobre `Account` o equivalente para evitar condiciones de carrera en saldo).
  - Helpers numéricos en centavos (`Math.round(Number(value) * 100)`) para evitar concatenación de strings `NUMERIC` devueltos por `pg` y deriva de punto flotante.

### Excluido (Out of Scope)
- Catálogos `Product`/`PaymentMethod`, semilla SQL y endpoints de cuentas corrientes (cubiertos en `SPEC-016`).
- Integración automática de generación de cargo desde el flujo de inscripción a torneos (aún no implementado; se deja soportado el lado `participation_parKey` del arco XOR en la API de cargos).
- Interfaz de usuario en Angular (cubierta en `SPEC-018`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | CRUD completo en cargos y pagos (`payments:create`, `payments:read`, `payments:update`, `payments:delete`) | Ninguna |
| `STAFF` | Solo lectura en `GET` de cargos y pagos (`payments:read`) | `403 Forbidden` en `POST`/`PATCH`/`DELETE` |
| `PLAYER` | Sin acceso directo a `/payments` ni `/charges` globales (consulta sus cargos propios vía `GET /finances/my-account` de `SPEC-016`) | `403 Forbidden` en todos los endpoints de este spec |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, quiero generar cargos por producto (pudiendo ajustar el precio según club/cancha o marca de pelotas) o por inscripción de torneo existente, para llevar el registro exacto de deudas de cada jugador.
- **HU-2**: Como `ADMIN`, quiero registrar un pago en USD indicando la divisa en que fue recibido (`badge`), la tasa de cambio (`bolivarExchange`), el método de pago y elegir entre imputación automática FIFO o manual a cargos específicos.
- **HU-3**: Como `ADMIN`, quiero que los pagos adelantados o excedentes queden como saldo a favor y se auto-apliquen cuando el jugador genere nuevos cargos.
- **HU-4**: Como `ADMIN`, quiero editar o eliminar cargos y pagos teniendo la garantía de que el sistema revierte atómicamente sus imputaciones y recalcula saldos y estado de morosidad (`Al día` ↔ `Moroso`).
- **HU-5**: Como sistema financiero, quiero evitar cualquier inconsistencia de punto flotante o duplicidad en cargos de participación (`UNIQUE`).

## 5. Reglas de Negocio
1. **RN-1 (Arco XOR en `Charge`)**: Todo cargo debe tener **exactamente uno** de `product_productKey` o `participation_parKey`. Si faltan ambos o se envían ambos → `400 Bad Request`. Si `participation_parKey` ya posee un cargo → `409 Conflict`.
2. **RN-2 (Precio sobreescribible en cargos de `Product`)**: Al crear un cargo de tipo `Product`, si se omite `chargeAmount` se usa `Product.productPrice`; si se envía `chargeAmount`, se respeta el valor enviado (`> 0`) sin modificar `Product.productPrice`.
3. **RN-3 (Cuenta activa para nuevos cargos)**: Solo se pueden crear nuevos cargos en cuentas con `statusAccount === 'ACTIVE'` (si está `'SUSPENDED'` o `'CLOSED'` → `409 Conflict` / `400 Bad Request`).
4. **RN-4 (Estados de `Charge`)**: Los estados válidos son `'PENDING'` (`paidAmount = 0`), `'PARTIAL'` (`0 < paidAmount < chargeAmount`), `'PAID'` (`paidAmount = chargeAmount` y `balanceRemaining = 0`) y `'CANCELLED'` (`paidAmount = 0`, `balanceRemaining = 0` tras revertir sus imputaciones).
5. **RN-5 (Imputación híbrida — Opción A)**:
   - Manual (`allocations` provisto): cada elemento debe referenciar un cargo distinto de la misma `Account`, en estado `PENDING`/`PARTIAL`, con `0 < amountApplied <= balanceRemaining`, y la suma no puede exceder `paymentAmount`.
   - Automática FIFO (`allocations` omitido o vacío): ordena los cargos `PENDING`/`PARTIAL` de la cuenta por `chargeDate ASC, chargeKey ASC` y aplica hasta agotar `paymentAmount`.
6. **RN-6 (Excedente / Saldo a favor y auto-aplicación)**: El monto de un pago que no se imputa a cargos abiertos queda como crédito disponible (`paymentAmount - SUM(PaymentAllocation.amountApplied)`). Al crear un nuevo cargo en esa cuenta (o al liberar crédito por cancelación/eliminación de otro cargo), el motor busca pagos previos con crédito disponible ordenados por `paymentDate ASC, paymentKey ASC` y crea las `PaymentAllocation` correspondientes hasta cubrir el cargo o agotar el saldo a favor.
7. **RN-7 (Moneda, divisa `badge` y `bolivarExchange`)**: `Account.currency`, `Charge.currency` y `Payment.paymentAmount` se manejan en `USD`. `Payment.badge` registra la divisa recibida (p. ej. `'USD'`, `'VES'`, `'EUR'`) y `Payment.bolivarExchange` (`> 0`) registra la tasa de cambio ingresada manualmente por el `ADMIN`.
8. **RN-8 (Reversión atómica en `PATCH`/`DELETE`)**:
   - Al editar o eliminar un `Payment`: primero se eliminan sus `PaymentAllocation`, se recalculan `paidAmount`, `balanceRemaining` y `chargeStatus` de los cargos afectados; en `PATCH` se aplican las nuevas imputaciones (manuales o FIFO). Luego se recalcula `Account.balance`, `lastPaymentDate` y `PlayerStatus`.
   - Al cancelar o eliminar un `Charge`: se eliminan sus `PaymentAllocation` (liberando ese monto en los pagos originales, que queda disponible como saldo a favor y se mantiene reflejado en `Account.balance`), se recalcula `Account.balance`, `lastChargeDate` y `PlayerStatus`.
9. **RN-9 (Fórmula exacta y transición `Al día` ↔ `Moroso`)**:
   - `Account.balance = SUM(Payment.paymentAmount) - SUM(Charge WHERE chargeStatus <> 'CANCELLED'.chargeAmount)` recalculado al finalizar cada transacción.
   - Si `balance < -creditLimit` → `PlayerStatus` debe ser `'Moroso'`. Si `balance >= -creditLimit` → `'Al día'`.
   - Solo se inserta una nueva fila en `PlayerStatus` si el último estado difiere del calculado.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Cargo por producto con precio sobreescrito
- **Given** un producto `"Alquiler de cancha"` con `productPrice = 20.00` y una cuenta activa con `balance = 0`, `creditLimit = 0`, estado `'Al día'`.
- **When** un `ADMIN` crea un cargo con `product_productKey` de ese producto y `chargeAmount: 35.00` (cancha Centro Ítalo).
- **Then** se crea el cargo con `chargeAmount = 35.00`, `paidAmount = 0`, `balanceRemaining = 35.00`, `chargeStatus = 'PENDING'`, `productPrice` sigue siendo `20.00`, `Account.balance` pasa a `-35.00` y se inserta `PlayerStatus = 'Moroso'`.

### Escenario 2: Cargo por participación y protección XOR / duplicado
- **Given** una `Participation` existente `#5` con `tournamentAmount = 50.00`.
- **When** se intenta crear un cargo con `product_productKey` y `participation_parKey` a la vez, o sin ninguno.
- **Then** responde `400 Bad Request`. Cuando se envía solo `participation_parKey: 5`, se crea (`201`); un segundo intento con `participation_parKey: 5` responde `409 Conflict`.

### Escenario 3: Pago parcial FIFO y transición `Moroso` → `Al día`
- **Given** una cuenta con `creditLimit = 0`, Cargo A (`20.00`, fecha 01/12) y Cargo B (`30.00`, fecha 05/12), `balance = -50.00`, estado `'Moroso'`.
- **When** el `ADMIN` registra `POST /payments` por `paymentAmount = 50.00` sin `allocations` (`badge: 'VES'`, `bolivarExchange: 52.50`).
- **Then** se crean imputaciones por `20.00` a Cargo A (`PAID`) y `30.00` a Cargo B (`PAID`), `Account.balance` pasa a `0.00` y se inserta `PlayerStatus = 'Al día'`.

### Escenario 4: Pago con imputación manual explícita
- **Given** una cuenta con Cargo A (`20.00`) y Cargo B (`30.00`), ambos `PENDING`.
- **When** el `ADMIN` registra `POST /payments` por `25.00` con `allocations: [{ chargeKey: B, amountApplied: 25.00 }]`.
- **Then** Cargo A permanece `PENDING` (`balanceRemaining = 20.00`) y Cargo B pasa a `PARTIAL` (`paidAmount = 25.00`, `balanceRemaining = 5.00`). Si `amountApplied` excede `balanceRemaining` o el cargo pertenece a otra cuenta, responde `400 Bad Request`.

### Escenario 5: Pago con excedente y auto-aplicación en futuro cargo
- **Given** una cuenta con un único Cargo A (`20.00`, `PENDING`).
- **When** el `ADMIN` registra un pago de `50.00` (sin `allocations`), y posteriormente crea un nuevo Cargo B de `40.00`.
- **Then** tras el pago, Cargo A queda `PAID` y `Account.balance = +30.00` (saldo a favor). Al crearse Cargo B, los `30.00` a favor se auto-imputan creando `PaymentAllocation` por `30.00` (Cargo B queda `PARTIAL`, `balanceRemaining = 10.00`), `Account.balance = -10.00` y el jugador pasa a `'Moroso'`.

### Escenario 6: Edición de pago (`PATCH`) con reversión atómica
- **Given** un pago de `50.00` imputado a Cargo A (`20.00`, `PAID`) y Cargo B (`30.00`, `PAID`).
- **When** el `ADMIN` actualiza `PATCH /payments/:id` cambiando `paymentAmount` a `30.00` (sin `allocations`).
- **Then** las imputaciones previas se revierten y se re-imputan FIFO (`20.00` a Cargo A `PAID` y `10.00` a Cargo B `PARTIAL`), `Account.balance` pasa a `-20.00` y `PlayerStatus` cambia a `'Moroso'`.

### Escenario 7: Eliminación de pago (`DELETE`) reabriendo cargos
- **Given** un pago de `40.00` que cubre Cargo A (`40.00`, `PAID`) con jugador `'Al día'`.
- **When** el `ADMIN` ejecuta `DELETE /payments/:id`.
- **Then** se elimina la `PaymentAllocation` y el pago, Cargo A vuelve a `PENDING` (`paidAmount = 0`, `balanceRemaining = 40.00`), `Account.balance` pasa a `-40.00` y se inserta `PlayerStatus = 'Moroso'`.

### Escenario 8: Cancelación o eliminación de cargo con reversión atómica
- **Given** una cuenta con Cargo A (`30.00`, `PAID` por Pago #1 de `30.00`).
- **When** el `ADMIN` cancela (`PATCH` `chargeStatus: 'CANCELLED'`) o elimina (`DELETE`) Cargo A.
- **Then** la `PaymentAllocation` se elimina atómicamente, `Account.balance` pasa a `+30.00` (saldo a favor) y el jugador permanece `'Al día'`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios adicionales (usa `Account`, `Charge`, `Payment`, `PaymentAllocation`, `PlayerStatus` ya existentes en `sql/create.sql`).
- **Backend (`api-tamanaco/`)**:
  - `payments/dto/` (`create-payment.dto.ts`, `update-payment.dto.ts`, `create-charge.dto.ts`, `update-charge.dto.ts`, `payment-allocation-input.dto.ts`)
  - `payments/repositories/` (`charge.repository.ts`, `payment-allocation.repository.ts`, refactor `payment.repository.ts`)
  - `payments/services/` (`charges.service.ts`, refactor `payments.service.ts`, helper compartido de aritmética decimal y sincronización de `Account`/`PlayerStatus`)
  - `payments/controllers/` (`charges.controller.ts`, refactor `payments.controller.ts`)
  - `payments/payments.module.ts`
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-018`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (imputación híbrida Opción A, saldo a favor auto-aplicable, precio sobreescribible en cargo, `badge` divisa, `bolivarExchange` ingresado por `ADMIN`, reversión atómica en `PATCH`/`DELETE`).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481548beeed6980bace9f?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
