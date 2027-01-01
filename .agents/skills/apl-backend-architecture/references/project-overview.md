# Project overview

## Project and snapshot

APL Fantasy is the Fantasy Arkema Premier Ligue application. This reference describes the backend repository at branch **feature/transfer**, HEAD **fa68dbad6502da5683b5e0a2ba18c6d509fffa98**. Record a new revision whenever these references are refreshed.

Repository root: **.**  
Backend application: **apps/apis**  
Backend source: **apps/apis/src**

## Stack declarations

The backend package declares NestJS 11 (core and related packages at ^11.1.17), Prisma Client and CLI ^7.7.0, Prisma PostgreSQL adapter ^7.5.0, PostgreSQL driver ^8.20.0, TypeScript ^5.9.3, Jest ^30.4.2, ts-jest ^29.4.12, and Supertest ^7.1.4. TypeScript is strict, targets ES2021, emits CommonJS, and enables decorator metadata. The package does not declare a Node.js engine version. Check package manifests before relying on these versions.

## Repository shape

- apps/apis/src/main.ts: Nest bootstrap, API prefix, CORS, and global request validation.
- apps/apis/src/app.module.ts: root module registration.
- apps/apis/src/modules/<area>: functional Nest modules grouped by business area; most use application, domain, infrastructure, and presentation folders.
- apps/apis/src/prisma: shared Prisma module and service.
- apps/apis/prisma/schema.prisma and apps/apis/prisma/migrations: schema and checked-in migration history.
- apps/apis/prisma/seed.ts and apps/apis/prisma/seed-data: seed script and input data declarations.
- apps/apis/src/**/*.spec.ts, apps/apis/test, and Jest config files: unit, repository integration, and HTTP E2E test sources/configuration.

The repository root is not itself a single backend package. Inspect the package manifest under apps/apis when checking scripts or versions.

## Runtime shape observed in source

AppModule globally loads ConfigModule and registers ten functional modules: Auth, Users, Clubs, Players, Seasons, Gameweeks, Fixtures, User Teams, User Team Players, and Transfers. It also registers the shared PrismaModule. No global authentication guard or global exception filter is configured in main.ts. The HTTP prefix is /api; request bodies pass through a global ValidationPipe with whitelist, forbidden unknown properties, and transformation enabled. CORS reflects request origins and enables credentials. The listener uses PORT or 3000.

## Functional boundaries

The registered modules expose authentication and user lookup, reference data (clubs, players, seasons, gameweeks, fixtures), fantasy team creation and active roster management, and confirmed transfer batches. See the [module catalog](module-catalog.md) for statuses and [module dependencies](module-dependencies.md) for module wiring.

GameweekSquad/GameweekSquadPlayer, PrivateLeague/PrivateLeagueMember, and PlayerMatchStats appear in schema and checked-in migration declarations. At this snapshot there are no corresponding registered functional modules or application/API flows. PlayerMatchStats is stored match-stat data; it does not establish a scoring runtime. Gameweek Squad is the next planned area, but schema presence does not settle its rules or design.

## Architecture summary

Most read/reference modules use a controller → application use case → repository interface → Prisma repository path, mapping Prisma rows into domain entities. Nest providers commonly bind string tokens to repositories with useClass. This is a dominant pattern, not a strict dependency rule: use cases import Nest decorators and HTTP exceptions, and some domain files import Prisma types or enums. See [architecture conventions](architecture-conventions.md).

## Source references

- apps/apis/src/main.ts
- apps/apis/src/app.module.ts
- apps/apis/package.json
- apps/apis/tsconfig.json
- apps/apis/src/modules
- apps/apis/src/prisma
- apps/apis/prisma/schema.prisma
- apps/apis/prisma/migrations
- apps/apis/prisma/seed.ts
- apps/apis/prisma/seed-data
