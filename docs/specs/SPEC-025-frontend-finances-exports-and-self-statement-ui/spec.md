# [SPEC-025] Historial Global de Cargos, Exportaciones Backoffice y Estado de Cuenta en `/my-profile`

- **Estado**: `En Implementación`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481fab45ff82c2b966c2b?pvs=204
- **Rama objetivo**: `feature/SPEC-023-025-payments-exports-and-statement`

---

## 1. Problema y Objetivo
En `front-tamanaco/src/app/features/finances/` existen hoy 3 secciones de backoffice (*Cuentas corrientes*, *Productos*, *Historial de pagos*) y la vista de autoservicio `/my-profile`, con las siguientes brechas:
1. No existe una vista global de **Historial de Cargos** donde `ADMIN` y `STAFF` puedan filtrar y exportar cargos de todo el club.
2. `ManagePayments` no cuenta aún con filtro por jugador/cuenta (`accountKey`) ni botones de exportación.
3. `AccountDetails` no ofrece descarga del estado de cuenta individual en PDF/CSV.
4. `PlayerSelfProfile` (`/my-profile`) solo muestra pestañas de *Cargos Pendientes*, *Cargos Completados* y *Mis Torneos*: aunque el backend ya envía `payments`, no muestra pagos aplicados, movimientos cronológicos con saldo corrido, cargos anulados, filtro de fechas ni opciones de descarga.

El objetivo de `SPEC-025` es completar la experiencia Angular 21 para las exportaciones de backoffice (`SPEC-023`) y el estado de cuenta propio aislado en `/my-profile` (`SPEC-024`), respetando la paleta institucional Club Tamanaco y el aislamiento `STAFF`/`PLAYER`.

## 2. Alcance
### Incluido (In Scope)
- **Modelos y `FinancesService`**:
  - Ampliar `src/app/shared/models/finance.model.ts` con `originLabel` (`Producto` | `Torneo Singles` | `Torneo Dobles (50/50)`), `AccountMovement`, `StatementPeriodSummary`, `PlayerAccountStatement` y filtros de cargos/pagos.
  - Agregar en `FinancesService`:
    - `getCharges(filters?)` (`GET /charges`).
    - `exportCharges(format: 'csv' | 'xlsx', filters?)` (`responseType: 'blob'`, `observe: 'response'`).
    - `exportPayments(format: 'csv' | 'xlsx', filters?)` (`responseType: 'blob'`, `observe: 'response'`).
    - `getMyStatement(filters?: { fromDate?: string; toDate?: string })` (`GET /finances/my-account/statement`).
    - `exportMyStatement(format: 'pdf' | 'csv', filters?)` (`responseType: 'blob'`, `observe: 'response'`).
    - `exportAccountStatement(accountKey: number, format: 'pdf' | 'csv', filters?)` (`responseType: 'blob'`, `observe: 'response'`).
  - Helper compartido SSR-safe para disparar descarga de `Blob` y extraer nombre de archivo desde `Content-Disposition` (con fallback sanitizado).
- **Navegación (`FinancesNav`)**:
  - Agregar la 4ta pestaña **Historial de cargos** apuntando a `/backoffice/finances/charges`.
- **Nueva vista global `ManageCharges` (`/backoffice/finances/charges`)**:
  - Ruta protegida con `permissionGuard('payments:read')` y `RenderMode.Client` en `app.routes.server.ts`.
  - Filtros reactivos: jugador/cuenta (`accountKey`), estado (`PENDING`, `PARTIAL`, `PAID`, `CANCELLED`), origen (`Producto`, `Torneo Singles`, `Torneo Dobles (50/50)`), `fromDate`, `toDate`, botones **Filtrar** y **Limpiar**.
  - Botones **Exportar CSV** y **Exportar Excel** respetando exactamente los filtros activos, con estado `isExporting` para evitar dobles clics y feedback claro en caso de error (p. ej. límite de 10.000 filas o fallo de red).
  - Tabla legible con enlace directo al estado de cuenta del jugador, origen distinguible (badge `Producto`, `Torneo Singles`, `Torneo Dobles (50/50)`), monto USD, abonado, restante, estado y resumen de imputaciones.
- **Mejoras en `ManagePayments` (`/backoffice/finances/payments`)**:
  - Agregar selector/filtro por **Jugador / Cuenta (`accountKey`)** junto a método, divisa y fechas.
  - Agregar botones **Exportar CSV** y **Exportar Excel** respetando filtros activos y estado `isExporting`.
- **Mejoras en `AccountDetails` (`/backoffice/finances/accounts/:accountKey`)**:
  - Agregar acciones para **Descargar Estado de Cuenta (PDF)** y **Descargar Estado de Cuenta (CSV)** para la cuenta visualizada (usando `exportAccountStatement`).
  - Agregar accesos rápidos para exportar cargos/pagos de esa cuenta (`accountKey` fijado al de la vista) en CSV / Excel.
- **Ampliación de `PlayerSelfProfile` (`/my-profile`)**:
  - Resumen completo: Nro. de cuenta, Saldo actual (USD), Total pendiente (USD), Límite de crédito (USD), Crédito disponible (USD), estado `Al día` / `Moroso`.
  - Filtro opcional por rango de fechas (`fromDate`, `toDate`) con botones **Aplicar** y **Limpiar**, mostrando el resumen de saldo inicial (`openingBalance`) y saldo de cierre (`closingBalance`) cuando aplica filtro.
  - Botones **Descargar PDF** y **Descargar CSV** autenticados (con estado `isExporting` y manejo de errores).
  - Pestañas:
    1. **Movimientos** (orden cronológico ascendente con débito, crédito, concepto, referencia, estado y saldo corrido).
    2. **Cargos** (lista con estado `Pendiente`, `Abonado`, `Pagado` y **`Anulado`** claramente marcado, más progreso visual en parciales y filtro visual opcional).
    3. **Pagos aplicados** (fecha, método, monto USD, divisa `badge`, tasa `bolivarExchange`, equivalente en `Bs.` si `VES`, imputaciones y saldo a favor).
    4. **Mis Torneos** (sin regresiones respecto a `SPEC-022`).
- **Aislamiento y calidad UI**:
  - Mantener `overflow-x: clip`, diseño responsivo (móvil/desktop) y presupuestos de estilos Angular (`< 8 kB` por componente).
  - Pruebas unitarias Vitest para `FinancesService`, `ManageCharges`, mejoras de `ManagePayments`/`AccountDetails` y ampliación de `PlayerSelfProfile`.

### Excluido (Out of Scope)
- Cambios en `api-tamanaco/` o `sql/` (cubiertos en `SPEC-023` y `SPEC-024`).
- Buscador de otros jugadores o navegación al backoffice desde `/my-profile`.
- Vistas nuevas fuera del módulo `finances/` y `/my-profile`.

## 3. Actores y Permisos (RBAC)
| Rol | Vistas y acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Acceso completo a `/backoffice/finances/**`, incluyendo nueva vista `ManageCharges`, filtros y todas las exportaciones | Ninguna |
| `STAFF` | Acceso solo lectura a `/backoffice/finances/**` incluyendo `ManageCharges` y todas las exportaciones CSV / Excel / PDF (`payments:read`) | Sin botones de mutación (`Crear`, `Editar`, `Anular`, `Eliminar`, `Ajustar cuenta`) |
| `PLAYER` | Acceso exclusivo a `/my-profile` para ver su estado de cuenta completo, filtrar por fechas y descargar PDF / CSV propios (`payments:read_self`) | Bloqueado en todo `/backoffice/**`; sin parámetros ni buscadores para acceder a otros jugadores |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN` o `STAFF`, quiero entrar a **Historial de cargos** desde la navegación de Finanzas, filtrar por jugador, estado, origen y fechas, y exportar a CSV o Excel con un clic.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero filtrar **Historial de pagos** también por jugador/cuenta y exportar a CSV o Excel.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero descargar el estado de cuenta en PDF o CSV directamente desde la ficha de cuenta de un jugador (`AccountDetails`).
- **HU-4**: Como `PLAYER`, quiero consultar en `/my-profile` mis movimientos con saldo corrido, mis cargos (incluyendo anulados claramente marcados), mis pagos aplicados y descargar mi estado de cuenta en PDF o CSV.

## 5. Reglas de Negocio
1. **RN-1 (Descargas autenticadas por `HttpClient`)**: Ninguna exportación puede usar `<a href="...">`, `window.open(...)` ni tokens en query string. Toda descarga solicita un `Blob` vía `HttpClient` (pasando por `authInterceptor` con `Authorization: Bearer`).
2. **RN-2 (Sincronía filtro ↔ exportación)**: El botón de exportar siempre usa los mismos filtros aplicados/activos en el formulario actual.
3. **RN-3 (Prevención de dobles envíos y feedback)**: Durante una exportación, los botones muestran estado de carga (`isExporting`) y quedan deshabilitados hasta completar o fallar; si el backend devuelve un error JSON dentro de un `Blob`, el cliente lo decodifica para mostrar el mensaje real (p. ej. límite de 10.000 filas).
4. **RN-4 (Aislamiento en `/my-profile`)**: `PlayerSelfProfile` invoca únicamente `GET /finances/my-account/statement` y `GET /finances/my-account/statement/export`, sin enviar nunca `playerKey` ni `accountKey`.
5. **RN-5 (SSR-safe)**: La nueva ruta `/backoffice/finances/charges` se registra con `RenderMode.Client` en `app.routes.server.ts`, y el helper de descarga verifica `isPlatformBrowser`.
6. **RN-6 (Preservación de `Mis Torneos`)**: La pestaña `Mis Torneos` dentro de `/my-profile` conserva intacta su carga diferida y el componente `BracketTreeSvg` en solo lectura.
7. **RN-7 (Modo `STAFF` solo lectura)**: En `ManageCharges`, `ManagePayments` y `AccountDetails`, `STAFF` puede filtrar y exportar, pero no ve botones de creación, edición, anulación ni eliminación.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: `ADMIN` / `STAFF` navega y exporta desde `Historial de Cargos`
- **Given** un usuario con permiso `payments:read` en `/backoffice/finances`.
- **When** hace clic en la 4ta pestaña **Historial de cargos**, selecciona origen `Torneo Dobles (50/50)` y pulsa **Exportar Excel**.
- **Then** se consulta `GET /charges` con los filtros y **Exportar Excel** solicita `GET /charges/export?format=xlsx&origin=doubles` como `Blob` autenticado descargando el archivo `.xlsx`.

### Escenario 2: `ManagePayments` filtra por jugador y exporta CSV / Excel
- **Given** un usuario `ADMIN` o `STAFF` en `/backoffice/finances/payments`.
- **When** selecciona un jugador en el nuevo filtro de cuenta, divisa `VES`, y pulsa **Exportar CSV**.
- **Then** la tabla muestra los pagos de esa cuenta en `VES` y la descarga llama a `GET /payments/export?format=csv&accountKey=<id>&badge=VES` usando header `Bearer`.

### Escenario 3: Descarga de estado de cuenta desde `AccountDetails`
- **Given** un `ADMIN` o `STAFF` viendo `/backoffice/finances/accounts/5`.
- **When** hace clic en **Descargar PDF** o **Descargar CSV**.
- **Then** se invoca `GET /finances/accounts/5/statement/export?format=pdf|csv` vía `HttpClient` (`Blob`) y se descarga el archivo con el nombre sugerido por el servidor.

### Escenario 4: `PLAYER` consulta movimientos, cargos anulados y pagos en `/my-profile`
- **Given** un `PLAYER` autenticado en `/my-profile`.
- **When** recorre las pestañas **Movimientos**, **Cargos** y **Pagos aplicados**.
- **Then** visualiza el resumen completo (saldo, pendiente, límite, crédito disponible, `Al día`/`Moroso`), la tabla de movimientos con saldo corrido, sus cargos (incluyendo los `Anulado` diferenciados visualmente) y sus pagos con divisa, tasa, equivalente en `Bs.` si `VES` e imputaciones.

### Escenario 5: `PLAYER` filtra por fechas y descarga PDF / CSV propio
- **Given** un `PLAYER` autenticado en `/my-profile`.
- **When** selecciona `fromDate` y `toDate`, pulsa **Aplicar** y luego **Descargar PDF** (o **Descargar CSV**).
- **Then** el resumen muestra saldo inicial/cierre del período y la descarga se ejecuta contra `/finances/my-account/statement/export` **sin** ningún parámetro `playerKey` ni `accountKey`.

### Escenario 6: Sin regresión en `Mis Torneos` y bloqueo `PLAYER` en `/backoffice/finances/charges`
- **Given** un `PLAYER` autenticado.
- **When** abre la pestaña **Mis Torneos** en `/my-profile` y luego intenta navegar manualmente a `/backoffice/finances/charges`.
- **Then** **Mis Torneos** carga y renderiza normalmente sus grupos/llaves, mientras que `/backoffice/finances/charges` queda bloqueada por los guards.

### Escenario 7: Error en descarga `Blob` (ej. > 10.000 filas)
- **Given** el backend responde `400 Bad Request` con cuerpo JSON de error en un endpoint de exportación (`responseType: 'blob'`).
- **When** el usuario pulsa exportar.
- **Then** la UI decodifica el `Blob` de error, desactiva `isExporting` y muestra el mensaje comprensible al usuario sin descargar un archivo corrupto.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: sin cambios (consume los endpoints de `SPEC-023` y `SPEC-024`).
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/models/finance.model.ts`
  - `src/app/features/finances/services/finances.service.ts`
  - `src/app/features/finances/utils/finance-labels.util.ts` y helper de descarga `Blob`
  - `src/app/features/finances/components/finances-nav/finances-nav.html`
  - Nueva página `src/app/features/finances/pages/manage-charges/`
  - `src/app/features/finances/pages/manage-payments/`
  - `src/app/features/finances/pages/account-details/`
  - `src/app/features/finances/pages/player-self-profile/`
  - `src/app/core/app.routes.ts` y `src/app/core/app.routes.server.ts`
  - Pruebas unitarias Vitest correspondientes.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (4ta pestaña *Historial de cargos*, filtro por jugador en *Historial de pagos*, descarga en `AccountDetails` y `/my-profile`, PDF/CSV para estado de cuenta y CSV/Excel para backoffice, descargas autenticadas vía `Blob`).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481fab45ff82c2b966c2b?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
