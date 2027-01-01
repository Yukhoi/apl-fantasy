# Fixtures

## Responsibility and current status

**IMPLEMENTED.** Fixtures provides fixture list and detail reads.

## Source locations

- apps/apis/src/modules/fixtures/fixtures.module.ts
- application/dto and application/use-cases
- domain/entities/fixture.entity.ts and domain/repositories/fixture.repository.ts
- infrastructure/repositories/prisma-fixture.repository.ts
- presentation/controllers/fixtures.controller.ts

## Domain layer

FixtureEntity and FixtureRepository define fixture read data and operations.

## Application layer

GetAllFixturesUseCase coordinates filters; GetFixtureByIdUseCase returns one fixture.

## Infrastructure layer

PrismaFixtureRepository filters by seasonId, gameweekId, status, and clubId where the club may be home or away. Results sort by kickoffAt ascending.

## Presentation layer

- GET /api/fixtures with seasonId, gameweekId, clubId, and status filters
- GET /api/fixtures/:fixtureId

The detail ID is UUID-validated. Routes are public in source.

## Dependency injection

FixturesModule binds FIXTURE_REPOSITORY to PrismaFixtureRepository. No exported cross-module provider was observed.

## Database models and persistence

Fixture relates to Season, Gameweek, and home/away Clubs. Schema indexes seasonId, gameweekId, and kickoffAt. Season/Gameweek deletes cascade; club references restrict deletion.

## Business rules and invariants

Fixture reads expose scheduled data; no fixture mutation or result-processing workflow was found in this module.

## Transactions and concurrency

Not applicable to the observed read-only operations.

## Authentication and authorization

Routes are public in the controller.

## Error handling

Missing fixture detail uses not-found behavior. No global exception filter was found.

## Existing tests

No Fixtures module test source was found in the inspected paths. Tests were not run.

## Cross-module dependencies

No Nest imports were observed. Its schema relationships do not create module imports.

## Development guidance

Preserve the home-or-away club filter semantics and kickoff ordering when extending list behavior. Inspect the DTO, repository query, and response mapping together.

## Known limitations

The module is read-only and has no locally found specs.

## Source references

- apps/apis/src/modules/fixtures
- apps/apis/prisma/schema.prisma
