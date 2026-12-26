# [SPEC-016] Catálogos Financieros (`Product`, `PaymentMethod`), Semilla SQL y Cuentas Corrientes (`Account`)

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd448167bb86dafab29a57d5?pvs=204
- **Rama objetivo**: `feature/SPEC-016-018-payments-module`

---

## 1. Problema y Objetivo
Las 6 tablas financieras (`Account`, `Product`, `Charge`, `PaymentMethod`, `Payment`, `PaymentAllocation`) están sincronizadas entre PostgreSQL (`sql/create.sql`) y TypeORM (`api-tamanaco`), pero actualmente existen brechas críticas en la base de catálogos, semillas, RBAC y cuentas corrientes:
1. `PaymentMethod.typeMethod` carece de restricción `UNIQUE` y no existe una semilla SQL idempotente (hoy solo se inserta desde `.agents/scripts/seed-dev-data.js`, no en `sql/` ni en `.agents/scripts/init-test-db.js`).
2. `ProductsController` recibe `@Body() product: any` (sin DTOs `class-validator`, incompatible con `ValidationPipe` global `whitelist: true, forbidNonWhitelisted: true`), carece de `PATCH /products/:id` y de `ParseIntPipe` en `:id`, y `ProductService` lanza `new Error(...)` (HTTP `500` en vez de `404`/`400`).
3. No existe controlador, servicio ni repositorio para `PaymentMethod` ni para las cuentas corrientes financieras (`Account`). Adicionalmente, `AccountsController` de RBAC ya ocupa el prefijo `@Controller('accounts')` (`/accounts/profiles`, `/accounts/roles`).
4. No existe todavía un permiso RBAC de autoservicio (`payments:read_self`) para que un jugador (`PLAYER`) consulte únicamente su propia cuenta corriente y cargos pendientes/completados.

El objetivo de `SPEC-016` es establecer la base de datos/semillas, los catálogos validados (`Product` y `PaymentMethod`), el permiso `payments:read_self` y la API de consulta/gestión de cuentas corrientes bajo el prefijo `/finances`.

## 2. Alcance
### Incluido (In Scope)
- **BD (`sql/`) y Entidades TypeORM**:
  - Agregar `CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)` en `sql/create.sql` y sincronizar `@Column` / `@Unique` en `api-tamanaco/src/payments/entities/payment-method.entity.ts`.
  - Crear semilla SQL idempotente `sql/insert-payment-methods.sql` (`ON CONFLICT (typeMethod) DO NOTHING`) con los métodos: `'Zelle'`, `'Pago Móvil'`, `'Efectivo USD'`, `'Transferencia Bancaria'`.
  - Actualizar `.agents/scripts/init-test-db.js` para ejecutar `sql/insert-payment-methods.sql` y resincronizar secuencias.
  - Actualizar `sql/insert-rbac.sql` para agregar el permiso `payments:read_self` (`module: 'payments'`, `slug: 'payments:read_self'`), asignado a `ADMIN` y `PLAYER` de forma idempotente (catálogo total: **25 permisos**).
- **Backend — Catálogo `Product` (`/products`)**:
  - DTOs `CreateProductDto` y `UpdateProductDto` con `class-validator` / `class-transformer`.
  - Endpoints protegidos con RBAC y `ParseIntPipe` en `:id`:
    - `POST /products` (`payments:create`)
    - `GET /products` (`payments:read`)
    - `GET /products/:id` (`payments:read`)
    - `PATCH /products/:id` (`payments:update`)
    - `DELETE /products/:id` (`payments:delete`)
  - Respuestas HTTP correctas (`400`, `404`, `409` si existen cargos asociados o error de integridad).
- **Backend — Catálogo `PaymentMethod` (`/payment-methods`)**:
  - DTOs `CreatePaymentMethodDto` y `UpdatePaymentMethodDto` con `class-validator`.
  - Endpoints protegidos con RBAC y `ParseIntPipe` en `:id`:
    - `POST /payment-methods` (`payments:create`)
    - `GET /payment-methods` (`payments:read`)
    - `GET /payment-methods/:id` (`payments:read`)
    - `PATCH /payment-methods/:id` (`payments:update`)
    - `DELETE /payment-methods/:id` (`payments:delete`) — rechaza con `409 Conflict` si el método ya tiene pagos asociados.
- **Backend — Cuentas Corrientes (`/finances`, sin colisión con `/accounts` de RBAC)**:
  - `GET /finances/summary` (`payments:read`): KPIs agregados del club (total por cobrar, total saldo a favor, cantidad de jugadores `Moroso`, cantidad de jugadores `Al día`, total recaudado en USD).
  - `GET /finances/accounts` (`payments:read`): listado de cuentas corrientes con datos del jugador (nombre, cédula, clubes), estado vigente (`Al día` / `Moroso`), `balance`, `creditLimit`, `statusAccount`, conteo de cargos abiertos y totales.
  - `GET /finances/accounts/:accountKey` (`payments:read`): estado de cuenta completo (cuenta, jugador, último `PlayerStatus`, cargos con origen `Product`/`Participation`, pagos con método e imputaciones `PaymentAllocation`).
  - `GET /finances/accounts/player/:playerKey` (`@RequireAnyPermission('payments:read', 'payments:read_self')`): valida *ownership* estricto cuando el usuario solo posee `payments:read_self` (devuelve `403 Forbidden` si `user.playerKey !== playerKey`).
  - `GET /finances/my-account` (`@RequireAnyPermission('payments:read_self', 'payments:read')`): retorna la cuenta corriente del jugador autenticado (`user.playerKey`), separando **cargos pendientes** (`PENDING`/`PARTIAL`), **cargos completados** (`PAID`) y pagos registrados; devuelve `404`/`403` si el perfil no tiene `Player` vinculado.
  - `PATCH /finances/accounts/:accountKey` (`payments:update`): edita `creditLimit` (`>= 0`) y `statusAccount` (`'ACTIVE' | 'SUSPENDED' | 'CLOSED'`), reevaluando transaccionalmente `PlayerStatus` (`balance < -creditLimit`).

### Excluido (Out of Scope)
- Motor transaccional de creación/edición/eliminación de cargos (`Charge`), pagos (`Payment`), imputaciones (`PaymentAllocation`) y auto-aplicación de saldo a favor (cubierto en `SPEC-017`).
- Pantallas Angular del backoffice y vista de perfil propio `/my-profile` (cubiertas en `SPEC-018`).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | CRUD completo en `/products` y `/payment-methods`; lectura de `/finances/summary`, `/finances/accounts/**`; edición de `creditLimit`/`statusAccount` en `PATCH /finances/accounts/:accountKey` | Ninguna |
| `STAFF` | Solo lectura: `GET /products`, `GET /payment-methods`, `GET /finances/summary`, `GET /finances/accounts`, `GET /finances/accounts/:accountKey`, `GET /finances/accounts/player/:playerKey` | Sin `payments:create`, `payments:update` ni `payments:delete` (`403 Forbidden`) |
| `PLAYER` | `GET /finances/my-account` y `GET /finances/accounts/player/:playerKey` **únicamente** cuando `:playerKey === user.playerKey` (`payments:read_self`) | `403 Forbidden` en cualquier otra cuenta, `/products`, `/payment-methods`, `/finances/summary` y mutaciones |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, quiero administrar un catálogo reutilizable de productos/servicios (canchas, mensualidades, pelotas, etc.) con precio base de referencia, para reutilizarlos al generar cargos aunque el precio final varíe.
- **HU-2**: Como `ADMIN`, quiero contar con métodos de pago precargados (`Zelle`, `Pago Móvil`, `Efectivo USD`, `Transferencia Bancaria`) y poder agregar o editar métodos sin duplicados.
- **HU-3**: Como `ADMIN`, quiero consultar KPIs financieros y el estado de cuenta detallado de cada jugador, y ajustar su límite de crédito (`creditLimit`) y estado de cuenta (`ACTIVE`/`SUSPENDED`/`CLOSED`).
- **HU-4**: Como `STAFF`, quiero consultar cuentas corrientes, productos y métodos de pago en modo solo lectura para apoyar la atención al socio.
- **HU-5**: Como `PLAYER`, quiero consultar exclusivamente mi propia cuenta corriente, mis cargos pendientes y mis cargos completados.

## 5. Reglas de Negocio
1. **RN-1 (Unicidad y semilla de `PaymentMethod`)**: `PaymentMethod.typeMethod` debe ser único (`CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)`). Intentar crear o renombrar un método con un nombre existente devuelve `409 Conflict`. No se puede eliminar un método de pago referenciado por registros en `Payment` (`409 Conflict`).
2. **RN-2 (`Product` reutilizable con precio base referencial)**: `Product.productPrice` (`>= 0`) representa un precio base de referencia; crear o editar un producto **no** altera cargos históricos ya generados. Un producto referenciado por cargos existentes no puede eliminarse (`409 Conflict`).
3. **RN-3 (Prefijo sin colisión RBAC)**: Las rutas financieras de cuentas corrientes usan el prefijo `/finances/accounts` (y `/finances/summary`, `/finances/my-account`) para no colisionar con `/accounts` (`AccountsController` de RBAC).
4. **RN-4 (Moneda y convención de saldo)**: `Account.currency` opera en `USD`. El saldo sigue la convención: `balance = SUM(Payment.paymentAmount) - SUM(Charge no CANCELLED.chargeAmount)` (negativo = deuda pendiente, `0` = al día, positivo = saldo a favor).
5. **RN-5 (Estados de cuenta y morosidad Opción A)**: `Account.statusAccount` solo admite `'ACTIVE'`, `'SUSPENDED'` o `'CLOSED'`. `creditLimit` debe ser `>= 0`. Al modificar `creditLimit` en `PATCH /finances/accounts/:accountKey`, se evalúa inmediatamente `PlayerStatus`:
   - Si `balance < -creditLimit` → estado vigente debe ser `'Moroso'`.
   - Si `balance >= -creditLimit` → estado vigente debe ser `'Al día'`.
   - Solo se inserta un nuevo registro histórico en `PlayerStatus` si el estado vigente cambió.
6. **RN-6 (Autoservicio estricto para `PLAYER`)**: El permiso `payments:read_self` solo autoriza consultar el propio `playerKey` vinculado al `Profile` autenticado (`GET /finances/my-account` o `GET /finances/accounts/player/:playerKey` con `playerKey === user.playerKey`). Cualquier intento de acceder a otro `playerKey` responde `403 Forbidden`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Semilla idempotente y unicidad en `PaymentMethod`
- **Given** una BD inicializada con `create.sql`, `alter.sql`, `insert-rbac.sql` e `insert-payment-methods.sql`.
- **When** se vuelve a ejecutar `insert-payment-methods.sql` y `insert-rbac.sql` una segunda vez, y luego se intenta `POST /payment-methods` con `{ "typeMethod": "Zelle" }`.
- **Then** existen exactamente 4 métodos de pago semilla sin duplicados, existen 25 permisos RBAC incluyendo `payments:read_self` (asignado a `ADMIN` y `PLAYER`), y el `POST` duplicado responde HTTP `409 Conflict`.

### Escenario 2: CRUD validado de `Product` y protección `ParseIntPipe`
- **Given** un usuario `ADMIN` autenticado.
- **When** envía `POST /products` con `productPrice: -5` o campos no permitidos, o envía `GET /products/abc`.
- **Then** la API responde HTTP `400 Bad Request` (nunca `500`); con datos válidos crea el producto (`201`), permite actualizarlo con `PATCH /products/:id` (`200`), y `GET /products/99999` devuelve `404 Not Found`.

### Escenario 3: Ajuste de `creditLimit` dispara cambio automático de `PlayerStatus`
- **Given** un jugador con `Account.balance = -45.00`, `creditLimit = 0.00` y último `PlayerStatus = 'Moroso'`.
- **When** un `ADMIN` envía `PATCH /finances/accounts/:accountKey` con `{ "creditLimit": 100.00 }`.
- **Then** la API actualiza `creditLimit` a `100.00` y, como `-45.00 >= -100.00`, inserta un nuevo registro `PlayerStatus = 'Al día'` en la misma transacción.

### Escenario 4: Lectura de cuentas y KPIs para `ADMIN` y `STAFF`
- **Given** un usuario `STAFF` autenticado (con `payments:read` pero sin `payments:update`).
- **When** consulta `GET /finances/summary`, `GET /finances/accounts` y `GET /finances/accounts/:accountKey`.
- **Then** responde HTTP `200` con KPIs y datos completos; cuando intenta `PATCH /finances/accounts/:accountKey` o `POST /products`, responde HTTP `403 Forbidden`.

### Escenario 5: Autoservicio exitoso de `PLAYER` en `GET /finances/my-account`
- **Given** un `PLAYER` autenticado vinculado al jugador `#10`, que tiene 1 cargo `PENDING`, 1 cargo `PARTIAL` y 2 cargos `PAID`.
- **When** consulta `GET /finances/my-account` o `GET /finances/accounts/player/10`.
- **Then** responde HTTP `200` con el resumen de su cuenta y las listas separadas de cargos pendientes (`PENDING`/`PARTIAL`) y completados (`PAID`).

### Escenario 6: Bloqueo de acceso cruzado para `PLAYER`
- **Given** un `PLAYER` autenticado vinculado al jugador `#10`.
- **When** intenta consultar `GET /finances/accounts/player/11` o `GET /finances/accounts/1`.
- **Then** la API responde HTTP `403 Forbidden` sin exponer datos financieros de terceros.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: `sql/create.sql` (`PaymentMethod_TypeMethod_UQ`), nuevo `sql/insert-payment-methods.sql`, `sql/insert-rbac.sql` (`payments:read_self`), `.agents/scripts/init-test-db.js`.
- **Backend (`api-tamanaco/`)**:
  - `payments/entities/payment-method.entity.ts`
  - `payments/dto/` (`create-product.dto.ts`, `update-product.dto.ts`, `create-payment-method.dto.ts`, `update-payment-method.dto.ts`, `update-account.dto.ts`)
  - `payments/repositories/` (`payment-method.repository.ts`, `account.repository.ts`, refactor `product.repository.ts`)
  - `payments/services/` (`payment-method.service.ts`, `finances-accounts.service.ts`, refactor `product.service.ts`)
  - `payments/controllers/` (`payment-methods.controller.ts`, `finances-accounts.controller.ts`, refactor `products.controller.ts`)
  - `payments/payments.module.ts`
- **Frontend (`front-tamanaco/`)**: sin cambios en este spec (cubierto en `SPEC-018`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (prefijo `/finances`, semilla `PaymentMethod`, `payments:read_self`, `creditLimit` Opción A, `Product` reutilizable con precio base referencial).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd448167bb86dafab29a57d5?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
