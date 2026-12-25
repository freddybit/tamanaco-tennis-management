# Reglas Backend — NestJS + TypeORM (`api-tamanaco/`)

## Arquitectura por Módulos
Cada dominio sigue estrictamente la separación:
`controllers/` → `services/` → `repositories/` → `entities/` + `dto/`.
- **Controllers**: solo ruteo HTTP, validación de DTOs y delegación al servicio. Sin lógica de negocio ni acceso directo a TypeORM.
- **Services**: reglas de negocio, transacciones (`DataSource.createQueryRunner()`), manejo de excepciones HTTP (`BadRequestException`, `NotFoundException`, `ConflictException`, `InternalServerErrorException`).
- **Repositories**: encapsulan queries y relaciones TypeORM (`@InjectRepository`).

## Reglas TypeORM (Strict Schema Sync)
- `synchronize` es **`false`** siempre en `AppModule`. Jamás activarlo.
- Toda tabla de `sql/create.sql` debe tener su entidad registrada en `TypeOrmModule.forFeature([...])` de su módulo (`players`, `shared`, `tournaments`, `tennis-categories`, `payments`).
- **Nombres en minúsculas exactas**: todos los decoradores `@Entity('...')`, `@PrimaryGeneratedColumn({ name: '...' })`, `@Column({ name: '...' })` y `@JoinColumn({ name: '...' })` deben coincidir en minúsculas con PostgreSQL.
- **Fidelidad 1:1 con el DDL**: igualar `type`, `length`, `precision`, `scale`, `nullable`, `default`, `unique`, `@Unique`, `@Check` y `onDelete: 'CASCADE'`.
- **Arcos XOR** (`Participation`, `PlayerMatch`, `Charge`, `Stats`): validar en servicio/DTO antes de persistir que exactamente una de las dos FKs exclusivas tenga valor.

## Validación y Pruebas
- Preferir clases DTO con decoradores `class-validator` / `class-transformer` para nuevos endpoints.
- Antes de cerrar cualquier cambio en `api-tamanaco/`:
  1. `node ./node_modules/@nestjs/cli/bin/nest.js build` (0 errores).
  2. `node ../.agents/scripts/verify-schema-sync.js` (0 diferencias con `sql/`).
  3. Tests unitarios (`jest`) y E2E (`jest --config ./test/jest-e2e.json`) en verde.
