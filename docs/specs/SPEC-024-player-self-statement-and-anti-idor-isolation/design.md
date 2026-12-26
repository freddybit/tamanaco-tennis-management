# [DESIGN-024] Diseño Técnico — Estado de Cuenta Propio del Jugador (JSON / PDF / CSV) y Aislamiento Anti-IDOR

- **Spec asociado**: `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`

---

## 1. Arquitectura General y Flujo (Doble Capa Anti-IDOR)
El aislamiento anti-IDOR se refuerza en **dos capas independientes**:
1. **Capa de entrada (`ValidationPipe` con `whitelist: true, forbidNonWhitelisted: true`)**: los endpoints bajo `/finances/my-account/**` usan DTOs de query estrictamente cerrados (`SelfAccountQueryDto` vacío, `StatementQueryDto` solo `fromDate`/`toDate`, `StatementExportQueryDto` solo `format`/`fromDate`/`toDate`). Cualquier parámetro inesperado (`?playerKey=2`, `?accountKey=2`, `?profileKey=2`, etc.) se rechaza inmediatamente con **`400 Bad Request`**.
2. **Capa de autorización y dominio**: `JwtAuthGuard` + `PermissionsGuard` bloquean a `PLAYER` con **`403 Forbidden`** en todos los endpoints administrativos; `FinancesAccountsService` deriva `playerKey` **exclusivamente** de `@CurrentUser()`.

```mermaid
sequenceDiagram
    participant P as "Jugador (PLAYER A)"
    participant Auth as "JwtAuthGuard + PermissionsGuard"
    participant Pipe as "ValidationPipe (forbidNonWhitelisted)"
    participant Ctrl as "FinancesAccountsController"
    participant Svc as "FinancesAccountsService"
    participant Pdf as "StatementExportService (pdfkit / csv)"
    P->>Auth: "GET /finances/my-account/statement?playerKey=2"
    Auth->>Pipe: "Token válido (user.playerKey = 1)"
    Pipe-->>P: "400 Bad Request (property playerKey should not exist)"
    P->>Auth: "GET /finances/accounts/2/statement/export?format=pdf"
    Auth-->>P: "403 Forbidden (falta payments:read)"
    P->>Auth: "GET /finances/my-account/statement/export?format=pdf&fromDate=2026-12-01"
    Auth->>Pipe: "user.playerKey = 1 (permiso payments:read_self)"
    Pipe->>Ctrl: "StatementExportQueryDto validado"
    Ctrl->>Svc: "getMyStatement(user, query)"
    Svc->>Svc: "Busca Account WHERE player_profileKey = user.playerKey"
    Svc-->>Ctrl: "PlayerAccountStatementDto (centavos exactos)"
    Ctrl->>Pdf: "exportStatement(statement, 'pdf')"
    Pdf-->>Ctrl: "Buffer PDF (%PDF-...) + filename sanitizado"
    Ctrl-->>P: "200 OK (Content-Disposition, Cache-Control: no-store)"
```

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-*.sql`**: ninguno. Se reutilizan las 39 tablas, 56 FKs y 26 permisos existentes (`payments:read_self` y `payments:read`).
- **Impacto en entidades TypeORM**: ninguno. `AccountRepository.findDetailByPlayerKey` y `findDetailById` se amplían únicamente agregando `double: true` dentro de `relations.charges.participation` (para distinguir `Torneo Singles` vs `Torneo Dobles (50/50)`).

## 3. Contratos de API Backend (`api-tamanaco/`)
### Dependencias
- `pdfkit` en `dependencies` de `api-tamanaco/package.json`.
- `@types/pdfkit` en `devDependencies` de `api-tamanaco/package.json`.

### Endpoints en `FinancesAccountsController` (`@Controller('finances')`)
> **Orden de rutas**: todas las rutas estáticas `my-account/**` se declaran **antes** de `accounts/:accountKey`.

| Método | Ruta | Auth / Permiso | Query / Param | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/finances/my-account` | `payments:read_self` \| `payments:read` | `SelfAccountQueryDto` (vacío) | `PlayerSelfAccountDto` (compatibilidad hacia atrás) | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/finances/my-account/statement` | `payments:read_self` \| `payments:read` | `StatementQueryDto` (`fromDate?`, `toDate?`) | `PlayerAccountStatementDto` | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/finances/my-account/statement/export` | `payments:read_self` \| `payments:read` | `StatementExportQueryDto` (`format`, `fromDate?`, `toDate?`) | `StreamableFile` PDF o CSV | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/finances/accounts/:accountKey/statement/export` | `payments:read` | `:accountKey` (`ParseIntPipe`), `StatementExportQueryDto` | `StreamableFile` PDF o CSV | `200`, `400`, `401`, `403`, `404` |

### Nuevos DTOs (`src/payments/dto/statement-query.dto.ts`)
- **`SelfAccountQueryDto`**: clase vacía (permite bloquear `?playerKey=...` / `?accountKey=...` vía `forbidNonWhitelisted: true`).
- **`StatementQueryDto`**:
  - `fromDate?: string` (`@IsOptional()`, `@IsString()`).
  - `toDate?: string` (`@IsOptional()`, `@IsString()`).
- **`StatementExportQueryDto extends StatementQueryDto`**:
  - `format!: 'pdf' | 'csv'` (`@IsIn(['pdf', 'csv'])`).

### Nuevas Interfaces (`src/payments/interfaces/finance.interfaces.ts`)
- **`AccountMovementDto`**:
  - `date: Date`
  - `type: 'CHARGE' | 'PAYMENT' | 'CHARGE_CANCELLED'`
  - `reference: string` (ej. `Cargo #12`, `Pago #7`)
  - `description: string`
  - `originLabel: string` (`Producto` | `Torneo Singles` | `Torneo Dobles (50/50)` | nombre del método de pago)
  - `debitUsd: number` (`0` para `PAYMENT` y `CHARGE_CANCELLED`)
  - `creditUsd: number` (`0` para `CHARGE` y `CHARGE_CANCELLED`)
  - `originalChargeAmount?: number` (presente en `CHARGE_CANCELLED` como referencia visual)
  - `runningBalance: number` (USD acumulado en centavos)
  - `status: string` (`Pendiente` | `Abonado` | `Pagado` | `Anulado` | `Aplicado` | `Con saldo a favor`)
- **`StatementPeriodSummaryDto`**:
  - `fromDate: string | null`
  - `toDate: string | null`
  - `openingBalance: number`
  - `closingBalance: number`
  - `totalChargesInPeriod: number` (solo cargos no cancelados)
  - `totalPaymentsInPeriod: number`
  - `cancelledChargesCount: number`
- **`PlayerAccountStatementDto`**:
  - `generatedAt: Date`
  - `account: AccountSummaryDto`
  - `player: PlayerBriefDto`
  - `delinquencyStatus: DelinquencyStatus`
  - `totalPending: number` (suma de `balanceRemaining` de cargos abiertos `PENDING`/`PARTIAL`)
  - `period: StatementPeriodSummaryDto`
  - `charges: ChargeDetailDto[]` (orden descendente por fecha; incluye `CANCELLED` claramente marcado)
  - `payments: PaymentDetailDto[]` (orden descendente por fecha; incluye `vesEquivalent` si `VES`)
  - `movements: AccountMovementDto[]` (orden cronológico ascendente con saldo corrido)

### Algoritmo de Construcción (`FinancesAccountsService.buildAccountStatement`)
1. Deriva `range = parseDateRange(query.fromDate, query.toDate)`.
2. Calcula **`openingBalanceCents`**:
   - Si no hay `fromDate`: `0`.
   - Si hay `fromDate`: `SUM(toCents(payment.paymentAmount) WHERE paymentDate < fromDate) - SUM(toCents(charge.chargeAmount) WHERE chargeStatus !== 'CANCELLED' AND chargeDate < fromDate)`.
3. Filtra `chargesInPeriod` y `paymentsInPeriod` dentro de `[fromDate, toDate]` (inclusivos si están definidos).
4. Construye entradas crudas de movimientos y ordena por:
   1. `timestamp ASC`
   2. Prioridad de tipo en empate: `CHARGE` (0) → `CHARGE_CANCELLED` (1) → `PAYMENT` (2)
   3. `entityKey ASC`
5. Recorre acumulando `runningCents = openingBalanceCents`:
   - `CHARGE` (no cancelado): `debitCents = toCents(chargeAmount)`, `runningCents -= debitCents`, `totalChargesCents += debitCents`.
   - `CHARGE_CANCELLED`: `debitCents = 0`, `creditCents = 0`, `originalChargeAmount = roundMoney(chargeAmount)`, `runningCents` sin cambio, `cancelledChargesCount += 1`.
   - `PAYMENT`: `creditCents = toCents(paymentAmount)`, `runningCents += creditCents`, `totalPaymentsCents += creditCents`.
6. Valida invariante: `closingBalance = fromCents(runningCents)`. (Sin filtro de fechas, coincide con `Account.balance`).
7. En `exportMyStatement` y `exportAccountStatement`: verifica `statement.movements.length <= MAX_EXPORT_ROWS` (`10_000`), si supera → `BadRequestException`.

### Servicio `StatementExportService` (`src/payments/services/statement-export.service.ts`)
- **`exportStatementCsv(statement)`**:
  - Reutiliza `buildCsvBuffer` de `csv.util.ts` (BOM UTF-8 `\uFEFF`, RFC-4180, anti-formula injection).
  - Columnas: `Fecha`, `Tipo`, `Referencia`, `Concepto`, `Origen / Método`, `Débito (USD)`, `Crédito (USD)`, `Monto Anulado Ref. (USD)`, `Saldo Corrido (USD)`, `Estado`.
  - Si `fromDate` está presente, agrega una fila inicial informativa `Saldo inicial del período` antes de los movimientos (sin alterar columnas numéricas).
  - Nombre de archivo sanitizado: `estado-cuenta-<accountNumber>-YYYY-MM-DD.csv`.
- **`exportStatementPdf(statement)`** (usando `pdfkit` con `margin: 40`, tamaño `LETTER`):
  - **Encabezado institucional**: banda Royal Navy (`#041162`) con título `Club Tamanaco — Estado de Cuenta`, fecha de emisión y rango del período (`Histórico completo` o `DD/MM/YYYY - DD/MM/YYYY`).
  - **Datos del titular y cuenta**: nombre completo, cédula, clubes, nro. de cuenta, estado operativo (`Activa`/`Suspendida`/`Cerrada`) y badge de morosidad (`Al día` verde / `Moroso` rojo).
  - **Bloque resumen KPI**: Saldo Actual (USD), Total Pendiente (USD), Límite de Crédito (USD), Crédito Disponible (USD), Saldo Inicial, Total Cargos del Período, Total Pagos del Período, Saldo de Cierre.
  - **Tabla de Movimientos (saldo corrido)**: con salto automático de página (`doc.addPage()`) y repetición de encabezado de tabla cuando desborda `doc.page.height - 60`; cargos anulados claramente marcados como `(Anulado — no afecta saldo)`.
  - **Sección Cargos del Período**: origen (`Producto` / `Torneo Singles` / `Torneo Dobles (50/50)`), monto, abonado, restante y estado.
  - **Sección Pagos Aplicados**: fecha, método, monto USD, divisa (`badge`), tasa (`bolivarExchange`), equivalente en `Bs.` si `VES`, imputaciones y saldo a favor.
  - **Pie de página**: `Página X de Y` (`bufferPages: true`).
  - Nombre de archivo sanitizado: `estado-cuenta-<accountNumber>-YYYY-MM-DD.pdf`.
- **Headers HTTP**: `Content-Type: application/pdf` o `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="..."`, `Cache-Control: no-store`.

### Registro en `PaymentsModule`
- Añadir `StatementExportService` en `providers` de `api-tamanaco/src/payments/payments.module.ts`.

## 4. Diseño Frontend (`front-tamanaco/`)
Sin cambios directos en este spec; el consumo desde `PlayerSelfProfile` (`/my-profile`) y `AccountDetails` se diseña en `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/design.md`.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Unitarias (Jest)**:
  - `finances-accounts.service.spec.ts`:
    - `getMyStatement` con cargos activos, `CANCELLED` (sin impacto en saldo) y pagos en `VES` → verifica `openingBalance`, `runningBalance` paso a paso y `closingBalance`.
    - Filtro de fechas `fromDate`/`toDate` con movimientos previos → verifica `openingBalance` exacto.
    - Usuario sin `playerKey` (`null`) → `NotFoundException` (`404`).
    - Exportación con `> 10.000` movimientos → `BadRequestException` (`400`).
    - Derivación exclusiva desde `user.playerKey`.
  - `finances-accounts.controller.spec.ts`: verifica delegación y metadatos RBAC (`@RequireAnyPermission`, `@RequirePermissions`).
  - `statement-export.service.spec.ts`: PDF válido empieza por `%PDF-`, CSV con BOM UTF-8 y neutralización de fórmulas, 0 movimientos genera archivo válido.
- **API E2E Anti-IDOR (`api-tamanaco/test/payments.e2e-spec.ts`)**:
  - Crear **`PLAYER A`** y **`PLAYER B`** (cada uno con cuenta, cargo y pago propios) además de `ADMIN` y `STAFF`.
  - Verificar que **`PLAYER A`**:
    - Recibe `200 OK` en `/finances/my-account`, `/finances/my-account/statement`, `/finances/my-account/statement/export?format=pdf` y `format=csv` conteniendo **únicamente** sus propios datos (y nunca el nombre/cargo/pago de `PLAYER B`).
    - Recibe **`400 Bad Request`** al intentar inyectar `?playerKey=<B>`, `?accountKey=<B>` o `?profileKey=<B>` en `/finances/my-account`, `/finances/my-account/statement` y `/finances/my-account/statement/export`.
    - Recibe **`403 Forbidden`** en **todos** los endpoints administrativos y de `PLAYER B`:
      - `GET /finances/summary`
      - `GET /finances/accounts`
      - `GET /finances/accounts/<accountKeyB>`
      - `GET /finances/accounts/<accountKeyB>/statement/export?format=pdf`
      - `GET /finances/accounts/<accountKeyB>/statement/export?format=csv`
      - `GET /finances/accounts/player/<playerKeyB>`
      - `GET /charges`, `GET /charges/<id>`, `GET /charges/export?format=csv`
      - `GET /payments`, `GET /payments/<id>`, `GET /payments/export?format=xlsx`
  - Verificar que `ADMIN` y `STAFF` reciben `200 OK` en `GET /finances/accounts/<accountKeyA>/statement/export?format=pdf|csv`.
  - Verificar que `ADMIN` sin `playerKey` recibe `404 Not Found` en `GET /finances/my-account/statement`.

## 6. Checklist de Aprobación (Gate 2)
- [ ] Alineado con `docs/PROJECT_CONTEXT.md`, `ADR-0004` y `api-tamanaco/AGENTS.md`.
- [ ] Matriz anti-IDOR garantizada en doble capa (`ValidationPipe` + RBAC/`@CurrentUser`).
- [x] **Aprobado por el usuario (Gate 2)**.
