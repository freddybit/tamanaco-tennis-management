# [SPEC-015] Login Real, Sesión, Interceptor HTTP y Guards de Backoffice (Frontend Angular 21)

- **Estado**: `Completado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd44812a86ddd48d7d0b2815?pvs=204
- **Rama objetivo**: `feature/SPEC-013-015-rbac-basic`

---

## 1. Problema y Objetivo
En `front-tamanaco`, el flujo de autenticación actual es un placeholder:
1. [login.ts](../../../front-tamanaco/src/app/features/auth/pages/login/login.ts) ignora las credenciales y navega directo a `/backoffice/players`.
2. [login.html](../../../front-tamanaco/src/app/features/auth/pages/login/login.html) solo etiqueta el campo como `CEDULA` sin soportar correo electrónico ni validación reactiva ni feedback de errores.
3. No existe servicio de sesión, ni interceptor `Bearer`, ni guards en [app.routes.ts](../../../front-tamanaco/src/app/core/app.routes.ts).
4. [backoffice-sidebar.html](../../../front-tamanaco/src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.html) muestra un usuario hardcodeado (`"Freddy / Administrador"`) y `"Desconectarse"` navega a `/backoffice/settings` (ruta inexistente).

El objetivo de `SPEC-015` es implementar un flujo real de autenticación, gestión de sesión con Signals, interceptor HTTP y guards de rutas RBAC en Angular 21 compatible con SSR (`RenderMode.Client` en `backoffice/**`).

## 2. Alcance
### Incluido (In Scope)
- **Modelo y Servicio de Sesión (`AuthService` con Angular Signals)**:
  - Modelos tipados (`LoginRequest`, `LoginResponse`, `AuthUser`) alineados al contrato de `SPEC-013`.
  - Estado reactivo con `signal` y `computed`: `currentUser`, `isAuthenticated`, `roles`, `permissions`, `hasPermission(slug)`, `hasRole(roleName)`, `canAccessBackoffice` (`hasPermission('backoffice:access')`).
  - Almacenamiento del JWT en `localStorage` protegido con `isPlatformBrowser(platformId)` (zero errores en SSR/prerender).
  - Métodos: `login(identifier, password)` (`POST /auth/login`), `ensureSession()` / `fetchMe()` (`GET /auth/me` para validar token guardado al recargar) y `logout()` (limpia token y estado y navega a `/auth/login`).
- **Pantalla de Login real (`front-tamanaco/src/app/features/auth/pages/login/`)**:
  - Formulario reactivo (`ReactiveFormsModule`) con campo `identifier` etiquetado como **Correo electrónico o Cédula** y `password` (**Contraseña**), ambos requeridos.
  - Estado `isSubmitting` para deshabilitar el botón durante la petición y evitar envíos duplicados.
  - Mensajes de error claros en la interfaz: credenciales inválidas (`401`), error de conexión con el servidor, y aviso explícito cuando un usuario autenticado con rol `PLAYER` (sin `backoffice:access`) intenta entrar al panel administrativo.
  - Redirección tras login exitoso a `returnUrl` (si es una ruta interna válida bajo `/backoffice`) o a `/backoffice/players`.
- **Interceptor HTTP funcional (`authInterceptor`)**:
  - Registrado en `app.config.ts` mediante `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))`.
  - Adjunta `Authorization: Bearer <token>` a las peticiones salientes hacia la API cuando existe token guardado.
  - Ante respuestas HTTP `401 Unauthorized` en rutas distintas a `/auth/login`, limpia la sesión local y redirige a `/auth/login`.
- **Guards funcionales de rutas (`authGuard`, `guestGuard`, `permissionGuard`)**:
  - `guestGuard` en `/auth/login`: si ya existe sesión válida con `backoffice:access`, redirige a `/backoffice/players`.
  - `authGuard` en `/backoffice` (`canActivate` y `canActivateChild`): valida/rehidrata sesión vía `GET /auth/me` si hay token en `localStorage`, verifica `backoffice:access` y, si no procede, limpia sesión inválida y redirige a `/auth/login` conservando `returnUrl`.
  - `permissionGuard` usando `route.data['permissions']`: aplicado a las rutas de `/backoffice/**` (`players:read`, `players:create`, `players:update`, `tournaments:read`, etc.).
- **Sidebar dinámico (`BackofficeSidebar`)**:
  - Mostrar el `displayName` (o `email`) y el rol principal del usuario autenticado desde `AuthService`.
  - Conectar **"Desconectarse"** a `authService.logout()` (como `<button type="button">` accesible).
  - Mostrar u ocultar enlaces/secciones del menú según permisos del usuario (`@if (authService.hasPermission(...))`).

### Excluido (Out of Scope)
- Pantalla CRUD de gestión de cuentas y asignación de roles en el backoffice (iteración futura sobre la API de `SPEC-014`).
- Portal público / vista dedicada para el rol `PLAYER`.
- Recuperación de contraseña o "Recordarme" con refresh tokens.

## 3. Actores y Permisos (RBAC)
| Rol | Comportamiento en Frontend | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Ingresa al backoffice (`/backoffice/**`), visualiza nombre y rol `ADMIN` en sidebar y accede a todos los módulos permitidos | Si el token expira (`401`), es redirigido automáticamente a `/auth/login` |
| `STAFF` | Ingresa al backoffice (`/backoffice/**`) gracias a `backoffice:access`, visualiza nombre y rol `STAFF` en sidebar y accede a las rutas permitidas (jugadores, torneos y consultas autorizadas) | El sidebar oculta acciones/secciones sin permiso y `permissionGuard` bloquea acceso directo por URL a rutas reservadas a `ADMIN` (como gestión de cuentas o escritura financiera) |
| `PLAYER` | Puede intentar autenticarse en `/auth/login`, pero al carecer de `backoffice:access` se le informa que no tiene acceso al panel administrativo y no se le permite entrar a `/backoffice/**` | Bloqueado en Login y en `authGuard` |
| Invitado | Solo accede a `/auth/login` | Cualquier navegación directa a `/backoffice/**` redirige a `/auth/login?returnUrl=...` |

## 4. Historias de Usuario
- **HU-1**: Como administrador o personal `STAFF`, quiero iniciar sesión con mi correo (o cédula) y contraseña reales para entrar de forma segura al backoffice.
- **HU-2**: Como administrador o `STAFF`, quiero que mi sesión sobreviva al refrescar el navegador mientras el JWT de 8h siga vigente, sin tener que volver a loguearme en cada recarga.
- **HU-3**: Como usuario del backoffice (`ADMIN` o `STAFF`), quiero ver mi nombre/correo y rol real en el sidebar, ver únicamente las opciones permitidas para mi rol y poder cerrar sesión con un clic en "Desconectarse".
- **HU-4**: Como sistema, quiero bloquear el acceso a `/backoffice/**` a usuarios no autenticados o sin permiso `backoffice:access` y expulsar automáticamente sesiones expiradas ante un `401`.

## 5. Reglas de Negocio
1. **RN-1 (Compatibilidad SSR Angular 21)**: Todo acceso a `localStorage` debe ejecutarse solo en navegador (`isPlatformBrowser`), de forma que `ng build` (incluyendo prerender de `/auth/login`) complete sin errores `ReferenceError: localStorage is not defined`.
2. **RN-2 (Seguridad de redirección `returnUrl`)**: Solo se aceptan redirecciones post-login a rutas internas que inicien con `/backoffice` (evita open redirects).
3. **RN-3 (Acceso estricto a Backoffice)**: Si `POST /auth/login` tiene éxito pero el usuario no posee `backoffice:access` (ej. rol `PLAYER`), no se persiste el token de backoffice y se muestra un error claro (`"Tu cuenta no tiene permisos para acceder al panel administrativo"`).
4. **RN-4 (Manejo de `401` en Interceptor)**: Un `401` devuelto por `POST /auth/login` se propaga al componente de login para mostrar `"Credenciales inválidas"` sin disparar loops de redirección; un `401` en cualquier otro endpoint autenticado limpia el token y redirige a `/auth/login`.
5. **RN-5 (Sin acoplamiento a datos falsos)**: El sidebar no debe mostrar `"Freddy"` ni `"Administrador"` hardcodeados ni enlazar `"Desconectarse"` a `/backoffice/settings`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Redirección de usuario no autenticado
- **Given** no existe token en `localStorage`.
- **When** el usuario navega directamente a `/backoffice/players`.
- **Then** `authGuard` bloquea la ruta y redirige a `/auth/login?returnUrl=%2Fbackoffice%2Fplayers`.

### Escenario 2: Login exitoso como `ADMIN` y envío automático de Bearer token
- **Given** el usuario está en `/auth/login` e ingresa credenciales válidas de `ADMIN`.
- **When** envía el formulario.
- **Then** se guarda el JWT en `localStorage`, navega a `/backoffice/players`, las peticiones subsiguientes (ej. `GET /players/details`) incluyen `Authorization: Bearer <token>`, y el sidebar muestra el nombre/correo y rol `ADMIN` del usuario autenticado.

### Escenario 3: Recarga de página con sesión vigente
- **Given** un `ADMIN` autenticado con JWT vigente en `localStorage`.
- **When** recarga la página en `/backoffice/players`.
- **Then** `authGuard` valida la sesión contra `GET /auth/me`, rehidrata los Signals de `AuthService` y mantiene al usuario en `/backoffice/players`.

### Escenario 4: Acceso al backoffice como `STAFF` con filtrado por permisos
- **Given** un usuario autenticado con rol `STAFF` (`backoffice:access`, permisos en `players`/`tournaments`, sin `accounts:manage`).
- **When** inicia sesión en `/auth/login` y navega por el backoffice.
- **Then** entra a `/backoffice/players`, el sidebar muestra su nombre/correo con rol `STAFF` y oculta secciones para las que no tiene permiso; si intenta navegar manualmente a una ruta protegida con un permiso que no posee, `permissionGuard` impide el acceso.

### Escenario 5: Bloqueo de rol `PLAYER` en Login y Backoffice
- **Given** un usuario válido con rol `PLAYER` (sin `backoffice:access`).
- **When** intenta iniciar sesión en `/auth/login`.
- **Then** permanece en `/auth/login`, no guarda sesión activa de backoffice y visualiza el mensaje de acceso restringido al panel administrativo.

### Escenario 6: Logout desde el Sidebar y expiración de sesión (`401`)
- **Given** un usuario (`ADMIN` o `STAFF`) autenticado en el backoffice.
- **When** hace clic en **"Desconectarse"** (o recibe un `401 Unauthorized` desde la API).
- **Then** se elimina el token de `localStorage`, se reinicia `AuthService`, redirige a `/auth/login`, y volver atrás con el navegador no permite entrar a `/backoffice/**`.

### Escenario 7: Build de producción SSR sin errores
- **Given** todos los cambios implementados en `front-tamanaco`.
- **When** se ejecuta `ng build` y `tsc -p tsconfig.app.json --noEmit`.
- **Then** ambos comandos finalizan con código `0` sin errores de SSR ni de tipos.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: consume `POST /auth/login` y `GET /auth/me` definidos en `SPEC-013`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/core/auth/` (o `src/app/features/auth/`): `auth.model.ts`, `auth.service.ts`, `auth.interceptor.ts`, `auth.guard.ts`, `guest.guard.ts`, `permission.guard.ts`.
  - `src/app/core/app.config.ts` y `src/app/core/app.routes.ts`.
  - `src/app/features/auth/pages/login/` (`login.ts`, `login.html`, `login.css`, `login.spec.ts`).
  - `src/app/shared/ui/sidebars/backoffice-sidebar/` (`backoffice-sidebar.ts`, `backoffice-sidebar.html`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner.
- [x] Sincronizado con Notion (https://app.notion.com/p/44139948fd44812a86ddd48d7d0b2815?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
