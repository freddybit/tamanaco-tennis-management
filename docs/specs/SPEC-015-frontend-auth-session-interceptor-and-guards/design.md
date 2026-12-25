# [DESIGN-015] Diseño Técnico — Login Real, Sesión, Interceptor HTTP y Guards de Backoffice (Angular 21)

- **Spec asociado**: `docs/specs/SPEC-015-frontend-auth-session-interceptor-and-guards/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0001-rbac-jwt-architecture.md`

---

## 1. Arquitectura General y Flujo

La capa de autenticación en `front-tamanaco/` utiliza componentes standalone, **Signals** (`signal`, `computed`), `inject()`, interceptor HTTP funcional y guards funcionales de Angular 21, respetando SSR (`isPlatformBrowser` + `RenderMode.Client` en `backoffice/**`).

```mermaid
sequenceDiagram
    participant User as Usuario (Navegador)
    participant Login as Login Component
    participant Auth as AuthService (Signals)
    participant Int as authInterceptor
    participant Guard as authGuard / permissionGuard
    participant API as api-tamanaco

    User->>Login: Ingresa Correo/Cédula + Contraseña
    Login->>Auth: login(identifier, password)
    Auth->>API: POST /auth/login
    API-->>Auth: 200 { accessToken, user }
    alt user tiene 'backoffice:access'
        Auth->>Auth: Guarda token en localStorage + actualiza currentUser signal
        Login->>User: Navega a returnUrl (/backoffice/...) o /backoffice/players
    else user es PLAYER sin 'backoffice:access'
        Auth->>Auth: NO persiste sesión de backoffice
        Login->>User: Muestra alerta de acceso restringido al panel administrativo
    end

    Note over User,API: Recarga de página o navegación directa en /backoffice/**
    User->>Guard: Navega a /backoffice/players
    Guard->>Auth: ensureSessionLoaded()
    Auth->>Int: GET /auth/me (inyecta Authorization: Bearer)
    Int->>API: GET /auth/me
    alt 200 OK y tiene permiso requerido
        API-->>Auth: AuthUser vigente
        Guard-->>User: Permite acceso
    else 401 Unauthorized / sin token
        Auth->>Auth: Limpia localStorage y signals
        Guard-->>User: Redirige a /auth/login?returnUrl=...
    end
```

---

## 2. Diseño de Base de Datos (`sql/`)
Sin cambios en `SPEC-015`.

---

## 3. Contratos de API Consumidos (`api-tamanaco/`)
Consume estrictamente los contratos definidos en `DESIGN-013`:
- `POST ${environment.apiUrl}/auth/login` → `{ identifier, password }` → `{ accessToken, expiresIn, user }`
- `GET ${environment.apiUrl}/auth/me` (con `Authorization: Bearer <token>`) → `AuthUser`

---

## 4. Diseño Frontend (`front-tamanaco/`)

### Rutas y Guards (`src/app/core/app.routes.ts` y `app.routes.server.ts`)
- `app.routes.server.ts`: se mantiene `backoffice/**` en `RenderMode.Client` y `**` en `RenderMode.Prerender` (sin romper `ng build`).
- `app.routes.ts`:
  | Ruta | Guards | `data.permissions` | Componente |
  | :--- | :--- | :--- | :--- |
  | `/auth/login` | `canActivate: [guestGuard]` | — | `Login` |
  | `/backoffice` | `canActivate: [authGuard]`, `canActivateChild: [authGuard]` | — | `BackofficeLayout` |
  | `/backoffice/players` | `canActivate: [permissionGuard]` | `['players:read']` | `ManagePlayers` |
  | `/backoffice/players/new` | `canActivate: [permissionGuard]` | `['players:create']` | `CreatePlayers` |
  | `/backoffice/players/:id` | `canActivate: [permissionGuard]` | `['players:read']` | `DetailsPlayer` |
  | `/backoffice/players/:id/edit` | `canActivate: [permissionGuard]` | `['players:update']` | `CreatePlayers` |
  | `/backoffice/tournaments` | `canActivate: [permissionGuard]` | `['tournaments:read']` | `ManageTournaments` |

### Modelos (`src/app/shared/models/auth.model.ts`)
```ts
export interface AuthPlayerSummary {
  profileKey: number;
  firstName: string;
  firstLastname: string;
}

export interface AuthUser {
  profileKey: number;
  email: string;
  playerKey: number | null;
  displayName: string;
  roles: string[];
  permissions: string[];
  player: AuthPlayerSummary | null;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  expiresIn: string;
  user: AuthUser;
}
```

### Servicio de Sesión (`src/app/features/auth/services/auth.service.ts`)
- Inyección mediante `inject(HttpClient)`, `inject(Router)`, `inject(PLATFORM_ID)`.
- Constante de almacenamiento: `AUTH_TOKEN_KEY = 'tamanaco_access_token'`.
- Helpers SSR-safe (`getStoredToken()`, `setStoredToken()`, `removeStoredToken()` protegidos con `isPlatformBrowser(this.platformId)`).
- **Signals públicos de solo lectura**:
  - `currentUser = signal<AuthUser | null>(null).asReadonly()`
  - `isAuthenticated = computed(() => this.currentUser() !== null)`
  - `roles = computed(() => this.currentUser()?.roles ?? [])`
  - `permissions = computed(() => this.currentUser()?.permissions ?? [])`
  - `canAccessBackoffice = computed(() => this.permissions().includes('backoffice:access'))`
  - `displayName = computed(() => this.currentUser()?.displayName || this.currentUser()?.email || 'Usuario')`
  - `primaryRole = computed(() => { const r = this.roles(); if (r.includes('ADMIN')) return 'Administrador'; if (r.includes('STAFF')) return 'Staff'; if (r.includes('PLAYER')) return 'Jugador'; return r[0] ?? 'Sin rol'; })`
- **Métodos**:
  - `hasPermission(slug: string): boolean`
  - `hasAllPermissions(slugs: string[]): boolean`
  - `hasRole(roleName: string): boolean`
  - `login(payload: LoginRequest): Observable<LoginResponse>` — realiza `POST /auth/login`; solo persiste token y actualiza `currentUser` si `response.user.permissions.includes('backoffice:access')` (si no, no persiste sesión y deja que el componente muestre el error de acceso restringido).
  - `ensureSession(): Observable<boolean>` — si `currentUser()` ya existe, retorna `of(true)`; si no existe token en `localStorage`, retorna `of(false)`; si hay token, llama a `GET /auth/me` (compartiendo la petición si ya hay una en vuelo con `shareReplay(1)` o promesa simple) para rehidratar `currentUser`. Si `/auth/me` falla, limpia sesión y retorna `of(false)`.
  - `clearSession(): void` — limpia `localStorage` y `currentUser.set(null)`.
  - `logout(): void` — llama a `clearSession()` y navega a `/auth/login`.

### Interceptor HTTP (`src/app/core/interceptors/auth.interceptor.ts`)
- Registrado en `src/app/core/app.config.ts`:
  `provideHttpClient(withFetch(), withInterceptors([authInterceptor]))`.
- Comportamiento:
  1. Si la URL comienza con `environment.apiUrl` y existe token almacenado, clona la petición agregando `Authorization: Bearer <token>`.
  2. En `catchError((err: HttpErrorResponse) => ...)`: si `err.status === 401` y la URL **no** termina en `/auth/login`, ejecuta `authService.clearSession()` y navega a `/auth/login` (evitando múltiples redirecciones simultáneas si ya está en `/auth/login`).
  3. Propaga siempre el error (`throwError(() => err)`).

### Guards Funcionales (`src/app/core/guards/`)
- **`auth.guard.ts`**:
  - Verifica si estamos en navegador (`isPlatformBrowser`); si no, retorna `false` (no aplica en `RenderMode.Client`, pero es defensivo).
  - Ejecuta `authService.ensureSession()`. Si retorna `true` y `authService.canAccessBackoffice()` es `true` → permite navegación.
  - En caso contrario → limpia sesión si había token inválido y retorna `router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } })`.
- **`guest.guard.ts`**:
  - En `/auth/login`: si no hay token guardado → `return true` (evita llamadas innecesarias a `/auth/me` para visitantes anónimos y durante prerender).
  - Si hay token → llama a `authService.ensureSession()`; si es válida y tiene `backoffice:access`, redirige a `/backoffice/players`; si no, permite quedarse en `/auth/login`.
- **`permission.guard.ts`**:
  - Lee `const required = (route.data?.['permissions'] as string[] | undefined) ?? []`.
  - Si `required.length === 0` o `authService.hasAllPermissions(required)` → `return true`.
  - Si faltan permisos → redirige a `/backoffice/players` (si tiene `players:read`) o a `/auth/login` si no tiene ruta fallback permitida.

### Componentes Modificados
1. **`Login` (`src/app/features/auth/pages/login/`)**:
   - `imports: [ReactiveFormsModule]`.
   - `loginForm = new FormGroup({ identifier: new FormControl('', { nonNullable: true, validators: [Validators.required] }), password: new FormControl('', { nonNullable: true, validators: [Validators.required] }) })`.
   - Signals: `isSubmitting = signal(false)`, `errorMessage = signal<string | null>(null)`.
   - Template `login.html`:
     - Etiqueta actualizada a **CORREO O CÉDULA** (`placeholder="correo@ejemplo.com o cédula"`, `autocomplete="username"`).
     - Campo **CONTRASEÑA** (`autocomplete="current-password"`).
     - Mensaje de error accesible (`role="alert"`) cuando `errorMessage()` no es nulo.
     - Botón `<button type="submit" [disabled]="isSubmitting()">` mostrando estado `"Ingresando..."` durante la petición.
   - Sanitización de `returnUrl`: solo acepta `returnUrl` si inicia con `/backoffice` y no contiene `//`; de lo contrario usa `/backoffice/players`.
2. **`BackofficeSidebar` (`src/app/shared/ui/sidebars/backoffice-sidebar/`)**:
   - Inyecta `AuthService` con `inject(AuthService)`.
   - Reemplaza `"Freddy"` / `"Administrador"` por `{{ authService.displayName() }}` y `{{ authService.primaryRole() }}`.
   - Reemplaza `<a routerLink="/backoffice/settings">Desconectarse</a>` por `<button type="button" class="logout-btn" (click)="onLogout()">Desconectarse</button>` manteniendo el estilo del submenú.
   - Condiciona las secciones con `@if`:
     - Bloque **Torneos**: `@if (authService.hasPermission('tournaments:read'))` (y `Crear torneo` solo si `tournaments:create`).
     - Bloque **Jugadores**: `@if (authService.hasPermission('players:read'))` (y `Registrar jugador` solo si `players:create`).

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**:
  - `tsc -p tsconfig.app.json --noEmit` (0 errores).
  - `ng build` (0 errores, incluyendo prerender SSR de `/auth/login` y `RenderMode.Client` en `backoffice/**`).
- **Unitarias / Componentes**:
  - `auth.service.spec.ts` (o cobertura en `login.spec.ts`): `login` exitoso `ADMIN`/`STAFF`, bloqueo `PLAYER` sin `backoffice:access`, `logout`, `hasPermission`, SSR-safety sin `localStorage`.
  - `auth.interceptor.spec.ts`: inyección de header `Bearer`, manejo de `401` (limpieza + redirección) y exclusión de `/auth/login`.
  - `auth.guard.spec.ts` / `permission.guard.spec.ts`: redirección a `/auth/login?returnUrl=...`, rehidratación vía `/auth/me`, bloqueo por permiso faltante.
- **UI E2E (Navegador)**:
  - Flujo completo: intento sin sesión a `/backoffice/players` → redirección a `/auth/login` → error con contraseña inválida → login válido `ADMIN` → verificación de sidebar dinámico y tabla de jugadores cargada con Bearer token → recarga de página manteniendo sesión → logout exitoso.

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y `front-tamanaco/AGENTS.md`.
- [x] SSR-safe (`isPlatformBrowser` + `RenderMode.Client` en `backoffice/**`), Signals y guards funcionales de Angular 21.
- [x] **Aprobado por el usuario (Gate 2)**.
