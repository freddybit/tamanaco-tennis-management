# [SPEC-018] Módulo de Finanzas Backoffice (`ADMIN`/`STAFF`) y Cargos Propios en Perfil de Jugador

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481328880caf486158d10?pvs=204
- **Rama objetivo**: `feature/SPEC-016-018-payments-module`

---

## 1. Problema y Objetivo
En `front-tamanaco/src/app/features/finances/` solo existe un borrador incompleto:
1. `ManageFinances`, `CreateProduct` y `ProductCreateForm` son scaffolds vacíos (`works!`).
2. `FinancesPlayerTable` tiene deuda técnica conocida: `import { Router } from 'express'` (en vez de `'@angular/router'`), falta `FlexRenderDirective` en `@Component.imports` (warning `NG8116`), `@empty` mal ubicado dentro del `@for` de celdas, typo `"Elimar"`, botones sin acción y columnas genéricas de jugador en lugar de métricas financieras.
3. No existen modelos ni servicios HTTP financieros, y el módulo no está enlazado en `app.routes.ts` (con `permissionGuard`) ni en `BackofficeSidebar`.
4. Los jugadores (`PLAYER`) actualmente no pueden iniciar sesión en una vista propia: `Login` rechaza a cualquier cuenta sin `backoffice:access`, y se requiere que cada jugador pueda consultar **únicamente su propio perfil** con sus cargos pendientes y completados.

El objetivo de `SPEC-018` es entregar el módulo completo de Finanzas en Angular 21 para el backoffice (`ADMIN` con CRUD completo, `STAFF` en solo lectura) y la vista de perfil propio (`/my-profile`) para `PLAYER`.

## 2. Alcance
### Incluido (In Scope)
- **Corrección de deuda técnica en `FinancesPlayerTable`**:
  - Reemplazar `import { Router } from 'express'` por `import { Router } from '@angular/router'`.
  - Agregar `FlexRenderDirective` en `@Component.imports` (cero warnings `NG8116`).
  - Mover `@empty` al nivel correcto del `@for` de filas.
  - Corregir columnas para mostrar datos financieros reales (Jugador, Cédula, Nro. Cuenta, Saldo USD, Límite Crédito, Estado `Al día`/`Moroso`, Cargos Pendientes, Acciones) y eliminar el typo `"Elimar"`.
- **Modelos y servicio HTTP**:
  - `src/app/shared/models/finance.model.ts` (o `features/finances/models/finance.model.ts`) alineado 1:1 con las respuestas de `SPEC-016` y `SPEC-017`.
  - `FinancesService` consumiendo `/finances/**`, `/products`, `/payment-methods`, `/charges` y `/payments` usando Angular Signals para estado reactivo/carga/errores.
- **4 pantallas de Backoffice conectadas en `app.routes.ts` (`permissionGuard`) y `BackofficeSidebar` (`payments:read`)**:
  1. **`/backoffice/finances` (`ManageFinances`, `payments:read`)**: tarjetas KPI (Total por cobrar, Saldo a favor, Morosos, Al día, Recaudado) + `FinancesPlayerTable` con búsqueda y filtro de estado (`Todos` / `Morosos` / `Al día`).
  2. **`/backoffice/finances/accounts/:accountKey` (`AccountDetails`, `payments:read`)**: resumen financiero del jugador, pestañas de **Cargos** (con origen `Product`/`Participation`, monto, abonado, restante, estado) y **Pagos** (con divisa `badge`, tasa `bolivarExchange`, método e imputaciones). Acciones solo visibles según permisos (`payments:create`, `payments:update`, `payments:delete`):
     - Generar Cargo (permite elegir `Product` —precargando `productPrice` pero **permitiendo editar el monto `chargeAmount`**— o `Participation` existente sin cargo).
     - Registrar Pago (`paymentAmount` en USD, `badge` divisa, `bolivarExchange`, `paymentMethod`, `transmitter`, `receptor`, fecha, y selector de modo: **FIFO automático** o **Imputación manual** a cargos abiertos).
     - Editar / Cancelar / Eliminar cargos y pagos con confirmación y recarga del estado de cuenta.
     - Ajustar `creditLimit` y `statusAccount`.
  3. **`/backoffice/finances/products` (`ManageProducts`, `payments:read`), `/backoffice/finances/products/new` (`CreateProduct`, `payments:create`), `/backoffice/finances/products/:id/edit` (`CreateProduct`, `payments:update`)**: CRUD completo del catálogo reutilizable de productos (reutilizando `CreateProduct` y `ProductCreateForm`).
  4. **`/backoffice/finances/payments` (`ManagePayments`, `payments:read`)**: historial global filtrable de pagos (por cuenta/jugador, método, divisa, rango de fechas) + acceso rápido para registrar pago (`payments:create`).
- **Enlace transversal en `DetailsPlayer`**: botón/enlace `"Ver estado de cuenta"` en `/backoffice/players/:id` visible únicamente cuando el usuario tiene `payments:read`.
- **Vista de Perfil Propio para `PLAYER` (`/my-profile`)**:
  - Nueva ruta `/my-profile` (con `RenderMode.Client` en `app.routes.server.ts`) protegida por un guard de sesión autenticada (que exige `players:read_self` o `payments:read_self`, sin exigir `backoffice:access`).
  - Actualizar `Login` para redirigir a `/my-profile` cuando el usuario autenticado no tiene `backoffice:access` pero sí permisos de autoservicio (`players:read_self` / `payments:read_self`), manteniendo `/backoffice/**` estrictamente bloqueado para `PLAYER`.
  - Nuevo componente `PlayerSelfProfile` consumiendo `GET /finances/my-account` (y resumen de sesión en `AuthService`): muestra exclusivamente la información del jugador autenticado (sin buscador, sin listados ni navegación a otros jugadores), su saldo USD y estado (`Al día` / `Moroso`), pestaña/sección de **Cargos Pendientes** (`PENDING`/`PARTIAL` con monto, abonado y restante), pestaña/sección de **Cargos Completados** (`PAID` con fecha y detalle de pagos aplicados), y botón de cerrar sesión.
- **Modo `STAFF` estrictamente solo lectura**: usuarios con `payments:read` (sin `payments:create/update/delete`) visualizan las 4 pantallas de backoffice sin ningún botón de creación/edición/eliminación; las rutas `/products/new` y `/products/:id/edit` quedan bloqueadas por `permissionGuard`.

### Excluido (Out of Scope)
- Portal público de reportes o pasarela de pago en línea (Stripe/Zelle API automática).
- Gestión de usuarios/roles en UI (`/accounts/**`).
- Cambios en esquemas SQL o lógica transaccional de backend (cubiertos en `SPEC-016` y `SPEC-017`).

## 3. Actores y Permisos (RBAC)
| Rol | Vistas y acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Acceso completo a `/backoffice/finances/**` (ver, crear, editar, cancelar, eliminar cargos, pagos, productos y ajustes de cuenta) | Ninguna |
| `STAFF` | Acceso solo lectura a `/backoffice/finances`, `/accounts/:accountKey`, `/products` y `/payments` | Sin botones de mutación; bloqueo en rutas `/products/new` y `/products/:id/edit` |
| `PLAYER` | Redirección post-login a `/my-profile` para ver únicamente su perfil, saldo, cargos pendientes y cargos completados | Bloqueado en todo `/backoffice/**` y sin forma de consultar otros jugadores |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, quiero ver KPIs financieros y buscar/filtrar cuentas corrientes por estado (`Al día` / `Moroso`) desde `/backoffice/finances`.
- **HU-2**: Como `ADMIN`, quiero generar cargos por producto ajustando el precio cuando corresponda y registrar pagos en USD con su divisa (`badge`) y tasa de cambio (`bolivarExchange`), eligiendo imputación FIFO o manual.
- **HU-3**: Como `ADMIN`, quiero gestionar el catálogo reutilizable de productos desde `/backoffice/finances/products`.
- **HU-4**: Como `STAFF`, quiero consultar cuentas corrientes, productos y pagos en modo solo lectura sin riesgo de modificar datos financieros.
- **HU-5**: Como `PLAYER`, quiero iniciar sesión y ver en mi perfil propio (`/my-profile`) únicamente mis cargos pendientes y mis cargos ya completados, sin ver información de otros jugadores.

## 5. Reglas de Negocio
1. **RN-1 (Visibilidad por permisos)**: Toda acción de mutación en templates (`Crear`, `Editar`, `Eliminar`, `Cancelar`, `Registrar pago`, `Generar cargo`, `Ajustar límite`) debe ocultarse con `authService.hasPermission(...)`, y toda ruta de mutación debe protegerse con `permissionGuard`.
2. **RN-2 (Aislamiento `PLAYER`)**: `PlayerSelfProfile` (`/my-profile`) solo llama a `GET /finances/my-account` (sin parámetro editable de `playerKey` en la URL ni controles para buscar terceros). `PLAYER` no puede entrar a `/backoffice/**`.
3. **RN-3 (Edición de precio base al generar cargo)**: En el formulario de nuevo cargo, al seleccionar un producto, `chargeAmount` se autocompleta con `productPrice` y permanece editable para que el `ADMIN` ingrese el costo exacto del caso.
4. **RN-4 (Transparencia de tasa y divisa)**: Todo formulario y tabla de pago muestra `paymentAmount` en `USD`, la divisa recibida (`badge`) y la tasa de cambio (`bolivarExchange`).
5. **RN-5 (Compatibilidad SSR)**: Todas las rutas dinámicas y protegidas (`/backoffice/**` y `/my-profile`) mantienen `RenderMode.Client` en `app.routes.server.ts`.
6. **RN-6 (Calidad Angular)**: Cero imports desde `'express'`, cero warnings `NG8116`, y `ng build` + tests Vitest en verde.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: `ADMIN` opera las 4 pantallas de Finanzas
- **Given** un usuario `ADMIN` autenticado en el backoffice.
- **When** navega usando el `BackofficeSidebar` (sección **Finanzas**) a Cuentas Corrientes, Estado de Cuenta, Productos e Historial de Pagos.
- **Then** todas las pantallas cargan correctamente, los KPIs coinciden con el backend, y las acciones de creación/edición/eliminación están disponibles y funcionales.

### Escenario 2: `STAFF` en modo estrictamente solo lectura
- **Given** un usuario `STAFF` autenticado (`payments:read`).
- **When** navega a `/backoffice/finances`, `/backoffice/finances/accounts/:accountKey`, `/backoffice/finances/products` y `/backoffice/finances/payments`.
- **Then** visualiza los datos financieros sin ningún botón de mutación; al intentar navegar directamente a `/backoffice/finances/products/new` o `/products/1/edit`, `permissionGuard` bloquea el acceso.

### Escenario 3: `PLAYER` inicia sesión y consulta sus cargos propios
- **Given** un usuario `PLAYER` autenticado con `players:read_self` y `payments:read_self` (sin `backoffice:access`).
- **When** inicia sesión en `/auth/login`.
- **Then** es redirigido a `/my-profile` (en lugar de ser rechazado) y ve su saldo, estado (`Al día` / `Moroso`), la lista de **Cargos Pendientes** (`PENDING`/`PARTIAL`) y la lista de **Cargos Completados** (`PAID`), sin buscador ni acceso a otros jugadores.

### Escenario 4: `PLAYER` bloqueado en `/backoffice/finances`
- **Given** un usuario `PLAYER` autenticado en `/my-profile`.
- **When** intenta navegar manualmente a `/backoffice/finances` o `/backoffice/players`.
- **Then** los guards bloquean el acceso y no se renderizan datos del backoffice.

### Escenario 5: Generar cargo con precio modificado desde UI
- **Given** un `ADMIN` en `/backoffice/finances/accounts/:accountKey` abre el formulario de nuevo cargo y selecciona un producto con `productPrice = 20.00`.
- **When** cambia `chargeAmount` a `35.00` y confirma.
- **Then** se envía `POST /charges` con `chargeAmount: 35`, el estado de cuenta se actualiza mostrando el nuevo cargo por `$35.00`, y el saldo y estado (`Al día`/`Moroso`) reflejan el cambio.

### Escenario 6: Registrar pago con divisa `badge` y tasa `bolivarExchange`
- **Given** un `ADMIN` registra un pago en USD indicando `badge = 'VES'`, `bolivarExchange = 52.50` y elige modo **Imputación manual** o **FIFO automático**.
- **When** envía el formulario.
- **Then** se crea el pago, se refrescan los cargos, imputaciones, saldo y KPIs, y el historial global refleja la divisa y la tasa.

### Escenario 7: Cero deuda técnica en `FinancesPlayerTable` y build limpio
- **Given** los cambios compilados en `front-tamanaco`.
- **When** se ejecutan `tsc -p tsconfig.app.json --noEmit`, `ng build` y las pruebas unitarias Vitest de `finances/` y `auth/`.
- **Then** no existe ningún import de `'express'`, no aparece el warning `NG8116` y la compilación y los tests pasan en verde.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: sin cambios (consume los endpoints de `SPEC-016` y `SPEC-017`).
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/models/finance.model.ts`
  - `src/app/features/finances/` (`services/finances.service.ts`, `components/finances-player-table/`, `components/product-create-form/`, `pages/manage-finances/`, `pages/account-details/`, `pages/manage-products/`, `pages/create-product/`, `pages/manage-payments/`, `pages/player-self-profile/`)
  - `src/app/core/app.routes.ts`, `src/app/core/app.routes.server.ts`, guard de perfil propio (o ajuste en `auth.guard.ts`)
  - `src/app/features/auth/pages/login/login.ts`
  - `src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.{ts,html}`
  - `src/app/features/players/pages/details-player/details-player.html`
  - Pruebas unitarias Vitest para `FinancesService`, `FinancesPlayerTable`, `PlayerSelfProfile`, `Login` y `BackofficeSidebar`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (4 vistas backoffice, `STAFF` solo lectura, vista de perfil propio `/my-profile` para `PLAYER` con cargos pendientes y completados).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481328880caf486158d10?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
