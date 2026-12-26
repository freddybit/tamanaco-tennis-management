# Bitácora del Proyecto — Tamanaco Tennis Management

> Registro cronológico inmutable de todo lo realizado en el proyecto (**entradas más recientes arriba**).
> **Regla obligatoria**: cada equipo/fase debe agregar una entrada aquí al cerrar trabajo, antes de abrir PR o pasar un Quality Gate.

## Plantilla de Entrada
```markdown
## YYYY-MM-DD — [ID-SPEC o Tarea] Título breve
- **Equipo / Fase**: (Análisis | Diseño | Implementación | Verificación | SQA | Despliegue)
- **Rama / PR**: `dev` o `feature/<ID>-<slug>` (#PR)
- **Spec / Diseño**: `docs/specs/<ID>-<slug>/spec.md` (o N/A)
- **Cambios realizados**:
  - **BD (`sql/`)**: ...
  - **Backend (`api-tamanaco/`)**: ...
  - **Frontend (`front-tamanaco/`)**: ...
  - **Infra / Agentes**: ...
- **Decisiones tomadas**: ...
- **Verificación y SQA**: (resultado de `verify-schema-sync`, builds, verificadores y tests)
- **Pendientes / Bloqueos**: ...
```

---

## 2026-12-26 — [SPEC-026] Implementación, Verificación Paralela y SQA en Verde (Registro Multi-divisa de Pagos con Conversión a USD)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-026-multicurrency-payment-conversion` (creada desde `dev` `6b69a7d`; **PR #9**: https://github.com/freddybit/tamanaco-tennis-management/pull/9; commits trazables: `e293c88`, `fa1d47a`, `10f7f51`, `c98c7ce`, `fb05b47`, `f3732c5`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/{spec,design}.md`, `docs/adr/0005-multicurrency-payment-conversion-and-additive-migration.md`
- **Cambios realizados**:
  - **BD (`sql/` & `.agents/scripts/` — `fa1d47a`)**: `sql/create.sql` (`Payment.originalAmount NUMERIC(12,2) NOT NULL`, `Payment.bolivarExchange` ampliada a `NUMERIC(12,4) NOT NULL`), nuevos `sql/apply-multicurrency-payments-update.sql` y `.agents/scripts/apply-multicurrency-payments-db.js` (migración aditiva e idempotente sin `drop.sql` con backfill `WHERE originalamount IS NULL`). Se mantienen 39 tablas, 56 FKs y 26 permisos.
  - **Backend (`api-tamanaco/` — `10f7f51`, `fb05b47`)**: `payment.entity.ts` 1:1 con DDL; `money.util.ts` (`toRateUnits`, `fromRateUnits`, `roundRate`, `roundHalfUpDiv`, `convertPaymentToUsd` con aritmética exacta `BigInt`: `USD` tasa fija `1`, `VES` dividiendo `originalAmount / rate`, `EUR` multiplicando `originalAmount * rate`, rango `>= $0.01` y `<= $99,999,999.99`); `CreatePaymentDto`/`UpdatePaymentDto` (`originalAmount` reemplaza `paymentAmount` vía `forbidNonWhitelisted`, `bolivarExchange` opcional hasta 4 dec.); `PaymentsService` (`create` autoritativo, `update` normalizando `badge`, `400` al cambiar a `VES`/`EUR` sin tasa, auto-fijación `1` al pasar a `USD`, reversión y re-imputación atómica); `finance-mapper.util.ts` (`originalAmount`, `roundRate`, `vesEquivalent` exacto); `finances-accounts.service.ts` (descripciones de movimientos enriquecidas); `csv.util.ts` (`decimals?: number` configurable); `finances-export.service.ts` (CSV/XLSX con `Monto Recibido`, `Divisa`, `Tasa` a 4 dec. y `Monto Contable (USD)`); `statement-export.service.ts` (PDF/CSV con monto original, tasa 4 dec. y abonado USD); pruebas actualizadas en `money.util.spec.ts`, `payments.service.spec.ts`, `finances-export.service.spec.ts`, `finances-accounts.service.spec.ts`, `statement-export.service.spec.ts` y `test/payments.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/` — `c98c7ce`, `fb05b47`)**: `finance.model.ts`, nueva utilidad `currency-conversion.util.ts` (`previewUsdConversion` con `BigInt` espejo del backend, formateadores y etiquetas dinámicas), evolución de `AccountDetails`, `ManagePayments` y `PlayerSelfProfile` (selector divisa primero, tasa bloqueada en `1` para `USD` y editable hasta 4 dec. en `VES`/`EUR`, preservación de tasa `1.0000` al editar `EUR`, vista previa USD en vivo, alerta `< $0.01 USD`, imputación manual validada contra el USD convertido, y tablas con `Monto Recibido` + `Tasa` + `Monto Contable (USD)`); nuevos tests Vitest `currency-conversion.util.spec.ts` y `account-details.spec.ts`, más actualización de `finances.service.spec.ts`, `manage-payments.spec.ts` y `player-self-profile.spec.ts`.
  - **Notion**: ficha `SPEC-026` (`TMN-31`) movida a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`)**: Ronda 1 detectó 2 bloqueantes reales (`DB: PASS`, `Backend: FAIL` por tasas redondeadas a 2 dec. en `csv.util.ts`, `Frontend: FAIL` por `isConvertedAmountTooLow` aplicado a `accountSettingsForm` y `chargeForm` en `account-details.html`) → corregidos en `fb05b47` → **Ronda 2: `overall_status: PASS` (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)**.
  - **SQA (`run_sqa_pipeline.py`) sobre `fb05b47`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `792.10 kB`; `account-details.css` `6.16 kB`, `player-self-profile.css` `5.44 kB` — todos `< 8 kB`).
    - Jest Backend: **`30/30` suites, `143/143` tests PASSED**.
    - Vitest Frontend (`finances/`): **`12/12` suites, `28/28` tests PASSED**.
    - Seguridad: 0 `.env`, 0 secretos, SQL parametrizado, DTOs cerrados anti-IDOR, anti-CSV-injection, 0 sinks XSS.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` y la doble corrida de `apply-multicurrency-payments-db.js --target=test` no pudieron ejecutarse contra PostgreSQL vivo en esta máquina.
  - **Gate 3 ejecutado (2026-12-26)**:
    - **Neon dev migrado e idempotente (x2)**: `MULTICURRENCY_PAYMENTS_UPDATE_OK: { total_payments: 3, null_original_amounts: 0 }` (`payment.originalamount: numeric(12,2) nullable=NO`, `payment.bolivarexchange: numeric(12,4) nullable=NO`, `payment.paymentamount: numeric(10,2) nullable=NO`).
    - **PR #9 abierto hacia `dev`** (sin auto-merge): https://github.com/freddybit/tamanaco-tennis-management/pull/9. Pendiente revisión y merge del usuario hacia `dev`.

---

## 2026-12-26 — [DESIGN-026] Merge PR #8, Cierre Gate 1 y Diseño Técnico + ADR-0005 de Pagos Multi-divisa (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `feature/SPEC-026-multicurrency-payment-conversion` (creada desde `dev` `6b69a7d`, tras merge de **PR #8** `SPEC-023..025`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/{spec,design}.md`, `docs/adr/0005-multicurrency-payment-conversion-and-additive-migration.md`
- **Cambios realizados**:
  - **Git / PR #8**: mergeado PR #8 (`SPEC-023..025`) hacia `dev` (`6b69a7d`), sincronizado `dev` local y creada rama `feature/SPEC-026-multicurrency-payment-conversion`.
  - **Gate 1 (`SPEC-026/spec.md`)**: aprobado con las 3 precisiones de contrato (`originalAmount` reemplaza `paymentAmount` en body vía `forbidNonWhitelisted`, tasa `1` fija/opcional en `USD` y `400` al cambiar `badge` a `VES`/`EUR` sin tasa en `PATCH`, `vesEquivalent` exacto desde `originalAmount` y evolución de columnas en CSV/Excel/PDF).
  - **ADR-0005**: documentada la decisión de persistir `originalAmount NUMERIC(12,2) NOT NULL`, ampliar `bolivarExchange` a `NUMERIC(12,4) NOT NULL`, ejecutar conversión autoritativa en servidor con aritmética exacta `BigInt` (`roundHalfUpDiv`), mantener el libro mayor en `USD` y aplicar migración aditiva e idempotente sin `drop.sql`.
  - **Diseño (`SPEC-026/design.md`)**: plan de migración `sql/apply-multicurrency-payments-update.sql` + `.agents/scripts/apply-multicurrency-payments-db.js` para Neon dev, entidad TypeORM, `roundRate`/`convertPaymentToUsd` en `money.util.ts`, DTOs, reglas de `PaymentsService`, actualización de exportaciones (`SPEC-023`) y estado de cuenta (`SPEC-024`), utilidad/formularios/previews en `AccountDetails`/`ManagePayments`/`PlayerSelfProfile` (presupuesto `account-details.css < 7.8 kB`) y matriz de pruebas mapeada a los 7 escenarios *Given/When/Then*.
  - **Notion**: ficha `SPEC-026` (`TMN-31`) actualizada a `Pendiente Gate 2` con enlaces a `spec.md`, `design.md` y `ADR-0005`.
- **Decisiones tomadas**: no modificar `sql/`, `api-tamanaco/` ni `front-tamanaco/` hasta recibir aprobación humana explícita de **Gate 2**.
- **Verificación y SQA**: merge PR #8 confirmado en `dev` (`6b69a7d`); contratos contrastados contra `sql/create.sql`, `payment.entity.ts`, `money.util.ts`, `payments.service.ts`, `finance-mapper.util.ts`, `finances-export.service.ts`, `statement-export.service.ts`, `finances-accounts.service.ts`, `finance.model.ts` y tamaños actuales de CSS (`account-details.css` `7.37 kB`).
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** para iniciar Equipo 3 (Implementación + Verificadores paralelos) ↔ Equipo 4 (SQA).

---

## 2026-12-26 — [SPEC-023..025] Implementación, Verificación Paralela y SQA en Verde (Exportaciones y Estado de Cuenta Anti-IDOR)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-023-025-payments-exports-and-statement` (commits trazables desde `dev`: `9d18ed7`, `2bf0a4f`, `6caf2cd`, `68971cb`, `9b9ce81`; pendiente PR hacia `dev` — Gate 3)
- **Spec / Diseño**: `docs/specs/SPEC-023-.../{spec,design}.md`, `docs/specs/SPEC-024-.../{spec,design}.md`, `docs/specs/SPEC-025-.../{spec,design}.md`, `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios DDL (39 tablas, 56 FKs, 26 permisos reutilizando `payments:read` y `payments:read_self`).
  - **Backend (`api-tamanaco/` — `2bf0a4f`, `6caf2cd`, `9b9ce81`)**:
    - Dependencias: `exceljs`, `pdfkit@0.17.2` (build CJS estable compatible con Jest y Node 22) y `@types/pdfkit`.
    - CORS en `src/main.ts`: `exposedHeaders: ['Content-Disposition']`.
    - `SPEC-023`: `date-range.util.ts`, `csv.util.ts` (BOM UTF-8, RFC-4180, mitigación CWE-1236, nombres sanitizados), `charges-query.dto.ts`, `payments-query.dto.ts`, enriquecimiento de `finance.interfaces.ts`/`finance-mapper.util.ts` (`originType`, `originLabel`, `isDoublesSplit`, `vesEquivalent`, `accountNumber`), `charge.repository.ts`/`payment.repository.ts` (`participation.double`, filtros `singles`/`doubles`, `countByFilters`), `FinancesExportService` (`MAX_EXPORT_ROWS = 10_000`, Excel `Cargos`+`Resumen` excluyendo anulados del neto, `Pagos`+`Detalle de Imputaciones`), y `@Get('export')` declarado antes de `@Get(':id')` en `ChargesController` y `PaymentsController`.
    - `SPEC-024`: `statement-query.dto.ts` (`SelfAccountQueryDto` vacío, `StatementQueryDto`, `StatementExportQueryDto` con `ValidationPipe(forbidNonWhitelisted)`), `buildAccountStatement`/`getMyStatement`/`getAccountStatementById` en `FinancesAccountsService` (saldo corrido exacto en centavos, `CANCELLED` sin efecto en saldo, `openingBalance`/`closingBalance`), `StatementExportService` (`pdfkit` institucional con altura dinámica `doc.heightOfString` y CSV seguro), rutas `my-account/statement`, `my-account/statement/export` y `accounts/:accountKey/statement/export`, suite de integración HTTP anti-IDOR `payments-anti-idor.integration.spec.ts` y ampliación E2E `test/payments.e2e-spec.ts` (`PLAYER A` vs `PLAYER B`).
  - **Frontend (`front-tamanaco/` — `68971cb`, `9b9ce81`)**:
    - `finance.model.ts`, `finances.service.ts` (`getCharges`, `exportCharges`, `exportPayments`, `getMyStatement`, `exportMyStatement`, `exportAccountStatement` como `Blob`), `download-blob.util.ts` (SSR-safe con fallback `FileReader` para `jsdom`), `finance-labels.util.ts`.
    - Ruta `/backoffice/finances/charges` (`RenderMode.Client`, `permissionGuard('payments:read')`), 4ta pestaña en `FinancesNav` y `BackofficeSidebar`, nueva página `ManageCharges`, filtro `accountKey` + exportación + equivalente `Bs.` en `ManagePayments`, barra de descargas PDF/CSV/Excel en `AccountDetails`, y ampliación de `PlayerSelfProfile` (`/my-profile`: 4 pestañas incl. `Mis Torneos` sin regresión, filtro fechas con saldo inicial/cierre, descargas autenticadas PDF/CSV).
    - Pruebas Vitest: `download-blob.util.spec.ts`, `manage-charges.spec.ts`, `manage-payments.spec.ts`, actualización de `finances.service.spec.ts` y `player-self-profile.spec.ts`.
  - **Notion**: fichas `SPEC-023`, `SPEC-024` y `SPEC-025` actualizadas a `Listo para Despliegue` (`SPEC-026` intacta como bloque posterior pendiente Gate 1).
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`)**: Ronda 1 **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes) + 3 mejoras de pulido aplicadas en `9b9ce81` (altura dinámica PDF, `#accountNumber` en `ManageCharges`, `vesEquivalent != null`).
  - **SQA (`run_sqa_pipeline.py`) sobre `9b9ce81`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `788.57 kB`; `account-details.css` `6.16 kB`, `player-self-profile.css` `5.44 kB` — todos `< 8 kB`).
    - Jest Backend: **`30/30` suites, `133/133` tests PASSED** (incl. `payments-anti-idor.integration.spec.ts`).
    - Vitest Frontend: **`10/10` suites, `21/21` tests PASSED** en `finances/` (`27/33` suites, `58/64` tests en corrida completa; 6 fallos preexistentes en scaffolds CLI no tocados).
    - Seguridad: 0 `.env`, 0 secretos, SQL parametrizado, DTOs cerrados anti-IDOR, anti-CSV-injection, `Cache-Control: no-store`, 0 sinks XSS.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` no corrió contra PostgreSQL real en esta máquina (matriz anti-IDOR HTTP validada en Jest vía `payments-anti-idor.integration.spec.ts`).
  - **Gate 3**: esperando aprobación humana para push, PR y merge de `feature/SPEC-023-025-payments-exports-and-statement` hacia `dev`. Bloque posterior `SPEC-026` (registro multi-divisa con `originalAmount`) listo en `docs/specs/SPEC-026-.../spec.md`.

---

## 2026-12-26 — [DESIGN-023..025] Diseño Técnico y ADR-0004 de Exportaciones y Estado de Cuenta Propio Anti-IDOR (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2; `SPEC-026` reservada para bloque posterior)
- **Spec / Diseño**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/design.md`, `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/design.md`, `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/design.md`, `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`
- **Cambios realizados**:
  - **ADR-0004**: documentadas las decisiones clave (generación server-side con `exceljs`, `pdfkit` + `@types/pdfkit` y helper nativo `csv.util.ts` con UTF-8 BOM y neutralización contra *CSV Formula Injection*; aislamiento **anti-IDOR en doble capa** combinando `ValidationPipe(forbidNonWhitelisted: true)` con RBAC + derivación exclusiva de `@CurrentUser()`; límite `MAX_EXPORT_ROWS = 10_000`; normalización inclusiva de fechas `date-range.util.ts`; `exposedHeaders: ['Content-Disposition']` en CORS; descargas `Blob` autenticadas en Angular y control de presupuesto CSS `< 8 kB`).
  - **Diseño `SPEC-023`**: DTOs `ChargesQueryDto`/`ChargesExportQueryDto`/`PaymentsQueryDto`/`PaymentsExportQueryDto`, origen `Producto`/`Torneo Singles`/`Torneo Dobles (50/50)` vía `participation.double`, `countByFilters`, `FinancesExportService` (hojas `Cargos`+`Resumen` excluyendo anulados del neto, y `Pagos`+`Detalle de Imputaciones` con `vesEquivalent`) y rutas `@Get('export')` declaradas antes de `@Get(':id')`.
  - **Diseño `SPEC-024`**: `SelfAccountQueryDto` vacío, `StatementQueryDto`, `StatementExportQueryDto`, algoritmo `buildAccountStatement` en centavos exactos (`openingBalance`/`runningBalance`/`closingBalance` con `CANCELLED` sin efecto en saldo), `StatementExportService` (PDF institucional con `pdfkit` y CSV seguro), rutas `my-account/statement`, `my-account/statement/export`, `accounts/:accountKey/statement/export` y plan E2E anti-IDOR (`PLAYER A` vs `PLAYER B` + `ADMIN` + `STAFF`).
  - **Diseño `SPEC-025`**: ruta `/backoffice/finances/charges` (`RenderMode.Client`, `permissionGuard('payments:read')`), 4ta pestaña en `FinancesNav` y `BackofficeSidebar`, `ManageCharges`, filtro `accountKey` + exportación en `ManagePayments`, descargas PDF/CSV/Excel en `AccountDetails` (`account-details.css < 7.8 kB`), ampliación de `PlayerSelfProfile` (`/my-profile`, 4 pestañas + filtro fechas + PDF/CSV), `download-blob.util.ts` y pruebas Vitest.
  - **Specs & Notion**: Gate 1 marcado como aprobado en `SPEC-023..025/spec.md`; las 3 fichas actualizadas a `Pendiente Gate 2` en Notion (`SPEC-026` intacta como bloque posterior).
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-023-025-payments-exports-and-statement`) desde `dev` con commits trazables por spec (`SPEC-023` → `SPEC-024` → `SPEC-025`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `main.ts`, `payments.module.ts`, `money.util.ts`, `participation.entity.ts`, `app.routes.ts`, `app.routes.server.ts`, `auth.interceptor.ts`, `backoffice-sidebar.html` y tamaños actuales de CSS (`account-details.css` 7.37 kB, `player-self-profile.css` 4.83 kB).
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación + Verificadores + SQA).

---

## 2026-12-26 — [SPEC-026] Análisis de Requisitos de Registro Multi-divisa de Pagos con Conversión a USD (Bloque Posterior — Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de spec antes de Gate 1; bloque posterior separado a `SPEC-023..025`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/spec.md`
- **Cambios realizados**:
  - **Notion**: creada ficha `SPEC-026` en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y vinculada en *Prototipo Pagos* (`TMN-2`) como bloque posterior independiente.
  - **Git (`docs/specs/`)**: redactado contrato espejo `spec.md` sin alterar `SPEC-023`, `SPEC-024` ni `SPEC-025`.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Conversión a USD**: `USD` tasa fija `1` (`USD = originalAmount`) | `VES` tasa en Bs/USD (`USD = round(originalAmount / bolivarExchange, 2)`) | `EUR` tasa en USD/EUR (`USD = round(originalAmount * bolivarExchange, 2)`). Libro mayor permanece en `USD`.
  - **BD**: agregar `Payment.originalAmount NUMERIC(12,2) NOT NULL`, ampliar `Payment.bolivarExchange` a `NUMERIC(12,4) NOT NULL`, y aplicar migración aditiva e idempotente (sin `drop.sql`) con backfill seguro en Neon dev.
  - **Secuenciación**: bloque separado posterior a `SPEC-023..025` (rama objetivo `feature/SPEC-026-multicurrency-payment-conversion`).
- **Verificación y SQA**: ficha creada en Notion, `TMN-2` actualizado y contrato `spec.md` sincronizado bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** (para iniciar Diseño de `SPEC-023..025` primero, dejando `SPEC-026` lista para su bloque posterior). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-26 — [SPEC-023..025] Análisis de Requisitos de Exportaciones y Estado de Cuenta Propio Anti-IDOR (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/spec.md`, `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/spec.md`, `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-023`..`SPEC-025`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y ampliada la ficha maestra *Prototipo Pagos* (`TMN-2`) con las 5 decisiones confirmadas y enlaces nativos a las 3 nuevas specs.
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` con reglas de negocio, matriz anti-IDOR, permisos RBAC y criterios de aceptación *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Formatos**: Backoffice (Cargos y Pagos): **CSV + Excel (`.xlsx`)** | Estado de cuenta del jugador (propio y `AccountDetails`): **PDF + CSV**.
  - **Ubicación UI Backoffice**: nueva 4ta pestaña y vista global **Historial de cargos** (`/backoffice/finances/charges`), filtro por jugador/cuenta (`accountKey`) y exportación en **Historial de pagos** (`/backoffice/finances/payments`), y descarga de estado de cuenta PDF/CSV en `AccountDetails`.
  - **Columnas, moneda/tasa e imputaciones**: Cargos distingue `Producto` / `Torneo Singles` / `Torneo Dobles (50/50)` con totales excluyendo anulados en Excel; Pagos incluye `Monto (USD)`, `Divisa (badge)`, `Tasa (Bs/USD)`, `Equivalente (Bs.)` si `badge === 'VES'`, resumen legible de imputaciones y segunda hoja `Detalle de Imputaciones` en Excel. CSV con UTF-8 BOM, RFC-4180 y mitigación contra *CSV Formula Injection*.
  - **Estado de cuenta propio (`/my-profile`) y seguridad anti-IDOR**: resumen completo, movimientos cronológicos con saldo corrido (`openingBalance`/`closingBalance`), cargos (incluyendo `CANCELLED` claramente marcado), pagos aplicados, filtro opcional por fechas y descargas autenticadas vía `HttpClient` (`Blob` + `Bearer`). Derivación exclusiva de `playerKey`/`accountKey` desde `@CurrentUser()` en `/finances/my-account/**`, bloqueo `403 Forbidden` para `PLAYER` en endpoints administrativos y pruebas unitarias/E2E anti-IDOR obligatorias.
  - **RBAC y límites**: reutiliza `payments:read` (`ADMIN`/`STAFF`) y `payments:read_self` (`PLAYER`) sin nuevos permisos en `sql/insert-rbac.sql` (26 permisos); límite máximo de **10.000 filas** por exportación; 0 resultados descarga archivo válido con encabezados (`200 OK`).
- **Verificación y SQA**: 3/3 fichas creadas en Notion (`SPEC-023..025`), ficha maestra `TMN-2` actualizada y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-023`, `SPEC-024` y `SPEC-025` antes de pasar a Equipo 2 (Diseño Técnico + ADR). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-25 — [SPEC-019] Sincronización No Destructiva del Esquema de Torneos en Neon dev
- **Equipo / Fase**: Equipo 5 / Ops — Sincronización de BD dev
- **Rama / PR**: `fix/SPEC-019-neon-schema-sync` (desde `dev` `21b05ac`; pendiente PR hacia `dev`)
- **Spec / Diseño**: `docs/specs/SPEC-019-tournaments-schema-inscriptions-and-finance-charges/design.md`
- **Cambios realizados**:
  - **BD (`sql/` + `.agents/scripts/`)**: creados [sql/apply-tournaments-update.sql](sql/apply-tournaments-update.sql) y [.agents/scripts/apply-tournaments-db.js](.agents/scripts/apply-tournaments-db.js) para aplicar de forma aditiva e idempotente (sin `drop.sql` ni pérdida de datos) el delta de `SPEC-019` (`Tournament.status/modality/defaultFee`, índices parciales de `Participation`, nuevas columnas de `TournamentStage`/`StageParticipation`/`Match`/`PlayerMatch`, tabla `TournamentStageLink`, reemplazo de `Charge_Participation_UQ` por `Charge_Participation_Account_UQ`, `PaymentMethod_TypeMethod_UQ`, `MatchStatus_StatusName_UQ`, checks y 5 FKs nuevas) más `sql/insert-match-statuses.sql` y `sql/insert-rbac.sql`.
  - **Neon dev**: migración aplicada **2 veces** (idempotencia confirmada), conservando registros existentes (`tournament`: 2, `charge`: 1).
  - **Backend (`api-tamanaco/`)**: corregidos 2 bugs de ejecución en vivo detectados al poblar datos demo:
    1. `StageEngineService.generate()` y `confirmStage()` ahora usan `queryRunner.manager.update(...)` para `status` en lugar de `save(stage)` con `SubStages` obsoletos, evitando que TypeORM `cascade: true` ponga `tournamentstage_tournamentstagekey = NULL` en `Grupo A`/`Grupo B`.
    2. `TournamentsSelfService.getMyTournaments()` ahora filtra parejas de Dobles con subquery `EXISTS` sobre `playerdouble` para devolver la pareja completa en `myLabel` (`"Carlos Mendoza / Valentina Herrera"`).
  - **Datos demo (Neon dev)**: script local idempotente `.agents/scripts/seed-tournaments-demo.js` (no versionado) creó 5 jugadores adicionales (incl. `Diego Navarro` con cargo real de `$80.00` y límite `$50.00` → `Moroso`) y dejó 5 torneos listos para pruebas (`GROUPS_TO_KNOCKOUT`, `SINGLE_ELIMINATION` con 2 BYEs, `DOUBLES` `$45.01` split `$22.51/$22.50`, `DOUBLE_ELIMINATION` y `SWISS`).
- **Decisiones tomadas**: resolver el error `42703` (`column ...status does not exist` en `AccountRepository.findDetailById` al hacer join `charge → participation → tournament`) sincronizando el esquema Neon dev con el DDL oficial, y corregir ambos bugs de TypeORM con pruebas de regresión.
- **Verificación y SQA**:
  - Neon dev tras migración (x2): **39 tablas, 56 FKs, 7 `matchstatus`, 26 `permission`** (`ADMIN`: 26, `STAFF`: 15, `PLAYER`: 3).
  - `node .agents/scripts/verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
  - Consulta SQL de verificación `Account → Charge → Participation → Tournament` (`accountkey = 1`) ejecutada sin errores (`QUERY_OK`).
  - `nest build`: exit 0 | Jest Backend: **`25/25` suites, `107/107` tests PASSED**.
  - Verificación en vivo sobre Neon: Torneo `#1` regenerado con `Grupo A` y `Grupo B` conservando `parentStageKey = 1` (`10/12` partidos jugados, líderes `Carlos Mendoza` y `Sebastián Vargas` con `9 pts`), y `getMyTournaments()` de Carlos Mendoza devuelve `3` torneos con etiqueta completa `"Carlos Mendoza / Valentina Herrera"` en Dobles.
- **Pendientes / Bloqueos**: confirmar PR y merge de `fix/SPEC-019-neon-schema-sync` hacia `dev`.

---

## 2026-12-25 — [SPEC-019..022] Implementación, Verificación Paralela y SQA en Verde (Módulo de Torneos)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos) y Equipo 4 (SQA estático y dinámico)
- **Rama / PR**: `feature/SPEC-019-022-tournaments-engine` (8 commits desde `dev` `87455f6`: `816d62c`, `c96db4b`, `a9497c8`, `168881b`, `48f2f2c`, `98af3be`, `9586bca`, `53ac1ca`; pendiente PR hacia `dev` — Gate 3)
- **Spec / Diseño**: `docs/specs/SPEC-019-.../{spec,design}.md`, `docs/specs/SPEC-020-.../{spec,design}.md`, `docs/specs/SPEC-021-.../{spec,design}.md`, `docs/specs/SPEC-022-.../{spec,design}.md`, `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: `sql/drop.sql`, `sql/create.sql`, `sql/alter.sql`, nuevo `sql/insert-match-statuses.sql` (7 estados de partido + `MatchStatus_StatusName_UQ`), `sql/insert-rbac.sql` (`tournaments:read_self` → **26 permisos**: `ADMIN`=26, `STAFF`=15, `PLAYER`=3), `.agents/scripts/init-test-db.js`. Esquema consolidado en **39 tablas, 56 FKs**, `Charge_Participation_Account_UQ` (soporte 50/50 en Dobles) e índices únicos parciales `Participation_TourPlayer_UQ` / `Participation_TourDouble_UQ`.
  - **Backend (`api-tamanaco/`)**: `PaymentsModule` exporta `FinancesLedgerService` con soporte de Dobles en `ChargesService`/`AccountRepository`; `TournamentsModule` completo (`TournamentsController`/`Service`/`Repository`, `ParticipationsController`/`Service` con cargo automático 100% Singles / 50/50 centavo-exacto Dobles, lock `accountKey ASC` y alerta `PLAYER_DELINQUENT`, motor DAG `StagesController`/`StagesService`/`StageEngineService`/`SeedingService`/`TemplateGeneratorService`, `dag-validator.util.ts` DFS anti-ciclos, `bracket-generator.util.ts`, `MatchesController`/`MatchesService`, `StandingsService` con H2H y desempate manual, `ProgressionService` con guardas mismo-torneo/anti-autoenlace, `TournamentsSelfService` en `GET /tournaments/my-tournaments`, y `test/tournaments.e2e-spec.ts`).
  - **Frontend (`front-tamanaco/`)**: `models/tournament.model.ts`, `utils/tournament-labels.util.ts`, `utils/bracket-layout.util.ts`, `services/tournaments.service.ts` ampliado, `ManageTournaments` (filtros + categoría + modal CRUD), `TournamentWorkspace` (`/backoffice/tournaments/:id`, `RenderMode.Client`, 4 pestañas), `InscriptionModal` (preview 50/50 + alerta `Moroso`), `StagePipelineMap` (DAG con flechas SVG), `GroupsBoard` (tablas, matriz cruzada Round-Robin, desempate manual y `effect` con `untracked`), `BracketTreeSvg` (zoom, conectores SVG, `readOnly`), `MatchResultModal` (sets, tie-break, `superTieBreak`, WO/retiro), `ReactiveFormsModule` en los 4 formularios principales, y pestaña **Mis Torneos** en solo lectura dentro de `PlayerSelfProfile`.
  - **Notion**: fichas `TMN-4` y `SPEC-019..022` actualizadas a `Listo para Despliegue`.
- **Decisiones tomadas**: resolver los hallazgos bloqueantes en 3 rondas de verificadores (`98af3be` para `RecordStatusMatch`, `pessimistic_write` separado de `relations`, rollback post-commit, payload `setKey`, reactividad `GroupsBoard` y orden de `playerStatus`; `9586bca` para 6 ítems Backend + 6 Frontend incluyendo formularios reactivos, flechas SVG DAG y matriz de grupos; `53ac1ca` para guardas mismo-torneo y anti-autoenlace en `stages.service.ts` y `progression.service.ts`).
- **Verificación y SQA**:
  - **Verificadores paralelos (`verify_implementation.py`)**: Ronda 3 finalizó `DB: PASS`, `Frontend: PASS` y el único hallazgo Backend quedó corregido y validado en `53ac1ca`.
  - **SQA (`run_sqa_pipeline.py`) sobre `53ac1ca`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; warnings no bloqueantes de bundle inicial `760.03 kB` y estilos `>4kB`/`<8kB` en `groups-board` `4.74 kB`, `manage-tournaments` `4.29 kB`, `stage-pipeline-map` `4.33 kB`).
    - Jest Backend: **`25/25` suites, `107/107` tests PASSED**.
    - Vitest Frontend: **`16/16` suites, `40/40` tests PASSED** (confirmación dirigida 5/5 suites en el run de SQA).
    - Seguridad: 0 secretos/`.env` en diff, 0 SQL sin parametrizar, 0 sinks XSS, 30 endpoints protegidos con `@RequirePermissions` + `ParseIntPipe`.
- **Pendientes / Bloqueos**:
  - **Docker Desktop offline localmente** (`localhost:5433` cerrado): no se ejecutó `init-test-db.js` ni `test/tournaments.e2e-spec.ts` contra PostgreSQL real en esta corrida.
  - **Activación en Neon dev** (manual): aplicar delta DDL de Torneos (`Tournament`, `TournamentStage`, `TournamentStageLink`, `StageParticipation`, `Match`, `PlayerMatch`, `MatchStatus_StatusName_UQ`, `Charge_Participation_Account_UQ` e índices parciales de `Participation` — sin ejecutar `drop.sql`), correr `sql/insert-match-statuses.sql` y re-ejecutar `sql/insert-rbac.sql`.
  - **Deuda técnica menor**: ver §6 de `docs/PROJECT_CONTEXT.md`.
  - **Gate 3**: esperando confirmación del usuario para push, PR y merge de `feature/SPEC-019-022-tournaments-engine` hacia `dev`.

---

## 2026-12-25 — [DESIGN-019..022] Diseño Técnico y ADR-0003 del Módulo de Torneos (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-019-.../design.md`, `docs/specs/SPEC-020-.../design.md`, `docs/specs/SPEC-021-.../design.md`, `docs/specs/SPEC-022-.../design.md`, `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`
- **Cambios realizados**:
  - **ADR-0003**: documentadas las decisiones clave del módulo de Torneos (modelo DAG unificado con `TournamentStage` recursiva + `TournamentStageLink` + punteros `Match.nextWinnerMatchKey`/`nextLoserMatchKey` + `stageConfig` JSONB; 3 modos `AUTO`/`SEMI_MANUAL`/`MANUAL` + DFS anti-ciclos; split financiero 50/50 en Dobles con `Charge_Participation_Account_UQ` + `FinancesLedgerService` exportado + lock ordenado `accountKey ASC`; renderizador nativo **Bracket SVG** reutilizable entre backoffice y `/my-profile`).
  - **Diseño `SPEC-019`**: esquema resultante de **39 tablas** (`+1`: `TournamentStageLink`), **56 FKs** (`+5`), `MatchStatus_StatusName_UQ` + semilla idempotente `sql/insert-match-statuses.sql`, permiso `tournaments:read_self` en `sql/insert-rbac.sql` (**26 permisos** totales: `ADMIN`=26, `STAFF`=15, `PLAYER`=3), ajuste de compatibilidad en `ChargesService`/`AccountRepository`/`PaymentsModule` y CRUD + inscripciones Singles/Dobles con cargo automático y alerta `Moroso` no bloqueante.
  - **Diseño `SPEC-020`**: `StageConfigDto` tipado, 16 endpoints en `StagesController`, validación DAG DFS anti-ciclos, algoritmos de distribución serpentina Round-Robin (1/2 vueltas), bracket estándar potencia de 2 con *byes* óptimos, 3er puesto, doble eliminación/consolación y rondas Suizas, más entradas directas (`RANKING_BYE`/`WILDCARD`) y `swap`.
  - **Diseño `SPEC-021`**: `MatchesController`, `StandingsService` (criterios configurables + mini-tabla H2H + mejores 2dos/3ros normalizados + `isTied`), `ProgressionService` (propagación/reversión transaccional con guarda `409` si el partido siguiente ya se jugó) y `GET /tournaments/my-tournaments` declarado antes de `/:id` para evitar colisión de ruta.
  - **Diseño `SPEC-022`**: ruta `/backoffice/tournaments/:id` (`RenderMode.Client`), `TournamentWorkspace` (4 pestañas), `InscriptionModal` (preview 50/50 + alerta `Moroso`), `StagePipelineMap` (DAG SVG), `GroupsBoard` (tablas/matriz/swap/configurador de desempates), `BracketTreeSvg` + `bracket-layout.util.ts` (zoom/pan, conectores ganador/consolación, `readOnly` reutilizado en `/my-profile` → **Mis Torneos**), `MatchResultModal` y presupuestos CSS `<4kB`.
  - **Specs & Notion**: Gate 1 marcado como aprobado en los 4 `spec.md`; las 5 fichas (`TMN-4` y `SPEC-019..022`) actualizadas a `Pendiente Gate 2` en Notion.
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-019-022-tournaments-engine`) desde `dev` con commits trazables por spec (`SPEC-019` → `SPEC-020` → `SPEC-021` → `SPEC-022`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `verify-schema-sync.js`, `Charge`, `FinancesLedgerService`, `ChargesService`, `AccountRepository`, `PaymentsModule`, `app.routes.ts` y `app.routes.server.ts`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación + Verificadores + SQA).

---

## 2026-12-25 — [SPEC-019..022] Análisis de Requisitos del Módulo de Torneos (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1; PR #5 de UI/overflow ya mergeado en `87455f6`)
- **Spec / Diseño**: `docs/specs/SPEC-019-tournaments-schema-inscriptions-and-finance-charges/spec.md`, `docs/specs/SPEC-020-tournament-engine-stages-groups-brackets-and-byes/spec.md`, `docs/specs/SPEC-021-match-scoring-standings-and-auto-progression/spec.md`, `docs/specs/SPEC-022-frontend-tournaments-workspace-and-bracket-ui/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 4 fichas (`SPEC-019`..`SPEC-022`) en *Requisitos y Prototipos por Módulo* (`Módulo: Torneos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y actualizada la ficha maestra *Prototipo Torneos* (`TMN-4`) con las 6 decisiones confirmadas y enlaces nativos a las 4 specs.
  - **Git (`docs/specs/`)**: redactados los 4 contratos espejo `spec.md` con reglas de negocio, permisos RBAC y criterios de aceptación *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Alcance**: incluir carga de resultados (`Set`, tie-break, super tie-break, WO, retiro, `RecordStatusMatch`) y avance automático en llaves/tablas; diferir canchas (`PitchMatch`) y recálculo de `Stats` globales al bloque posterior de Partidos.
  - **Motor universal DAG**: fases encadenables en grafo acíclico dirigido con 3 modos independientes por fase (`AUTO`, `SEMI_MANUAL`, `MANUAL`). Plantillas día 1: Grupos Round-Robin (1/2 vueltas), Eliminación Directa (+ 3er puesto opcional), Consolación / Doble Eliminación, Sistema Suizo, Qualy → Cuadro Principal y Personalizado / Libre.
  - **Siembra, *Byes* y saltos de fase**: ranking base desde `PlayerTennisCategory.rankingPosition` (Dobles: suma/promedio o manual) con *override* total para *seeds*, *wildcards* y entradas directas a cualquier fase/ronda.
  - **Grupos y desempates**: 100% configurables por el organizador en `stageConfig` (`JSONB`): puntos, orden de desempates, H2H, resolución manual, cupos por grupo y mejores 2dos/3ros.
  - **Inscripciones e integración con Finanzas**: cargo **automático** vía `FinancesLedgerService` (`100%` en Singles; **50/50 exacto en centavos en Dobles**, centavo sobrante al Jugador 1, reemplazando `Charge_Participation_UQ` por `Charge_Participation_Account_UQ`); alerta visual **no bloqueante** para jugadores `Moroso`.
  - **UI y RBAC**: Workspace visual (`/backoffice/tournaments/:id`) con Mapa de Fases (Pipeline/DAG), Tablas/Matrices de Grupos y Árbol de Llaves **Bracket SVG** interactivo (zoom/pan). Nuevo permiso `tournaments:read_self` (26 permisos totales en `sql/insert-rbac.sql`) para vista **Mis Torneos** en solo lectura dentro de `/my-profile` para `PLAYER`.
- **Verificación y SQA**: 4/4 fichas creadas en Notion, ficha maestra `TMN-4` actualizada y 4/4 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-019`, `SPEC-020`, `SPEC-021` y `SPEC-022` antes de pasar a Equipo 2 (Diseño Técnico + ADR). (Nota menor: la propiedad `"Spec en Git"` en Notion sigue omitida al crear vía MCP por validación de nombre con espacios; la ruta exacta consta en el cuerpo de cada ficha.)

---

## 2026-12-25 — [UI-OVERFLOW] Corrección de Desbordamiento Visual y Responsivo en Frontend
- **Equipo / Fase**: Equipo 3 — Implementación Frontend (`front-tamanaco/`)
- **Rama / PR**: `feat/finances-ui-modals-ux`
- **Spec / Diseño**: Corrección visual sobre la unificación UI de `feat/finances-ui-modals-ux`
- **Cambios realizados**:
  - **Shell global y Auth** (`styles.css`, `backoffice-layout.css`, `backoffice-sidebar.css`, `backoffice-footer.css`, `auth-layout.css`, `auth-header.css`, `auth-footer.css`, `login.css`):
    - Aplicado `overflow-x: clip` en `html`, `body`, `.layout-container` y `.content` (sin `overflow-x: hidden`) para preservar `position: sticky` en `#sidebar` y evitar scrollbars horizontales/anidados.
    - Corregido `#sidebar.close` en escritorio (ocultando texto, `.user-btn`, chevron y submenús para centrar íconos) y la especificidad móvil `@media (max-width: 800px)` (`#sidebar, #sidebar.close`) para que la barra inferior ocupe `100%` y permita desplegar `.sub-menu.show` (`overflow: visible`); `#sidebar` en escritorio ahora usa `overflow-y: auto; flex-shrink: 0;`.
    - `auth-layout.css` y `login.css` migrados a flex-column eliminando el `min-height: calc(100vh - 122px)` rígido.
  - **Moléculas y módulo Jugadores** (`form-field.css`, `select-field.css`, `image-upload-field.css`, `player-create-form.css`, `create-players.css`, `manage-players.css`, `players-table.css`, `details-player.css`):
    - Añadido `:host { display: block; width: 100%; min-width: 0; max-width: 100%; }` y `min-width: 0; max-width: 100%;` en controles/selects (con `text-overflow: ellipsis`).
    - En `player-create-form.css`: `min-inline-size: 0` en `<fieldset class="form-section">`, `minmax(0, 1fr)` en `.form-layout`, definición de las clases faltantes `.grid-2` y `.grid-3`, y `.phone-grid` responsivo.
    - En `image-upload-field.css`: unificado hover/acento a índigo (`#eef2ff` / `--primary`) y contención `min-width: 0`.
    - En tablas/perfiles: `.search-box` flexible (`min-width: 0`), `overflow-wrap: anywhere` en `dd`/`li` y `.secondary-photo` fluida.
  - **Finanzas y Torneos** (`finance-modal.css`, `finances-nav.css`, `finances-player-table.css`, `manage-finances.css`, `account-details.css`, `manage-products.css`, `manage-payments.css`, `product-create-form.css`, `create-product.css`, `player-self-profile.css`, `manage-tournaments.css`):
    - Modales `FinanceModal` acotados con `min(..., 100%)` y `.modal-body` con `overflow-x: hidden; overflow-y: auto;`.
    - Contención `min-width: 0; max-width: 100%;` en contenedores, `<label>`, `<select>`, `<input>`, `.alloc-row` con `flex-wrap: wrap`, `minmax(min(Xpx, 100%), 1fr)` en todos los grids y `white-space: nowrap` en píldoras/montos.
- **Decisiones tomadas**: no extraer CSS global para silenciar los 3 warnings `anyComponentStyle` (`>4kB`, todos `<8kB`: `details-player.css` 4.33 kB, `backoffice-sidebar.css` 4.43 kB, `account-details.css` 6.16 kB) evitando colisiones de especificidad entre vistas.
- **Verificación y SQA**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration production` (exit 0, 3 rutas prerenderizadas; warning preexistente de bundle inicial 648.69 kB y 3 warnings de estilo `>4kB`/`<8kB`), Vitest **`12/12` suites, `34/34` tests PASSED**.
- **Pendientes / Bloqueos**: Pendiente revisión visual del usuario y confirmación para push + PR de `feat/finances-ui-modals-ux` hacia `dev`.

---

## 2026-12-25 — [UI-FINANCES] Modales y Mejora Visual UI/UX del Módulo de Finanzas
- **Equipo / Fase**: Equipo 3 — Implementación Frontend (`front-tamanaco/`)
- **Rama / PR**: `feat/finances-ui-modals-ux` (creada desde `dev`)
- **Spec / Diseño**: Evolución UX de `SPEC-018`
- **Cambios realizados**:
  - **Nuevos componentes y utilidades (`front-tamanaco/src/app/features/finances/`)**:
    - `components/finance-modal/`: modal reutilizable (`open`, `title`, `subtitle`, `size`, `closed`) con backdrop blur, animación suave, cierre por `Escape` o clic fuera.
    - `components/finances-nav/`: sub-navegación segmentada (`Cuentas corrientes`, `Productos`, `Historial de pagos`) con paleta oficial Club Tamanaco (`--deep-color`, `--btn-color`, `--background-color`).
    - `utils/finance-labels.util.ts`: etiquetas en español (`Pendiente`, `Abonado`, `Pagado`, `Anulado`, `Activa`, `Suspendida`, `Cerrada`), iniciales de avatar y porcentaje de progreso para cargos parciales.
  - **Modales in-place (sin redirecciones)**:
    - `ManageProducts`: **Nuevo producto** y **Editar** ahora abren `FinanceModal` con `ProductCreateForm` directamente sobre la tabla (rutas `/products/new` y `/:id/edit` siguen operativas como fallback).
    - `AccountDetails`: los formularios **Generar cargo**, **Registrar / Editar pago** y **Ajustar cuenta** pasaron a `FinanceModal`; se agregó cálculo en vivo de equivalente en `Bs.` cuando `badge === 'VES'` y resumen en vivo de imputación manual / saldo a favor.
    - `ManagePayments`: **Registrar pago** ahora abre `FinanceModal` con validación, guarda `isSubmitting` y preview en vivo en `Bs.`.
  - **Pulido visual**: paleta unificada Royal Navy/Blue en `ManageFinances` (KPIs con íconos SVG y hover), `FinancesPlayerTable` (avatar de iniciales, píldoras de saldo, punto indicador de estado), `AccountDetails` y `PlayerSelfProfile` (hero con gradiente, banner de salud financiera, etiquetas en español y barras de progreso).
  - **Unificación visual global (Auth, Layout, Jugadores y Torneos)**:
    - `styles.css`: tokens unificados Club Tamanaco (`--primary`, `--primary-hover`, `--text-main`, `--text-muted`, `--border-color`, `--bg-surface`, `--bg-app`, `--radius-sm/md`).
    - `backoffice-layout`, `backoffice-sidebar`, `backoffice-footer` (reemplazado scaffold `works!`), `auth-header` y `auth-footer` modernizados con estética cohesiva y responsiva.
    - `Login`: tarjeta responsiva con fondo radial suave, inputs con focus ring azul y botón primario con gradiente Royal Navy → Royal Blue.
    - `Players` (`ManagePlayers` con KPIs + RBAC `players:create`, `PlayersTable` con avatares/fotos + chips + acciones tintadas, `DetailsPlayer` con hero gradient + mini-tarjetas de estadísticas + enlace destacado a finanzas, `CreatePlayers`/`PlayerCreateForm`/`FormField`/`SelectField` sin acentos verdes heredados).
    - `Tournaments` (`TournamentsService` + `ManageTournaments` conectado a `GET /tournaments` eliminando restos rotos de plantilla `roles-section` / `/admin/roles/create`).
  - **Pruebas**: agregado `manage-products.spec.ts` verificando creación y edición vía modal.
- **Verificación y SQA**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration development` (0 errores, 0 warnings, 3 rutas prerenderizadas), Vitest **`12/12` suites, `34/34` tests PASSED**.
- **Pendientes / Bloqueos**: Pendiente revisión del usuario para abrir y mergear PR de `feat/finances-ui-modals-ux` hacia `dev`.

---

## 2026-12-25 — [SPEC-016..018] Implementación, Verificación Paralela y SQA en Verde (Módulo de Pagos / Finanzas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-016-018-payments-module` (commits trazados: `250ac64`, `96b54c0`, `c262d90`, `6d2345d`, `da4f649` + cierre documental)
- **Spec / Diseño**: `docs/specs/SPEC-016-.../{spec,design}.md`, `docs/specs/SPEC-017-.../{spec,design}.md`, `docs/specs/SPEC-018-.../{spec,design}.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`
- **Cambios realizados**:
  - **BD (`sql/` & Infra)**:
    - `sql/create.sql`: agregado `CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)` alineado 1:1 en `payment-method.entity.ts`.
    - `sql/insert-payment-methods.sql`: semilla idempotente (`Zelle`, `Pago Móvil`, `Efectivo USD`, `Transferencia Bancaria`).
    - `sql/insert-rbac.sql`: agregado permiso `payments:read_self` (total: **25 permisos**, asignado a `ADMIN` y `PLAYER`).
    - `.agents/scripts/init-test-db.js`: actualizado para ejecutar `sql/insert-payment-methods.sql` y comentario de cabecera sincronizado.
  - **Backend (`api-tamanaco/`)**:
    - `SPEC-016` (`96b54c0`): `money.util.ts` (centavos), `pg-error.util.ts`, `finance.interfaces.ts`, `finance-mapper.util.ts`, `FinancesLedgerService`, CRUD validado `Product` (`/products`) y `PaymentMethod` (`/payment-methods`) con guarda `409` anti-cascada, y `FinancesAccountsController` bajo `/finances` (`summary`, `my-account`, `accounts`, `accounts/player/:playerKey`, `accounts/:accountKey/available-participations`, `PATCH accounts/:accountKey`) sin colisión con `/accounts` RBAC.
    - `SPEC-017` (`c262d90`, `da4f649`): `ChargesController`/`ChargesService` (arco XOR `Product` con precio sobreescribible vs `Participation` 1:1 + validación de titularidad, auto-aplicación FIFO de saldo a favor, `PATCH`/`DELETE` atómicos) y refactor `PaymentsController`/`PaymentsService` (DTOs `class-validator`, `ParseIntPipe`, USD + `badge` + `bolivarExchange`, imputación híbrida manual/FIFO, `PATCH`/`DELETE` con reversión atómica, fallback `lastPaymentDate = createdAt` y transición automática `Al día` ↔ `Moroso`).
    - Endurecimiento (`da4f649`): mapeo PG `22003`→`400`, guardas contra `null` explícito en `Update*`, verificación de existencia dentro del lock en `remove`.
    - Pruebas Backend: 7 nuevas suites unitarias (`money.util`, `product`, `payment-method`, `finances-accounts`, `finances-ledger`, `charges`, `payments`) y nueva suite E2E `api-tamanaco/test/payments.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/`)**:
    - `SPEC-018` (`6d2345d`, `da4f649`): `finance.model.ts`, `FinancesService`, evolución de `AuthService`/`authGuard`/`guestGuard`/`playerSelfGuard`/`Login` para redirigir `PLAYER` a `/my-profile` (`RenderMode.Client`) manteniendo `/backoffice/**` bloqueado; deuda técnica resuelta en `FinancesPlayerTable` (`@angular/router`, `FlexRenderDirective`, `@empty` en filas); 4 vistas backoffice (`ManageFinances`, `AccountDetails`, `ManageProducts`/`CreateProduct`/`ProductCreateForm`, `ManagePayments`) en `app.routes.ts` (`permissionGuard`) y `BackofficeSidebar` (`STAFF` solo lectura, enlace desde `DetailsPlayer`); vista aislada `PlayerSelfProfile` con cargos pendientes y completados propios.
    - Pruebas Frontend Vitest: actualizadas `auth.service`, `login`, `auth.guard`, `backoffice-sidebar`; nuevas/actualizadas `finances.service`, `finances-player-table`, `player-self-profile`, `manage-finances`, `create-product`, `product-create-form`.
  - **Notion**: las 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) y *Prototipo Pagos* movidas a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: Ronda 1 (`DB: PASS`, `Backend: PASS`, `Frontend: FAIL` — 1 bloqueante de validación `key=0` en `chargeForm`) → corregido + endurecimiento (`da4f649`) → **Ronda 2: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)**.
  - **SQA Estático + Dinámico**: **`PASS` global (`Static: PASS`, `Dynamic: PASS`, `0` defectos)** — `nest build`: 0, `verify-schema-sync`: `38/38` tablas y `51/51` FKs (`0` errores), `tsc --noEmit`: 0, `ng build --configuration development`: 0 (3 rutas prerenderizadas, 0 warnings `NG8116`), Backend Jest `15/15` suites `73/73` tests, Frontend Vitest `11/11` suites `32/32` tests.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (`localhost:5433` cerrado), por lo que `test/payments.e2e-spec.ts` queda listo para correr en CI o al levantar `docker-compose.test.yml`. Para activar en **Neon dev**: aplicar `CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)`, ejecutar `sql/insert-payment-methods.sql` y re-ejecutar `sql/insert-rbac.sql` (para insertar `payments:read_self` y asignarlo a `ADMIN`/`PLAYER`).

---

## 2026-12-25 — [DESIGN-016..018] Diseño Técnico y ADR-0002 del Módulo de Pagos / Finanzas (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-016-finance-catalogs-seeds-and-accounts/design.md`, `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/design.md`, `docs/specs/SPEC-018-frontend-finances-and-player-charges/design.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`
- **Cambios realizados**:
  - **ADR-0002**: documentada la arquitectura del libro mayor financiero centralizado (`FinancesLedgerService` con `QueryRunner`, `pessimistic_write` sobre `Account`, aritmética en centavos `money.util.ts`, recálculo autoritativo de `Account.balance` y `PlayerStatus`, fallback `account.createdAt` para `lastPaymentDate NOT NULL`, prefijo `/finances` sin colisión con `/accounts` de RBAC y mapeo `pg-error.util.ts`).
  - **Diseño `SPEC-016`**: constraint `PaymentMethod_TypeMethod_UQ`, semilla idempotente `sql/insert-payment-methods.sql`, permiso `payments:read_self` en `sql/insert-rbac.sql` (25 permisos), actualización de `init-test-db.js`, CRUD validado de `Product`/`PaymentMethod` (con guarda `409` anti-cascada accidental) y `FinancesAccountsController` (`/finances/summary`, `/finances/my-account`, `/finances/accounts`, `/finances/accounts/player/:playerKey`, `/finances/accounts/:accountKey/available-participations`, `/finances/accounts/:accountKey`).
  - **Diseño `SPEC-017`**: `ChargesController`/`ChargesService` (arco XOR, precio sobreescribible, auto-aplicación FIFO de saldo a favor, cancelación/eliminación atómica) y refactor de `PaymentsController`/`PaymentsService` (`class-validator`, `ParseIntPipe`, imputación híbrida manual/FIFO, `PATCH`/`DELETE` con reversión atómica y recálculo de `Account`/`PlayerStatus`), más diagramas Mermaid de ambos flujos.
  - **Diseño `SPEC-018`**: rutas `/backoffice/finances/**` (`permissionGuard`, `STAFF` solo lectura) + `/my-profile` (`playerSelfGuard`, `RenderMode.Client`), evolución compatible de `AuthService`/`authGuard`/`guestGuard`/`Login` para `PLAYER` (con impacto explícito en `auth.service.spec.ts`, `login.spec.ts` y `auth.guard.spec.ts`), corrección de `FinancesPlayerTable`, componentes standalone con Signals, menú **Finanzas** en `BackofficeSidebar` y enlace desde `DetailsPlayer`.
  - **Specs & Notion**: Gate 1 marcado como aprobado en los 3 `spec.md`; las 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) y *Prototipo Pagos* actualizadas a `Pendiente Gate 2` en Notion.
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-016-018-payments-module`) desde `dev` con commits convencionales trazables por spec (`SPEC-016` → `SPEC-017` → `SPEC-018`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `sql/create.sql`, `sql/alter.sql`, `verify-schema-sync.js`, `init-test-db.js`, `auth.service.ts`, `auth.guard.ts`, `guest.guard.ts`, `permission.guard.ts` y `details-player.html`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-016..018] Análisis de Requisitos del Módulo de Pagos / Finanzas (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-016-finance-catalogs-seeds-and-accounts/spec.md`, `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/spec.md`, `docs/specs/SPEC-018-frontend-finances-and-player-charges/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y actualizada la ficha maestra *Prototipo Pagos* (`TMN-2`) con las decisiones confirmadas y enlaces a las 3 specs.
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` tras auditar `api-tamanaco/src/payments/`, `front-tamanaco/src/app/features/finances/` y `sql/create.sql`.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - Saldo y morosidad (**Opción A**): `balance = SUM(pagos) - SUM(cargos no cancelados)`; pasa a `Moroso` si `balance < -creditLimit` y vuelve a `Al día` si `balance >= -creditLimit`. `statusAccount`: `ACTIVE` | `SUSPENDED` | `CLOSED`.
  - Catálogo `Product` reutilizable con precio base (`productPrice`) **sobreescribible** en cada cargo (`chargeAmount > 0`) según cancha/club o marca; arco XOR `Product`/`Participation` (`UNIQUE` 1:1); estados de `Charge`: `PENDING`, `PARTIAL`, `PAID`, `CANCELLED`.
  - Imputación híbrida (**Opción A**): manual explícita (`allocations`) o **FIFO** automática; excedente queda como saldo a favor y se auto-aplica a cargos futuros; `PATCH`/`DELETE` de cargo o pago revierte atómicamente `PaymentAllocation` y recalcula `Charge`, `Account.balance` y `PlayerStatus`.
  - Moneda: `Account`/`Charge`/`Payment.paymentAmount` operan siempre en `USD`; `Payment.badge` representa la **divisa del pago** (`USD`, `VES`, `EUR`); `Payment.bolivarExchange` es la tasa ingresada por el `ADMIN`. Semilla SQL idempotente `sql/insert-payment-methods.sql` con `UNIQUE (typeMethod)`.
  - Pantallas y RBAC: 4 vistas en `/backoffice/finances/**` (`ADMIN` CRUD completo, `STAFF` solo lectura) bajo prefijo backend `/finances` (sin colisión con `/accounts` de RBAC), más permiso `payments:read_self` y vista de perfil propio `/my-profile` para `PLAYER` con sus cargos pendientes y completados.
- **Verificación y SQA**: 3/3 fichas creadas en Notion, ficha maestra `Prototipo Pagos` actualizada y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-016`, `SPEC-017` y `SPEC-018` antes de pasar a Equipo 2 (Diseño). (Nota menor: la propiedad de texto `Spec en Git` en Notion no pudo fijarse vía MCP por una validación de nombre con espacios; la ruta exacta quedó registrada en el cuerpo de cada ficha.)

---

## 2026-12-25 — [SPEC-013..015] Implementación, Verificación Paralela y SQA en Verde (RBAC Básico — Módulo Cuentas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-013-015-rbac-basic` (commits trazados por spec: `SPEC-013`, `SPEC-014`, `SPEC-015` + endurecimiento de verificadores y corrección SQA)
- **Spec / Diseño**: `docs/specs/SPEC-013-.../{spec,design}.md`, `docs/specs/SPEC-014-.../{spec,design}.md`, `docs/specs/SPEC-015-.../{spec,design}.md`, `docs/adr/0001-rbac-jwt-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/` & Infra)**:
    - `sql/create.sql`: agregados 3 constraints `UNIQUE` (`Profile_Email_UQ`, `Role_Name_UQ`, `Permission_Slug_UQ`) alineados 1:1 en TypeORM (`profile.entity.ts`, `role.entity.ts`, `permission.entity.ts`).
    - `sql/insert-rbac.sql`: semilla idempotente (`ON CONFLICT DO NOTHING`) con **3 roles iniciales** (`ADMIN`, `STAFF`, `PLAYER`), **24 permisos** por módulo y asignaciones `RolePermission` (24 para `ADMIN`, 15 para `STAFF`, 1 `players:read_self` para `PLAYER`).
    - `.agents/scripts/init-test-db.js`: actualizado para ejecutar `sql/insert-rbac.sql`; `.agents/workflows/verify_implementation.py`: parametrizado para leer `{design_path}` en los 3 verificadores.
  - **Backend (`api-tamanaco/`)**:
    - `SPEC-013` (`485a95d`): nuevo `AuthModule` con `bcryptjs`, `@nestjs/jwt` (`8h` configurable vía `JWT_EXPIRES_IN`, `JWT_SECRET` obligatorio), `AuthBootstrapService` idempotente leyendo `ADMIN_EMAIL`/`ADMIN_PASSWORD` desde `.env`, `POST /auth/login` (correo electrónico o cédula `IdentityDocument.docNumber`) y `GET /auth/me`; `AppModule` con SSL condicional por hostname (`localhost`/`127.0.0.1`); `api-tamanaco/.env.example`.
    - `SPEC-014` (`40d042c`, `944a155`, `b8342ef`): `JwtAuthGuard` y `PermissionsGuard` registrados globalmente (`APP_GUARD`), decoradores `@Public()`, `@RequirePermissions()`, `@RequireAnyPermission()` y `@CurrentUser()`; matriz de permisos aplicada a los **8 controladores existentes** (`players`, `payments`, `products`, `tournaments`, `tennis-categories`, `ranking`, `clubs`, `place`) con regla de autoservicio `players:read_self` en `GET /players/:id`; y `AccountsController`/`AccountsService` (`GET /accounts/profiles`, `GET /accounts/roles`, `POST /accounts/profiles` en modo Admin/Staff sin `Player` o activación de `Player` existente, `PUT /accounts/profiles/:id/roles` con protección anti-lockout).
    - Pruebas backend: `auth.service.spec.ts`, `auth-bootstrap.service.spec.ts`, `jwt-auth.guard.spec.ts`, `permissions.guard.spec.ts`, `accounts.service.spec.ts`, actualización de `players.controller.spec.ts`, actualización de `test/players.e2e-spec.ts` y nueva suite `test/auth-rbac.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/`)**:
    - `SPEC-015` (`5db8bd2`, `944a155`, `b8342ef`): `auth.model.ts`, `AuthService` con Signals y persistencia `localStorage` SSR-safe (`isPlatformBrowser`), `authInterceptor` funcional (match estricto de origen API, header `Bearer` y manejo `401` preservando `returnUrl`), guards `authGuard`/`authChildGuard`/`guestGuard`/`permissionGuard` protegiendo `/auth/login` y `/backoffice/**`, `Login` reactivo (**Correo o Cédula** + **Contraseña**, sanitización de `returnUrl`, bloqueo a `PLAYER`), `BackofficeSidebar` dinámico con nombre/rol real, logout funcional y visibilidad por permisos.
    - Pruebas frontend Vitest: `auth.service.spec.ts`, `auth.interceptor.spec.ts`, `auth.guard.spec.ts`, `login.spec.ts`, `backoffice-sidebar.spec.ts`.
  - **Notion**: las 3 fichas (`SPEC-013`, `SPEC-014`, `SPEC-015`) movidas a `Listo para Despliegue`.
- **Decisiones tomadas**: ADR-0001 aceptado (`bcryptjs` + `@nestjs/jwt` + `APP_GUARD` con revalidación en BD + `localStorage` SSR-safe); snapshot de cambios locales previos de `payments`/`finances` preservado en commit aislado `0512a5b` antes de los commits RBAC.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: **Ronda 1: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)** + endurecimiento aplicado sobre warnings no bloqueantes.
  - **SQA Estático + Dinámico**: Ronda 1 detectó 1 defecto en `accounts.service.ts:297` (línea sobrante de `hashPassword` en `updateProfileRoles`) → corregido (`b8342ef`) → **Ronda 2: `PASS` global (`Static: PASS`, `Dynamic: PASS`, `nest build`: 0, `verify-schema-sync`: 38/38 y 51/51, `tsc --noEmit`: 0, `ng build --configuration development`: 0 con 3 rutas prerenderizadas, Backend Jest `8/8` suites `45/45` tests, Frontend Vitest Auth `5/5` suites `19/19` tests)**.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (las suites E2E `test/auth-rbac.e2e-spec.ts` y `test/players.e2e-spec.ts` están listas para correr en CI o al levantar `docker-compose.test.yml`). Para activar en entorno dev (Neon): aplicar los 3 constraints `UNIQUE` y `sql/insert-rbac.sql`, y definir `JWT_SECRET`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `api-tamanaco/.env`.

---

## 2026-12-25 — [DESIGN-013..015] Diseño Técnico y ADR-0001 de RBAC Básico (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-013-.../design.md`, `docs/specs/SPEC-014-.../design.md`, `docs/specs/SPEC-015-.../design.md`, `docs/adr/0001-rbac-jwt-architecture.md`
- **Cambios realizados**:
  - **ADR-0001**: documentada la arquitectura JWT Bearer (`8h`) + `bcryptjs` + `APP_GUARD` *secure-by-default* con revalidación en BD + `sql/insert-rbac.sql` + bootstrap Admin desde `.env` + Angular 21 Signals SSR-safe.
  - **Diseño `SPEC-013`**: 3 constraints `UNIQUE` en `sql/create.sql` (`Profile.Email_EmailKey`, `Role.roleName`, `Permission.slug`), semilla idempotente `sql/insert-rbac.sql` (3 roles: `ADMIN`, `STAFF`, `PLAYER` + 24 permisos), actualización de `init-test-db.js` y `AppModule` SSL condicional para `localhost`, `AuthModule` con `POST /auth/login` (correo o cédula) y `GET /auth/me`.
  - **Diseño `SPEC-014`**: `JwtAuthGuard`, `PermissionsGuard`, `@Public()`, `@RequirePermissions()`, `@RequireAnyPermission()`, `@CurrentUser()`, matriz completa de permisos aplicada a los 8 controladores existentes + API `AccountsController` (`GET /accounts/profiles`, `GET /accounts/roles`, `POST /accounts/profiles` en modo Admin/Staff sin `Player` o activación de `Player`, `PUT /accounts/profiles/:id/roles` con protección anti-lockout).
  - **Diseño `SPEC-015`**: `AuthService` con Signals y `localStorage` SSR-safe, `authInterceptor`, `authGuard`/`guestGuard`/`permissionGuard`, `Login` reactivo (Correo o Cédula) con sanitización de `returnUrl` y bloqueo a `PLAYER`, y `BackofficeSidebar` dinámico con logout real y visibilidad por permisos.
  - **Notion**: las 3 fichas actualizadas a estado `Pendiente Gate 2`.
- **Decisiones tomadas**: ejecutar en 1 rama feature (`feature/SPEC-013-015-rbac-basic`) con commits convencionales trazables por spec (`SPEC-013` → `SPEC-014` → `SPEC-015`), seguido de Verificadores paralelos y SQA.
- **Verificación y SQA**: contratos verificados contra los 8 controladores actuales de `api-tamanaco`, `verify-schema-sync.js`, `app.routes.ts` y `backoffice-sidebar`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-013..015] Análisis de Requisitos de RBAC Básico (Módulo Cuentas — Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-013-rbac-schema-seeds-and-auth-backend/spec.md`, `docs/specs/SPEC-014-rbac-guards-permissions-and-accounts-api/spec.md`, `docs/specs/SPEC-015-frontend-auth-session-interceptor-and-guards/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-013`, `SPEC-014`, `SPEC-015`) en *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`).
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` con reglas de negocio, matriz de roles/permisos, vinculación `Profile ↔ Player` / Admin sin `Player` y criterios *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - Login por **correo electrónico** (`Email.address`) o **cédula** (`IdentityDocument.docNumber` para jugadores con `Profile` vinculado).
  - **3 roles iniciales**: `ADMIN` (acceso total + `backoffice:access`), `STAFF` (`backoffice:access`, CRUD operativo en jugadores/torneos/partidos y solo lectura en pagos/categorías, sin gestión de cuentas) y `PLAYER` (solo su propia información vía `players:read_self` y `GET /auth/me`, sin acceso al backoffice), sobre catálogo extensible de 24 permisos por módulo.
  - **JWT Access Token** (`Authorization: Bearer`, expiración `8h` configurable) almacenado en `localStorage` (SSR-safe), sin refresh token en esta fase.
  - Semilla SQL idempotente `sql/insert-rbac.sql` + **Bootstrap idempotente en NestJS** leyendo `ADMIN_EMAIL` / `ADMIN_PASSWORD` desde `.env` (sin secretos en Git).
  - Agregar 3 restricciones `UNIQUE` en `sql/create.sql`: `Profile(Email_EmailKey)`, `Role(roleName)` y `Permission(slug)`.
  - API de gestión de cuentas (`POST /accounts/profiles`, `GET /accounts/profiles`, `GET /accounts/roles`, `PUT /accounts/profiles/:id/roles`) incluida en Backend; pantalla CRUD de cuentas en Frontend diferida a una iteración posterior.
- **Verificación y SQA**: 3/3 fichas creadas en Notion y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-013`, `SPEC-014` y `SPEC-015` antes de pasar a Equipo 2 (Diseño).

---

## 2026-12-25 — [SPEC-001..012] Implementación, Verificación Paralela y SQA en Verde (Módulo Jugadores — 2 Bloques)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `fix/SPEC-001-012-players-fixes` (17 commits trazados, 1 por cada `SPEC-XXX` + dependencias `SYNC-001` + correcciones de Verificadores y SQA)
- **Spec / Diseño**: `docs/specs/DESIGN-BLOCK-1-players-backend.md`, `docs/specs/DESIGN-BLOCK-2-players-frontend.md`, `docs/specs/SPEC-001`..`SPEC-012`
- **Cambios realizados**:
  - **Bloque 1 Backend (`SPEC-001` a `SPEC-006`)**:
    - `SPEC-001` (`151fa24`): `PlayerTennisCategory` tipado con `rankingPosition: 0`, `lastUpdate: new Date()` y deduplicación.
    - `SPEC-002` (`01f9d7c`): creación atómica de `Account` (1:1) y `PlayerStatus` inicial (`Al día`) en `POST /players`.
    - `SPEC-003` (`7846830`, `d9acbf4`): clases DTO con `class-validator` (`@IsDate()` en `birthday`), `ValidationPipe` movido antes de `app.listen()` en `main.ts`, mapeo PG `23505`→`409` y `23503`/`23502`/`22P02`→`400`.
    - `SPEC-004` (`f68351b`, `d9acbf4`): `PATCH /players/:id` transaccional (`sex`, rechazo de `null` en campos `NOT NULL`, sincronización de relaciones preservando `rankingPosition` y retorno de `findById(id)`).
    - `SPEC-005` (`78284a8`): `DELETE /players/:id` devuelve `404` si no existe.
    - `SPEC-006` (`0ae5a17`): `GET /players/details` incluye `playerStatus.status` y `account`; `GET /players/:id` incluye `account`, `place.place.place` y `tennisCategory.ranking`.
  - **Bloque 2 Frontend (`SPEC-007` a `SPEC-012`)**:
    - `SPEC-011` (`f80fb03`, `f524b3d`): `Player` model alineado a relaciones reales del backend, `@empty` en bucle de filas de `PlayersTable`, `pageSize: 10`.
    - `SPEC-010` (`9413a79`): eliminado `import { Router } from 'express'`, `playersCount`/`clubsCount` únicos con `computed()`, estados de carga y error con reintento.
    - `SPEC-008` (`c0f293b`): `withComponentInputBinding()` en `app.config.ts` y carga real desde API en `DetailsPlayer`.
    - `SPEC-007` (`27da7dc`, `addb37a`): `DetailsPlayer` protegido contra `null`, foto real con avatar fallback y ficha completa (incluyendo jerarquía de ubicación y ranking).
    - `SPEC-009` (`c7627d1`, `addb37a`): acciones Editar/Eliminar conectadas (typo `"Elimar"` corregido), modo edición con precarga de cascadas en `CreatePlayers`/`PlayerCreateForm`, `Validators.required`+`maxLength` en `phones[*].areaCode` y eliminada ruta errónea `tournaments/new -> CreatePlayers`.
    - `SPEC-012` (`8044490`): `backoffice/**` con `RenderMode.Client` en `app.routes.server.ts` (`ng build` en verde).
  - **Pruebas y workflows**: calibrados `max_tokens` y `dev..HEAD` en `verify_implementation.py` y `run_sqa_pipeline.py`; agregadas suites `players.service.spec.ts`, `player.repository.spec.ts`, `players.controller.spec.ts` y `test/players.e2e-spec.ts` (`6bfdc23`).
  - **Notion**: las 12 fichas movidas a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: Ronda 1 detectó 4 bloqueantes (`@IsDate`, `null` en `PATCH`, `email.model.ts` unstaged, `areaCode` required) → corregidos → **Ronda 2: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`)**.
  - **SQA Estático + Dinámico**: Ronda 1 `Static: PASS`, `Dynamic: FAIL` (brechas de tests) → agregadas 3 suites + E2E → **Ronda 2: `PASS` global (`Static: PASS`, `Dynamic: PASS`, `3/3` suites, `19/19` tests, `nest build`: 0, `tsc`: 0, `ng build`: 0, `verify-schema-sync`: 38/38 y 51/51)**.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (pruebas E2E `test/players.e2e-spec.ts` listas para correr al levantar `docker-compose.test.yml` o en GitHub Actions CI). Siguiente paso acordado: plan de **RBAC básico**.

---

## 2026-12-25 — [DESIGN-BLOCK-1 & 2] Diseño Técnico de Corrección de Jugadores (`SPEC-001` a `SPEC-012`) — Pendiente Gate 2
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/DESIGN-BLOCK-1-players-backend.md` y `docs/specs/DESIGN-BLOCK-2-players-frontend.md`
- **Cambios realizados**:
  - **Diseño Bloque 1 (`SPEC-001..006`)**: flujo transaccional de `POST`/`PATCH /players`, DTOs `class-validator`, corrección de `ValidationPipe` antes de `app.listen()` en `main.ts`, mapeo `23505`→`409`/`23503`→`400`, alta automática de `Account` y `PlayerStatus`, `DELETE` con `404` y carga de `playerStatus`/`account`.
  - **Diseño Bloque 2 (`SPEC-007..012`)**: activación de `withComponentInputBinding()` en `app.config.ts`, alineación 1:1 de `Player` model, corrección de `@empty`/`pageSize`, `ManagePlayers` sin `express` y clubes únicos con `computed()`, `DetailsPlayer` completo sin crash, modo edición/eliminación y `RenderMode.Client` para `backoffice/**`.
  - **Notion**: las 12 fichas actualizadas a estado `Pendiente Gate 2`.
- **Decisiones tomadas**: ejecutar en 2 bloques ordenados (Backend → Frontend) manteniendo 1 commit convencional trazado por cada `SPEC-XXX`.
- **Verificación y SQA**: diseños verificados contra `main.ts`, `app.config.ts`, `sql/create.sql` y componentes actuales.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-001..012] Especificación individual por fallo del Módulo de Jugadores (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-001-.../spec.md` hasta `docs/specs/SPEC-012-.../spec.md` + fichas en Notion
- **Cambios realizados**:
  - **Notion**: creadas 12 fichas individuales (`SPEC-001` a `SPEC-012`) en la BD *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Estado: Pendiente Gate 1`) y vinculadas desde la ficha maestra de `Cuentas`.
  - **Git (`docs/specs/`)**: creados los 12 contratos técnicos espejo `spec.md` con objetivos, reglas de negocio, criterios *Given/When/Then*, alcance y enlaces a Notion.
- **Decisiones tomadas**: aislar 1 requisito por cada fallo (6 backend + 6 frontend) para canalizar y aislar pruebas/rollbacks de cada corrección; al terminar los 12 fixes, iniciar el plan de **RBAC básico**.
- **Verificación y SQA**: 12/12 fichas creadas en Notion y 12/12 archivos `spec.md` creados y enlazados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-001` a `SPEC-012` antes de pasar a Equipo 2 (Diseño).

---

## 2026-12-25 — [NOTION-001] Creación de Centro de Requisitos en Notion (5 Módulos) y Auditoría del Módulo de Jugadores
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos + Auditoría de Prototipo
- **Rama / PR**: `dev`
- **Spec / Diseño**: Centro Notion (`https://app.notion.com/p/44139948fd4481d8b4b1c749e1d315ff?pvs=204`)
- **Cambios realizados**:
  - **Notion**: creada página privada *Tamanaco Tennis Management — Centro de Requisitos*, base de datos inline *Requisitos y Prototipos por Módulo* (`Cuentas`, `Pagos`, `Categorías`, `Torneos`, `Partidos`), plantilla reutilizable *Plantilla de Requisito (Prototipo de Módulo)* y las 5 fichas iniciales de prototipo.
  - **Auditoría Módulo Jugadores (Back + Front)**: documentados 12 fallos concretos (6 backend, 6 frontend) en la ficha del prototipo de `Cuentas`.
  - **Contexto**: guardados los IDs/URLs de Notion y los 5 módulos funcionales en `docs/PROJECT_CONTEXT.md`.
- **Decisiones tomadas**: estructurar el producto en 5 prototipos funcionales (`Cuentas`, `Pagos`, `Categorías`, `Torneos`, `Partidos`) empezando por consolidar `Cuentas` (Jugadores + base de Administradores).
- **Verificación y SQA**: auditoría de código sobre `api-tamanaco/src/players/` y `front-tamanaco/src/app/features/players/`; páginas y base de datos creadas y verificadas en Notion.
- **Pendientes / Bloqueos**: definir con el usuario el alcance exacto de `SPEC-001` (Prototipo de Cuentas) para pasar Gate 1.

---

## 2026-12-25 — [SETUP-002] Arquitectura de 5 Equipos de Agentes SDLC, Contexto y Bitácora
- **Equipo / Fase**: Arquitectura / Setup de Agentes
- **Rama / PR**: `dev` (pendiente de commit)
- **Spec / Diseño**: Plan aprobado de arquitectura multi-agente en Antigravity
- **Cambios realizados**:
  - **Reglas jerárquicas**: creados `AGENTS.md`, `sql/AGENTS.md`, `api-tamanaco/AGENTS.md` y `front-tamanaco/AGENTS.md`.
  - **Memoria persistente y plantillas**: creados `docs/PROJECT_CONTEXT.md`, `docs/BITACORA.md`, `docs/specs/_TEMPLATE_SPEC.md`, `docs/specs/_TEMPLATE_DESIGN.md` y `docs/adr/_TEMPLATE_ADR.md`.
  - **Skills SDLC**: creadas las 7 skills en `.agents/skills/` (`orchestrator-sdlc`, `team-1-requirements`, `team-2-design`, `team-3-implement`, `team-3-verify`, `team-4-sqa`, `team-5-deploy`).
  - **Automatización y Workflows**: creados `.agents/scripts/verify-schema-sync.js`, `.agents/scripts/init-test-db.js`, `.agents/workflows/verify_implementation.py` y `.agents/workflows/run_sqa_pipeline.py`.
  - **Infraestructura SQA y CI**: creados `docker-compose.test.yml` y `.github/workflows/ci.yml`.
- **Decisiones tomadas**:
  - Arquitectura nativa del workspace (`.agents/` + `AGENTS.md`) + `run_workflow` Python para ciclos paralelos/autónomos.
  - Requisitos híbridos: Notion + `docs/specs/` en Git; plugins oficiales de Notion y GitHub instalados.
  - 3 Quality Gates humanos (Requisitos, Diseño, Despliegue); ciclo autónomo en Implementación ↔ Verificadores solo-lectura ↔ SQA.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: PASS (`38/38` tablas, `38/38` en `drop.sql`, `51/51` FKs, `0` errores).
  - `node --check .agents/scripts/init-test-db.js`: PASS.
  - Validación de frontmatter en las 7 skills (`.agents/skills/*/SKILL.md`) y tamaño de los 4 `AGENTS.md` (`1.6–2.4 KB`): PASS.
  - Validación sintáctica Python (`ast.parse`) de `verify_implementation.py` y `run_sqa_pipeline.py`: PASS.
  - Validación YAML de `docker-compose.test.yml` y `.github/workflows/ci.yml`: PASS.
- **Pendientes / Bloqueos**: configurar cuenta/workspace de Notion para la primera feature piloto.

---

## 2026-12-25 — [SYNC-001] Auditoría ER vs BD, Refactor DDL y Sincronización 1:1 (PostgreSQL + TypeORM + Angular)
- **Equipo / Fase**: Base de Datos + Implementación + Verificación
- **Rama / PR**: `dev`
- **Spec / Diseño**: Comparación contra `docs/tamanaco_er.pdf` y decisiones confirmadas con el usuario
- **Cambios realizados**:
  - **BD (`sql/create.sql`, `sql/alter.sql`)**:
    - Consolidado `sql/create.sql` + `sql/alter.sql` como fuente única de verdad.
    - Refactorizado `Email`: reemplazados `username`, `atSymbol`, `domainName` por `address VARCHAR(255) NOT NULL UNIQUE` y `Player_profileKey` nullable (soporta perfiles admin/staff sin jugador).
    - Estandarizadas PKs simples en tablas con clave subrogada (`PlayerTennisCategory`, `RecordStatusMatch`) y agregadas restricciones `UNIQUE` en pares de FK asociativos (`PlayerClub`, `PlayerDouble`, `StageParticipation`, `PaymentAllocation`, `PlayerTennisCategory`, `RolePermission`, `ProfileRole`).
    - Agregadas restricciones `UNIQUE` 1:1 en `Account.Player_profileKey`, `Profile.Player_profileKey`, `Stats.Player_profileKey`, `Stats.Participation_parKey` y `Charge.Participation_parKey`.
    - Agregados arcos exclusivos `CHECK` (XOR) en `Charge` (`Product` vs `Participation`) y `Stats` (`Player` vs `Participation`).
    - Centralizadas las 6 FKs inline de `StageParticipation`, `RolePermission` y `ProfileRole` dentro de `sql/alter.sql` (51 FKs totales).
    - Aplicados `drop.sql` → `create.sql` → `alter.sql` → `insert-place.sql` → `insert-status.sql` en Neon PostgreSQL con resincronización de secuencias.
  - **Backend (`api-tamanaco/`)**:
    - Creadas y registradas las 15 entidades TypeORM faltantes (`Account`, `Charge`, `PaymentAllocation`, `Pitch`, `Match`, `MatchStatus`, `RecordStatusMatch`, `Set`, `PlayerMatch`, `PitchMatch`, `Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`).
    - Sincronizadas las 23 entidades existentes y actualizados DTOs/servicios/repositorios afectados (`Email`, `Payment`, `Product`, `Player`, `Stats`).
  - **Frontend (`front-tamanaco/`)**:
    - Actualizados `email.model.ts`, `player.model.ts` y `player-create-form` para usar `address` (`type="email"`) y `place_placeKey` obligatorio.
- **Decisiones tomadas**:
  - Mantener `drop.sql` / `create.sql` / `alter.sql` / `insert-*.sql` en la versión actual (sin migraciones incrementales aún).
- **Verificación y SQA**:
  - `nest build`: PASS (0 errores).
  - Auditoría metadatos TypeORM vs DDL: **38/38 tablas**, **51/51 FKs**, **0 diferencias**.
  - `tsc -p tsconfig.app.json --noEmit` en `front-tamanaco`: PASS (0 errores).
  - Neon PostgreSQL verificado: 38 tablas, 51 FKs, 13 UNIQUE, 4 arcos CHECK, 363 lugares, 2 estados.
- **Pendientes / Bloqueos**: resolver deuda preexistente de prerenderizado SSR en rutas `:id` y corregir import de `Router` en `FinancesPlayerTable`.
