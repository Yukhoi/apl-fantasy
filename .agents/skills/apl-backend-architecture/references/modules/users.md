# Users

## Responsibility and current status

**IMPLEMENTED.** Users persists user records and provides create and lookup use cases. Auth uses the exported use cases.

## Source locations

- apps/apis/src/modules/users/users.module.ts
- application/use-cases and application/dto
- domain/entities/user.entity.ts and domain/repositories/user.repository.ts
- infrastructure/repositories/prisma-user.repository.ts
- presentation/controllers/users.controller.ts

## Domain layer

UserEntity contains IDs, email, username, password hash, registered/updated timestamps, and active state. UserRepository describes lookup by ID/email/username and creation.

## Application layer

CreateUserUseCase checks for an existing email and username before repository create. GetUserByEmailUseCase, GetUserByUsernameUseCase, and GetUserByIdUseCase provide lookups. The first three are exported to AuthModule.

## Infrastructure layer

PrismaUserRepository queries the User model and maps records into UserEntity. It stores passwordHash in the entity for auth use; the public UserResponseDto omits that field.

## Presentation layer

GET /api/users/:userId returns a user lookup and is not guarded in the controller. The path parameter uses UUID validation. The route is public at this snapshot; inspect before changing access.

## Dependency injection

UsersModule binds USER_REPOSITORY to PrismaUserRepository and provides user use cases. It exports GetUserByEmailUseCase, GetUserByUsernameUseCase, and CreateUserUseCase for AuthModule.

## Database models and persistence

User has a UUID identifier, unique email and username, passwordHash, registeredAt, updatedAt, and isActive. UserTeam and PrivateLeague owner relations are declared in the schema. No live database state was checked.

## Business rules and invariants

The application prechecks email and username conflicts, and the schema declares unique constraints. The precheck is not itself a guarantee against concurrent duplicate creates; database uniqueness remains relevant. No additional uniqueness policy is inferred here.

## Transactions and concurrency

No User-specific interactive transaction or concurrency protocol was found.

## Authentication and authorization

The GET-by-ID route is public in source. Auth uses Users lookups for registration, login, and GetMe.

## Error handling

Use cases use Nest exceptions where needed. No global exception filter was found.

## Existing tests

No Users module test source was found in the inspected paths. Tests were not run.

## Cross-module dependencies

Users has no feature-module imports in its module declaration. AuthModule consumes its exported use cases.

## Development guidance

For account/auth work, inspect UserEntity, repository contract, Prisma mapping, and Auth response DTO together. Keep passwordHash out of public response DTOs and preserve both application duplicate checks and database constraints.

## Known limitations

The route is public and the module has no locally found tests. The uniqueness precheck’s concurrent behavior is not established by this architecture capture.

## Source references

- apps/apis/src/modules/users
- apps/apis/src/modules/auth/auth.module.ts
- apps/apis/prisma/schema.prisma
