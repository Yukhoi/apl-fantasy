# User Teams

## Responsibility and current status

**IMPLEMENTED.** User Teams creates fantasy teams and reads teams for the current user or by ID with ownership enforcement.

## Source locations

- apps/apis/src/modules/user-teams/user-teams.module.ts
- application/use-cases, application/dto, and application/mappers/user-team.mapper.ts
- domain/entities, domain/constants, domain/errors, and domain/repositories
- infrastructure/repositories/prisma-user-team.repository.ts
- presentation/controllers/user-teams.controller.ts

## Domain layer

UserTeamEntity holds owner/season, name, budget, free-transfer, points, timestamp, and version state. UserTeamRepository defines create and lookup/update operations. UserTeamConcurrencyConflictError represents a failed expected-version update. Constants include initial budget 100.00 and initial free transfers 2.

## Application layer

CreateUserTeamUseCase checks season existence and prechecks for an existing user/season team before creating one. GetMyUserTeamUseCase finds a team for the current owner and season; GetUserTeamByIdUseCase enforces ownership. UserTeamMapper maps entity data to response DTO.

## Infrastructure layer

PrismaUserTeamRepository maps UserTeam records. updateBudgetBalance uses updateMany with team ID and expected version, writes the new balance and increments version. Zero rows raises UserTeamConcurrencyConflictError; an unexpected count raises generic Error.

## Presentation layer

- POST /api/user-teams, guarded
- GET /api/user-teams/me?seasonId=…, guarded
- GET /api/user-teams/:userTeamId, guarded and owner-checked in the use case

IDs are UUID-validated where used. Exact response shapes should be read from the current DTO/controller.

## Dependency injection

UserTeamsModule imports SeasonsModule, binds USER_TEAM_REPOSITORY to PrismaUserTeamRepository, and exports that repository token. It also exposes team use cases to its controller.

## Database models and persistence

UserTeam is unique by userId+seasonId and stores budgetLimit, budgetBalance, freeTransfers, totalPoints, and version. Team-owned children cascade on deletion in the schema.

## Business rules and invariants

The precheck supports a clear conflict response but the schema unique constraint is the durable uniqueness boundary. Team access is owner-scoped. The repository has an optimistic version predicate for budget writes.

## Transactions and concurrency

The standalone budget update is compare-and-swap by version and increments version. Initial roster creation and transfer writes use transaction-level team versioning in their own modules. This does not mean every related write uses the same protocol.

## Authentication and authorization

Controller routes use JwtAuthGuard. By-ID ownership is also checked in the use case, which compares the stored userId with the authenticated user ID.

## Error handling

Use cases map missing/foreign teams and conflicts to Nest HTTP exceptions. Repository count mismatches can surface as domain conflict or generic Error. There is no global exception filter.

## Existing tests

Use-case specs cover create, current-user lookup, and by-ID behavior. Tests were not executed.

## Cross-module dependencies

UserTeamsModule imports SeasonsModule and uses GetSeasonByIdUseCase. UserTeamPlayersModule and TransfersModule consume USER_TEAM_REPOSITORY.

## Development guidance

For team-owned writes, inspect team version reads and updates, ownership validation, and each transaction. Use schema uniqueness as the final user/season constraint. Do not assume the initial free-transfer value describes later accrual rules.

## Known limitations

This module’s single repository update is version-guarded; transaction semantics and team-specific rules also live in User Team Players and Transfers.

## Source references

- apps/apis/src/modules/user-teams
- apps/apis/src/modules/user-team-players
- apps/apis/src/modules/transfers
- apps/apis/prisma/schema.prisma
