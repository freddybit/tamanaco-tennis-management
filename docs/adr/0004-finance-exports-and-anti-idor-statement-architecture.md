# ADR-0004: Arquitectura de Exportaciones Financieras Server-Side y Estado de Cuenta Anti-IDOR

- **Fecha**: 2026-12-26
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/`, `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/`, `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/`

## Contexto
El módulo de Finanzas del Club Tamanaco requiere incorporar:
1. Exportación filtrable de **Cargos** y **Pagos** en backoffice (**CSV** y **Excel `.xlsx`**), distinguiendo inscripciones `Torneo Singles` vs `Torneo Dobles (50/50)`, incluyendo divisa (`badge`), tasa (`bolivarExchange`), equivalente en `Bs.` cuando `badge === 'VES'` y el detalle de imputaciones (`PaymentAllocation`).
2. Un **estado de cuenta propio completo** (`/my-profile`) y descargable en **PDF** y **CSV** (tanto por el propio jugador como por backoffice en `AccountDetails`), con movimientos cronológicos, saldo corrido (`openingBalance`/`runningBalance`/`closingBalance`) y cargos anulados (`CANCELLED`) visibles sin afectar el saldo.
3. **Aislamiento estricto anti-IDOR**: un usuario `PLAYER` jamás puede consultar ni exportar información financiera de terceros o acceder a rutas administrativas.

Actualmente ni `api-tamanaco/package.json` ni `front-tamanaco/package.json` incluyen librerías de Excel/PDF; el bundle inicial de Angular está en ~`760 kB` (con presupuestos estrictos `maximumError` de `8 kB` por hoja de estilo de componente); `api-tamanaco/src/main.ts` tiene `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` y CORS para `http://localhost:4200` sin `exposedHeaders`.

## Opciones Consideradas
1. **Opción A — Generación server-side en NestJS (`exceljs` + `pdfkit` + helper nativo `csv.util.ts`) + Anti-IDOR en doble capa + descargas `Blob` autenticadas**:
   - *Ventajas*:
     - Reutiliza directamente la aritmética entera en centavos (`money.util.ts`) y los mappers del backend (`finance-mapper.util.ts`), garantizando una sola fuente de verdad entre JSON, CSV, `.xlsx` y PDF.
     - Ejecuta autenticación (`JwtAuthGuard`), autorización (`PermissionsGuard`) y derivación exclusiva de `@CurrentUser()` **antes** de consultar o serializar un solo byte.
     - Mantiene liviano el bundle de Angular (cero librerías pesadas de Excel/PDF en el cliente) y no exige Chromium/Puppeteer en contenedores PaaS.
     - El helper CSV nativo controla de forma determinista el BOM UTF-8 (`\uFEFF`), escape RFC-4180 y la mitigación contra *CSV Formula Injection*.
   - *Desventajas*:
     - Agrega 2 dependencias runtime (`exceljs`, `pdfkit`) y 1 de tipos (`@types/pdfkit`) en `api-tamanaco`.
     - Requiere exponer `Content-Disposition` en CORS para que el navegador lea el nombre de archivo sugerido.
2. **Opción B — Generación client-side en Angular (`xlsx` / `jsPDF`)**:
   - *Ventajas*: Sin carga de CPU ni memoria en la API para renderizar documentos.
   - *Desventajas*: Incrementa significativamente el tamaño del bundle Angular, duplica lógica de cálculo/saldos corridos/equivalentes `Bs.` entre backend y frontend, complica el límite unificado de 10.000 filas y dificulta el control de auditoría/seguridad centralizado.
3. **Opción C — Renderizado HTML → PDF con Puppeteer / Playwright**:
   - *Ventajas*: Maquetación visual basada en CSS estándar.
   - *Desventajas*: Alto consumo de RAM, imágenes Docker muy pesadas y fragilidad en entornos PaaS económicos (Render/Railway/Cloud Run).

## Decisión
Se adopta la **Opción A**:
1. **Librerías server-side**:
   - `exceljs` para `.xlsx` multi-hoja (`Cargos` + `Resumen`; `Pagos` + `Detalle de Imputaciones`).
   - `pdfkit` (+ `@types/pdfkit` en `devDependencies`) para PDF institucional del Club Tamanaco.
   - Helper nativo `api-tamanaco/src/payments/utils/csv.util.ts` para CSV con UTF-8 BOM (`\uFEFF`), escape RFC-4180 y neutralización contra *CSV Formula Injection* (valores de **texto** que comiencen en `=`, `+`, `-`, `@`, `\t`, `\r` se prefijan con `'`, preservando intactos los números negativos en columnas numéricas).
2. **Aislamiento Anti-IDOR en doble capa (Defense-in-Depth)**:
   - **Capa 1 (`ValidationPipe` global `whitelist: true, forbidNonWhitelisted: true`)**: todos los endpoints bajo `/finances/my-account/**` usan DTOs de query cerrados (`SelfAccountQueryDto` vacío, `StatementQueryDto` con solo `fromDate`/`toDate`, `StatementExportQueryDto` con solo `format`/`fromDate`/`toDate`). Cualquier intento de inyectar `?playerKey=`, `?accountKey=`, `?profileKey=` o `?accountNumber=` es rechazado con **`400 Bad Request`** antes de llegar al servicio.
   - **Capa 2 (RBAC + derivación exclusiva)**: todas las rutas administrativas (`/finances/summary`, `/finances/accounts`, `/finances/accounts/:accountKey`, `/finances/accounts/:accountKey/statement/export`, `/charges/**`, `/payments/**`) exigen `@RequirePermissions('payments:read')` (`PLAYER` → `403 Forbidden`); `GET /finances/accounts/player/:playerKey` valida `user.playerKey === playerKey` cuando no hay `payments:read`; y `getMyAccount`/`getMyStatement`/`exportMyStatement` derivan `user.playerKey` **exclusivamente** de `@CurrentUser()`.
3. **Protección de memoria y UX de borde**:
   - Límite máximo `MAX_EXPORT_ROWS = 10_000` verificado antes de generar el archivo (`countByFilters(filters)` en repositorios; conteo de movimientos en estado de cuenta). Si se supera → `400 Bad Request`.
   - Con `0` resultados → HTTP `200 OK` con archivo válido y encabezados (y en PDF, cabecera institucional, resumen y mensaje explícito de sin movimientos).
4. **Normalización inclusiva de fechas (`date-range.util.ts`)**:
   - Fechas calendario `YYYY-MM-DD`: `fromDate` → `00:00:00.000Z`, `toDate` → `23:59:59.999Z`; valida calendario real (p. ej. rechaza `2026-02-31`) y `fromDate <= toDate`.
5. **Descargas autenticadas en Angular + CORS `exposedHeaders`**:
   - Añadir `exposedHeaders: ['Content-Disposition']` en `app.enableCors(...)` de `api-tamanaco/src/main.ts`.
   - Angular usa `HttpClient.get(..., { params, responseType: 'blob', observe: 'response' })` pasando por `authInterceptor` (`Authorization: Bearer`); nunca `<a href>`, `window.open` ni token en query string.
   - Helper SSR-safe `download-blob.util.ts` con decodificación de errores JSON encapsulados dentro de un `Blob`.
6. **Presupuesto CSS en Angular (`< 8 kB` máximo)**:
   - `account-details.css` está actualmente en `7.37 kB` y `player-self-profile.css` en `4.83 kB`. En Equipo 3 se reutilizarán clases existentes y se compactarán estilos para no superar el límite de `8 kB` (`maximumError`) en `ng build --configuration production`.

## Consecuencias
- **Positivas**:
  - Una única fuente de verdad contable (centavos exactos) entre API JSON, CSV, `.xlsx` y PDF.
  - Garantía verificable anti-IDOR en dos capas independientes (DTO whitelist + RBAC/@CurrentUser).
  - Bundle frontend ligero y despliegue PaaS simple sin navegadores headless.
  - Reutilización directa de `csv.util.ts`, `date-range.util.ts` y `FinancesExportService` para futuras mejoras (incluyendo `SPEC-026` multi-divisa).
- **Negativas / Trade-offs**:
  - El diseño visual del PDF se define de forma programática con `pdfkit` en lugar de plantillas HTML/CSS.
  - El CORS en `main.ts` debe mantenerse alineado con `exposedHeaders: ['Content-Disposition']` en producción.
- **Acciones requeridas**:
  - Instalar `exceljs` y `pdfkit` (`+ @types/pdfkit`) en `api-tamanaco/` durante Equipo 3.
  - Agregar `exposedHeaders: ['Content-Disposition']` en `api-tamanaco/src/main.ts`.
  - Agregar suite E2E explícita anti-IDOR (`PLAYER A` vs `PLAYER B` + `ADMIN` + `STAFF`) en `api-tamanaco/test/payments.e2e-spec.ts`.
  - No requiere cambios en `sql/` (39 tablas, 56 FKs, 26 permisos).
