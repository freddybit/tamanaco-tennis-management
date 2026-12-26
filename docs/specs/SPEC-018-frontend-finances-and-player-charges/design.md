# [DESIGN-018] Diseño Técnico — Módulo de Finanzas Backoffice (`ADMIN`/`STAFF`) y Cargos Propios en Perfil de Jugador

- **Spec asociado**: `docs/specs/SPEC-018-frontend-finances-and-player-charges/spec.md`
- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`

---

## 1. Arquitectura General y Flujo
```mermaid
flowchart TD
    Login["/auth/login (Login)"]
    GuardBO["authGuard + permissionGuard"]
    GuardSelf["playerSelfGuard"]
    BO["/backoffice/finances/** (ADMIN / STAFF)"]
    F1["ManageFinances (KPIs + FinancesPlayerTable)"]
    F2["AccountDetails (Cargos, Pagos, Ajustes)"]
    F3["ManageProducts / CreateProduct"]
    F4["ManagePayments (Historial global)"]
    Self["/my-profile (PlayerSelfProfile — PLAYER)"]
    Svc["FinancesService (HttpClient)"]
    API["api-tamanaco (/finances, /products, /payment-methods, /charges, /payments)"]

    Login -->|"backoffice:access"| GuardBO --> BO
    Login -->|"players:read_self o payments:read_self"| GuardSelf --> Self
    BO --> F1 & F2 & F3 & F4
    F1 & F2 & F3 & F4 & Self --> Svc --> API
```

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios en BD ni en `api-tamanaco` (consume íntegramente los contratos de `SPEC-016` y `SPEC-017`).

## 3. Contratos de API Backend Consumidos
- `GET /finances/summary`, `GET /finances/accounts`, `GET /finances/accounts/:accountKey`, `GET /finances/accounts/:accountKey/available-participations`, `PATCH /finances/accounts/:accountKey`.
- `GET /finances/my-account` (exclusivamente en `PlayerSelfProfile`).
- CRUD `/products` y `GET /payment-methods`.
- CRUD `/charges` y `/payments`.

## 4. Diseño Frontend (`front-tamanaco/`)
### Rutas (`src/app/core/app.routes.ts` y `src/app/core/app.routes.server.ts`)
| Ruta | Componente | Guard | Permisos requeridos | `RenderMode` |
| :--- | :--- | :--- | :--- | :--- |
| `/my-profile` | `PlayerSelfProfile` | `playerSelfGuard` | `players:read_self` o `payments:read_self` (+ `playerKey != null`) | `RenderMode.Client` |
| `/backoffice/finances` | `ManageFinances` | `authGuard` + `permissionGuard` | `payments:read` | `RenderMode.Client` |
| `/backoffice/finances/accounts/:accountKey` | `AccountDetails` | `authGuard` + `permissionGuard` | `payments:read` | `RenderMode.Client` |
| `/backoffice/finances/products` | `ManageProducts` | `authGuard` + `permissionGuard` | `payments:read` | `RenderMode.Client` |
| `/backoffice/finances/products/new` | `CreateProduct` | `authGuard` + `permissionGuard` | `payments:create` | `RenderMode.Client` |
| `/backoffice/finances/products/:id/edit` | `CreateProduct` | `authGuard` + `permissionGuard` | `payments:update` | `RenderMode.Client` |
| `/backoffice/finances/payments` | `ManagePayments` | `authGuard` + `permissionGuard` | `payments:read` | `RenderMode.Client` |

- En `app.routes.server.ts`, agregar `{ path: 'my-profile', renderMode: RenderMode.Client }` antes de `{ path: '**', renderMode: RenderMode.Prerender }`.

### Evolución de Autenticación y Guards (compatible con `SPEC-015`)
- **`AuthService` (`src/app/features/auth/services/auth.service.ts`)**:
  - Nueva constante `SELF_PROFILE_PERMISSIONS = ['players:read_self', 'payments:read_self']`.
  - Nuevo `computed`: `readonly canAccessSelfProfile = computed(() => this.permissions().some((p) => SELF_PROFILE_PERMISSIONS.includes(p)) && this._currentUser()?.playerKey != null)`.
  - En `login()`: persistir token y `_currentUser` si `hasBackofficeAccess || hasSelfProfileAccess`; en caso contrario ejecutar `clearSession()`.
- **`authGuard` / `authChildGuard` (`src/app/core/guards/auth.guard.ts`)**:
  - Si `authenticated && authService.canAccessBackoffice()` → `true`.
  - Si `authenticated && !authService.canAccessBackoffice() && authService.canAccessSelfProfile()` → `router.createUrlTree(['/my-profile'])` (**sin** limpiar sesión).
  - Si no autenticado o sin ninguno → `authService.clearSession()` + `router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } })`.
- **`guestGuard` (`src/app/core/guards/guest.guard.ts`)**:
  - Si `authenticated && canAccessBackoffice()` → `/backoffice/players`.
  - Si `authenticated && canAccessSelfProfile()` → `/my-profile`.
- **Nuevo `playerSelfGuard` (`src/app/core/guards/player-self.guard.ts`)**:
  - En SSR (`!isPlatformBrowser`), retorna `false`.
  - Llama `ensureSession()`; si `authenticated && canAccessSelfProfile()` → `true`; si `authenticated && canAccessBackoffice()` → `/backoffice/players`; si no → `clearSession()` + `/auth/login`.
- **`Login` (`src/app/features/auth/pages/login/login.ts`)**:
  - Tras login exitoso: si `canAccessBackoffice` → `getSafeReturnUrl()`; else si `canAccessSelfProfile` → `/my-profile`; else → mensaje `"Tu cuenta no tiene permisos para acceder al panel administrativo."`.

### Modelos y Servicio HTTP
- **`src/app/shared/models/finance.model.ts`**:
  - Tipos: `AccountStatus`, `DelinquencyStatus`, `ChargeStatus`, `CurrencyBadge` (`'USD' | 'VES' | 'EUR'`).
  - Interfaces: `ProductItem`, `CreateProductPayload`, `UpdateProductPayload`, `PaymentMethodItem`, `FinancesSummary`, `FinanceAccountListItem`, `FinanceAccountDetail`, `PlayerSelfAccount`, `ChargeDetail`, `PaymentDetail`, `PaymentAllocationDetail`, `AvailableParticipation`, `CreateChargePayload`, `UpdateChargePayload`, `CreatePaymentPayload`, `UpdatePaymentPayload`, `UpdateFinanceAccountPayload`.
- **`src/app/features/finances/services/finances.service.ts`**:
  - Métodos tipados con `HttpClient` y `environment.apiUrl` (sin duplicar headers: `authInterceptor` adjunta `Bearer`).

### Componentes Standalone + Signals
1. **`FinancesPlayerTable` (`components/finances-player-table/`)**:
   - Corregir `import { Router } from '@angular/router'`.
   - Agregar `FlexRenderDirective` (de `@tanstack/angular-table`) en `@Component.imports`.
   - Mover `@empty` al nivel correcto del `@for (row of table.getRowModel().rows; track row.id)`.
   - Columnas: **Jugador**, **Cédula**, **Nro. Cuenta**, **Saldo (USD)**, **Límite Crédito**, **Cargos Abiertos**, **Estado** (`Al día` / `Moroso`), **Acciones** (`Ver estado de cuenta` → `/backoffice/finances/accounts/:accountKey`).
   - Sin typo `"Elimar"`, sin botones de edición/eliminación falsos.
2. **`ManageFinances` (`pages/manage-finances/`)**:
   - 5 tarjetas KPI (Total por cobrar, Saldo a favor, Recaudado, Morosos, Al día).
   - Filtros de estado (`Todos`, `Morosos`, `Al día`) + `FinancesPlayerTable`.
   - Enlaces rápidos (solo `payments:read`) a **Productos** y **Historial de pagos**.
   - Estados `loading`, `error` con botón Reintentar, y `empty`.
3. **`AccountDetails` (`pages/account-details/`)**:
   - Encabezado con jugador, cuenta, saldo USD, límite de crédito, crédito disponible, badge `Al día`/`Moroso` y `statusAccount`.
   - Bloque **Ajustar cuenta** (solo `payments:update`): `ReactiveFormsModule` para `creditLimit` (`>= 0`) y `statusAccount`.
   - Pestañas **Cargos** y **Pagos** (mostrando imputaciones `PaymentAllocation`, divisa `badge` y tasa `bolivarExchange`).
   - Panel/modal **Generar Cargo** (solo `payments:create`): selector de origen (`Producto` / `Inscripción`), al elegir producto autocompleta `chargeAmount` con `productPrice` **editable**; al elegir inscripción muestra `tournamentAmount` editable.
   - Panel/modal **Registrar / Editar Pago** (solo `payments:create` / `payments:update`): `paymentAmount` (USD), `badge` (`USD`/`VES`/`EUR`), `bolivarExchange`, `paymentMethod`, `transmitter`, `receptor`, `paymentDate`, selector de modo (**FIFO automático** vs **Imputación manual** con inputs por cada cargo abierto).
   - Acciones **Cancelar cargo**, **Eliminar cargo**, **Editar pago**, **Eliminar pago** ocultas según `authService.hasPermission(...)` con confirmación previa.
   - `STAFF` (`payments:read`) ve exclusivamente datos en modo **solo lectura**.
4. **`ManageProducts` (`pages/manage-products/`), `CreateProduct` (`pages/create-product/`), `ProductCreateForm` (`components/product-create-form/`)**:
   - Listado de productos con búsqueda, estado vacío/error y acciones `Editar`/`Eliminar` solo con permisos (`payments:update`/`payments:delete`).
   - Formulario reactivo reutilizable para alta (`/products/new`) y edición (`/products/:id/edit`).
5. **`ManagePayments` (`pages/manage-payments/`)**:
   - Filtros por método, divisa `badge` y rango de fechas; tabla global con desglose de jugador, monto USD, divisa, tasa `bolivarExchange`, método e imputaciones.
   - Acceso a registrar pago (si `payments:create`, seleccionando cuenta).
6. **`PlayerSelfProfile` (`pages/player-self-profile/`)**:
   - Header limpio con nombre del jugador, badge `Al día`/`Moroso` y botón **Cerrar sesión** (`authService.logout()`).
   - Tarjetas resumen: **Saldo Actual (USD)**, **Límite de Crédito**, **Nro. de Cuenta**, **Total Pendiente**.
   - Pestañas:
     - **Cargos Pendientes** (`PENDING` y `PARTIAL`: origen, fecha, monto, abonado, restante).
     - **Cargos Completados** (`PAID`: origen, fecha, monto total y detalle de pagos aplicados con divisa/tasa).
   - Sin buscadores, sin enlaces a `/backoffice/**`, sin forma de consultar otros jugadores.
7. **Integraciones Transversales**:
   - `BackofficeSidebar`: agregar sección **Finanzas** bajo `@if (authService.hasPermission('payments:read'))` con enlaces a `/backoffice/finances`, `/backoffice/finances/products` y `/backoffice/finances/payments`.
   - `DetailsPlayer`: agregar enlace `"Ver estado de cuenta"` hacia `/backoffice/finances/accounts/{{ acc.accountKey }}` visible solo si `player.account && authService.hasPermission('payments:read')`.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (0 errores).
  - `ng build --configuration development` (0 errores, 0 warnings `NG8116`, sin imports de `'express'`).
- **Unitarias (Vitest)**:
  - **Nuevas**: `finances.service.spec.ts`, `finances-player-table.spec.ts`, `player-self-profile.spec.ts`.
  - **Actualizadas (por redirección de `PLAYER` a `/my-profile`)**: `auth.service.spec.ts`, `login.spec.ts`, `auth.guard.spec.ts`, `backoffice-sidebar.spec.ts`.
- **UI E2E (Navegador / Verificación manual o subagente)**:
  - Flujos `ADMIN` (KPIs, cargo con precio editado, pago con divisa/tasa, catálogo productos), `STAFF` (solo lectura + bloqueo de rutas `/new`/`/edit`), y `PLAYER` (login → `/my-profile` con cargos pendientes/completados propios + bloqueo en `/backoffice/finances`).

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes.
- [x] **Aprobado por el usuario (Gate 2)**.
