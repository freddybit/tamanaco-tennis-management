# [SPEC-012] Corregir SSR `RenderMode` en rutas dinámicas `:id` para pasar `ng build`

- **Estado**: `Pendiente Gate 1`
- **Fecha**: 2026-12-25
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44139948fd4481fab4e7fefbc6905a67?pvs=204
- **Rama objetivo**: `fix/SPEC-012-angular-ssr-routes`

---

## 1. Problema y Objetivo
`front-tamanaco/src/app/core/app.routes.server.ts` configura `RenderMode.Prerender` para `path: '**'`. Esto provoca que `ng build` falle al intentar prerenderizar rutas dinámicas con parámetros (`backoffice/players/:id` y `backoffice/players/:id/edit`) porque carecen de `getPrerenderParams`. El objetivo es ajustar las rutas del servidor para que las rutas del backoffice con parámetros dinámicos se rendericen en cliente (`RenderMode.Client`) o servidor (`RenderMode.Server`) y `ng build` pase en verde.

## 2. Alcance
### Incluido (In Scope)
- Actualizar `front-tamanaco/src/app/core/app.routes.server.ts` definiendo `RenderMode.Client` para `backoffice/**` (o específicamente las rutas parametrizadas `:id`) antes de la regla general.
- Verificar que `ng build --configuration development` y `ng build` finalicen con código `0` (sin errores de `getPrerenderParams`).

### Excluido (Out of Scope)
- Estrategias de SEO / prerenderizado dinámico con `getPrerenderParams` desde la BD.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Equipo / CI-CD / Usuarios | Compilar la app Angular y navegar a rutas con `:id` | El backoffice no debe requerir prerenderizado estático |

## 4. Historias de Usuario
- **HU-1**: Como desarrollador / release manager, quiero que `ng build` compile sin errores en rutas dinámicas `:id` para poder validar builds en SQA y CI/CD.

## 5. Reglas de Negocio
1. **RN-1**: Las rutas autenticadas del backoffice (`backoffice/**`) usan renderizado cliente (`RenderMode.Client`) para evitar prerenderizado estático de datos privados y dinámicos.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Compilación Angular en verde
- **Given** existen rutas parametrizadas como `backoffice/players/:id` y `backoffice/players/:id/edit`.
- **When** se ejecuta `node ./node_modules/@angular/cli/bin/ng.js build --configuration development` en `front-tamanaco/`.
- **Then** el comando finaliza con código de salida `0` sin errores de prerenderizado.

### Escenario 2: Navegación directa en navegador
- **Given** la app compilada está ejecutándose.
- **When** se accede directamente a `/backoffice/players/1`.
- **Then** la ruta carga correctamente en el navegador.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios.
- **Backend (`api-tamanaco/`)**: sin cambios.
- **Frontend (`front-tamanaco/`)**: `src/app/core/app.routes.server.ts`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Sincronizado con Notion.
- [ ] **Aprobado por el usuario (Gate 1)**.
