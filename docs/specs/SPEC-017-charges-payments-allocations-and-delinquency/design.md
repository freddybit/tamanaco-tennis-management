# [DESIGN-017] Diseño Técnico — Motor Transaccional de Cargos (XOR), Pagos, Imputaciones (FIFO/Manual) y Morosidad Automática

- **Spec asociado**: `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/spec.md`
- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`

---

## 1. Arquitectura General y Flujo
### Flujo 1: Creación de Cargo (`POST /charges`) con Arco XOR y Auto-Aplicación de Saldo a Favor
```mermaid
sequenceDiagram
    participant UI as Angular UI
    participant CC as ChargesController
    participant CS as ChargesService
    participant FLS as FinancesLedgerService
    participant DB as PostgreSQL (Tx)

    UI->>CC: POST /charges (product XOR participation, chargeAmount?)
    CC->>CS: create(dto)
    CS->>DB: BEGIN + lockAccount(accountKey, FOR UPDATE)
    CS->>CS: Validar statusAccount === 'ACTIVE' y arco XOR
    CS->>CS: Resolver chargeAmount (override o productPrice/tournamentAmount)
    CS->>DB: INSERT Charge (PENDING, currency='USD')
    CS->>FLS: applyAvailableCreditToCharge(manager, accountKey, charge)
    FLS->>DB: Buscar Payments con unallocatedCents > 0 (FIFO)
    FLS->>DB: INSERT PaymentAllocation + reconcileCharge()
    CS->>FLS: recalculateAccountAndPlayerStatus(manager, accountKey)
    FLS->>DB: UPDATE Account.balance/lastChargeDate + INSERT PlayerStatus si cambió
    CS->>DB: COMMIT
    CS-->>UI: 201 ChargeDetailDto
```

### Flujo 2: Registro / Edición / Eliminación de Pago (`POST/PATCH/DELETE /payments`)
```mermaid
sequenceDiagram
    participant UI as Angular UI
    participant PC as PaymentsController
    participant PS as PaymentsService
    participant FLS as FinancesLedgerService
    participant DB as PostgreSQL (Tx)

    UI->>PC: POST / PATCH / DELETE /payments
    PC->>PS: create / update / remove
    PS->>DB: BEGIN + lockAccount(accountKey, FOR UPDATE)
    alt PATCH o DELETE
        PS->>DB: DELETE PaymentAllocation del pago
        PS->>FLS: reconcileCharge() por cada cargo previamente imputado
    end
    alt POST o PATCH
        PS->>DB: INSERT/UPDATE Payment (USD, badge, bolivarExchange)
        PS->>PS: Imputar manual (allocations) o FIFO (chargeDate ASC, chargeKey ASC)
        PS->>DB: INSERT PaymentAllocation + reconcileCharge()
    else DELETE
        PS->>DB: DELETE Payment
    end
    PS->>FLS: recalculateAccountAndPlayerStatus(manager, accountKey)
    FLS->>DB: UPDATE Account.balance/lastPaymentDate (fallback createdAt) + PlayerStatus
    PS->>DB: COMMIT
    PS-->>UI: 201 / 200 PaymentDetailDto
```

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios adicionales en DDL (`SPEC-017` opera sobre `Account`, `Charge`, `Payment`, `PaymentAllocation`, `Product`, `Participation`, `Status`, `PlayerStatus` ya sincronizados en `sql/create.sql` y `sql/alter.sql`).

- **Invariantes verificadas en DDL**:
  - `Charge`: `Arc_Charge_Product_Participation_Check` (XOR estricto) y `Charge_Participation_UQ` (`UNIQUE` 1:1 en `participation_parkey`).
  - `PaymentAllocation`: `PaymentAllocation_UQ` (`UNIQUE (payment_paymentkey, charge_chargekey)`).
  - `Account`: `lastPaymentDate` es `NOT NULL` (gestionado por fallback `account.createdAt` cuando se elimina el último pago).

## 3. Contratos de API Backend (`api-tamanaco/`)
### Helpers Compartidos (`api-tamanaco/src/payments/utils/`)
1. **`money.util.ts`**:
   - `toCents(value: number | string | null | undefined): number` → `Math.round((Number(value ?? 0) + Number.EPSILON) * 100)`.
   - `fromCents(cents: number): number` → `Number((cents / 100).toFixed(2))`.
   - `roundMoney(value: number | string): number` → `fromCents(toCents(value))`.
2. **`pg-error.util.ts`**:
   - `mapPgError(err: unknown): never` — relanza `HttpException`, mapea `QueryFailedError`: `23505` → `ConflictException`, `23503`/`23502`/`22P02`/`23514` → `BadRequestException`, resto → `InternalServerErrorException`.

### Motor Contable (`api-tamanaco/src/payments/services/finances-ledger.service.ts`)
- `lockAccount(manager, accountKey): Promise<Account>` — `findOne({ where: { accountKey }, lock: { mode: 'pessimistic_write' } })`; lanza `NotFoundException` si no existe.
- `reconcileCharge(manager, chargeKey): Promise<Charge>` — suma `PaymentAllocation.amountApplied` en centavos; si `chargeStatus === 'CANCELLED'` mantiene `paidAmount = 0`, `balanceRemaining = 0`; si no, calcula `paidCents`, `remainingCents = Math.max(0, chargeCents - paidCents)` y estado (`'PENDING'` / `'PARTIAL'` / `'PAID'`).
- `applyAvailableCreditToCharge(manager, accountKey, charge): Promise<number>` — obtiene todos los pagos de la cuenta ordenados `paymentDate ASC, paymentKey ASC`, calcula `unallocatedCents = toCents(paymentAmount) - SUM(allocations)` para cada pago, y mientras `remainingCents > 0` crea/acumula `PaymentAllocation` hasta cubrir el cargo o agotar el saldo a favor; invoca `reconcileCharge`.
- `recalculateAccountAndPlayerStatus(manager, accountKey): Promise<{ account: Account; delinquencyStatus: 'Al día' | 'Moroso' }>` — calcula:
  - `totalPaymentsCents = SUM(Payment.paymentAmount)`
  - `totalChargesCents = SUM(Charge.chargeAmount WHERE chargeStatus <> 'CANCELLED')`
  - `balanceCents = totalPaymentsCents - totalChargesCents`
  - `lastPaymentDate = MAX(Payment.paymentDate) ?? account.createdAt`
  - `lastChargeDate = MAX(Charge.chargeDate WHERE chargeStatus <> 'CANCELLED') ?? null`
  - `targetStatus = balanceCents < -toCents(account.creditLimit) ? 'Moroso' : 'Al día'`
  - Consulta último `PlayerStatus` del jugador (`order: { playerStatusDate: 'DESC', playerStatusKey: 'DESC' }`). Si el `statusName` difiere (o no existe), inserta nueva fila en `PlayerStatus`.

### Endpoints — `ChargesController` (`@Controller('charges')`)
| Método | Ruta | Auth / Permiso | Request DTO / Query | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/charges` | `payments:create` | `CreateChargeDto` | `ChargeDetailDto` | `201`, `400`, `401`, `403`, `404`, `409` |
| `GET` | `/charges` | `payments:read` | `?accountKey&chargeStatus&origin=product\|participation&fromDate&toDate` | `ChargeDetailDto[]` | `200`, `400`, `401`, `403` |
| `GET` | `/charges/:id` | `payments:read` | `ParseIntPipe` | `ChargeDetailDto` | `200`, `400`, `401`, `403`, `404` |
| `PATCH` | `/charges/:id` | `payments:update` | `ParseIntPipe` + `UpdateChargeDto` | `ChargeDetailDto` | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/charges/:id` | `payments:delete` | `ParseIntPipe` | `{ message: string; accountBalance: number; delinquencyStatus: string }` | `200`, `400`, `401`, `403`, `404` |

### Endpoints — `PaymentsController` (`@Controller('payments')`)
| Método | Ruta | Auth / Permiso | Request DTO / Query | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/payments` | `payments:create` | `CreatePaymentDto` | `PaymentDetailDto` | `201`, `400`, `401`, `403`, `404`, `409` |
| `GET` | `/payments` | `payments:read` | `?accountKey&paymentMethodKey&badge&fromDate&toDate` | `PaymentDetailDto[]` | `200`, `400`, `401`, `403` |
| `GET` | `/payments/:id` | `payments:read` | `ParseIntPipe` | `PaymentDetailDto` | `200`, `400`, `401`, `403`, `404` |
| `PATCH` | `/payments/:id` | `payments:update` | `ParseIntPipe` + `UpdatePaymentDto` | `PaymentDetailDto` | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/payments/:id` | `payments:delete` | `ParseIntPipe` | `{ message: string; accountBalance: number; delinquencyStatus: string }` | `200`, `400`, `401`, `403`, `404` |

### DTOs (`class-validator` + `class-transformer`)
- **`CreateChargeDto`**:
  - `account_accountKey`: `@Type(() => Number) @IsInt() @Min(1)`
  - `product_productKey?`: `@IsOptional() @Type(() => Number) @IsInt() @Min(1)`
  - `participation_parKey?`: `@IsOptional() @Type(() => Number) @IsInt() @Min(1)`
  - `chargeAmount?`: `@IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()` (override sobre `productPrice` o `tournamentAmount`)
  - `chargeDate?`: `@IsOptional() @Type(() => Date) @IsDate()` (default `new Date()`)
- **`UpdateChargeDto`**:
  - `chargeAmount?`: `@IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()`
  - `chargeDate?`: `@IsOptional() @Type(() => Date) @IsDate()`
  - `chargeStatus?`: `@IsOptional() @IsIn(['CANCELLED'])` (solo transición explícita de cancelación; `PENDING`/`PARTIAL`/`PAID` los calcula el motor)
- **`PaymentAllocationInputDto`**:
  - `chargeKey`: `@Type(() => Number) @IsInt() @Min(1)`
  - `amountApplied`: `@Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()`
- **`CreatePaymentDto`**:
  - `account_accountKey`: `@Type(() => Number) @IsInt() @Min(1)`
  - `paymentMethod_payMetKey`: `@Type(() => Number) @IsInt() @Min(1)`
  - `paymentAmount`: `@Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()` (siempre en `USD`)
  - `bolivarExchange`: `@Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @IsPositive()`
  - `badge`: `@IsIn(['USD', 'VES', 'EUR'])`
  - `transmitter`: `@IsString() @IsNotEmpty() @MaxLength(100) @Transform(trim)`
  - `receptor`: `@IsString() @IsNotEmpty() @MaxLength(100) @Transform(trim)`
  - `paymentDate?`: `@IsOptional() @Type(() => Date) @IsDate()` (default `new Date()`)
  - `allocations?`: `@IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PaymentAllocationInputDto)`
- **`UpdatePaymentDto`**: `PartialType(OmitType(CreatePaymentDto, ['account_accountKey'] as const))`

### Reglas de Edge Cases en Transacciones
1. **`PATCH /charges/:id` reduciendo `chargeAmount` por debajo de `paidAmount`**: revierte las `PaymentAllocation` de ese cargo (en orden inverso `paymentDate DESC, paymentKey DESC` si se recorta, o más limpio: borra y re-aplica crédito disponible de esos pagos hasta el nuevo `chargeAmount` en FIFO) y recalcula `Account.balance` + `PlayerStatus`.
2. **`PATCH /charges/:id` con `chargeStatus: 'CANCELLED'`**: si ya estaba `'CANCELLED'`, responde `400 Bad Request`; si no, borra sus `PaymentAllocation`, fija `paidAmount = 0`, `balanceRemaining = 0`, `chargeStatus = 'CANCELLED'` y recalcula `Account.balance` (el dinero liberado queda como saldo a favor).
3. **`PATCH /payments/:id` sin `allocations` y sin cambio de `paymentAmount`**: solo actualiza metadatos (`bolivarExchange`, `badge`, `transmitter`, `receptor`, `paymentDate`, `paymentMethod_payMetKey`), preservando las imputaciones existentes salvo que se envíe `allocations` explícito o cambie `paymentAmount`. Si cambia `paymentAmount` o se envía `allocations`, revierte todas las imputaciones previas y re-imputa (manual si `allocations` tiene elementos, FIFO si se omitió o está vacío).
4. **Auto-duplicado en `allocations` manuales**: rechaza con `400 Bad Request` si `allocations` repite un `chargeKey`, si la suma supera `paymentAmount`, si algún cargo pertenece a otra cuenta, está `'CANCELLED'`/`'PAID'`, o si `amountApplied > balanceRemaining`.

## 4. Diseño Frontend (`front-tamanaco/`)
Cubierto íntegramente en `docs/specs/SPEC-018-frontend-finances-and-player-charges/design.md`.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `nest build` (0 errores), `verify-schema-sync.js` (0 diferencias).
- **Unitarias (Jest)**:
  - `money.util.spec.ts`: casos de redondeo `0.1 + 0.2`, strings `NUMERIC` (`"35.50"`), negativos y `0`.
  - `finances-ledger.service.spec.ts`: `reconcileCharge`, `applyAvailableCreditToCharge` FIFO, `recalculateAccountAndPlayerStatus` (con `creditLimit > 0` y fallback de `lastPaymentDate` a `createdAt`).
  - `charges.service.spec.ts`: XOR inválido (`400`), cuenta suspendida (`409`), override de precio de producto, duplicado de participación (`409`), cancelación con reversión, `DELETE` inexistente (`404`).
  - `payments.service.spec.ts`: imputación FIFO, imputación manual validada, excedente como saldo a favor, `PATCH` cambiando monto y re-imputando, `DELETE` reabriendo cargos y cambiando a `Moroso`.
- **API E2E (`test/payments.e2e-spec.ts`)**:
  - Los 8 escenarios *Given/When/Then* de `SPEC-017` corriendo contra Postgres aislado (`docker-compose.test.yml`).

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes.
- [x] **Aprobado por el usuario (Gate 2)**.
