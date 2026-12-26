# [SPEC-026] Registro Multi-divisa de Pagos (`USD` / `VES` / `EUR`) con Conversión Automática a USD

- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481db82ecc9de03b95e7a?pvs=204
- **Rama objetivo**: `feature/SPEC-026-multicurrency-payment-conversion`

---

## 1. Problema y Objetivo
En la implementación actual de `Payment` (`SPEC-017`, `ADR-0002`), el usuario administrativo debe ingresar siempre el monto ya convertido a dólares (`paymentAmount` en `USD`), mientras que `badge` (`USD` | `VES` | `EUR`) y `bolivarExchange` solo actúan como referencia informativa. Esto introduce riesgo de errores manuales de cálculo cuando un jugador paga en bolívares (`Bs.`) o euros (`€`) y no preserva el monto exacto recibido en la divisa original (pudiendo presentar diferencias de ±`0.01` al reconstruirlo por multiplicación).

El objetivo de `SPEC-026` (**bloque separado posterior a `SPEC-023..025`**) es invertir el flujo de captura para que la divisa seleccionada (`USD`, `VES`, `EUR`) corresponda al **monto real recibido (`originalAmount`)**, y la tasa (`bolivarExchange`) convierta automáticamente en el servidor al monto contable en dólares (`paymentAmount`), manteniendo intacto el libro mayor del club en **`USD`**.

## 2. Alcance
### Incluido (In Scope)
- **Base de datos (`sql/` + migración no destructiva en Neon dev)**:
  - Agregar columna `originalAmount NUMERIC(12,2) NOT NULL` en la tabla `Payment` en `sql/create.sql` (y reflejarla en `api-tamanaco/src/payments/entities/payment.entity.ts`).
  - Ampliar `bolivarExchange` de `NUMERIC(10,2)` a `NUMERIC(12,4) NOT NULL` para admitir tasas con hasta 4 decimales (p. ej. tasas BCV `52.5342` o paridad `EUR/USD` `1.0854`).
  - Crear script de migración aditiva e idempotente (sin `drop.sql` ni pérdida de datos) para entornos existentes / Neon dev con backfill seguro:
    - Para registros previos con `UPPER(badge) = 'VES'`: `originalAmount = ROUND(paymentAmount * bolivarExchange, 2)`.
    - Para registros previos con `UPPER(badge) IN ('USD', 'EUR')` (u otros): `originalAmount = paymentAmount`.
    - Mantener `verify-schema-sync.js` en `PASS` (39/39 tablas, 56/56 FKs alineadas 1:1).
- **Backend (`api-tamanaco/src/payments/`)**:
  - Actualizar `CreatePaymentDto` y `UpdatePaymentDto` para aceptar `originalAmount` (`> 0`, máx. 2 decimales), `badge` (`'USD' | 'VES' | 'EUR'`) y `bolivarExchange` (`> 0`, máx. 4 decimales).
  - Cálculo autoritativo en servidor (utilidad pura con aritmética exacta / redondeo determinista a centavos):
    - **`USD`**: tasa fija `1` (sin conversión) → `paymentAmount = originalAmount`.
    - **`VES`**: tasa representa **Bs por 1 USD** → `paymentAmount = round(originalAmount / bolivarExchange, 2)`.
    - **`EUR`**: tasa representa **USD por 1 EUR** → `paymentAmount = round(originalAmount * bolivarExchange, 2)`.
  - Validar que el `paymentAmount` resultante convertido a USD sea `>= 0.01 USD` (de lo contrario `400 Bad Request`).
  - Las imputaciones manuales (`allocations`) y automáticas (`FIFO`), `Account.balance`, `Charge`, `creditLimit` y transiciones `Al día` ↔ `Moroso` continúan operando estrictamente sobre `paymentAmount` (`USD`).
  - Actualizar `PaymentDetailDto` y `finance-mapper.util.ts` para exponer `originalAmount` junto a `paymentAmount` (`USD`), `badge` y `bolivarExchange`.
  - Actualizar las exportaciones de pagos (`SPEC-023`) y el estado de cuenta JSON/PDF/CSV (`SPEC-024`) para mostrar `Monto Recibido (divisa)` + `Tasa` + `Monto Contable (USD)` usando `originalAmount` persistido.
- **Frontend (`front-tamanaco/src/app/features/finances/`)**:
  - En los formularios de registro y edición de pago (`AccountDetails` y `ManagePayments`):
    - Primero seleccionar la divisa recibida (`USD` | `VES` | `EUR`).
    - Ingresar el monto en esa divisa (`originalAmount`) con etiqueta dinámica (`Monto recibido (USD)`, `Monto recibido (Bs.)`, `Monto recibido (EUR)`).
    - Tasa de cambio auto-fijada y bloqueada en `1` cuando `badge === 'USD'`; editable con hasta 4 decimales y etiqueta contextual cuando `badge === 'VES'` (`Tasa (Bs. por 1 USD)`) o `badge === 'EUR'` (`Tasa (USD por 1 EUR)`).
    - Mostrar vista previa en vivo del **Monto convertido a USD** que se registrará en la cuenta e imputará (en modo FIFO o manual; los topes de imputación manual y excedente se validan contra el USD convertido).
  - En tablas y vistas (`ManagePayments`, `AccountDetails`, `PlayerSelfProfile`): mostrar de forma clara el `Monto Recibido` en su divisa, la `Tasa` y el `Monto Contable (USD)`.
- **Pruebas**:
  - Tests unitarios del helper de conversión multi-divisa, `PaymentsService` (`create` y `update` en `USD`/`VES`/`EUR`, redondeo, validación `>= 0.01 USD`, imputación manual y FIFO), tests E2E y pruebas Vitest de los formularios/previews en Frontend.

### Excluido (Out of Scope)
- Consulta automática de tasa BCV o BCE desde APIs externas (la tasa sigue siendo ingresada manualmente por el `ADMIN`).
- Cambios en la moneda contable base de `Account`, `Charge` o `Product` (permanecen en `USD`).
- Nuevos permisos RBAC (se mantienen los 26 permisos existentes).
- Cambios en el alcance actual del bloque `SPEC-023..025` (este spec se ejecuta en un bloque posterior independiente).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Registrar y editar pagos en `USD`, `VES` o `EUR` con conversión automática a USD (`payments:create`, `payments:update`) | Tasa `> 0` (fija en `1` para `USD`) y USD convertido `>= 0.01` |
| `STAFF` | Solo lectura de `originalAmount`, `badge`, `bolivarExchange` y `paymentAmount (USD)` en vistas y exportaciones (`payments:read`) | Sin acceso a crear, editar ni eliminar pagos |
| `PLAYER` | Solo lectura de sus propios pagos aplicados con divisa original, tasa y equivalente USD en `/my-profile` y descargas (`payments:read_self`) | Sin acceso a datos de terceros ni backoffice (`403 Forbidden`) |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, quiero ingresar el monto exactamente como lo pagó el jugador (`Bs.`, `EUR` o `USD`) y su tasa correspondiente, para que el sistema calcule y registre automáticamente el equivalente en dólares sin errores manuales.
- **HU-2**: Como `ADMIN`, quiero ver en vivo cuánto representa en `USD` el monto en `Bs.` o `EUR` antes de guardar el pago y al distribuirlo manualmente entre cargos pendientes.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero que las tablas, reportes CSV/Excel y estados de cuenta PDF/CSV conserven el monto exacto recibido en su divisa original sin diferencias de redondeo.
- **HU-4**: Como `PLAYER`, quiero ver en mi estado de cuenta cuánto pagué en mi divisa original, la tasa aplicada y el monto abonado en `USD` a mi cuenta.

## 5. Reglas de Negocio
1. **RN-1 (Conversión autoritativa en servidor)**: El backend **siempre** calcula `paymentAmount (USD)` a partir de `originalAmount`, `badge` y `bolivarExchange` (no confía en ningún valor convertido enviado por el cliente).
2. **RN-2 (Fórmulas exactas por divisa)**:
   - `USD`: `bolivarExchange = 1`, `paymentAmount = originalAmount`. (Ejemplo: `100.00 USD` a tasa `1` → **`100.00 USD`**).
   - `VES`: `bolivarExchange` = Bs. por 1 USD, `paymentAmount = round(originalAmount / bolivarExchange, 2)`. (Ejemplo: `2.625,00 Bs.` a tasa `52.5000` → **`50.00 USD`**).
   - `EUR`: `bolivarExchange` = USD por 1 EUR, `paymentAmount = round(originalAmount * bolivarExchange, 2)`. (Ejemplo: `50.00 EUR` a tasa `1.0854` → **`54.27 USD`**).
3. **RN-3 (Monto mínimo contable)**: Si el `paymentAmount` convertido redondeado a centavos es `< 0.01 USD`, la API rechaza la operación con `400 Bad Request`.
4. **RN-4 (Precisión de tasa y almacenamiento exacto)**: `originalAmount` se almacena en `NUMERIC(12,2)` y `bolivarExchange` en `NUMERIC(12,4)`. `paymentAmount` permanece en `NUMERIC(10,2)` (USD).
5. **RN-5 (Libro mayor inalterado en USD)**: `Account.balance`, `Charge.paidAmount`, `Charge.balanceRemaining`, `PaymentAllocation.amountApplied`, `creditLimit` y el estado `Al día` ↔ `Moroso` continúan operando exclusivamente en **`USD`** usando `paymentAmount`.
6. **RN-6 (Reversión atómica en `PATCH`)**: Al cambiar `originalAmount`, `badge` o `bolivarExchange` en `PATCH /payments/:id`, se recalcula `paymentAmount (USD)` y, si el monto USD efectivo cambió (o se enviaron nuevas `allocations`), se revierten atómicamente las imputaciones previas y se re-imputa (manual o FIFO) dentro de la misma transacción con bloqueo `pessimistic_write` sobre `Account`.
7. **RN-7 (Imputación manual contra el USD convertido)**: En el formulario de pago, la suma de `allocations` manuales se valida contra el `paymentAmount (USD)` convertido; cualquier excedente queda como saldo a favor en `USD`.
8. **RN-8 (Migración no destructiva e idempotente)**: El script SQL de actualización para Neon dev solo usa `ALTER TABLE` / `UPDATE` idempotentes (sin `DROP TABLE`) y conserva intactos todos los pagos, imputaciones y saldos existentes.
9. **RN-9 (Contrato DTO estricto y normalización en `USD`)**: `CreatePaymentDto` y `UpdatePaymentDto` reemplazan `paymentAmount` por `originalAmount` (enviar `paymentAmount` en el body es rechazado con `400 Bad Request` vía `forbidNonWhitelisted: true`). Cuando `badge === 'USD'`, `bolivarExchange` es opcional y se normaliza a `1` en servidor; si el cliente envía una tasa explícita distinta de `1` para `USD`, o si falta / es `<= 0` en `VES`/`EUR`, la API responde `400 Bad Request`.
10. **RN-10 (Edición parcial `PATCH` cambiando divisa)**: Si `PATCH /payments/:id` cambia `badge` a `'VES'` o `'EUR'` (incluido cambiar entre `VES` y `EUR`) sin incluir una nueva `bolivarExchange` en el payload, el servidor responde `400 Bad Request`. Si cambia `badge` a `'USD'` sin enviar `bolivarExchange`, se auto-fija `bolivarExchange = 1` y se recalcula `paymentAmount = originalAmount`.
11. **RN-11 (Compatibilidad DTO y evolución de exportaciones `SPEC-023`/`SPEC-024`)**: `PaymentDetailDto` expone `originalAmount` y mantiene `vesEquivalent = badge === 'VES' ? originalAmount : null` (exacto sin desvío de ±`0.01`) por compatibilidad. Las exportaciones CSV/Excel de Pagos evolucionan de `Tasa (Bs/USD)` / `Equivalente (Bs.)` a `Monto Recibido`, `Divisa`, `Tasa` (hasta 4 decimales) y `Monto Contable (USD)`; el estado de cuenta JSON/PDF/CSV refleja `originalAmount`, `badge`, `bolivarExchange` (4 decimales en `VES`/`EUR`) y `paymentAmount (USD)`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Registro de pago en `USD`
- **Given** una cuenta con un cargo pendiente de `$50.00 USD`.
- **When** el `ADMIN` registra un pago con `badge: 'USD'`, `originalAmount: 50.00` (tasa fijada automáticamente en `1`).
- **Then** se persiste `originalAmount = 50.00`, `bolivarExchange = 1.0000`, `paymentAmount = 50.00`, el cargo queda `PAID` y `Account.balance = 0.00`.

### Escenario 2: Registro de pago en `VES` (división por tasa)
- **Given** una cuenta con un cargo pendiente de `$50.00 USD`.
- **When** el `ADMIN` registra un pago con `badge: 'VES'`, `originalAmount: 2625.00`, `bolivarExchange: 52.50`.
- **Then** el backend calcula `paymentAmount = 50.00` (`2625.00 / 52.50`), guarda `originalAmount = 2625.00` y `bolivarExchange = 52.5000`, imputa `$50.00 USD` y el cargo queda `PAID`.

### Escenario 3: Registro de pago en `EUR` (multiplicación por tasa de 4 decimales)
- **Given** una cuenta con saldo `0.00 USD`.
- **When** el `ADMIN` registra un pago con `badge: 'EUR'`, `originalAmount: 50.00`, `bolivarExchange: 1.0854`.
- **Then** el backend calcula `paymentAmount = 54.27` (`50.00 * 1.0854`), guarda `originalAmount = 50.00` y `bolivarExchange = 1.0854`, y `Account.balance` pasa a `+54.27 USD` (saldo a favor).

### Escenario 4: Imputación manual validada contra el USD convertido
- **Given** un pago en `VES` por `originalAmount: 2625.00` a tasa `52.50` (`paymentAmount = 50.00 USD`).
- **When** el `ADMIN` envía `allocations` cuya suma es `60.00 USD`.
- **Then** el backend responde `400 Bad Request` indicando que la suma de imputaciones excede el monto convertido (`$50.00 USD`).

### Escenario 5: Edición `PATCH` de tasa o monto original con recálculo atómico
- **Given** un pago existente en `VES` (`originalAmount: 2625.00`, `bolivarExchange: 52.50`, `paymentAmount: 50.00 USD`) que cubrió un cargo de `$50.00 USD` (`PAID`).
- **When** el `ADMIN` edita `bolivarExchange` a `65.6250` (equivalente a `40.00 USD`).
- **Then** el backend recalcula `paymentAmount = 40.00`, revierte y re-imputa atómicamente dejando el cargo `PARTIAL` (`balanceRemaining = 10.00`), `Account.balance = -10.00` y recalcula `PlayerStatus`.

### Escenario 6: Rechazo cuando la conversión resulta menor a `$0.01 USD`
- **Given** un `ADMIN` registrando un pago con `badge: 'VES'`, `originalAmount: 0.10`, `bolivarExchange: 50.00` (`0.002 USD`).
- **When** envía `POST /payments`.
- **Then** responde `400 Bad Request` indicando que el monto convertido a USD debe ser al menos `$0.01`.

### Escenario 7: Migración no destructiva e idempotente sobre datos existentes
- **Given** una BD dev con pagos previos registrados antes de `SPEC-026`.
- **When** se ejecuta el script de migración dos veces consecutivas.
- **Then** `originalAmount` existe como `NUMERIC(12,2) NOT NULL`, `bolivarExchange` es `NUMERIC(12,4) NOT NULL`, los pagos previos conservan su `paymentAmount` (USD) y reciben su backfill exacto sin errores ni pérdida de filas.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: `sql/create.sql`, script de migración aditiva e idempotente (p. ej. `sql/apply-multicurrency-payments-update.sql`).
- **Backend (`api-tamanaco/`)**:
  - `src/payments/entities/payment.entity.ts`
  - `src/payments/utils/money.util.ts` (o helper de conversión multi-divisa)
  - `src/payments/dto/create-payment.dto.ts` y `update-payment.dto.ts`
  - `src/payments/services/payments.service.ts`
  - `src/payments/interfaces/finance.interfaces.ts` y `src/payments/utils/finance-mapper.util.ts`
  - Exportaciones/Estado de cuenta (`SPEC-023`/`SPEC-024`) actualizados para usar `originalAmount` persistido.
  - Pruebas unitarias Jest y E2E Supertest.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/models/finance.model.ts`
  - `src/app/features/finances/pages/account-details/`
  - `src/app/features/finances/pages/manage-payments/`
  - `src/app/features/finances/pages/player-self-profile/`
  - Pruebas unitarias Vitest.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (`USD` tasa=1, `VES` dividiendo `montoBs/tasa`, `EUR` multiplicando `montoEUR*tasa`, `originalAmount NUMERIC(12,2)` + `bolivarExchange NUMERIC(12,4)` con migración no destructiva, bloque separado posterior a `SPEC-023..025`).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481db82ecc9de03b95e7a?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-26).
