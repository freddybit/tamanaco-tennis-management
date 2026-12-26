# [SPEC-023] Exportación de Cargos y Pagos (CSV / Excel `.xlsx`) y Filtros Enriquecidos

- **Estado**: `En Implementación`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd44810f8397cc59f8f08d38?pvs=204
- **Rama objetivo**: `feature/SPEC-023-025-payments-exports-and-statement`

---

## 1. Problema y Objetivo
El módulo de Finanzas ya opera cargos, pagos, imputaciones (`PaymentAllocation`) y soporte de torneos Singles/Dobles (50/50) en backend (`SPEC-016`, `SPEC-017`, `SPEC-019`), pero:
1. No existen endpoints de exportación para conciliar o compartir listados de **Cargos** y **Pagos** fuera de la plataforma en formatos estándar (`CSV` y Excel `.xlsx`).
2. `GET /charges` no permite filtrar ni distinguir explícitamente si una inscripción corresponde a un torneo **Singles** (`100%`) o **Dobles (50/50)**.
3. Los filtros de fecha calendario (`YYYY-MM-DD`) requieren normalización inclusiva del día final (`23:59:59.999Z`) para evitar excluir registros creados durante la fecha límite.

El objetivo de `SPEC-023` es enriquecer los filtros/DTOs de cargos y proveer exportaciones seguras, precisas y filtrables de **Cargos** y **Pagos** en **CSV** y **Excel (`.xlsx`)** para el backoffice (`ADMIN` y `STAFF`).

## 2. Alcance
### Incluido (In Scope)
- **Enriquecimiento de filtros y DTO de Cargos (`GET /charges`)**:
  - Distinguir y exponer el origen legible del cargo: `Producto`, `Torneo Singles`, `Torneo Dobles (50/50)`.
  - Ampliar el filtro `origin` para aceptar `product`, `participation`, `singles` y `doubles` (manteniendo compatibilidad hacia atrás con `product` y `participation`).
  - Normalización inclusiva de fechas `fromDate` / `toDate`: cuando se envía formato calendario `YYYY-MM-DD`, interpretar `fromDate` desde `00:00:00.000Z` y `toDate` hasta `23:59:59.999Z`. Validar `fromDate <= toDate` (de lo contrario `400 Bad Request`).
  - Validar de forma estricta los query params de enums (`chargeStatus`, `origin`, `badge`, `format`).
- **Exportación de Cargos — `GET /charges/export?format=csv|xlsx` (`payments:read`)**:
  - Declarada **antes** de `@Get(':id')` en `ChargesController` para evitar colisión de rutas con `ParseIntPipe`.
  - Respeta exactamente los filtros activos: `accountKey`, `chargeStatus`, `origin`, `fromDate`, `toDate`.
  - Columnas:
    1. `ID Cargo`
    2. `Fecha`
    3. `Nro. Cuenta`
    4. `Jugador`
    5. `Cédula`
    6. `Origen` (`Producto` | `Torneo Singles` | `Torneo Dobles (50/50)`)
    7. `Concepto`
    8. `Monto (USD)`
    9. `Abonado (USD)`
    10. `Restante (USD)`
    11. `Estado` (`Pendiente` | `Abonado` | `Pagado` | `Anulado`)
    12. `Imputaciones (Resumen)`
  - En formato `.xlsx`:
    - Hoja principal **`Cargos`** con fila final de **Totales** (`Monto`, `Abonado`, `Restante`) excluyendo los cargos `Anulado` (`CANCELLED`) del neto.
    - Hoja secundaria **`Resumen`** con fecha/hora de emisión, filtros aplicados y conteo de filas (incluyendo desglose de cargos activos vs anulados).
- **Exportación de Pagos — `GET /payments/export?format=csv|xlsx` (`payments:read`)**:
  - Declarada **antes** de `@Get(':id')` en `PaymentsController` para evitar colisión de rutas con `ParseIntPipe`.
  - Respeta exactamente los filtros activos: `accountKey`, `paymentMethodKey`, `badge`, `fromDate`, `toDate`.
  - Columnas de la hoja/archivo principal:
    1. `ID Pago`
    2. `Fecha`
    3. `Nro. Cuenta`
    4. `Jugador`
    5. `Cédula`
    6. `Monto (USD)`
    7. `Divisa (badge)`
    8. `Tasa (Bs/USD)`
    9. `Equivalente (Bs.)` (calculado `paymentAmount * bolivarExchange` en centavos cuando `badge === 'VES'`; vacío/`N/A` en otras divisas)
    10. `Método de Pago`
    11. `Imputado (USD)`
    12. `Saldo a Favor (USD)`
    13. `Emisor`
    14. `Receptor`
    15. `Imputaciones (Resumen)` (lista legible `Cargo #X (Concepto): $Y.YY`)
  - En formato `.xlsx`:
    - Hoja principal **`Pagos`** con fila final de **Totales** (`Monto USD`, `Imputado USD`, `Saldo a Favor USD`).
    - Segunda hoja **`Detalle de Imputaciones`** con 1 fila por cada `PaymentAllocation`: `ID Pago`, `Fecha Pago`, `Jugador`, `ID Cargo`, `Concepto Cargo`, `Monto Imputado (USD)`.
- **Seguridad y robustez de generación**:
  - **CSV**: codificación **UTF-8 con BOM (`\uFEFF`)** para apertura correcta en Excel, escape RFC-4180 (comillas, comas, saltos de línea) y neutralización contra *CSV Formula Injection* (valores de texto que comiencen con `=`, `+`, `-`, `@`, `\t`, `\r` deben prefijarse con `'`).
  - **Headers HTTP**: `Content-Type` apropiado (`text/csv; charset=utf-8` o `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`), `Content-Disposition: attachment; filename="<nombre-sanitizado>.<ext>"` y `Cache-Control: no-store`.
  - **Límite máximo**: **10.000 filas** por exportación. Si el conjunto filtrado supera el límite, responder `400 Bad Request` con mensaje claro solicitando acotar filtros.
  - **0 resultados**: retornar HTTP `200 OK` con un archivo válido que contenga todos los encabezados (y en `.xlsx` las hojas correspondientes sin filas de datos).

### Excluido (Out of Scope)
- Nuevos permisos RBAC en `sql/insert-rbac.sql` (se reutiliza `payments:read`).
- Exportación en PDF para listados masivos globales de Cargos/Pagos (PDF aplica únicamente al Estado de Cuenta individual en `SPEC-024`).
- Estado de cuenta propio del jugador y aislamiento anti-IDOR de `/finances/my-account/statement/**` (cubierto en `SPEC-024`).
- Cambios en Angular UI (cubierto en `SPEC-025`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Consultar `GET /charges`, `GET /payments` y exportar `CSV`/`.xlsx` (`payments:read`) | Límite 10.000 filas por exportación |
| `STAFF` | Consultar `GET /charges`, `GET /payments` y exportar `CSV`/`.xlsx` (`payments:read`) | Sin acceso a mutaciones (`POST`/`PATCH`/`DELETE`) |
| `PLAYER` | Sin acceso a listados ni exportaciones globales | `403 Forbidden` en `GET /charges`, `GET /charges/export`, `GET /payments`, `GET /payments/export` |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN` o `STAFF`, quiero exportar cargos filtrados por jugador, estado, origen (`Producto` / `Torneo Singles` / `Torneo Dobles (50/50)`) y fechas en CSV o Excel `.xlsx`, para realizar conciliaciones y auditorías contables.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero exportar pagos filtrados por jugador, método, divisa y fechas en CSV o Excel `.xlsx` incluyendo tasa de cambio, equivalente en `Bs.` y el desglose de imputaciones (`PaymentAllocation`), para reportar la recaudación real del club.
- **HU-3**: Como responsable de seguridad, quiero que los CSV neutralicen fórmulas peligrosas y que los usuarios `PLAYER` reciban `403 Forbidden` al intentar exportar datos globales.

## 5. Reglas de Negocio
1. **RN-1 (Reutilización RBAC)**: Todos los endpoints de este spec reutilizan `payments:read` (`ADMIN` y `STAFF`). No se modifica `sql/insert-rbac.sql` (se mantienen los 26 permisos).
2. **RN-2 (Origen exacto del cargo)**:
   - `product_productKey != null` → `Producto`.
   - `participation_parKey != null` y `participation.double_doubleKey == null` → `Torneo Singles`.
   - `participation_parKey != null` y `participation.double_doubleKey != null` → `Torneo Dobles (50/50)`.
3. **RN-3 (Totales netos sin anulados)**: En la fila de totales de Excel de Cargos, los cargos con `chargeStatus === 'CANCELLED'` (`Anulado`) se muestran en la tabla pero **no** suman al total neto de monto, abonado ni restante.
4. **RN-4 (Moneda, tasa y equivalente en Bs.)**: Todo cálculo monetario usa aritmética en centavos (`money.util.ts`). `Equivalente (Bs.)` se calcula solo cuando `badge === 'VES'` (`paymentAmount * bolivarExchange`, redondeado a 2 decimales).
5. **RN-5 (Integridad de `format` y filtros)**: `format` acepta únicamente `'csv'` o `'xlsx'` (omitido o inválido → `400 Bad Request`). Fechas inválidas o `fromDate > toDate` → `400 Bad Request`.
6. **RN-6 (Límite operativo de 10.000 filas)**: Se valida antes de construir el archivo en memoria; si supera `10.000` registros (en la consulta principal de cargos o pagos), responde `400 Bad Request`.
7. **RN-7 (Comportamiento con 0 resultados)**: Nunca devuelve `404` ni archivo vacío de 0 bytes; devuelve HTTP `200` con encabezados completos.
8. **RN-8 (Seguridad CSV y nombres de archivo)**: BOM UTF-8, escape RFC-4180, mitigación contra *CSV Formula Injection* en campos de texto (no corromper números negativos legítimos si son columnas numéricas) y nombres de archivo sanitizados con fecha de emisión (p. ej. `cargos-tamanaco-YYYY-MM-DD.csv`).

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Exportación CSV de cargos con filtros activos incluyendo Dobles 50/50
- **Given** existen cargos de tipo `Producto`, `Torneo Singles` y `Torneo Dobles (50/50)` en distintas fechas y estados.
- **When** un `ADMIN` solicita `GET /charges/export?format=csv&origin=doubles&fromDate=2026-12-01&toDate=2026-12-31`.
- **Then** responde `200 OK` con `text/csv; charset=utf-8` (BOM UTF-8), conteniendo únicamente los cargos de Dobles 50/50 dentro del rango inclusivo y todas las columnas definidas con origen `Torneo Dobles (50/50)`.

### Escenario 2: Exportación Excel `.xlsx` de cargos con totales excluyendo anulados
- **Given** existen 2 cargos activos (`$40.00` y `$20.00`) y 1 cargo `CANCELLED` (`$50.00`).
- **When** un `ADMIN` solicita `GET /charges/export?format=xlsx`.
- **Then** responde `200 OK` con un `.xlsx` válido que contiene la hoja `Cargos` (con los 3 cargos y fila de totales sumando `$60.00`, excluyendo el anulado) y la hoja `Resumen` con filtros aplicados y fecha de emisión.

### Escenario 3: Exportación Excel `.xlsx` de pagos con `VES`, tasa y hoja de imputaciones
- **Given** un pago de `$50.00` (`badge: 'VES'`, `bolivarExchange: 52.50`) imputado a 2 cargos (`$20.00` y `$30.00`).
- **When** un `ADMIN` solicita `GET /payments/export?format=xlsx&badge=VES`.
- **Then** responde `200 OK` con un `.xlsx` válido cuya hoja `Pagos` muestra `Monto (USD) = 50.00`, `Divisa = VES`, `Tasa = 52.50`, `Equivalente (Bs.) = 2625.00` y resumen legible de imputaciones, y cuya hoja `Detalle de Imputaciones` contiene las 2 filas exactas de `PaymentAllocation`.

### Escenario 4: Exportación con 0 resultados devuelve encabezados
- **Given** ningún cargo o pago cumple el filtro enviado.
- **When** se solicita `GET /charges/export?format=csv&fromDate=2020-01-01&toDate=2020-01-02` (o `format=xlsx`).
- **Then** responde `200 OK` con un archivo válido que contiene la fila de encabezados y 0 filas de datos.

### Escenario 5: Límite de 10.000 filas excedido
- **Given** una consulta filtrada que produciría `> 10.000` registros.
- **When** se solicita `GET /charges/export` o `GET /payments/export`.
- **Then** responde `400 Bad Request` indicando que se superó el máximo de 10.000 filas y que deben acotarse los filtros.

### Escenario 6: Neutralización contra CSV Formula Injection
- **Given** un pago cuyo `transmitter` o un producto cuya descripción comienza con `=CMD|...`, `+1+1`, `-2+3` o `@SUM(...)`.
- **When** se exporta en formato `csv`.
- **Then** la celda de texto exportada queda prefijada con apóstrofe (`'=CMD|...`) y escapada según RFC-4180 para impedir ejecución de fórmulas en hojas de cálculo.

### Escenario 7: Acceso RBAC (`STAFF` permitido, `PLAYER` bloqueado)
- **Given** un usuario `STAFF` (`payments:read`) y un usuario `PLAYER` (`payments:read_self` únicamente).
- **When** ambos invocan `GET /charges/export?format=csv` y `GET /payments/export?format=xlsx`.
- **Then** `STAFF` recibe `200 OK` y `PLAYER` recibe `403 Forbidden` en todos los casos.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios (se reutilizan las 39 tablas y 26 permisos existentes).
- **Backend (`api-tamanaco/`)**:
  - Dependencia de generación `.xlsx` (se definirá en Equipo 2 — Diseño, p. ej. `exceljs`).
  - `src/payments/repositories/charge.repository.ts` y `payment.repository.ts` (relaciones `participation.double`, filtro `singles`/`doubles`, rango inclusivo y conteo/límite `10.000`).
  - `src/payments/interfaces/finance.interfaces.ts` y `src/payments/utils/finance-mapper.util.ts` (campo/etiqueta de origen `Producto`/`Torneo Singles`/`Torneo Dobles (50/50)`).
  - Nuevo servicio/helper de exportación CSV/XLSX (reutilizable por `SPEC-024` para CSV).
  - `src/payments/controllers/charges.controller.ts` y `payments.controller.ts` (`@Get('export')` antes de `@Get(':id')`).
  - Pruebas unitarias y E2E en `test/payments.e2e-spec.ts`.
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-025`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (formatos CSV + `.xlsx`, columnas, hoja `Detalle de Imputaciones`, origen Singles/Dobles 50/50, reutilización de `payments:read`, límite de 10.000 filas y encabezados con 0 resultados).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd44810f8397cc59f8f08d38?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
