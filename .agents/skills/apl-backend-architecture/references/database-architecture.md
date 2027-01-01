# Database architecture

## Client and schema

The shared PrismaService extends PrismaClient with PrismaPg and obtains the connection string from DATABASE_URL, connecting in onModuleInit. PrismaModule is marked global and exports PrismaService. Feature repositories inject this service, issue Prisma queries, and commonly map generated records to domain entities. The package declares Prisma Client/CLI 7.7 and adapter-pg 7.5; verify manifests before relying on version declarations.

The schema uses PostgreSQL, UUID string identifiers, camelCase TypeScript fields mapped to snake_case tables/columns, generated Prisma enums, and Decimal(10,2) for prices/budgets. Season start/end fields use PostgreSQL DATE. Other schedule fields are DateTime values. Do not assume time-zone behavior beyond the query and model details described below.

## Important declared relationships and constraints

- User email and username are unique. Season name and Club name are unique.
- Player has a unique name+club pair and a Restrict relation to Club.
- Gameweek is unique by season+gwNumber; deadlineAt is indexed.
- Fixture has cascading season/gameweek relations and Restrict home/away club relations.
- PlayerMatchStats is unique by fixture+player.
- UserTeam is unique by user+season and has an integer version field defaulting to zero.
- UserTeamPlayer stores purchasePrice, isActive, joinedAt, and nullable leftAt. It has indexes but no schema-level unique constraint on an active team/player pair or on (userTeamId, playerId).
- GameweekSquad is unique by userTeam+gameweek. GameweekSquadPlayer is unique by squad+player.
- GameweekSquad declares formation, captain and vice-captain player IDs, submittedAt, isLocked, gwPoints, and transferPointsHit. GameweekSquadPlayer declares starter/bench placement, bench order, player/final points, and auto-sub-in/out flags. These fields are schema declarations only; no runtime behavior was found.
- PrivateLeague joinCode is unique; membership is unique by league+user and league+team.
- Owned child records commonly cascade on parent deletion; player/club references commonly restrict deletion. Check the exact relation when adding or changing a model.

These are schema and migration declarations, not verification of the deployed database.

## Transactions and concurrency

Two visible write flows use Prisma interactive transactions:

1. Initial squad creation performs a conditional UserTeam update matching team ID, expected version, and absence of an active roster; it updates budget and increments version, then creates all membership rows. A failed compare-and-swap throws UserTeamConcurrencyConflictError and the transaction does not commit.
2. TransferBatch persistence first conditionally updates the team using expected budget balance, free transfer count, and version, increments version, then reads authoritative deadline timestamps and writes the batch, detail records, membership changes, and optional ledger row. A failed CAS or later error aborts the transaction. There is no retry loop in the observed path.

UserTeamRepository.updateBudgetBalance is another version-checked updateMany operation. The version field is a current mechanism for serialized team writes in these flows; do not assume every write to a team or related model uses it.

## Membership and historical records

Active roster queries filter UserTeamPlayer.isActive=true. Transfers preserve outgoing membership rows by setting isActive=false and leftAt to the accepted transfer timestamp; incoming players get a new row with joinedAt and purchasePrice set from the confirmed transaction. A membership record is not deleted during the observed transfer flow. The schema does not enforce one active row per player/team, so code paths should inspect existing transaction guards and data assumptions.

## Deadline and time behavior

ExecuteTransferBatchUseCase checks the application clock against the Gameweek deadline before transaction work and rejects when now is greater than or equal to deadlineAt. The transfer repository repeats the gate inside the transaction using PostgreSQL clock_timestamp() AT TIME ZONE 'UTC' after the conditional team update, and rejects acceptedAt greater than or equal to deadlineAt. That acceptedAt value is then used for confirmedAt and membership timestamps. The SQL and comments describe UTC timestamp handling; behavior against a deployed database has not been verified here.

## Migration and safety boundary

Four checked-in migrations were observed: initial schema; add UserTeam budget_balance; make TransferBatch budget_balance_after nullable; add UserTeam version. The migration directory describes intended database evolution, not actual deployed state. This Skill does not authorize database access, SQL, Prisma CLI, migration execution, or reset/seed operations.

Seed declarations live in apps/apis/prisma/seed.ts with input files in apps/apis/prisma/seed-data. The script’s visible flow seeds clubs, the 2025-2026 season, gameweeks, players, and fixtures from JSON/TSV inputs. It was inspected as source only and was not executed. This describes checked-in seed inputs, not deployed records.

## Source references

- apps/apis/src/prisma/prisma.module.ts
- apps/apis/src/prisma/prisma.service.ts
- apps/apis/prisma/schema.prisma
- apps/apis/prisma/migrations
- apps/apis/prisma/seed.ts
- apps/apis/prisma/seed-data
- apps/apis/src/modules/user-team-players/infrastructure/repositories/prisma-user-team-player.repository.ts
- apps/apis/src/modules/user-teams/infrastructure/repositories/prisma-user-team.repository.ts
- apps/apis/src/modules/transfers/infrastructure/repositories/prisma-transfer-batch.repository.ts

