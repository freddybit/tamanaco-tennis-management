# [DESIGN-025] Diseño Técnico — Historial Global de Cargos, Exportaciones Backoffice y Estado de Cuenta en `/my-profile`

- **Spec asociado**: `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`

---

## 1. Arquitectura General y Flujo
Todos los componentes nuevos y modificados son **standalone** con **Signals** (`signal`, `computed`, `input`), `inject()` y `ReactiveFormsModule`. Las descargas de archivos (`CSV`, `.xlsx`, `PDF`) se ejecutan exclusivamente vía `HttpClient` (`responseType: 'blob'`, `observe: 'response'`) para reutilizar el header `Authorization: Bearer` inyectado por `authInterceptor`.

```mermaid
flowchart LR
    subgraph Backoffice["Backoffice (payments:read)"]
        Nav["FinancesNav (4 tabs)"]
        MC["ManageCharges (/backoffice/finances/charges)"]
        MP["ManagePayments (/backoffice/finances/payments)"]
        AD["AccountDetails (/backoffice/finances/accounts/:accountKey)"]
    end
    subgraph Self["Autoservicio (payments:read_self)"]
        PSP["PlayerSelfProfile (/my-profile)"]
    end
    Svc["FinancesService (HttpClient)"]
    Int["authInterceptor (Bearer JWT)"]
    Util["download-blob.util.ts (SSR-safe)"]
    API["NestJS API (SPEC-023 / SPEC-024)"]

    Nav --> MC
    Nav --> MP
    MC --> Svc
    MP --> Svc
    AD --> Svc
    PSP --> Svc
    Svc --> Int --> API
    Svc --> Util
```

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios (capa Frontend).

## 3. Contratos de API Backend (`api-tamanaco/`)
Consume los endpoints definidos en `DESIGN-023` y `DESIGN-024`:
- `GET /charges`, `GET /charges/export?format=csv|xlsx`
- `GET /payments`, `GET /payments/export?format=csv|xlsx`
- `GET /finances/my-account/statement`, `GET /finances/my-account/statement/export?format=pdf|csv`
- `GET /finances/accounts/:accountKey/statement/export?format=pdf|csv`

## 4. Diseño Frontend (`front-tamanaco/`)
### Rutas y Navegación
- **`src/app/core/app.routes.ts`**: agregar bajo `backoffice.children` (junto a `finances`):
  ```ts
  {
    path: 'finances/charges',
    component: ManageCharges,
    canActivate: [permissionGuard],
    data: { permissions: ['payments:read'] },
  }
  ```
- **`src/app/core/app.routes.server.ts`**: sin cambios necesarios (`backoffice/**` y `my-profile` ya usan `RenderMode.Client`).
- **`src/app/features/finances/components/finances-nav/finances-nav.html`**: agregar la 4ta pestaña **Historial de cargos** (`routerLink="/backoffice/finances/charges"`).
- **`src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.html`**: agregar ítem `Historial de cargos` (`routerLink="/backoffice/finances/charges"`) dentro del submenú **Finanzas**.

### Modelos, Servicios y Utilidades
1. **`src/app/shared/models/finance.model.ts`**:
   - Añadir `ChargeOriginType = 'product' | 'tournament_singles' | 'tournament_doubles'`.
   - Añadir `ChargeOriginFilter = 'product' | 'participation' | 'singles' | 'doubles'`.
   - Ampliar `ChargeDetail` con campos opcionales retrocompatibles: `originType?`, `originLabel?`, `isDoublesSplit?`, `accountNumber?`.
   - Ampliar `PaymentDetail` con `vesEquivalent?: number | null`, `accountNumber?: number`.
   - Añadir `ChargeFilterParams`, `PaymentFilterParams`, `StatementFilterParams`.
   - Añadir `AccountMovement`, `StatementPeriodSummary`, `PlayerAccountStatement`.
2. **`src/app/features/finances/services/finances.service.ts`**:
   - `getCharges(filters?: ChargeFilterParams): Observable<ChargeDetail[]>`
   - `exportCharges(format: 'csv' | 'xlsx', filters?: ChargeFilterParams): Observable<HttpResponse<Blob>>`
   - `exportPayments(format: 'csv' | 'xlsx', filters?: PaymentFilterParams): Observable<HttpResponse<Blob>>`
   - `getMyStatement(filters?: StatementFilterParams): Observable<PlayerAccountStatement>`
   - `exportMyStatement(format: 'pdf' | 'csv', filters?: StatementFilterParams): Observable<HttpResponse<Blob>>`
   - `exportAccountStatement(accountKey: number, format: 'pdf' | 'csv', filters?: StatementFilterParams): Observable<HttpResponse<Blob>>`
   - Todas las descargas usan `{ params, responseType: 'blob', observe: 'response' }` y un helper interno para omitir claves vacías/`undefined`.
3. **`src/app/features/finances/utils/download-blob.util.ts`** *(nuevo)*:
   - `parseContentDispositionFilename(header: string | null, fallback: string): string` (soporta `filename="..."` y `filename*=UTF-8''...`, sanitizando caracteres peligrosos).
   - `triggerBlobDownload(response: HttpResponse<Blob>, fallbackFilename: string): boolean` (verifica `typeof window !== 'undefined' && typeof document !== 'undefined'` — SSR-safe; crea object URL temporal, hace clic en `<a>` efímero y revoca URL con `URL.revokeObjectURL`).
   - `extractBlobErrorMessage(err: unknown, fallback: string): Promise<string>` (si `err.error instanceof Blob`, lee `.text()` e intenta parsear JSON `.message` para mostrar el motivo real del backend, p. ej. `> 10.000 filas`).
4. **`src/app/features/finances/utils/finance-labels.util.ts`**:
   - Añadir `chargeOriginLabel(charge)` (fallback a `Producto`/`Inscripción` si faltara `originLabel`) y `movementTypeLabel(type)`.

### Componentes y Presupuestos CSS (`< 8 kB` máximo)
1. **Nueva página `src/app/features/finances/pages/manage-charges/manage-charges.{ts,html,css,spec.ts}`**:
   - `<app-finances-nav />`, encabezado con botones **Exportar CSV** y **Exportar Excel** (`isExporting` signal).
   - Filtros `ReactiveFormsModule`: `accountKey` (select con jugadores/cuentas), `chargeStatus` (`Todos`, `PENDING`, `PARTIAL`, `PAID`, `CANCELLED`), `origin` (`Todos`, `product`, `singles`, `doubles`), `fromDate`, `toDate`, **Filtrar** y **Limpiar**.
   - `appliedFilters` signal: guarda el último filtro efectivamente aplicado para que los botones de exportar siempre coincidan con la tabla visible (o actualiza al filtrar).
   - Resumen compacto (Total cargos filtrados, Total activo USD, Total abonado USD, Restante USD excluyendo `CANCELLED`).
   - Tabla responsiva (`overflow-x: auto`): Fecha, Cuenta/Jugador (`routerLink` a `/backoffice/finances/accounts/:accountKey`), Origen (badge visual `Producto`, `Torneo Singles`, `Torneo Dobles (50/50)`), Concepto, Monto USD, Abonado, Restante, Estado (`Pendiente`/`Abonado`/`Pagado`/`Anulado`) e Imputaciones resumidas.
   - Estados `loading`, `empty`, `error` y `exportError`. **Sin** botones de mutación (solo consulta y exportación; `STAFF` y `ADMIN` ven lo mismo aquí; las mutaciones siguen en `AccountDetails`).
   - CSS objetivo `< 4.5 kB`.
2. **Modificación `src/app/features/finances/pages/manage-payments/`**:
   - Agregar `accountKey: new FormControl('', { nonNullable: true })` en `filterForm` y `<select>` de jugador/cuenta en la barra de filtros (reutilizando `accounts()` ya cargado).
   - Agregar botones **Exportar CSV** y **Exportar Excel** con señal `isExporting` y banner `errorMessage`.
   - Mostrar `Equivalente Bs.` inline bajo la tasa cuando `p.badge === 'VES'` y `p.vesEquivalent`.
   - CSS actual `4.32 kB` → mantener `< 5.5 kB`.
3. **Modificación `src/app/features/finances/pages/account-details/`**:
   - Agregar barra compacta de exportación en la tarjeta resumen (`Descargar Estado PDF`, `Descargar Estado CSV`, más botones discretos `Exportar cargos (.xlsx)` / `Exportar pagos (.xlsx)` fijando `accountKey`).
   - Señal `isExporting` compartida y manejo de `extractBlobErrorMessage`.
   - **Cuidado de presupuesto CSS**: `account-details.css` mide actualmente `7.37 kB` (límite de error `8 kB`). Compactar reglas repetidas o reutilizar `.btn-secondary` / `.actions-bar` para mantenerlo estrictamente **`< 7.8 kB`**.
4. **Ampliación `src/app/features/finances/pages/player-self-profile/` (`/my-profile`)**:
   - Reemplazar la carga inicial `getMyAccount()` por `getMyStatement(filters)` (sin enviar nunca `playerKey` ni `accountKey`).
   - Resumen KPI ampliado: Nro. de Cuenta, Saldo Actual (USD), Total Pendiente (USD), Límite de Crédito (USD), **Crédito Disponible (USD)**.
   - Barra de filtro por rango de fechas (`fromDate`, `toDate`, **Aplicar**, **Limpiar**) + botones **Descargar PDF** y **Descargar CSV** (`isExporting`).
   - Banner contextual de período cuando hay filtro activo (`Saldo inicial`, `Cargos del período`, `Pagos del período`, `Saldo de cierre`).
   - 4 pestañas:
     1. **Movimientos** (`activeTab() === 'movements'`, por defecto): tabla cronológica con Fecha, Tipo/Referencia, Concepto, Origen/Método, Débito (USD), Crédito (USD), Saldo Corrido (USD) y Estado. Cargos anulados con etiqueta `Anulado` y nota `(no afecta saldo)`.
     2. **Cargos** (`activeTab() === 'charges'`): todos los cargos del período con subfiltro visual (`Todos` | `Pendientes` | `Pagados` | `Anulados`), barra de progreso en parciales y badge de origen (`Producto` / `Torneo Singles` / `Torneo Dobles (50/50)`).
     3. **Pagos aplicados** (`activeTab() === 'payments'`): fecha, método, monto USD, divisa (`badge`), tasa (`bolivarExchange`), equivalente en `Bs.` si `VES`, imputaciones detalladas y saldo a favor.
     4. **Mis Torneos** (`activeTab() === 'tournaments'`): se conserva intacta la carga diferida y `<app-bracket-tree-svg [readOnly]="true" />`.
   - CSS actual `4.83 kB` → mantener **`< 7.0 kB`**.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration production` (0 errores, ningún CSS `> 8 kB`, 0 imports de `express`), `git diff` limpio.
- **Unitarias (Vitest)**:
  - `download-blob.util.spec.ts`: parsing de `Content-Disposition` (con/sin comillas, `filename*=UTF-8''`), fallback sanitizado y decodificación de error JSON dentro de `Blob`.
  - `finances.service.spec.ts`: verifica URLs y `HttpParams` de `getCharges`, `exportCharges`, `exportPayments`, `getMyStatement`, `exportMyStatement` (verificando ausencia de `playerKey`/`accountKey`) y `exportAccountStatement` (`responseType: 'blob'`).
  - `manage-charges.spec.ts`: carga inicial, filtrado por `origin=doubles`, sincronía filtro ↔ exportación CSV/XLSX, manejo de error `Blob` y estado `isExporting`.
  - `manage-payments.spec.ts`: filtro por `accountKey` + `badge=VES` y llamada a `exportPayments`.
  - `player-self-profile.spec.ts`: render de KPIs (incl. crédito disponible), filtro de fechas con `openingBalance`/`closingBalance`, pestañas Movimientos / Cargos (incl. `Anulado`) / Pagos aplicados / Mis Torneos sin regresión, descarga PDF/CSV sin parámetros de terceros.
- **UI E2E (Equipo 4)**:
  - Verificar navegación a `/backoffice/finances/charges` como `ADMIN` y `STAFF` (solo lectura + exportación), y redirección/bloqueo de `PLAYER` intentando acceder a `/backoffice/finances/charges`.
  - Verificar `/my-profile` para `PLAYER`: visualización de movimientos, cargos anulados, pagos y disparo de descargas.

## 6. Checklist de Aprobación (Gate 2)
- [ ] Alineado con `docs/PROJECT_CONTEXT.md`, `ADR-0004` y `front-tamanaco/AGENTS.md`.
- [ ] Contratos Angular ↔ API consistentes, SSR-safe (`RenderMode.Client`) y presupuesto CSS `< 8 kB`.
- [x] **Aprobado por el usuario (Gate 2)**.
