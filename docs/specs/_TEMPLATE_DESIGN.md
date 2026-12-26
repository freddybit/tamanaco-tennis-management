# [DESIGN-XXX] Diseño Técnico — Título del Requerimiento

- **Spec asociado**: `docs/specs/SPEC-XXX-slug/spec.md`
- **Estado**: `Borrador` | `Pendiente Gate 2` | `Aprobado`
- **Fecha**: YYYY-MM-DD
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/NNNN-...md` (si aplica)

---

## 1. Arquitectura General y Flujo
Descripción de alto nivel y diagrama Mermaid de componentes o secuencia.

```mermaid
sequenceDiagram
    participant UI as Angular UI
    participant API as NestJS Controller/Service
    participant DB as PostgreSQL
    UI->>API: HTTP Request
    API->>DB: Query / Transaction
    DB-->>API: Result
    API-->>UI: HTTP Response
```

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`**: tablas, columnas, tipos, nulabilidad, PK, `UNIQUE`, `CHECK`.
- **Cambios en `sql/alter.sql`**: nuevas FKs y política `ON DELETE`.
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: orden de drop y datos semilla requeridos.
- **Impacto en entidades TypeORM**: entidades nuevas o modificadas.

## 3. Contratos de API Backend (`api-tamanaco/`)
### Endpoints
| Método | Ruta | Auth / Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| POST | `/api/...` | `module:action` | `CreateXDto` | `XResponseDto` | `201`, `400`, `409` |

### Validaciones y Transacciones
- Reglas `class-validator`, uso de `QueryRunner` y manejo de arcos XOR / unicidad.

## 4. Diseño Frontend (`front-tamanaco/`)
- **Rutas**: nuevas o modificadas (indicar `RenderMode` si lleva parámetros `:id`).
- **Modelos y Servicios**: archivos en `shared/models/` y `features/<dominio>/services/`.
- **Componentes**: páginas, formularios, tablas, estados (`loading`, `empty`, `error`).

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: schema-sync, builds, lint, seguridad.
- **Unitarias**: casos clave de servicios/componentes.
- **API E2E**: endpoints y escenarios *Given/When/Then* contra BD de pruebas.
- **UI E2E**: flujo crítico en navegador.

## 6. Checklist de Aprobación (Gate 2)
- [ ] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [ ] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes.
- [ ] **Aprobado por el usuario (Gate 2)**.
