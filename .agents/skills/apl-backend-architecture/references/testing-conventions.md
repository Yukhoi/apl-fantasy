# Testing conventions

## Observed organization

- Unit specs sit beside source and use the .spec.ts suffix.
- Repository integration specs use the .integration.spec.ts suffix.
- HTTP E2E specs are under apps/apis/test and use the .e2e-spec.ts suffix.
- apps/apis/jest.config.ts selects .spec.ts, ignores integration specs, uses ts-jest, and excludes main, modules, and specs from coverage collection.
- Separate integration and E2E Jest configs establish 30-second timeouts. E2E setup imports integration environment setup and changes JWT_EXPIRES_IN to one hour.
- The integration environment setup reads apps/apis/.env.test and statically checks that the configured target is the expected local PostgreSQL test endpoint/database/schema before test code can use it. This inspection did not read or expose environment values and did not connect to a database.

## Existing source coverage

Test files were found for:

- Gameweeks: list and by-ID use cases.
- User Teams: create, current-user lookup, and by-ID use cases.
- User Team Players: initial-squad and roster use cases, plus repository unit spec.
- Transfers: use case, repository unit and integration specs, controller spec, and HTTP E2E.

No test source was found in the Auth, Users, Clubs, Players, Seasons, or Fixtures module directories during this inventory. This is an observation about files found, not a claim that those features are untested in every possible way.

The User Team and User Team Player use-case tests exercise validation, ownership, and conflict paths. Transfer tests cover validation and transactional persistence, including deadline/concurrency-related paths in the repository suite. Inspect the current test source to see exact cases and mocks.

## Practical test patterns

Use case specs provide repository mocks through injected string tokens or constructor setup. Repository unit specs mock PrismaService methods. The transfer repository integration spec is separated from default unit matching. The E2E transfer spec uses Supertest and the application test harness. These are examples rather than proof every module uses identical helpers or fixture conventions.

Before running any test, inspect the current task authorization and exact Jest configuration. The integration setup is designed for a dedicated local test database and rejects an unexpected target; do not bypass its checks or point tests at a user/development database. This Skill itself does not authorize test execution.

## Historical status

A prior project record reports 93 unit tests, 35 PostgreSQL integration tests, 28 HTTP E2E tests, and TypeScript validation passing (156 total, zero reported failures/skips). These are historical figures only; they were not rerun or independently verified for this architecture capture. Do not report them as current test results.

## Recommendations for future work

When authorized, add tests at the layer that owns behavior: use-case specs for rule orchestration and HTTP mapping, repository unit specs for query/mapping branches, integration specs for transaction/database semantics, and E2E specs for route/auth/validation integration. Add boundary and rollback cases for new transactional writes. Keep integration tests isolated from application data. Follow current module tests before introducing helpers or naming changes.

## Source references

- apps/apis/jest.config.ts
- apps/apis/jest.integration.config.ts
- apps/apis/jest.e2e.config.ts
- apps/apis/test/setup-integration-env.ts
- apps/apis/test/setup-e2e-env.ts
- apps/apis/test/transfers.e2e-spec.ts
- apps/apis/src/modules/user-teams/**/*.spec.ts
- apps/apis/src/modules/user-team-players/**/*.spec.ts
- apps/apis/src/modules/gameweeks/**/*.spec.ts
- apps/apis/src/modules/transfers/**/*.spec.ts
