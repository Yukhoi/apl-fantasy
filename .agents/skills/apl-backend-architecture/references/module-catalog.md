# Module catalog

The inventory below is based on Nest module declarations and AppModule registration at the recorded snapshot. Ten business modules are registered. Prisma is a shared infrastructure module. Schema-backed areas without a Nest module are listed separately and are not counted as implemented functional modules.

| Module | Responsibility | Status | Source directory | Reference |
| --- | --- | --- | --- | --- |
| Auth | Register/login and bearer JWT identity | IMPLEMENTED | apps/apis/src/modules/auth | [auth.md](modules/auth.md) |
| Users | User persistence and user lookup/create use cases | IMPLEMENTED | apps/apis/src/modules/users | [users.md](modules/users.md) |
| Clubs | Club read endpoints | IMPLEMENTED | apps/apis/src/modules/clubs | [clubs.md](modules/clubs.md) |
| Players | Player search/filter/pagination and detail reads | IMPLEMENTED | apps/apis/src/modules/players | [players.md](modules/players.md) |
| Seasons | Season list/current/detail reads | IMPLEMENTED | apps/apis/src/modules/seasons | [seasons.md](modules/seasons.md) |
| Gameweeks | Gameweek list/detail reads | IMPLEMENTED | apps/apis/src/modules/gameweeks | [gameweeks.md](modules/gameweeks.md) |
| Fixtures | Fixture list/detail reads | IMPLEMENTED | apps/apis/src/modules/fixtures | [fixtures.md](modules/fixtures.md) |
| User Teams | Fantasy team creation and owned-team reads | IMPLEMENTED | apps/apis/src/modules/user-teams | [user-teams.md](modules/user-teams.md) |
| User Team Players | Initial roster creation and active roster reads | IMPLEMENTED | apps/apis/src/modules/user-team-players | [user-team-players.md](modules/user-team-players.md) |
| Transfers | Validated and transactionally persisted confirmed transfer batches | IMPLEMENTED | apps/apis/src/modules/transfers | [transfers.md](modules/transfers.md) |
| Prisma | Shared Prisma Client lifecycle/provider | SHARED INFRASTRUCTURE | apps/apis/src/prisma | [prisma.md](modules/prisma.md) |

“Implemented” here means the module is registered and has production application/presentation/persistence behavior at this snapshot; it does not assert completeness against all possible product requirements or passing tests.

## Schema-only and unregistered areas

- **Gameweek Squad:** GameweekSquad and GameweekSquadPlayer are in the Prisma schema and initial migration. No registered module, controller, use case, or repository was found.
- **Private Leagues:** PrivateLeague and PrivateLeagueMember are in the Prisma schema and initial migration. No registered module or runtime feature was found.
- **Scoring data:** PlayerMatchStats is in schema/migration declarations. No scoring module or runtime scoring implementation was found.

These are schema declarations, not proof of deployed database state. No database was accessed for this inventory.

## Source of inventory

- apps/apis/src/app.module.ts
- apps/apis/src/modules/*/*.module.ts
- apps/apis/src/prisma/prisma.module.ts
- apps/apis/prisma/schema.prisma
- apps/apis/prisma/migrations
