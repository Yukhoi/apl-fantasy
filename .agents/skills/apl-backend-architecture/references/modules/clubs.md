# Clubs

## Responsibility and current status

**IMPLEMENTED.** Clubs is a read-only reference-data module for club list and detail queries.

## Source locations

- apps/apis/src/modules/clubs/clubs.module.ts
- application/use-cases and application/dto
- domain/entities/club.entity.ts and domain/repositories/club.repository.ts
- infrastructure/repositories/prisma-club.repository.ts
- presentation/controllers/clubs.controller.ts

## Domain layer

ClubEntity and ClubRepository represent the club data and its read operations.

## Application layer

GetAllClubsUseCase and GetClubByIdUseCase delegate to the repository and produce club response data.

## Infrastructure layer

PrismaClubRepository reads Club records and maps them to ClubEntity. The all-clubs query sorts by name ascending.

## Presentation layer

- GET /api/clubs
- GET /api/clubs/:clubId

The ID parameter is UUID-validated. These lookup routes are public in source.

## Dependency injection

ClubsModule binds CLUB_REPOSITORY to PrismaClubRepository and provides the two use cases. No cross-module export was observed.

## Database models and persistence

Club has a UUID key, name, optional shortName, and a unique name declaration. It relates to players and fixtures. Foreign-key behavior must be checked on the specific relation.

## Business rules and invariants

No mutation or club business-rule workflow was found in this module.

## Transactions and concurrency

Not applicable to the observed read-only operations.

## Authentication and authorization

The two read routes have no guard in this controller.

## Error handling

GetClubById handles missing records through application-level not-found behavior. No global exception filter was found.

## Existing tests

No Clubs module test source was found in the inspected paths. Tests were not run.

## Cross-module dependencies

There are no Nest module imports. Player and Fixture data relate to Club through schema relations; those data relationships are not module imports.

## Development guidance

For new club reads, follow the existing use-case/repository path and response DTO. For writes or club lifecycle rules, clarify behavior first; the module currently establishes no mutation pattern.

## Known limitations

This module provides reads only in the inspected implementation and has no locally found module specs.

## Source references

- apps/apis/src/modules/clubs
- apps/apis/prisma/schema.prisma
