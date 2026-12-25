# Reglas Frontend — Angular 21 (`front-tamanaco/`)

## Arquitectura y Convenciones
- **Standalone components** siempre (sin `NgModule`).
- **Estado reactivo con Signals** (`signal`, `computed`, `input`, `output`) y `inject()` en lugar de inyección por constructor.
- **Estructura por features**:
  - `src/app/features/<dominio>/{pages,components,services}/`
  - `src/app/shared/ui/{atoms,molecules,organisms,layouts,headers,footers,sidebars}/`
  - `src/app/shared/{models,services}/`
- **Formularios**: `ReactiveFormsModule` tipado (`FormGroup`, `FormControl`, `FormArray`) con `Validators` acordes a la nulabilidad y formato del backend/DDL (ej. `Email.address` con `Validators.email`, `place_placeKey` requerido).

## Alineación con Backend y DDL
- Todo modelo/payload en `src/app/shared/models/` debe coincidir con los DTOs y nombres de campos reales de `api-tamanaco`.
- Nunca usar imports de servidor (`express`, `fs`, etc.) dentro de componentes de navegador (cuidado con auto-imports como `Router` desde `express` en lugar de `@angular/router`).
- Importar explícitamente directivas/pipes usados en templates (ej. `FlexRenderDirective` cuando se use `*flexRender` con TanStack Table).

## Validación Obligatoria
- Antes de cerrar cambios en `front-tamanaco/`:
  1. `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (0 errores).
  2. Verificar compilación de bundles (`ng build --configuration development`) sin nuevos errores ni warnings de plantilla.
  3. Tener en cuenta la deuda conocida de prerenderizado SSR en rutas con `:id` (documentada en `docs/PROJECT_CONTEXT.md`).
