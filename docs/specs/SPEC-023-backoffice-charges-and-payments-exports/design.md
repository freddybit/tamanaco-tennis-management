# [DESIGN-023] Diseño Técnico — Exportación de Cargos y Pagos (CSV / Excel `.xlsx`) y Filtros Enriquecidos

- **Spec asociado**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`

---

## 1. Arquitectura General y Flujo
Se mantiene la arquitectura estricta `Controller → Service → Repository → Entity` dentro de `PaymentsModule`, reutilizando `money.util.ts` y `finance-mapper.util.ts`. Se introducen utilidades puras (`date-range.util.ts` y `csv.util.ts`) y un servicio dedicado (`FinancesExportService`) para mantener delgados a `ChargesService` y `PaymentsService`.

```mermaid
sequenceDiagram
    participant UI as "Angular UI (ManageCharges / ManagePayments)"
    participant Guard as "JwtAuthGuard + PermissionsGuard"
    participant Ctrl as "ChargesController / PaymentsController"
    participant Pipe as "ValidationPipe (Query DTO)"
    participant Repo as "ChargeRepository / PaymentRepository"
    participant Exp as "FinancesExportService (csv / exceljs)"
    UI->>Guard: "GET /charges/export?format=xlsx&origin=doubles (Bearer JWT)"
    Guard-->>UI: "403 Forbidden (si PLAYER / sin payments:read)"
    Guard->>Pipe: "Usuario ADMIN o STAFF validado"
    Pipe-->>UI: "400 Bad Request (enum/fecha/param inválido)"
    Pipe->>Ctrl: "ChargesExportQueryDto validado"
    Ctrl->>Exp: "exportCharges(dto)"
    Exp->>Repo: "countByFilters(filters)"
    Repo-->>Exp: "total <= 10.000 (o 400 si > 10.000)"
    Exp->>Repo: "findAll(filters)"
    Repo-->>Exp: "Entidades con relaciones (double, allocations, player)"
    Exp-->>Ctrl: "{ buffer, contentType, filename }"
    Ctrl-->>UI: "200 OK (Content-Disposition, Cache-Control: no-store)"
```

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`**: ninguno. Se reutilizan `Account`, `Charge`, `Payment`, `PaymentAllocation`, `Product`, `PaymentMethod`, `Participation` y `Double` (39 tablas, 56 FKs).
- **Cambios en `sql/alter.sql`**: ninguno.
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: ninguno. Se reutiliza `payments:read` (`ADMIN` y `STAFF`); se mantienen los **26 permisos**.
- **Impacto en entidades TypeORM**: ninguno. Solo se añade el join a `participation.double` en `ChargeRepository`.

## 3. Contratos de API Backend (`api-tamanaco/`)
### Dependencias y Configuración Global
- **Nueva dependencia**: `exceljs` en `api-tamanaco/package.json`.
- **CORS (`api-tamanaco/src/main.ts`)**: agregar `exposedHeaders: ['Content-Disposition']` dentro de `app.enableCors({...})` para que Angular pueda leer el nombre de archivo sugerido en respuestas cross-origin (`localhost:4200` → `localhost:3000`).

### Endpoints
> **Regla de ruteo crítica**: `@Get('export')` se declara **antes** de `@Get(':id')` en ambos controladores para evitar que NestJS intente parsear `"export"` con `ParseIntPipe`.

| Método | Ruta | Auth / Permiso | Query DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/charges` | `payments:read` | `ChargesQueryDto` | `ChargeDetailDto[]` (enriquecido con `originType`, `originLabel`, `isDoublesSplit`, `accountNumber`) | `200`, `400`, `401`, `403` |
| `GET` | `/charges/export` | `payments:read` | `ChargesExportQueryDto` | Stream/Buffer CSV (`text/csv; charset=utf-8`) o XLSX (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) | `200`, `400`, `401`, `403` |
| `GET` | `/payments` | `payments:read` | `PaymentsQueryDto` | `PaymentDetailDto[]` (enriquecido con `vesEquivalent`, `accountNumber`) | `200`, `400`, `401`, `403` |
| `GET` | `/payments/export` | `payments:read` | `PaymentsExportQueryDto` | Stream/Buffer CSV o XLSX | `200`, `400`, `401`, `403` |

### Nuevos DTOs (`class-validator` + `class-transformer`)
1. **`src/payments/dto/charges-query.dto.ts`**:
   - `ChargesQueryDto`:
     - `accountKey?: number` (`@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`).
     - `chargeStatus?: 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED'` (`@IsOptional()`, `@IsIn([...])`).
     - `origin?: 'product' | 'participation' | 'singles' | 'doubles'` (`@IsOptional()`, `@IsIn([...])`).
     - `fromDate?: string` (`@IsOptional()`, `@IsString()` — validado y normalizado con `parseDateRange`).
     - `toDate?: string` (`@IsOptional()`, `@IsString()` — validado y normalizado con `parseDateRange`).
   - `ChargesExportQueryDto extends ChargesQueryDto`:
     - `format!: 'csv' | 'xlsx'` (`@IsIn(['csv', 'xlsx'])`).
2. **`src/payments/dto/payments-query.dto.ts`**:
   - `PaymentsQueryDto`:
     - `accountKey?: number` (`@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`).
     - `paymentMethodKey?: number` (`@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`).
     - `badge?: 'USD' | 'VES' | 'EUR'` (`@IsOptional()`, `@Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)`, `@IsIn(['USD', 'VES', 'EUR'])`).
     - `fromDate?: string`, `toDate?: string` (`@IsOptional()`, `@IsString()`).
   - `PaymentsExportQueryDto extends PaymentsQueryDto`:
     - `format!: 'csv' | 'xlsx'` (`@IsIn(['csv', 'xlsx'])`).

### Utilidades Puras
1. **`src/payments/utils/date-range.util.ts`**:
   - `parseDateBoundary(raw: string, bound: 'start' | 'end'): Date`:
     - Si `raw` coincide con `^\d{4}-\d{2}-\d{2}$`: valida que año/mes/día existan en el calendario real (p. ej. `2026-02-31` → `BadRequestException`); construye `Date.UTC(y, m - 1, d, 0, 0, 0, 0)` para `'start'` y `Date.UTC(y, m - 1, d, 23, 59, 59, 999)` para `'end'`.
     - Si es ISO-8601 completo: parsea y valida `!Number.isNaN(date.getTime())`.
   - `parseDateRange(fromDateRaw?: string, toDateRaw?: string): { fromDate?: Date; toDate?: Date }`:
     - Si ambas existen y `fromDate > toDate` → `BadRequestException('La fecha inicial no puede ser mayor que la fecha final.')`.
2. **`src/payments/utils/csv.util.ts`**:
   - `export type CsvColumn<T> = { header: string; type: 'text' | 'number' | 'date'; value: (row: T) => string | number | null | undefined }`.
   - `sanitizeCsvText(value: string): string`: si `/^[=+\-@\t\r]/.test(value)` → prefija con `'`.
   - `escapeCsvField(value: string): string`: envuelve en `"` y duplica `"` internas si contiene `,`, `"`, `\n` o `\r`.
   - `buildCsvBuffer<T>(rows: T[], columns: CsvColumn<T>[]): Buffer`: antepone BOM `\uFEFF`, usa `\r\n` (RFC-4180), formatea números con 2 decimales sin prefijar `'` (preservando negativos legítimos) y sanitiza siempre columnas `'text'`.
   - `sanitizeDownloadFilename(base: string, ext: 'csv' | 'xlsx' | 'pdf'): string`: elimina caracteres fuera de `[a-zA-Z0-9._-]`.

### Enriquecimiento de Interfaces y Mapper (`finance.interfaces.ts`, `finance-mapper.util.ts`)
- Nuevos tipos:
  - `export type ChargeOriginType = 'product' | 'tournament_singles' | 'tournament_doubles';`
  - En `ChargeDetailDto`: añadir `originType: ChargeOriginType`, `originLabel: 'Producto' | 'Torneo Singles' | 'Torneo Dobles (50/50)'`, `isDoublesSplit: boolean`, `accountNumber?: number` (cuando `charge.account` esté cargado).
  - En `PaymentDetailDto`: añadir `vesEquivalent: number | null` (`badge.toUpperCase() === 'VES' ? fromCents(Math.round(toCents(paymentAmount) * Number(bolivarExchange))) : null`) y `accountNumber?: number`.
- Regla en `mapChargeDetail`:
  - `product_productKey != null` → `origin: 'product'`, `originType: 'product'`, `originLabel: 'Producto'`, `isDoublesSplit: false`.
  - `participation_parKey != null && participation?.double_doubleKey != null` → `origin: 'participation'`, `originType: 'tournament_doubles'`, `originLabel: 'Torneo Dobles (50/50)'`, `isDoublesSplit: true`.
  - En otro caso → `origin: 'participation'`, `originType: 'tournament_singles'`, `originLabel: 'Torneo Singles'`, `isDoublesSplit: false`.

### Repositorios (`charge.repository.ts`, `payment.repository.ts`)
- **`ChargeFilters`**: ampliar `origin?: 'product' | 'participation' | 'singles' | 'doubles'`.
- **`ChargeRepository.buildFilteredQuery(filters)`** (reutilizado por `findAll` y `countByFilters`):
  - `leftJoinAndSelect('participation.double', 'participationDouble')`.
  - `origin === 'singles'` → `charge.participation_parKey IS NOT NULL AND participation.double_doubleKey IS NULL`.
  - `origin === 'doubles'` → `charge.participation_parKey IS NOT NULL AND participation.double_doubleKey IS NOT NULL`.
  - `countByFilters(filters)` usa `qb.getCount()` sin joins pesados innecesarios (solo `leftJoin('charge.participation', 'participation')` cuando `origin` es `'singles'` o `'doubles'`).
- **`ChargeRepository.findById`**: añadir `double: true` dentro de `relations.participation`.
- **`PaymentRepository.countByFilters(filters)`**: aplica los mismos `andWhere` que `findAll` y retorna `qb.getCount()`.

### Servicio `FinancesExportService` (`src/payments/services/finances-export.service.ts`)
- Constante `export const MAX_EXPORT_ROWS = 10_000;`.
- **`exportCharges(dto: ChargesExportQueryDto)`**:
  1. Normaliza rango con `parseDateRange(dto.fromDate, dto.toDate)`.
  2. Ejecuta `chargeRepository.countByFilters(filters)`; si `> MAX_EXPORT_ROWS` → `BadRequestException`.
  3. Ejecuta `chargeRepository.findAll(filters)` y mapea con `mapChargeDetail(c, true)`.
  4. **Columnas (12)**: `ID Cargo`, `Fecha`, `Nro. Cuenta`, `Jugador`, `Cédula`, `Origen`, `Concepto`, `Monto (USD)`, `Abonado (USD)`, `Restante (USD)`, `Estado`, `Imputaciones (Resumen)`.
  5. **CSV**: `buildCsvBuffer` (`cargos-tamanaco-YYYY-MM-DD.csv`).
  6. **XLSX (`exceljs.Workbook`)**:
     - Hoja `Cargos`: encabezados con estilo institucional (`#041162`, texto blanco), auto-filtro, ancho de columnas, formato numérico `#,##0.00` en columnas USD y **fila final `TOTALES (sin anulados)`** calculada en centavos excluyendo `CANCELLED`.
     - Hoja `Resumen`: fecha/hora de emisión (UTC/ISO), filtros aplicados, total de filas, total cargos activos, total cargos anulados, total facturado neto USD, total abonado neto USD, total restante neto USD.
- **`exportPayments(dto: PaymentsExportQueryDto)`**:
  1. Normaliza rango con `parseDateRange(dto.fromDate, dto.toDate)`.
  2. Ejecuta `paymentRepository.countByFilters(filters)`; si `> MAX_EXPORT_ROWS` → `BadRequestException`.
  3. Ejecuta `paymentRepository.findAll(filters)` y mapea con `mapPaymentDetail(p, true)`.
  4. **Columnas hoja principal `Pagos` (15)**: `ID Pago`, `Fecha`, `Nro. Cuenta`, `Jugador`, `Cédula`, `Monto (USD)`, `Divisa (badge)`, `Tasa (Bs/USD)`, `Equivalente (Bs.)`, `Método de Pago`, `Imputado (USD)`, `Saldo a Favor (USD)`, `Emisor`, `Receptor`, `Imputaciones (Resumen)`.
  5. **CSV**: `buildCsvBuffer` (`pagos-tamanaco-YYYY-MM-DD.csv`).
  6. **XLSX**:
     - Hoja `Pagos`: encabezados con estilo institucional, formato numérico `#,##0.00`, fila final `TOTALES` (`Monto USD`, `Imputado USD`, `Saldo a Favor USD`).
     - Hoja `Detalle de Imputaciones`: 1 fila por cada `PaymentAllocation` (`ID Pago`, `Fecha Pago`, `Jugador`, `ID Cargo`, `Concepto Cargo`, `Monto Imputado (USD)`).
- **Headers HTTP en controlador**:
  - `Content-Type`: `text/csv; charset=utf-8` o `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
  - `Content-Disposition`: `attachment; filename="<filename>"`.
  - `Cache-Control`: `no-store`.
  - Retornar `new StreamableFile(result.buffer)` con `@Res({ passthrough: true }) res: Response` (compatible con interceptores/pipes de NestJS).

### Registro en `PaymentsModule`
- Añadir `FinancesExportService` en `providers` de `api-tamanaco/src/payments/payments.module.ts`.

## 4. Diseño Frontend (`front-tamanaco/`)
Sin cambios directos en este spec; los componentes que consumen estos endpoints se diseñan en `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/design.md`.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `nest build` (0 errores), `verify-schema-sync.js` (39/39 tablas, 56/56 FKs), `git diff` sin secretos.
- **Unitarias (Jest)**:
  - `date-range.util.spec.ts`: `YYYY-MM-DD` inicio/fin inclusivo, fecha calendario inválida (`2026-02-31`), `fromDate > toDate`.
  - `csv.util.spec.ts`: BOM `\uFEFF`, escape RFC-4180 (comas, comillas, saltos), neutralización de `=`, `+`, `-`, `@`, `\t`, `\r` en texto sin alterar negativos numéricos.
  - `finances-export.service.spec.ts`: exportación cargos CSV/XLSX (`exceljs` parsea de vuelta las 2 hojas y verifica que `CANCELLED` no suma en totales), exportación pagos CSV/XLSX (verifica `Equivalente (Bs.)` solo para `VES` y hoja `Detalle de Imputaciones`), 0 resultados con encabezados, `> 10.000` filas → `400 Bad Request`.
  - Actualización de `charges.service.spec.ts` / `payments.service.spec.ts` por firma de DTOs/mappers (`originType`, `originLabel`, `vesEquivalent`).
- **API E2E (`api-tamanaco/test/payments.e2e-spec.ts`)**:
  - Escenario 1: `GET /charges/export?format=csv&origin=doubles&fromDate=...&toDate=...` retorna `200`, BOM UTF-8 y `Torneo Dobles (50/50)`.
  - Escenario 2: `GET /charges/export?format=xlsx` contiene hojas `Cargos` y `Resumen`, excluyendo anulados del total neto.
  - Escenario 3: `GET /payments/export?format=xlsx&badge=VES` contiene `Pagos` (`Equivalente (Bs.)`) y `Detalle de Imputaciones`.
  - Escenario 4: 0 resultados → `200 OK` con encabezados.
  - Escenario 5: `CSV Formula Injection` en `transmitter` neutralizado con `'`.
  - Escenario 6: `STAFF` (`payments:read`) → `200 OK`; `PLAYER` → `403 Forbidden` en `/charges/export` y `/payments/export`.

## 6. Checklist de Aprobación (Gate 2)
- [ ] Alineado con `docs/PROJECT_CONTEXT.md`, `ADR-0004` y `api-tamanaco/AGENTS.md`.
- [ ] Contratos BD ↔ TypeORM ↔ API ↔ Exportaciones consistentes (sin colisión `:id` vs `export`).
- [x] **Aprobado por el usuario (Gate 2)**.
