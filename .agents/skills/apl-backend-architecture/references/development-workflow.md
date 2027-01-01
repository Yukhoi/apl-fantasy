# Development workflow

This is guidance for future authorized work. The listed practices are not a record that the current task executed them.

## Before designing

1. Read the [module catalog](module-catalog.md), [architecture conventions](architecture-conventions.md), and only the module references relevant to the request.
2. Inspect current source, tests, schema, and module imports/exports. Source takes precedence over this snapshot and older documentation.
3. Clarify business rules, edge cases, authorization, timing, historical data, and concurrency assumptions. Mark undecided product behavior as a question for the owner.
4. Identify all affected modules and the owner of each read/write/transaction boundary.
5. Write a concise technical design when the task or owner requires approval. Do not treat this Skill as design approval.

## Implementing within existing patterns

Where the existing module supports it, place domain rules/entities/contracts in domain, orchestration in application use cases, persistence/mapping/transactions in infrastructure, and HTTP behavior in presentation. Preserve the observed token binding and module export patterns. Some existing use cases and domain files depend directly on Nest or Prisma; note deviations rather than presenting the architecture as pure.

Use tests appropriate to the behavior and existing suite. The repository has unit, repository integration, and HTTP E2E configurations, but this document does not authorize running them. For atomic writes, inspect the transaction and compare-and-swap patterns in User Team Players and Transfers, then obtain approval for any new protocol or behavior that changes product semantics.

Add controller integration only after the application contract is clear. Preserve route-level authentication and use-case ownership checks where applicable. Keep response and error behavior explicit because no global exception filter or universal response wrapper exists.

## Review and completion

Review the changed module, adjacent providers, tests, persistence constraints, and callers. Perform regression verification only when authorized. Obtain owner acceptance where required. Stage, commit, push, or otherwise write Git state only when separately authorized.

## Gameweek Squad starting references

Before a future Gameweek Squad design, consult:

- [Gameweeks](modules/gameweeks.md), [User Teams](modules/user-teams.md), [User Team Players](modules/user-team-players.md), [Players](modules/players.md), and [Seasons](modules/seasons.md) for existing entities, ownership, and roster state.
- [Transfers](modules/transfers.md) for membership history, write transactions, version checks, and deadline enforcement.
- [Auth](modules/auth.md) for request identity and ownership conventions.
- [Prisma](modules/prisma.md), [database architecture](database-architecture.md), and [module dependencies](module-dependencies.md) for schema and wiring.

GameweekSquad and GameweekSquadPlayer exist in schema/migration declarations, but there is no registered feature implementation in this snapshot. This is an architecture discovery aid only. It does not choose API shape, game rules, synchronization with transfers, locking behavior, scoring, or concurrency protocol.

## Skill maintenance

When an owner-authorized architecture change alters source paths, modules, exports, persistence or tests, inspect the new source and update the affected references plus the source branch/HEAD in project overview. Keep observations and recommendations distinct. Remove stale statements; do not update this Skill to silently resolve an owner decision.
