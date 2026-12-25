# Contexto del Proyecto — Tamanaco Tennis Management

> **Documento vivo**: lectura obligatoria para todos los equipos de agentes al iniciar cualquier tarea. Actualizar siempre que cambie la arquitectura, los módulos, el modelo de datos, los entornos o la deuda técnica.

## 1. Resumen del Producto
Sistema integral de gestión de tenis para el Club Tamanaco: administración de jugadores, perfiles y RBAC, clubes y canchas, rankings y categorías, torneos (fases, inscripciones singles/dobles, partidos, sets y estadísticas) y finanzas (cuentas de jugador, productos, cargos, pagos y asignaciones de pago).

## 2. Stack Tecnológico y Monorepo
| Capa | Carpeta | Tecnología | Estado |
| :--- | :--- | :--- | :--- |
| **Base de Datos** | `sql/` | PostgreSQL (Neon en dev; Docker Postgres 16 para SQA test) | **38 tablas, 51 FKs**, sincronizado con Neon |
| **Backend API** | `api-tamanaco/` | NestJS 11 + TypeORM 1.1 + `pg` (`synchronize: false`) | **38/38 entidades** mapeadas y alineadas 1:1 con DDL |
| **Frontend Web** | `front-tamanaco/` | Angular 21 (standalone, signals, SSR configurado, TanStack Table) | Operativo en features `auth`, `players`, `tournaments`, `finances` |
| **Orquestación Agentes** | `.agents/` + `AGENTS.md` | 5 equipos SDLC + `run_workflow` (Python 3.13) + Notion/GitHub | Configurado |

## 3. Mapa de Dominios de Base de Datos (38 Tablas)
Fuente única de verdad: `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-place.sql` (363 filas), `sql/insert-status.sql` (2 filas).

* **Jugadores y Contacto (10)**: `Place`, `Club`, `Player`, `Email` (`address` único, `Player_profileKey` nullable), `IdentityDocument` (1:1 con `Player`), `Phone`, `PlayerClub` (UQ par), `PlayerStatus`, `Status`, `Verification`.
* **Dobles y Categorías (5)**: `Double`, `PlayerDouble` (UQ par), `Ranking`, `TennisCategory`, `PlayerTennisCategory` (PK simple `PlaTenCatKey` + UQ par).
* **Torneos, Partidos y Canchas (11)**: `Tournament`, `Participation` (arco XOR `Player`/`Double`), `TournamentStage` (recursiva nullable), `StageParticipation` (UQ par), `Match`, `MatchStatus`, `RecordStatusMatch` (PK simple), `Set`, `PlayerMatch` (arco XOR `Player`/`Double`), `Pitch`, `PitchMatch` (PK compuesta `(datePitchMatch, Pitch_pitchKey, Match_matchKey)`).
* **Estadísticas (1)**: `Stats` (arco XOR `Player`/`Participation` + UQ 1:1 en ambos).
* **Finanzas (6)**: `Account` (1:1 con `Player`), `Product`, `Charge` (arco XOR `Product`/`Participation` + UQ 1:1 en `Participation`), `PaymentMethod`, `Payment` (vinculado a `Account` y `PaymentMethod`), `PaymentAllocation` (UQ par `Payment`/`Charge`).
* **Seguridad / RBAC (5)**: `Profile` (1:1 nullable con `Player`, FK a `Email`), `Role`, `Permission`, `RolePermission` (UQ par), `ProfileRole` (UQ par).

## 4. Estado Actual de Módulos Backend (`api-tamanaco/src/`)
* `players/`: `Player`, `Double`, `PlayerDouble` — CRUD completo de jugadores (`POST`/`GET`/`PATCH`/`DELETE`) con `ValidationPipe` + DTOs `class-validator`, alta transaccional de `Account` (1:1), `PlayerStatus` inicial (`Al día`), `PlayerTennisCategory` y `Stats`, mapeo de errores PG (`400`/`404`/`409`) y 19 tests en verde (`players.service.spec.ts`, `player.repository.spec.ts`, `players.controller.spec.ts`) + suite E2E `test/players.e2e-spec.ts`.
* `shared/`: `Place`, `Club`, `Email`, `Phone`, `IdentityDocument`, `PlayerClub`, `Verification`, `Stats`, `Status`, `PlayerStatus`, `Pitch`, `Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole` — servicios/repositorios base para catálogos y contacto; falta implementar servicios/controllers de Auth/RBAC (`Profile`/`Role`/`Permission`) y `Pitch`.
* `tennis-categories/`: `Ranking`, `TennisCategory`, `PlayerTennisCategory` — CRUD base.
* `tournaments/`: `Tournament`, `Participation`, `TournamentStage`, `StageParticipation`, `Match`, `MatchStatus`, `RecordStatusMatch`, `Set`, `PlayerMatch`, `PitchMatch` — CRUD base de `Tournament`; falta lógica de inscripciones, fases y partidos.
* `payments/`: `Payment`, `PaymentMethod`, `Product`, `Account`, `Charge`, `PaymentAllocation` — CRUD base de `Payment` y `Product`; falta lógica de cuentas corrientes (`Account`), cargos (`Charge`) y imputaciones (`PaymentAllocation`).

## 5. Política de Gobernanza, Git y Entornos
* **Ramas**: `feature/<ID>-<slug>` desde `dev` → PR hacia `dev` → promoción controlada a `main`.
* **Requisitos**: Híbrido **Notion** (gestión visual) + **`docs/specs/<ID>-<slug>/spec.md`** (contrato técnico en Git).
  * **Centro de Requisitos en Notion**: `https://app.notion.com/p/44139948fd4481d8b4b1c749e1d315ff?pvs=204` (borrador privado en *Espacio de Freddy Fernández*).
  * **Base de Datos Notion ("Requisitos y Prototipos por Módulo")**: `collection://44139948-fd44-8121-9109-000b2e6420f0` (Template ID: `44139948-fd44-8122-9545-c1d76a46dd56`).
  * **5 Módulos funcionales acordados**: `Cuentas` (Jugadores + Administradores/RBAC), `Pagos`, `Categorías`, `Torneos`, `Partidos`.
* **Quality Gates humanos**: Gate 1 (Requisitos), Gate 2 (Diseño), Gate 3 (Despliegue).
* **BD en versión actual**: reconstrucción limpia mediante `drop.sql` → `create.sql` → `alter.sql` → `insert-*.sql` + resincronización de secuencias.
* **Despliegue objetivo**: GitHub Actions (CI) + Contenedor/PaaS (Render/Railway/Cloud Run) para `api-tamanaco` + Vercel/Cloudflare/Docker para `front-tamanaco` + Neon PostgreSQL.

## 6. Deuda Técnica y Hallazgos Conocidos
1. **`FinancesPlayerTable` (`front-tamanaco`)**: importa `Router` desde `'express'` en lugar de `'@angular/router'` y emite warning `NG8116` por faltar `FlexRenderDirective` en `@Component.imports`.
2. **Autenticación / RBAC (próximo plan)**: las tablas y entidades (`Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`) ya existen, pero aún no hay módulo de Auth/JWT ni guards.
3. **`AppModule` SSL para BD local de pruebas**: `api-tamanaco/src/app.module.ts` hardcodea `ssl: { rejectUnauthorized: false }` sobre `DATABASE_URL`; conviene desactivar SSL para `localhost` cuando se corra `jest-e2e` contra `docker-compose.test.yml`.
4. **Cobertura de pruebas de otros módulos**: `players/` ya cuenta con 19 tests (unit + HTTP `ValidationPipe`) y suite E2E `players.e2e-spec.ts`; faltan pruebas para `payments`, `tournaments`, `tennis-categories` y `front-tamanaco`.
5. **Diagrama PDF (`docs/tamanaco_er.pdf`)**: quedó ligeramente detrás del DDL tras la consolidación de `create.sql` y `alter.sql`; el DDL es la fuente única de verdad.
