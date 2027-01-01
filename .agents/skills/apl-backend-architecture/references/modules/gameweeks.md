# Gameweeks

## Responsibility and current status

**IMPLEMENTED.** Gameweeks provides season/number-filtered list and by-ID reads. It has no squad or scoring application behavior.

## Source locations

- apps/apis/src/modules/gameweeks/gameweeks.module.ts
- application/dto and application/use-cases
- domain/entities/gameweek.entity.ts and domain/repositories/gameweek.repository.ts
- infrastructure/repositories/prisma-gameweek.repository.ts
- presentation/controllers/gameweeks.controller.ts

## Domain layer

GameweekEntity and GameweekRepository represent gameweek data and reads.

## Application layer

GetAllGameweeksUseCase and GetGameweekByIdUseCase delegate list/detail reads.

## Infrastructure layer

PrismaGameweekRepository supports filters by seasonId and gwNumber and sorts list results by gwNumber ascending. It maps Prisma rows into the domain entity.

## Presentation layer

- GET /api/gameweeks with seasonId and gwNumber filters
- GET /api/gameweeks/:gameweekId

The ID uses UUID validation. Routes are public in source.

## Dependency injection

GameweeksModule binds GAMEWEEK_REPOSITORY to PrismaGameweekRepository and exports that token for TransfersModule.

## Database models and persistence

Gameweek has a UUID ID, seasonId, gwNumber, deadlineAt, startsAt, and endsAt. It is unique by season+gwNumber and deadlineAt is indexed. Season deletion cascades to Gameweek in the schema.

## Business rules and invariants

The read module exposes deadline data. Transfer eligibility is enforced in Transfers, including a transaction-time recheck. This module has no squad lock, scoring, or submission behavior.

## Transactions and concurrency

Not applicable to current list/detail reads.

## Authentication and authorization

Routes are public in the controller.

## Error handling

Missing detail behavior is mapped by the use case. No global exception filter was found.

## Existing tests

Use-case specs cover list and by-ID behavior. Tests were not executed in this assignment.

## Cross-module dependencies

TransfersModule consumes GAMEWEEK_REPOSITORY. Gameweek schema also relates to fixtures, squads, transfer batches, and credit ledger records, but schema relations do not imply runtime implementations.

## Development guidance

For deadline-aware work, inspect both this read module and the transfer repository’s authoritative-time pattern. Do not infer gameweek submission or lock rules from the deadline field.

## Known limitations

The registered module is read-only. Gameweek Squad schema declarations have no corresponding application/API implementation at this snapshot.

## Source references

- apps/apis/src/modules/gameweeks
- apps/apis/src/modules/transfers
- apps/apis/prisma/schema.prisma
