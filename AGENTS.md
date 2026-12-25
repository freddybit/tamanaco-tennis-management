# Reglas Globales — Tamanaco Tennis Management

## 1. Fuente Única de Verdad y Memoria Persistente
- **Base de datos**: [sql/create.sql](sql/create.sql) y [sql/alter.sql](sql/alter.sql) son la única fuente de verdad del esquema. Todo cambio en BD se refleja ahí (más `sql/drop.sql` y semillas `sql/insert-*.sql`) antes o junto con TypeORM y Angular.
- **Lectura obligatoria al iniciar cualquier tarea**: lee [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) y las últimas entradas de [docs/BITACORA.md](docs/BITACORA.md) para trabajar con el estado real del proyecto.
- **Cierre obligatorio (Definition of Done)**: ninguna fase ni feature se cierra sin agregar una entrada en [docs/BITACORA.md](docs/BITACORA.md) (y actualizar [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) si cambió arquitectura, módulos, entidades o deuda técnica).

## 2. Flujo de Trabajo de los 5 Equipos y Quality Gates
1. **Equipo 1 — Análisis (`team-1-requirements`)**: Notion ↔ `docs/specs/<ID>-<slug>/spec.md`. **GATE 1 humano obligatorio.**
2. **Equipo 2 — Diseño (`team-2-design`)**: `docs/specs/<ID>-<slug>/design.md` + ADRs en `docs/adr/`. **GATE 2 humano obligatorio.**
3. **Equipo 3 — Implementación + Verificadores (`team-3-implement` / `team-3-verify`)**: implementación por capa + auditoría paralela solo-lectura (DB, Back, Front). Itera automáticamente hasta `PASS`.
4. **Equipo 4 — SQA (`team-4-sqa`)**: pruebas estáticas y dinámicas (contra BD de pruebas separada). Itera automáticamente con Equipo 3 hasta pasar verde.
5. **Equipo 5 — Despliegue (`team-5-deploy`)**: checklist de release, CI/CD, Docker y despliegue. **GATE 3 humano obligatorio.**

## 3. Gobernanza Git
- Crea siempre una rama por feature desde `dev`: `feature/<ID>-<slug>` (o `fix/<ID>-<slug>`).
- **Prohibido** hacer push o merge directo a `main` o `dev`; todo entra por Pull Request hacia `dev`.
- Usa **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- Nunca commitees secretos ni `.env`.

## 4. Reglas de Seguridad y Entornos
- Nunca ejecutes pruebas destructivas (`drop.sql`) contra producción ni contra la BD de desarrollo sin indicación explícita; las pruebas dinámicas de SQA usan exclusivamente la BD de pruebas aislada (`docker-compose.test.yml` o `DATABASE_URL_TEST`).
- Para ejecutar builds en Windows PowerShell donde `npm.ps1` esté restringido, invoca directamente `node ./node_modules/...` o `npm.cmd`.
