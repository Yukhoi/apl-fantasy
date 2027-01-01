# User Team Players

## Responsibility and current status

**IMPLEMENTED.** This module creates the initial roster and reads the active roster. Transfers later deactivate and replace membership rows.

## Source locations

- apps/apis/src/modules/user-team-players/user-team-players.module.ts
- application/use-cases and application/dto
- domain/constants, domain/entities, and domain/repositories
- infrastructure/repositories/prisma-user-team-player.repository.ts
- presentation/controllers/user-team-players.controller.ts

## Domain layer

UserTeamPlayerEntity represents a membership record and historical timestamps. SquadPlayerEntity and SquadPlayerClubEntity carry included player/club information. Rules define a 15-player roster: 2 GK, 5 DEF, 5 MID, 3 FWD, with no more than 3 players from one real club.

## Application layer

CreateInitialSquadUseCase checks exactly 15 unique IDs, team existence/ownership, no existing active roster, player existence, positional quotas, club cap, and total current price within the team budget. It computes remaining budget and records current prices as purchasePrice. GetUserTeamPlayersUseCase returns the active roster.

## Infrastructure layer

PrismaUserTeamPlayerRepository reads active rows with player and club, sorted by joinedAt ascending. createInitialSquadWithBudgetUpdate runs an interactive transaction: conditional team update checks expected version and no active membership, adjusts budget and increments version, then createMany writes all roster entries. A concurrent mismatch raises UserTeamConcurrencyConflictError.

The repository also has a createMany path that versions team IDs in sorted order before membership writes; inspect callers before relying on it.

## Presentation layer

- POST /api/user-teams/:userTeamId/players, guarded; creates initial roster
- GET /api/user-teams/:userTeamId/players, guarded; reads active roster

Both use team ownership checks in application behavior. Route IDs are UUID-validated.

## Dependency injection

UserTeamPlayersModule imports UserTeamsModule and PlayersModule. It consumes USER_TEAM_REPOSITORY and PLAYER_REPOSITORY and exports USER_TEAM_PLAYER_REPOSITORY for TransfersModule.

## Database models and persistence

UserTeamPlayer stores team/player IDs, purchasePrice, isActive, joinedAt, and nullable leftAt. The schema has indexes but no unique constraint on team/player or one active membership per pair. Player deletion is restricted; team deletion cascades.

## Business rules and invariants

The initial roster is 15 unique players with the declared position counts, a three-per-club maximum, and total current price not exceeding budgetLimit. It persists each current price as purchasePrice and updates budgetBalance atomically with membership insertion.

## Transactions and concurrency

Initial roster creation uses UserTeam.version as a compare-and-swap guard and rechecks absence of active roster inside the transaction. A zero-row conditional update raises UserTeamConcurrencyConflictError and the transaction rolls back. Application maps this to HTTP Conflict.

## Authentication and authorization

Both routes use JwtAuthGuard. Use cases check that the authenticated user owns the requested team.

## Error handling

Bad input maps to BadRequestException; missing team/player to NotFoundException; wrong owner to ForbiddenException; duplicate existing roster and concurrency conflict to ConflictException.

## Existing tests

Use-case specs cover initial squad and active roster; repository unit specs cover persistence behavior. Tests were not executed.

## Cross-module dependencies

Consumes team and player repository abstractions; Transfers consumes the membership repository abstraction. Its membership model is the shared source of active roster state.

## Development guidance

Preserve roster quota, uniqueness, club cap, budget, ownership, and transaction conditions. For changes that affect player membership, inspect transfer deactivation/reactivation behavior and historical fields. The database does not enforce one active team/player row.

## Known limitations

There is no schema unique key preventing duplicate active memberships. Current application and transaction checks are relevant, but no new integrity or concurrency policy is implied here.

## Source references

- apps/apis/src/modules/user-team-players
- apps/apis/src/modules/user-teams
- apps/apis/src/modules/players
- apps/apis/src/modules/transfers/infrastructure/repositories/prisma-transfer-batch.repository.ts
- apps/apis/prisma/schema.prisma
