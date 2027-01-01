# Transfers

## Responsibility and current status

**IMPLEMENTED.** Transfers validates and persists a confirmed batch of player swaps. It coordinates team, gameweek, active membership, player pricing, transfer allowance, and ledger changes.

## Source locations

- apps/apis/src/modules/transfers/transfers.module.ts
- application/use-cases/execute-transfer-batch.use-case.ts and application/dto
- domain/constants, domain/entities, domain/errors, and domain/repositories
- infrastructure/repositories/prisma-transfer-batch.repository.ts
- presentation/controllers/transfers.controller.ts and presentation/dto

## Domain layer

TransferBatchEntity and TransferEntity represent transfer records. POINTS_PER_EXTRA_TRANSFER is 4; FREE_TRANSFERS_PER_GAMEWEEK is 2. TransferDeadlinePassedError is a domain error. The use case also depends on the UserTeam concurrency error.

## Application layer

ExecuteTransferBatchUseCase checks team existence and ownership, gameweek existence and season match, and an application-clock deadline. It requires a nonempty batch, unique outgoing/incoming IDs, outgoing active players, incoming inactive players, matching positions, existing players, a resulting maximum of three per real club, and nonnegative budget. It uses Decimal arithmetic. Current market price is the sell/buy snapshot; extra transfers incur the configured points cost. It submits calculated state and the expected team budget/free-transfer/version values to the repository.

## Infrastructure layer

PrismaTransferBatchRepository uses one interactive transaction. It first conditionally updates UserTeam against expected budgetBalance, freeTransfers, and version, and increments version. It then reads deadline and PostgreSQL clock_timestamp() AT TIME ZONE 'UTC'; acceptedAt >= deadline rejects. On success it writes a confirmed batch, transfer detail rows, deactivates each outgoing active membership (expecting exactly one), creates new active membership rows at buyPrice, and records a negative TransferCreditLedger delta when free transfers are used. Errors abort the transaction. No retry loop was found.

## Presentation layer

POST /api/user-teams/:userTeamId/transfers is guarded and returns HTTP 201. Request validation is local and stricter than the global pipe on unknown values and implicit conversion. The controller wraps the response in a data object. Team ownership is also checked by the use case.

## Dependency injection

TransfersModule imports AuthModule, UserTeamsModule, UserTeamPlayersModule, PlayersModule, and GameweeksModule. ExecuteTransferBatchUseCase receives TRANSFER_BATCH_REPOSITORY, USER_TEAM_REPOSITORY, GAMEWEEK_REPOSITORY, USER_TEAM_PLAYER_REPOSITORY, and PLAYER_REPOSITORY tokens.

## Database models and persistence

Writes involve UserTeam, TransferBatch, Transfer, UserTeamPlayer, and TransferCreditLedger. Transfer rows snapshot sellPrice and buyPrice. ConfirmedAt and new membership joinedAt use repository acceptedAt. TransferBatch.budgetBalanceAfter is nullable in current schema/migration declarations.

## Business rules and invariants

The user must own the team; the gameweek must share its season; each swap preserves position; the resulting active roster respects the club cap; the batch cannot overspend; and each outgoing membership update must affect exactly one row. Extra transfers cost 4 points each according to the constant. The exact free-transfer state calculation is in the current use case and should be re-read before changes.

## Transactions and concurrency

The repository applies a team-state compare-and-swap using expected budget, free transfers, and version. Zero matches becomes UserTeamConcurrencyConflictError and is mapped by the application to ConflictException. Deadline validation is repeated inside the same transaction after the CAS. All batch, transfer, membership, and ledger writes are atomic; there is no retry.

## Authentication and authorization

The controller uses JwtAuthGuard and passes authenticated sub to the use case. The use case verifies team ownership.

## Error handling

BadRequestException covers invalid business input and deadline rejection; ConflictException covers team concurrency; ForbiddenException covers wrong owner; NotFoundException covers missing team, gameweek, or players. Repository count mismatches can throw generic Error and roll back.

## Existing tests

Source includes use-case, repository unit, repository integration, controller, and HTTP E2E tests. Tests were not executed.

## Cross-module dependencies

Uses team state, gameweek deadlines, active roster membership, and player data through exported tokens. It is the only inspected runtime flow that writes confirmed transfer batches and historical membership changes.

## Development guidance

Preserve the transaction ordering and dual deadline checks when changing confirmation behavior. Re-read the use case and repository together before altering price snapshots, free transfers, points cost, version predicates, or acceptedAt. Any policy for synchronizing a future Gameweek Squad with transfers is undecided in this snapshot.

## Known limitations

The transaction uses a raw time query whose behavior against a deployed PostgreSQL configuration was not verified. Transfer persistence has no automatic retry. Generic infrastructure errors may escape as internal errors. No conclusions about production database state are made.

## Source references

- apps/apis/src/modules/transfers
- apps/apis/src/modules/user-teams
- apps/apis/src/modules/user-team-players
- apps/apis/src/modules/players
- apps/apis/src/modules/gameweeks
- apps/apis/prisma/schema.prisma
