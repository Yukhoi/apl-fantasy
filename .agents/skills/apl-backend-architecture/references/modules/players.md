# Players

## Responsibility and current status

**IMPLEMENTED.** Players supplies player list/search and detail read behavior, including club summary data.

## Source locations

- apps/apis/src/modules/players/players.module.ts
- application/dto and application/use-cases
- domain/entities and domain/repositories/player.repository.ts
- infrastructure/repositories/prisma-player.repository.ts
- presentation/controllers/players.controller.ts

## Domain layer

PlayerEntity includes identity, name, club, position, status, and current price. ClubSummaryEntity carries the nested club response fields. PlayerRepository describes list, ID, and batch-ID reads.

## Application layer

GetAllPlayersUseCase passes query filters, pagination, and sort choices to the repository and returns a paginated response. GetPlayerByIdUseCase returns one player or not-found behavior.

## Infrastructure layer

PrismaPlayerRepository filters by clubId, position, status, and case-insensitive name substring. Pagination defaults to page 1 and limit 10, with a maximum limit of 100. Sort fields include name, currentPrice, position, and status; non-name sorting uses name as a deterministic tie-breaker. The page and count queries run in a Prisma array transaction. The repository maps the related Club summary.

## Presentation layer

- GET /api/players with list filters/pagination
- GET /api/players/:playerId

Routes are public in source; the ID is UUID-validated and DTO validation uses global behavior.

## Dependency injection

PlayersModule binds PLAYER_REPOSITORY to PrismaPlayerRepository and exports that token for UserTeamPlayersModule and TransfersModule.

## Database models and persistence

Player uses UUID ID, position/status enums, Decimal(10,2) currentPrice, and a Club relation with Restrict delete behavior. The schema declares unique player name+club and indexes for club and position.

## Business rules and invariants

The module is a read source for current player attributes and market price. Roster and transfer rules are enforced by consuming modules, not by these reads.

## Transactions and concurrency

The list/count query pair uses Prisma array transaction grouping. No player-write transaction or concurrency rule was found.

## Authentication and authorization

Player list and detail routes are public in the controller.

## Error handling

Missing player detail is translated to not-found behavior by the use case. No global exception filter was found.

## Existing tests

No Players module test source was found in the inspected paths. Tests were not run.

## Cross-module dependencies

Players has no module imports. It exports PLAYER_REPOSITORY, consumed by User Team Players and Transfers.

## Development guidance

Use this repository as the source of player attributes and current price. Before changing filter or sort behavior, inspect query DTO, use case, Prisma query, response mapping, and exported repository contract. Preserve batch lookup behavior where a consumer needs consistent multi-player data.

## Known limitations

The module is read-only in the inspected code and has no locally found module specs.

## Source references

- apps/apis/src/modules/players
- apps/apis/src/modules/user-team-players
- apps/apis/src/modules/transfers
- apps/apis/prisma/schema.prisma
