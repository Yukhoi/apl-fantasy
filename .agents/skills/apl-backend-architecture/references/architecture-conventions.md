# Architecture conventions

## Observed request and persistence flow

The common path is HTTP controller → application use case → domain repository interface → Prisma repository → PostgreSQL through Prisma. Controllers bind and validate HTTP input, use cases coordinate rules and dependencies, repository interfaces describe operations, and repository implementations query Prisma and map records into entities or response data. This is the dominant shape; inspect the target module because not every boundary is equally strict.

## Layers and dependencies

| Area | Observed responsibility | Notes |
| --- | --- | --- |
| Presentation | Nest controllers, route parameters, request DTOs, guards, HTTP response shaping | Route-level guards are used where needed; there is no global guard. UUID route params commonly use ParseUUIDPipe. |
| Application | Use cases, application DTOs, cross-repository orchestration, HTTP error translation | Use cases are Nest injectables and often throw Nest HTTP exceptions directly. |
| Domain | Entities, repository interfaces, rule constants, a small number of domain errors | Some domain files import Prisma Decimal or generated enum types, so this layer is not uniformly persistence/framework-free. |
| Infrastructure | Prisma repositories, mapping, transaction and raw-query details | Repositories inject the shared PrismaService and implement domain contracts. |

Do not describe this codebase as strict Clean Architecture. The folders reflect those layers, but observed imports cross the idealized boundary in both application and domain code.

## Dependency injection

Repository interfaces use exported string tokens such as USER_TEAM_REPOSITORY. A module typically binds the token to its concrete Prisma repository using a provider with provide and useClass; a use case injects the token with @Inject. Cross-module consumers import a Nest module and use an exported provider. Other use cases are often injected directly by class. PrismaModule is global and provides/exports PrismaService, so individual feature modules do not import it.

When extending a module, inspect its module file, contract, provider binding, imports, and exports together. Export only a provider needed by an existing or intended cross-module consumer, following neighboring code.

## DTOs, mapping, and HTTP

Request DTOs use class-validator metadata where present and are transformed by the global ValidationPipe. The global whitelist and forbidNonWhitelisted settings reject undeclared fields. Transfer submission adds a local ValidationPipe with forbidUnknownValues and implicit conversion disabled. Response DTOs are plain classes; repositories and use cases do not share one universal mapper pattern. Transfer explicitly wraps its response in a data object; other controllers commonly return a DTO or array directly.

The global prefix is /api. Lookup routes are generally public. Auth /auth/me, User Teams, User Team Players, and Transfers routes use JwtAuthGuard. Ownership is checked inside the relevant use cases for team operations. Do not infer a controller guard alone replaces ownership checks.

## Errors

Use cases commonly throw Nest NotFoundException, BadRequestException, ForbiddenException, UnauthorizedException, or ConflictException. There is no global exception filter in bootstrap. The UserTeam concurrency conflict and Transfer deadline error are domain error classes translated to HTTP exceptions at application boundaries. Some infrastructure row-count mismatches throw generic Error, which is an inconsistency to consider when extending adjacent transaction code.

## Naming and local style

Observed names include verb-subject use-case files, prisma-area repository files, area repository contracts, request/query DTOs, and response DTOs. File formatting is not uniform across modules: quote and semicolon styles differ, and no repository-wide formatter convention was established in this inspection. Follow the local files and existing package configuration rather than reformatting unrelated code.

## Practical guidance

Treat these as observed conventions, not a rule to mechanically copy every boundary. Keep rule decisions in the layer used by the nearest established feature, preserve repository contracts and DI bindings, and call out any proposed cross-module change. Consult [module dependencies](module-dependencies.md) and the affected module references before adding imports or exports.

## Source references

- apps/apis/src/main.ts
- apps/apis/src/app.module.ts
- apps/apis/src/modules/*/*.module.ts
- apps/apis/src/modules/*/domain/repositories
- apps/apis/src/modules/*/infrastructure/repositories
- apps/apis/src/modules/transfers/presentation/controllers/transfers.controller.ts
- apps/apis/src/modules/user-teams/infrastructure/repositories/prisma-user-team.repository.ts
