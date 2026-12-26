# ADR-0002: Arquitectura del Libro Mayor Financiero, Imputaciones y Morosidad Automática

- **Fecha**: 2026-12-25
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-016-finance-catalogs-seeds-and-accounts/`, `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/`, `docs/specs/SPEC-018-frontend-finances-and-player-charges/`

## Contexto
El Club Tamanaco necesita operar un módulo financiero confiable (cuentas corrientes, catálogo de productos con precio base sobreescribible, cargos con arco XOR `Product`/`Participation`, pagos en USD con divisa `badge` y tasa `bolivarExchange`, imputaciones híbridas manual/FIFO, saldo a favor auto-aplicable, reversión atómica y morosidad automática `Al día` ↔ `Moroso`) utilizando estrictamente las 6 tablas ya sincronizadas (`Account`, `Product`, `Charge`, `PaymentMethod`, `Payment`, `PaymentAllocation`) más `PlayerStatus`, sin crear tablas nuevas.

Además, el backend ya reserva el prefijo `@Controller('accounts')` para gestión RBAC (`SPEC-014`), PostgreSQL devuelve columnas `NUMERIC(10,2)` como strings en `node-postgres` (`pg`), y `Account.lastPaymentDate` está declarado `NOT NULL` en `sql/create.sql`.

## Opciones Consideradas
1. **Opción A — Motor contable centralizado en NestJS (`FinancesLedgerService`) con `QueryRunner`, bloqueo pesimista por cuenta (`pessimistic_write`), aritmética entera en centavos y recálculo autoritativo**:
   - *Ventajas*: Toda la lógica de negocio permanece testeable en Jest y visible en TypeScript; elimina la deriva de punto flotante y la concatenación de strings `NUMERIC`; evita condiciones de carrera al bloquear la fila `Account` dentro de la transacción; garantiza que `Account.balance` sea siempre exactamente `SUM(payments) - SUM(nonCancelledCharges)`; permite auto-aplicación FIFO y reversión atómica deterministas.
   - *Desventajas*: Requiere disciplinar a `ChargesService`, `PaymentsService` y `FinancesAccountsService` para delegar siempre el recálculo en `FinancesLedgerService` dentro de una transacción.
2. **Opción B — Triggers/funciones PL/pgSQL en PostgreSQL + actualizaciones incrementales (`balance += delta`) en servicios separados**:
   - *Ventajas*: Hace cumplir las invariantes incluso ante escrituras SQL manuales fuera de la API.
   - *Desventajas*: Dispersa la lógica entre SQL y NestJS, dificulta el testing unitario y E2E portable, es propensa a deriva acumulada si algún camino olvida un delta, y entra en fricción con la política actual de reconstrucción limpia (`drop/create/alter.sql`) del proyecto.

## Decisión
Se adopta la **Opción A**:
- **Servicio centralizado `FinancesLedgerService`**: encapsula `lockAccount(manager, accountKey)` (`SELECT ... FOR UPDATE` / `pessimistic_write`), `reconcileCharge(manager, chargeKey)`, `applyAvailableCreditToCharge(manager, accountKey, charge)` y `recalculateAccountAndPlayerStatus(manager, accountKey)`.
- **Aritmética decimal exacta en centavos (`money.util.ts`)**: helpers `toCents(value)`, `fromCents(cents)` y `roundMoney(value)` usando `Math.round(Number(value) * 100)`. Nunca se operan strings `NUMERIC` directamente con `+` ni se acumulan flotantes sin normalizar.
- **Invariante de `Account.balance` y `PlayerStatus` (Opción A de negocio)**:
  - Al finalizar cualquier mutación financiera (`POST/PATCH/DELETE` de `Charge` o `Payment`, o `PATCH` de `creditLimit`), se recalcula desde la base de datos `balance = SUM(Payment.paymentAmount) - SUM(Charge WHERE chargeStatus <> 'CANCELLED'.chargeAmount)`.
  - Si `balance < -creditLimit`, el estado objetivo es `'Moroso'`; si `balance >= -creditLimit`, es `'Al día'`.
  - Solo se inserta una nueva fila en `PlayerStatus` cuando el último estado (ordenado por `playerStatusDate DESC, playerStatusKey DESC`) difiere del estado objetivo.
- **Manejo de `Account.lastPaymentDate` (`NOT NULL`)**: si al eliminar el último pago de una cuenta no quedan registros en `Payment`, `lastPaymentDate` vuelve de forma determinista a `account.createdAt` (nunca `NULL`).
- **Prefijo HTTP sin colisión RBAC**: los endpoints de cuentas corrientes y resúmenes financieros usan `@Controller('finances')` (`/finances/summary`, `/finances/my-account`, `/finances/accounts/**`), dejando `@Controller('accounts')` intacto para RBAC.
- **Mapeo centralizado de errores PostgreSQL (`pg-error.util.ts`)**: `23505` → `409 Conflict`; `23503`, `23502`, `22P02`, `23514` → `400 Bad Request`.
- **Evolución compatible de Auth para `PLAYER`**: se añade el permiso `payments:read_self` (25 permisos totales) y la señal `canAccessSelfProfile` en Angular para que el rol `PLAYER` acceda exclusivamente a `/my-profile` (`RenderMode.Client`), manteniendo `/backoffice/**` bloqueado.

## Consecuencias
- **Positivas**:
  - Consistencia contable fuerte bajo concurrencia, cero deriva de redondeo y trazabilidad clara por transacción.
  - Pruebas unitarias en Jest y pruebas E2E en Supertest sencillas de aislar y mantener.
  - Cero tablas nuevas en PostgreSQL y compatibilidad 100% con `verify-schema-sync.js`.
- **Negativas / Trade-offs**:
  - El bloqueo `pessimistic_write` sobre `Account` serializa mutaciones concurrentes de la misma cuenta (despreciable para la escala del club y deseable para integridad financiera).
  - La introducción del acceso `/my-profile` para `PLAYER` requiere actualizar las aserciones de 3 archivos de prueba de `SPEC-015` (`auth.service.spec.ts`, `login.spec.ts`, `auth.guard.spec.ts`).
- **Acciones requeridas**:
  - Agregar `PaymentMethod_TypeMethod_UQ`, `sql/insert-payment-methods.sql` y `payments:read_self` en `sql/insert-rbac.sql` + `.agents/scripts/init-test-db.js`.
  - Implementar `money.util.ts`, `pg-error.util.ts` y `FinancesLedgerService` como núcleo único de `PaymentsModule`.
  - Mantener `docs/PROJECT_CONTEXT.md` actualizado al cerrar la implementación.
