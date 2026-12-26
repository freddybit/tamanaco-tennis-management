# [SPEC-024] Estado de Cuenta Propio del Jugador (JSON / PDF / CSV) y Aislamiento Anti-IDOR

- **Estado**: `En Implementación`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481efbad6e79427531926?pvs=204
- **Rama objetivo**: `feature/SPEC-023-025-payments-exports-and-statement`

---

## 1. Problema y Objetivo
Actualmente `GET /finances/my-account` entrega un resumen básico para `/my-profile`, pero presenta brechas importantes para funcionar como un estado de cuenta real del jugador:
1. Omite los cargos anulados (`CANCELLED`) en lugar de mostrarlos claramente marcados fuera del adeudo.
2. No entrega una línea de tiempo unificada de **movimientos cronológicos con saldo corrido** (`openingBalance`, `runningBalance`, `closingBalance`).
3. No admite filtro opcional por rango de fechas ni permite descargar el estado de cuenta en **PDF** o **CSV**.
4. Tampoco existe todavía una suite explícita de pruebas unitarias y E2E **anti-IDOR** que certifique que un usuario `PLAYER` jamás puede consultar ni exportar información financiera de terceros o acceder a rutas administrativas.

El objetivo de `SPEC-024` es ofrecer el estado de cuenta completo (JSON, PDF y CSV) para el propio jugador y para backoffice, garantizando por diseño y por pruebas un **aislamiento estricto anti-IDOR**.

## 2. Alcance
### Incluido (In Scope)
- **Compatibilidad hacia atrás**: mantener operativo y sin cambios disruptivos `GET /finances/my-account` (`payments:read_self` | `payments:read`).
- **Nuevo endpoint `GET /finances/my-account/statement` (`payments:read_self` | `payments:read`)**:
  - Acepta únicamente query params opcionales de fecha (`fromDate`, `toDate`).
  - Deriva `playerKey` y `accountKey` **exclusivamente** de `@CurrentUser()`.
  - Retorna:
    - `player`: datos del jugador titular (`fullName`, `docType`, `docNumber`, `clubs`).
    - `account`: `accountNumber`, `statusAccount`, `balance`, `creditLimit`, `availableCredit`, `currency`, `lastPaymentDate`, `lastChargeDate`.
    - `delinquencyStatus`: `'Al día'` | `'Moroso'`.
    - `period`: `{ fromDate, toDate, openingBalance, closingBalance, totalChargesInPeriod, totalPaymentsInPeriod }` (con `openingBalance` y `closingBalance` exactos en centavos).
    - `totalPending`: suma de `balanceRemaining` de cargos abiertos (`PENDING` / `PARTIAL`).
    - `charges`: cargos del periodo (incluyendo `PENDING`, `PARTIAL`, `PAID` y `CANCELLED` claramente marcado y excluido del adeudo) con origen `Producto` / `Torneo Singles` / `Torneo Dobles (50/50)`.
    - `payments`: pagos aplicados del periodo con monto USD, divisa (`badge`), tasa (`bolivarExchange`), equivalente en `Bs.` cuando `badge === 'VES'`, método, emisor/receptor, imputaciones y saldo a favor.
    - `movements`: línea de tiempo cronológica ascendente (`fecha`, `tipo` Cargo/Pago/Cargo Anulado, `referencia`, `concepto`, `origen`, `debitoUsd`, `creditoUsd`, `runningBalance`, `estado`).
- **Nuevo endpoint `GET /finances/my-account/statement/export?format=pdf|csv` (`payments:read_self` | `payments:read`)**:
  - Acepta únicamente `format` (`pdf` | `csv`), `fromDate?`, `toDate?`.
  - Deriva `playerKey` y `accountKey` **exclusivamente** de `@CurrentUser()`.
  - Genera:
    - **PDF** institucional del Club Tamanaco: encabezado con datos del club, fecha de emisión, período consultado, datos del jugador/cuenta, tarjetas/bloque resumen (Saldo actual, Total pendiente, Límite de crédito, Crédito disponible, Estado `Al día`/`Moroso`, Saldo inicial/cierre del período), tabla de movimientos con saldo corrido, detalle de cargos (anulados marcados claramente) y pagos aplicados (incl. divisa, tasa y equivalente `Bs.` si `VES`), y pie de página con numeración.
    - **CSV** seguro (UTF-8 con BOM, RFC-4180, mitigación contra *CSV Formula Injection*) con los movimientos del período, saldo inicial, saldo corrido, débitos, créditos y estado.
- **Nuevo endpoint Backoffice `GET /finances/accounts/:accountKey/statement/export?format=pdf|csv` (`payments:read`)**:
  - Permite a `ADMIN` y `STAFF` descargar exactamente el mismo PDF/CSV del estado de cuenta de cualquier jugador/cuenta (reutilizando la misma lógica de generación).
- **Suite obligatoria de seguridad Anti-IDOR**:
  - Pruebas unitarias en `finances-accounts.service.spec.ts` / controlador verificando derivación exclusiva desde `@CurrentUser()` y rechazo de parámetros no autorizados / accesos cruzados.
  - Pruebas E2E en `test/payments.e2e-spec.ts` (Jugador A vs Jugador B + `ADMIN` + `STAFF`) verificando toda la matriz de aislamiento.

### Excluido (Out of Scope)
- Modificaciones en el esquema SQL o nuevos permisos RBAC (se mantienen 39 tablas y 26 permisos).
- Exportación masiva global de Cargos y Pagos en CSV/Excel (cubierta en `SPEC-023`).
- Pantallas Angular (cubiertas en `SPEC-025`).
- Envío automático de estados de cuenta por correo electrónico.

## 3. Regla de Seguridad Crítica — Anti-IDOR (Innegociable)
1. **Derivación exclusiva de identidad**: En `/finances/my-account`, `/finances/my-account/statement` y `/finances/my-account/statement/export`, el backend **siempre** obtiene `playerKey` únicamente desde `@CurrentUser()` (token JWT revalidado contra BD por `JwtAuthGuard`), y busca la `Account` asociada a ese `playerKey`.
2. **Prohibición de parámetros de terceros en endpoints `*_self`**: Ningún endpoint bajo `/finances/my-account/**` acepta `playerKey`, `accountKey`, `profileKey` o `accountNumber` por query, route param ni body. Si un cliente intenta inyectarlos (p. ej. `?playerKey=999` o `?accountKey=2`), el controlador debe **rechazarlos con `400 Bad Request`** (o lista blanca estricta que impida su uso — Equipo 2 definirá la estrategia exacta junto con el `ValidationPipe` global `forbidNonWhitelisted`/`whitelist`) y **nunca** consultar ni devolver datos de otra cuenta.
3. **Matriz obligatoria de bloqueo `403 Forbidden` para `PLAYER`**:
   | Endpoint | `PLAYER` | `STAFF` | `ADMIN` |
   | :--- | :---: | :---: | :---: |
   | `GET /finances/my-account` | `200` (propia) | `404` (si sin jugador) / `200` | `404` (si sin jugador) / `200` |
   | `GET /finances/my-account/statement` | `200` (propia) | `404` / `200` | `404` / `200` |
   | `GET /finances/my-account/statement/export?format=pdf\|csv` | `200` (propia) | `404` / `200` | `404` / `200` |
   | `GET /finances/summary` | **`403 Forbidden`** | `200` | `200` |
   | `GET /finances/accounts` | **`403 Forbidden`** | `200` | `200` |
   | `GET /finances/accounts/:accountKey` | **`403 Forbidden`** | `200` | `200` |
   | `GET /finances/accounts/:accountKey/statement/export` | **`403 Forbidden`** | `200` | `200` |
   | `GET /finances/accounts/player/:otherPlayerKey` | **`403 Forbidden`** | `200` | `200` |
   | `GET /charges`, `GET /charges/:id`, `GET /charges/export` | **`403 Forbidden`** | `200` | `200` |
   | `GET /payments`, `GET /payments/:id`, `GET /payments/export` | **`403 Forbidden`** | `200` | `200` |

## 4. Historias de Usuario
- **HU-1**: Como `PLAYER`, quiero consultar mi estado de cuenta completo (saldo, límite de crédito, crédito disponible, estado `Al día`/`Moroso`, cargos incluyendo anulados, pagos aplicados y movimientos cronológicos con saldo corrido), pudiendo filtrar por fechas, para llevar control claro de mis pagos en el Club Tamanaco.
- **HU-2**: Como `PLAYER`, quiero descargar mi estado de cuenta en **PDF** o **CSV** desde `/my-profile` para conservar un comprobante personal.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero descargar el estado de cuenta en PDF o CSV de cualquier jugador desde el backoffice.
- **HU-4**: Como responsable de seguridad, quiero garantías verificadas por pruebas unitarias y E2E de que ningún `PLAYER` puede ver ni exportar datos financieros de otro jugador.

## 5. Reglas de Negocio
1. **RN-1 (Reutilización RBAC)**: Se reutilizan `payments:read_self` y `payments:read`. Sin cambios en `sql/insert-rbac.sql`.
2. **RN-2 (Aritmética exacta del saldo corrido)**:
   - Todos los cálculos (`openingBalance`, `runningBalance`, `closingBalance`, `totalChargesInPeriod`, `totalPaymentsInPeriod`) se ejecutan en centavos (`money.util.ts`).
   - Los cargos `CANCELLED` (`Anulado`) aparecen en la lista de cargos y movimientos como referencia visual (`debitoUsd = 0` efectivo para el saldo) y **no** afectan `openingBalance`, `runningBalance`, `closingBalance` ni `totalPending`.
   - Si no hay filtro de fechas, `openingBalance = 0` y `closingBalance = Account.balance`.
   - Si hay filtro `fromDate` / `toDate`, `openingBalance` suma los pagos menos cargos no cancelados estrictamente anteriores a `fromDate` (inclusive al inicio del día), y `closingBalance` coincide con `openingBalance + totalPaymentsInPeriod - totalChargesInPeriod`.
3. **RN-3 (Inclusión de origen Dobles 50/50)**: Cada cargo en el JSON, PDF y CSV distingue `Producto`, `Torneo Singles` o `Torneo Dobles (50/50)`.
4. **RN-4 (Transparencia de divisa y tasa)**: Los pagos reflejan `paymentAmount` (USD), `badge`, `bolivarExchange` y `vesEquivalent` cuando `badge === 'VES'`.
5. **RN-5 (Orden de rutas)**: Las rutas estáticas `/finances/my-account/statement` y `/finances/my-account/statement/export` no deben colisionar con `/finances/accounts/:accountKey`.
6. **RN-6 (Validación de fechas y formato)**: `format` debe ser `'pdf'` o `'csv'` (si no → `400 Bad Request`). Fechas inválidas o `fromDate > toDate` → `400 Bad Request`.
7. **RN-7 (Usuario sin jugador vinculado)**: Si un usuario autenticado no tiene `playerKey` vinculado (p. ej. `ADMIN` puro sin ficha `Player`), los endpoints `my-account/**` responden `404 Not Found`.
8. **RN-8 (Headers seguros en descarga)**: `Content-Disposition: attachment`, `Cache-Control: no-store` y nombre de archivo sanitizado (sin caracteres peligrosos).
9. **RN-9 (Límite de 10.000 movimientos en exportación)**: Si el rango excede `10.000` filas de movimientos en CSV/PDF, responde `400 Bad Request` solicitando acotar el período.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Consulta propia completa con movimientos y saldo corrido
- **Given** un `PLAYER` A con un cargo `Torneo Dobles (50/50)` de `$25.00` (día 1), un pago de `$15.00` (día 5) y un cargo `CANCELLED` de `$40.00` (día 6).
- **When** solicita `GET /finances/my-account/statement`.
- **Then** responde `200 OK` con `openingBalance = 0`, `closingBalance = -10.00`, `totalPending = 10.00`, los 3 cargos (el anulado marcado como `CANCELLED` sin afectar saldo) y los movimientos con `runningBalance`: `-25.00`, `-10.00`, `-10.00`.

### Escenario 2: Filtro por rango de fechas calcula saldo inicial y de cierre
- **Given** un `PLAYER` A con movimientos en noviembre (`+$100.00` pago, `-$60.00` cargo) y en diciembre (`-$20.00` cargo).
- **When** solicita `GET /finances/my-account/statement?fromDate=2026-12-01&toDate=2026-12-31`.
- **Then** `period.openingBalance = 40.00`, `totalChargesInPeriod = 20.00`, `totalPaymentsInPeriod = 0.00`, `period.closingBalance = 20.00` y solo se listan los movimientos de diciembre.

### Escenario 3: Descarga propia en PDF y CSV
- **Given** un `PLAYER` A autenticado.
- **When** solicita `GET /finances/my-account/statement/export?format=pdf` y `format=csv`.
- **Then** ambas devuelven `200 OK` con `Content-Disposition: attachment`, `Cache-Control: no-store`, el PDF comienza con `%PDF-` e incluye únicamente los datos del Jugador A, y el CSV incluye BOM UTF-8 y solo movimientos del Jugador A.

### Escenario 4: Descarga de estado de cuenta desde Backoffice (`ADMIN` y `STAFF`)
- **Given** un `ADMIN` o `STAFF` con permiso `payments:read`.
- **When** solicita `GET /finances/accounts/:accountKey/statement/export?format=pdf` (o `csv`).
- **Then** responde `200 OK` con el estado de cuenta de la cuenta indicada.

### Escenario 5: Anti-IDOR — Intento de acceso cruzado de `PLAYER` A hacia datos de `PLAYER` B
- **Given** dos jugadores autenticados `PLAYER` A (`playerKey = 1`, `accountKey = 1`) y `PLAYER` B (`playerKey = 2`, `accountKey = 2`).
- **When** `PLAYER` A invoca `GET /finances/accounts/2`, `GET /finances/accounts/2/statement/export?format=pdf`, `GET /finances/accounts/player/2`, `GET /charges?accountKey=2`, `GET /charges/export?format=csv`, `GET /payments?accountKey=2`, `GET /payments/export?format=xlsx`, `GET /finances/summary` y `GET /finances/accounts`.
- **Then** **todas** las respuestas son `403 Forbidden` y no se filtra ningún dato de `PLAYER` B.

### Escenario 6: Anti-IDOR — Intento de inyección de `playerKey` o `accountKey` en rutas `my-account/**`
- **Given** `PLAYER` A autenticado (`playerKey = 1`).
- **When** solicita `GET /finances/my-account/statement?playerKey=2` o `GET /finances/my-account/statement/export?format=csv&accountKey=2`.
- **Then** nunca devuelve datos de `PLAYER` B (rechaza con `400 Bad Request` o fuerza estrictamente la identidad de `@CurrentUser()`; el comportamiento exacto se fija en Equipo 2 y se cubre en E2E).

### Escenario 7: Usuario sin `playerKey` vinculado
- **Given** un usuario `ADMIN` sin ficha `Player` asociada (`playerKey === null`).
- **When** solicita `GET /finances/my-account/statement` o `GET /finances/my-account/statement/export?format=pdf`.
- **Then** responde `404 Not Found` con mensaje claro.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**:
  - Dependencia de generación PDF (se definirá en Equipo 2 — Diseño, p. ej. `pdfkit`).
  - `src/payments/interfaces/finance.interfaces.ts` (`PlayerAccountStatementDto`, `AccountMovementDto`, `StatementPeriodSummaryDto`).
  - `src/payments/services/finances-accounts.service.ts` (construcción de movimientos cronológicos con saldo corrido, `openingBalance`/`closingBalance`, compatibilidad con `getMyAccount`).
  - Servicio/utilidad de exportación PDF/CSV reutilizando el helper CSV seguro de `SPEC-023`.
  - `src/payments/controllers/finances-accounts.controller.ts` (nuevas rutas `my-account/statement`, `my-account/statement/export`, `accounts/:accountKey/statement/export`).
  - Pruebas unitarias (`finances-accounts.service.spec.ts`, `finances-accounts.controller.spec.ts`) y E2E anti-IDOR en `test/payments.e2e-spec.ts`.
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-025`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (PDF + CSV, cargos anulados visibles y marcados, movimientos cronológicos con saldo corrido, filtro opcional de fechas, reutilización de `payments:read_self` y `payments:read`, regla estricta anti-IDOR).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481efbad6e79427531926?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
