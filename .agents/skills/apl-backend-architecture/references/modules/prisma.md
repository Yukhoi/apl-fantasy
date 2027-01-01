# Prisma

## Responsibility and current status

**SHARED INFRASTRUCTURE.** PrismaModule owns the shared PrismaService provider and lifecycle connection to PostgreSQL. It is not a business module.

## Source locations

- apps/apis/src/prisma/prisma.module.ts
- apps/apis/src/prisma/prisma.service.ts
- apps/apis/prisma/schema.prisma
- apps/apis/prisma/migrations

## Domain layer

Not applicable. Prisma is infrastructure. Feature modules define repository contracts and entities.

## Application layer

Not applicable. Application use cases should consume repository contracts rather than PrismaService directly, following the dominant pattern. Existing domain/application imports of Prisma types are documented as exceptions in [architecture conventions](../architecture-conventions.md).

## Infrastructure layer

PrismaService extends PrismaClient with PrismaPg and DATABASE_URL. It calls connect during Nest onModuleInit. Feature repositories inject this shared service and map results. PrismaModule is global and exports PrismaService.

## Presentation layer

Not applicable. The module exposes no HTTP routes.

## Dependency injection

AppModule registers PrismaModule. Its global provider is PrismaService. Feature modules bind their own repository tokens to Prisma-backed classes.

## Database models and persistence

The schema and migrations live under apps/apis/prisma. See [database architecture](../database-architecture.md) for keys, relationships, decimals, dates, transaction patterns, and the schema-only boundary.

## Business rules and invariants

Prisma infrastructure defines no business policy. Constraints in schema and migrations are persistence declarations; compare them with application behavior.

## Transactions and concurrency

Interactive transaction usage belongs to repositories that own the atomic persistence operation, including initial roster creation and transfer confirmation. PrismaModule provides the client but does not choose transaction boundaries or a universal concurrency protocol.

## Authentication and authorization

Not applicable.

## Error handling

Prisma errors are handled in feature repositories/use cases where implemented. There is no global exception filter in bootstrap.

## Existing tests

No PrismaModule-specific test source was found. Feature repository tests cover selected Prisma-backed behavior. Tests were not run.

## Cross-module dependencies

All feature Prisma repositories consume PrismaService. AppModule registers the global provider.

## Development guidance

Use current Prisma schema, repository, and checked-in migration source to understand persistence. Do not infer deployed state from these files. Do not use database access, Prisma CLI, SQL, migration, reset, or seed operations unless separately authorized.

## Known limitations

This reference describes checked-in code only. It does not validate connectivity, generated client state, migration application, or deployed PostgreSQL schema.

## Source references

- apps/apis/src/prisma
- apps/apis/prisma/schema.prisma
- apps/apis/prisma/migrations
- apps/apis/src/modules/*/infrastructure/repositories
