# ADR-0005: Conversión Multi-divisa Autoritativa en Servidor y Migración Aditiva Idempotente

- **Fecha**: 2026-12-26
- **Estado**: `Propuesto`
- **Contexto / Spec**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/`

## Contexto
En `ADR-0002` (`SPEC-017`), la entidad `Payment` requería que el administrador ingresara manualmente `paymentAmount` ya convertido a dólares (`USD`), mientras que `badge` (`USD` | `VES` | `EUR`) y `bolivarExchange` (`NUMERIC(10,2)`) solo cumplían un rol informativo. Posteriormente, `ADR-0004` (`SPEC-023..025`) incorporó exportaciones y estados de cuenta que derivaban `vesEquivalent = paymentAmount * bolivarExchange`.

Este diseño presenta tres limitaciones operativas:
1. Riesgo de error humano al calcular manualmente la conversión `VES → USD` o `EUR → USD` antes de registrar el pago.
2. Pérdida del monto exacto recibido en divisa original (diferencias de ±`0.01` al reconstruir `VES` por multiplicación) y falta de precisión para tasas de 4 decimales (`BCV`, paridad `EUR/USD` como `1.0854` o `65.6250`).
3. Necesidad de evolucionar el esquema en Neon dev conservando intactos todos los pagos, imputaciones y saldos existentes (sin ejecutar `sql/drop.sql`).

## Opciones Consideradas
1. **Convertir en Frontend y persistir únicamente `paymentAmount (USD)`**:
   - *Ventajas*: sin cambios DDL ni migración.
   - *Desventajas*: no es autoritativa en servidor, vulnerable a manipulación/desvío de punto flotante, pierde el monto exacto recibido en la divisa original y no resuelve tasas de 4 decimales.
2. **Persistir `originalAmount NUMERIC(12,2) NOT NULL`, ampliar `bolivarExchange` a `NUMERIC(12,4) NOT NULL` y convertir autoritativamente en servidor con aritmética exacta `BigInt` + migración aditiva idempotente (seleccionada)**:
   - *Ventajas*: exactitud contable y de auditoría, el libro mayor (`Account`, `Charge`, `PaymentAllocation`, `creditLimit`, morosidad) permanece inalterado en `USD`, sin errores de coma flotante y compatible con entornos existentes sin pérdida de datos.
   - *Desventajas*: requiere actualizar DTOs (`originalAmount` reemplaza `paymentAmount` en body), mapper, exportaciones y formularios de forma coordinada dentro del monorepo.
3. **Libro mayor multi-moneda por divisa (cuentas y saldos separados en `USD`/`VES`/`EUR`)**:
   - *Ventajas*: soporte contable nativo por moneda.
   - *Desventajas*: rompe el modelo contable del club fijado en `USD`, exige reescribir cargos/límites/morosidad y está explícitamente fuera de alcance.

## Decisión
Adoptar la **Opción 2**:

1. **Esquema `Payment` (`sql/create.sql` + `payment.entity.ts`)**:
   - Agregar `originalAmount NUMERIC(12,2) NOT NULL`.
   - Ampliar `bolivarExchange` de `NUMERIC(10,2) NOT NULL` a `NUMERIC(12,4) NOT NULL`.
   - Mantener `paymentAmount NUMERIC(10,2) NOT NULL` como monto contable convertido autoritativamente a `USD`.
   - Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**.

2. **Motor de conversión puro y exacto en servidor (`BigInt` + `roundHalfUpDiv`)**:
   - Escalas enteras: montos en centavos (`× 100`) y tasas en diezmilésimas (`× 10_000`).
   - Fórmulas deterministas con redondeo *half-up*:
     - `USD`: `rate = 1.0000`, `usdCents = BigInt(originalCents)`.
     - `VES` (`bolivarExchange` = Bs. por 1 USD): `usdCents = roundHalfUpDiv(BigInt(originalCents) * 10000n, BigInt(rateUnits))`.
     - `EUR` (`bolivarExchange` = USD por 1 EUR): `usdCents = roundHalfUpDiv(BigInt(originalCents) * BigInt(rateUnits), 10000n)`.
   - Validaciones autoritativas (`400 Bad Request` si incumple):
     - `usdCents >= 1n` (`>= $0.01 USD`).
     - `usdCents <= 9_999_999_999n` (`<= $99,999,999.99`, límite de `NUMERIC(10,2)`).
     - En `USD`: `bolivarExchange` es opcional y se normaliza a `1`; si se envía explícitamente una tasa `!== 1`, rechazar con `400`.
     - En `VES` y `EUR`: `bolivarExchange` es obligatorio y `> 0`.

3. **Contrato DTO estricto y reglas de `PATCH`**:
   - `CreatePaymentDto` y `UpdatePaymentDto` reemplazan `paymentAmount` por `originalAmount` (`forbidNonWhitelisted: true` rechaza cualquier intento de enviar `paymentAmount` desde el cliente).
   - En `PATCH /payments/:id`, cambiar `badge` a `'VES'` o `'EUR'` (incl. entre `VES` y `EUR`) sin incluir `bolivarExchange` devuelve `400 Bad Request`; cambiar a `'USD'` sin tasa auto-fija `bolivarExchange = 1` y recalcula `paymentAmount = originalAmount`.
   - Toda variación en el `paymentAmount` convertido (o en `allocations`) revierte y re-imputa atómicamente bajo bloqueo `pessimistic_write` sobre `Account`.

4. **Migración aditiva e idempotente para entornos existentes (sin `drop.sql`)**:
   - Siguiendo el precedente de `SPEC-019` (`sql/apply-tournaments-update.sql` y `.agents/scripts/apply-tournaments-db.js`), crear `sql/apply-multicurrency-payments-update.sql` y `.agents/scripts/apply-multicurrency-payments-db.js`.
   - Backfill seguro únicamente `WHERE originalamount IS NULL`:
     - `UPPER(badge) = 'VES' AND bolivarexchange > 0` → `ROUND(paymentamount * bolivarexchange, 2)`
     - resto (`USD`, `EUR`, otros) → `paymentamount`
   - Ejecutar `ALTER COLUMN ... SET NOT NULL` y ampliar precisión/escala de `bolivarexchange` de forma idempotente dentro de una transacción `BEGIN ... COMMIT`.

5. **Compatibilidad de respuestas y exportaciones (`SPEC-023`/`SPEC-024`)**:
   - `PaymentDetailDto` expone `originalAmount`, `bolivarExchange` (4 decimales vía `roundRate`) y mantiene `vesEquivalent = badge === 'VES' ? originalAmount : null` (exacto sin redondeo inverso).
   - Exportaciones CSV/Excel de Pagos y estados de cuenta JSON/PDF/CSV muestran `Monto Recibido (divisa)`, `Tasa` (hasta 4 decimales en `VES`/`EUR`) y `Monto Contable (USD)`.

## Consecuencias
- **Positivas**:
  - Elimina errores manuales de conversión `VES/EUR → USD` y asegura exactitud de auditoría del monto recibido.
  - Soporta tasas BCV y paridad `EUR/USD` de hasta 4 decimales sin truncamiento (`roundRate` en lugar de `roundMoney`).
  - Mantiene intacta la simplicidad del libro mayor en `USD` y cero pérdida de datos en Neon dev.
  - Previene manipulación del monto contable desde el cliente (`forbidNonWhitelisted` + cálculo autoritativo `BigInt`).
- **Negativas / Trade-offs**:
  - Cambio incompatible en el payload de entrada de `POST /payments` y `PATCH /payments/:id` (`paymentAmount` → `originalAmount`), mitigado porque ambos extremos viven en este monorepo y se actualizan en la misma rama `feature/SPEC-026-multicurrency-payment-conversion`.
  - Requiere actualizar pruebas unitarias/E2E de pagos, exportaciones y formularios frontend existentes.
- **Acciones requeridas**:
  - Aprobar **Gate 2** sobre `SPEC-026/design.md` y este ADR antes de editar `sql/`, `api-tamanaco/` y `front-tamanaco/`.
  - En la fase de activación/despliegue, ejecutar `node .agents/scripts/apply-multicurrency-payments-db.js` contra Neon dev (2 corridas para evidenciar idempotencia) y verificar `verify-schema-sync.js`.
