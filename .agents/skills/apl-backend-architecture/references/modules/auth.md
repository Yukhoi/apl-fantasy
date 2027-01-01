# Auth

## Responsibility and current status

**IMPLEMENTED.** Auth exposes registration, login, and authenticated current-user lookup. It relies on Users for identity records and does not provide a global auth guard.

## Source locations

- apps/apis/src/modules/auth/auth.module.ts
- application: application/use-cases and application/dto
- domain contracts: domain/interfaces
- infrastructure: guards, strategy, services, decorator
- HTTP: presentation/controllers/auth.controller.ts

## Domain layer

PasswordHasher and TokenService interfaces are the local abstractions. JwtPayload carries sub, email, and username. This domain folder is an integration boundary, not a fully isolated domain model.

## Application layer

RegisterUseCase and LoginUseCase orchestrate account lookup, password hashing/verification, and token issuance. GetMeUseCase resolves the token identity through Users and maps a missing user to UnauthorizedException. AuthResponseDto contains an access token and UserResponseDto.

## Infrastructure layer

BcryptPasswordHasher uses bcrypt with 10 rounds. JwtTokenService signs through Nest JWT. JwtStrategy extracts a bearer token from the Authorization header and rejects expired tokens; it reads JWT_SECRET through ConfigService. JwtModule reads JWT_SECRET and uses JWT_EXPIRES_IN or the source default 7d. Do not copy or expose runtime secret values.

## Presentation layer

With the global /api prefix:

- POST /api/auth/register
- POST /api/auth/login
- GET /api/auth/me, guarded by JwtAuthGuard

Register and login are public. CurrentUser reads req.user supplied by Passport. Global DTO validation applies.

## Dependency injection

AuthModule imports UsersModule, ConfigModule, PassportModule, and asynchronously configured JwtModule. It binds PASSWORD_HASHER to BcryptPasswordHasher and TOKEN_SERVICE to JwtTokenService, and registers the three use cases and JwtStrategy. UsersModule exports the user use cases consumed by Auth.

## Database models and persistence

Auth has no direct Prisma repository. Users persists User records; the public response DTO has no passwordHash field.

## Business rules and invariants

Duplicate identity checks and user creation are delegated to Users. Authentication uses JWT bearer identity. Existing owner checks in team operations consume payload.sub; do not treat successful authentication as ownership authorization.

## Transactions and concurrency

No Auth-specific transaction or concurrency mechanism was found.

## Authentication and authorization

Registration/login issue tokens; /auth/me uses JwtAuthGuard. Bootstrap does not install a global guard, so protected routes apply guards locally.

## Error handling

Use cases use Nest HTTP exceptions. GetMeUseCase maps an unknown user to UnauthorizedException. No global exception filter was found.

## Existing tests

No Auth module spec was found in the inspected source paths. Tests were not executed.

## Cross-module dependencies

Auth imports UsersModule and uses GetUserByEmailUseCase, GetUserByUsernameUseCase, and CreateUserUseCase. TransfersModule imports AuthModule for its guarded controller.

## Development guidance

For authentication behavior, inspect Auth and Users together. Reuse the token abstractions and current guard/decorator only when they fit the requested behavior. Keep identity authentication separate from resource ownership checks.

## Known limitations

There is no global guard. This snapshot records no Auth-owned tests. Current secret values and deployed JWT settings were not inspected.

## Source references

- apps/apis/src/modules/auth/auth.module.ts
- apps/apis/src/modules/auth/application/use-cases
- apps/apis/src/modules/auth/domain/interfaces
- apps/apis/src/modules/auth/infrastructure/services
- apps/apis/src/modules/auth/infrastructure/strategies/jwt.strategy.ts
- apps/apis/src/modules/auth/presentation/controllers/auth.controller.ts
- apps/apis/src/modules/users/application/dto/user-response.dto.ts
