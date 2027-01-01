# Seasons

## Responsibility and current status

**IMPLEMENTED.** Seasons provides list, active-season, and by-ID reads used by the API and User Teams.

## Source locations

- apps/apis/src/modules/seasons/seasons.module.ts
- application/use-cases and application/dto
- domain/entities/season.entity.ts and domain/repositories/season.repository.ts
- infrastructure/repositories/prisma-season.repository.ts
- presentation/controllers/seasons.controller.ts

## Domain layer

SeasonEntity and SeasonRepository define season information and read operations.

## Application layer

GetAllSeasonsUseCase lists seasons; GetCurrentSeasonUseCase selects the Active season; GetSeasonByIdUseCase loads one season.

## Infrastructure layer

PrismaSeasonRepository maps Prisma records to SeasonEntity. List order is startDate descending. Current lookup uses SeasonStatus.Active.

## Presentation layer

- GET /api/seasons
- GET /api/seasons/current
- GET /api/seasons/:seasonId

The detail ID is UUID-validated. These routes are public in source.

## Dependency injection

SeasonsModule binds SEASON_REPOSITORY to PrismaSeasonRepository. It exports GetSeasonByIdUseCase and GetCurrentSeasonUseCase; UserTeamsModule imports SeasonsModule and consumes GetSeasonByIdUseCase.

## Database models and persistence

Season has a UUID ID, unique name, status enum, startDate and endDate stored as PostgreSQL DATE, and relations to gameweeks, fixtures, teams, and private leagues.

## Business rules and invariants

“Current” is represented by status Active in the observed use case, not calculated from the date range.

## Transactions and concurrency

Not applicable to the observed reads.

## Authentication and authorization

The read routes are public in the controller.

## Error handling

By-ID missing data uses not-found behavior. No global exception filter was found.

## Existing tests

No Seasons module test source was found in the inspected paths. Tests were not run.

## Cross-module dependencies

UserTeamsModule consumes GetSeasonByIdUseCase. Schema relations connect Season to several data areas without creating Nest imports.

## Development guidance

Preserve the status-based current-season behavior unless product requirements explicitly change it. For team creation or season-scoped behavior, review both Seasons and User Teams.

## Known limitations

Only read use cases are present in the inspected module; there are no locally found module specs.

## Source references

- apps/apis/src/modules/seasons
- apps/apis/src/modules/user-teams/user-teams.module.ts
- apps/apis/prisma/schema.prisma
