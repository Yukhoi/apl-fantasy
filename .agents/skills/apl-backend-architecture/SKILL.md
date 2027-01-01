---
name: apl-backend-architecture
description: Use when investigating, designing, implementing, reviewing, or extending the APL Fantasy NestJS backend. Explains repository-backed module boundaries, persistence, authentication, transactions, tests, and development workflow; inspect current source before relying on any detail.
---

# APL Fantasy backend architecture

Use this Skill for backend work in this repository. It describes the implementation observed at branch **feature/transfer**, commit **fa68dbad6502da5683b5e0a2ba18c6d509fffa98**. Treat it as a dated map, not a substitute for reading current source.

## Start here

1. Read [project overview](references/project-overview.md) and [module catalog](references/module-catalog.md).
2. Read [architecture conventions](references/architecture-conventions.md) for layering, dependency injection, HTTP, and errors.
3. Open only relevant module references, then inspect current source paths.
4. Read the cross-cutting references when the change touches storage, multiple modules, tests, or development process:

| Need | Reference |
| --- | --- |
| Prisma models, transactions, concurrency, dates | [Database architecture](references/database-architecture.md) |
| Nest imports/exports and business interactions | [Module dependencies](references/module-dependencies.md) |
| Unit, integration, and HTTP E2E conventions | [Testing conventions](references/testing-conventions.md) |
| New work, review, and documentation upkeep | [Development workflow](references/development-workflow.md) |
| Existing module detail | [Module catalog](references/module-catalog.md), then its linked document |

For future Gameweek Squad work, first read the Gameweeks, User Teams, User Team Players, Players, Seasons, Transfers, Auth, and Prisma references, plus database architecture and module dependencies. The schema contains GameweekSquad models, but the repository snapshot has no registered Gameweek Squad module or runtime implementation. These references are a starting point, not an approved design.

## Working rules

- Current source and schema take precedence over this Skill, README text, or historical reports. Recheck affected files before proposing or changing behavior.
- Preserve existing business rules and ownership checks. Do not copy an observed inconsistency blindly; describe it and follow explicit owner decisions.
- Identify every affected module and its exported providers before changing boundaries. Follow the local module style where implementation differs from the dominant pattern.
- Distinguish observed behavior from recommendations and unresolved product decisions. Do not turn a recommendation into an assumed owner decision.
- This Skill documents architecture; it does not authorize implementation, tests, builds, database access, Prisma commands, dependency changes, migrations, or Git write operations. Follow current task authorization.
- Deferred features remain deferred until separately authorized. Do not infer a Gameweek Squad API, scoring behavior, transfer synchronization rule, or concurrency protocol from schema fields.
- When authorized architecture changes land, update the relevant reference and source revision. Do not claim owner acceptance without explicit review.

## Reference map

- [Project overview](references/project-overview.md)
- [Architecture conventions](references/architecture-conventions.md)
- [Module catalog](references/module-catalog.md)
- [Database architecture](references/database-architecture.md)
- [Module dependencies](references/module-dependencies.md)
- [Testing conventions](references/testing-conventions.md)
- [Development workflow](references/development-workflow.md)
- Per-module detail: [Auth](references/modules/auth.md), [Users](references/modules/users.md), [Clubs](references/modules/clubs.md), [Players](references/modules/players.md), [Seasons](references/modules/seasons.md), [Gameweeks](references/modules/gameweeks.md), [Fixtures](references/modules/fixtures.md), [User Teams](references/modules/user-teams.md), [User Team Players](references/modules/user-team-players.md), [Transfers](references/modules/transfers.md), and [Prisma](references/modules/prisma.md).
