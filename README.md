# Fantasy Arkema Premier Ligue Backend

A backend API for a Fantasy Arkema Premier Ligue game, focused on French women's football. The goal of this project is to provide a clean, maintainable foundation for authentication, reference football data, and future fantasy gameplay features such as squad selection, transfers, scoring, and private leagues.

This repository is built with NestJS, Prisma, PostgreSQL, TypeScript, and Clean Architecture principles.

---

## Features

### ✅ Implemented

- Clean Architecture
- NestJS + Prisma + PostgreSQL
- JWT Authentication
- User Registration
- User Login
- Current User API
- Clubs API
- Players API
- Fixtures API
- Gameweeks API
- Seasons API

### 🚧 Planned

- Fantasy Team Management
- Squad Selection
- Transfers
- Captain & Vice Captain
- Player Match Statistics
- Scoring Engine
- Private Leagues
- Leaderboards

---

## Tech Stack

| Area | Technologies |
| --- | --- |
| Backend | NestJS, TypeScript |
| Database | PostgreSQL, Prisma |
| Authentication | JWT, Passport, bcrypt |
| Validation | class-validator, class-transformer |
| Configuration | @nestjs/config |

---

## Project Architecture

The project follows **Clean Architecture**, separating business logic from framework-specific and infrastructure-specific concerns.

Each feature module is organized around domain, application, infrastructure, and presentation layers:

```text
src/modules

module/
    domain/
        entities/
        repositories/
        interfaces/

    application/
        dto/
        use-cases/

    infrastructure/
        repositories/
        services/
        strategies/
        guards/
        decorators/

    presentation/
        controllers/
```

### Layer Responsibilities

| Layer | Responsibility |
| --- | --- |
| `domain` | Contains core business entities, repository contracts, and domain interfaces. This layer should remain independent from NestJS, Prisma, and transport concerns. |
| `application` | Contains use cases and DTOs. Use cases coordinate business operations and depend on abstractions from the domain layer. |
| `infrastructure` | Contains technical implementations such as Prisma repositories, JWT services, password hashing, Passport strategies, guards, and decorators. |
| `presentation` | Contains HTTP controllers responsible for exposing API routes and delegating work to application use cases. |

This structure helps keep the codebase testable, modular, and easier to extend as fantasy gameplay features are added.

---

## Current Modules

| Module | Status | Description |
| --- | --- | --- |
| Auth | ✅ Implemented | Handles registration, login, JWT generation, JWT validation, and the current user endpoint. |
| Users | ✅ Implemented | Provides user creation and lookup use cases used by authentication flows. |
| Clubs | ✅ Implemented | Exposes Arkema Premier Ligue club reference data. |
| Players | ✅ Implemented | Exposes player reference data, including player lookup and listing. |
| Fixtures | ✅ Implemented | Exposes fixture reference data and fixture lookup. |
| Gameweeks | ✅ Implemented | Exposes gameweek reference data and gameweek lookup. |
| Seasons | ✅ Implemented | Exposes seasons, season lookup, and current season retrieval. |

---

## Authentication Flow

The current authentication flow is based on user registration, login, JWT issuance, and authenticated access to the current user endpoint.

### Register

Users create an account by submitting registration details.

```http
POST /api/auth/register
```

### Login

Users authenticate with their credentials.

```http
POST /api/auth/login
```

### JWT

On successful login, the API returns a JWT that can be used for authenticated requests.

### Current User

The authenticated user can be retrieved by sending the JWT in the `Authorization` header.

```http
Authorization: Bearer xxx
```

```http
GET /api/auth/me
```

### Flow Diagram

```text
Client
  ↓
POST /auth/login
  ↓
JWT
  ↓
Authorization: Bearer xxx
  ↓
GET /auth/me
```

---

## API Overview

All routes are prefixed with `/api`.

### Auth

```http
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
```

### Clubs

```http
GET /api/clubs
GET /api/clubs/:clubId
```

### Players

```http
GET /api/players
GET /api/players/:playerId
```

### Fixtures

```http
GET /api/fixtures
GET /api/fixtures/:fixtureId
```

### Gameweeks

```http
GET /api/gameweeks
GET /api/gameweeks/:gameweekId
```

### Seasons

```http
GET /api/seasons
GET /api/seasons/:seasonId
GET /api/seasons/current
```

---

## Database

The project uses **Prisma ORM** with **PostgreSQL**.

The database schema is maintained separately in Prisma, and the API uses UUID primary keys for its models. Prisma migrations and seed data are included to support local development and repeatable database setup.

This README intentionally does not duplicate the Prisma schema documentation, because the schema itself is the source of truth.

UserTeam `version` is internal concurrency state and is not part of the public API.
Transfers and other budget or active-squad writes must compare the version read
before validation and increment it atomically. Squad writes and version changes
must share a transaction. Future free-transfer resets must follow the same
protocol; a conflict requires rereading and revalidating the complete state.
Transactions must conditionally update the UserTeam row before writing squad
membership or dependent records. Operations affecting multiple UserTeams must
acquire team rows in deterministic order.

A failed UserTeam conditional write raises `UserTeamConcurrencyConflictError`
when no row matches the expected state. Transfer and initial squad use cases
map this error to HTTP 409. Future callers of standalone budget updates and
bulk squad additions should apply the same mapping. An existing squad found
during initial validation retains its separate conflict message.

Transfer acceptance uses PostgreSQL `clock_timestamp()` after the team update
succeeds, including any lock wait, and before dependent writes. Acceptance must
be strictly earlier than the persisted Gameweek deadline; equality is rejected.
Rejection rolls back the team update too. An accepted transaction may commit
after the deadline. The acceptance time is shared by confirmation and squad
join/leave events; unrelated creation audit timestamps keep their defaults.
Comparisons use UTC instants at JavaScript/schema millisecond precision.
The application clock provides only the initial fast-rejection check.
Gameweek runtime APIs are read-only. The post-lock lookup observes a committed
deadline snapshot; it does not serialize concurrent administrative seed edits.
Such deadline edits require coordination with live transfer processing.

---

## Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL

### Installation

The API project is located in `apps/apis`.

```bash
cd apps/apis
npm install
```

### Environment Variables

Create an environment file for the API application and configure the required values:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/apl_fantasy"
JWT_SECRET="your-jwt-secret"
JWT_EXPIRES_IN="1d"
```

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma. |
| `JWT_SECRET` | Secret used to sign and verify JWT tokens. |
| `JWT_EXPIRES_IN` | JWT expiration duration. |

### Generate Prisma Client

```bash
npx prisma generate
```

### Push Schema

```bash
npx prisma db push
```

### Run Seed

```bash
npm run db:seed
```

### Run Project

```bash
npm run start:dev
```

By default, the API runs on:

```text
http://localhost:3000/api
```

### Local test database and validation

The dedicated PostgreSQL 17 test container is `apl-fantasy-postgres-test`.
Its host binding is `127.0.0.1:5434:5432`. WMS keeps its separate test
database on host port `5433`; APL Fantasy uses host port `5434`.
The root `docker-compose.yml` service is the development database and keeps
its existing configuration.

Keep the APL test database's existing data volume when replacing its container.
Standalone test-container creation must publish `127.0.0.1:5434:5432` and
retain the intended PostgreSQL 17 image, data volume and test credentials.
Start the existing test container with:

```bash
docker start apl-fantasy-postgres-test
docker exec apl-fantasy-postgres-test pg_isready -U apl_test -d apl_fantasy_test
```

In the ignored `apps/apis/.env.test`, use the existing test password:

```env
DATABASE_URL="postgresql://apl_test:<existing-test-password>@127.0.0.1:5434/apl_fantasy_test?schema=public"
NODE_ENV=test
```

The integration setup explicitly loads this file, overrides an inherited
`DATABASE_URL`, and requires the dedicated local database on port `5434`.
The suite also verifies the database identity. Its two ledger rollback tests
temporarily add fixture-specific constraints and remove them during cleanup;
run the integration suite serially against this dedicated database.

From `apps/apis`, select the existing NVM runtime and run:

```bash
export PATH="/Users/yukhoi/.nvm/versions/node/v20.20.1/bin:$PATH"
./node_modules/.bin/tsc --noEmit --pretty false --incremental false
npm test -- transfers --watchman=false --runInBand
npm test -- --watchman=false --runInBand
npm run test:integration -- --watchman=false --runInBand
```

`--watchman=false` avoids the local Watchman permission issue without changing
Watchman or shell configuration. Integration test identity reports PostgreSQL's
internal port `5432`; the authorized host connection uses port `5434`.

---

## Development Principles

This project is designed around maintainability, separation of responsibilities, and clear application boundaries.

- Clean Architecture
- Dependency Injection
- Repository Pattern
- SOLID
- DTO Validation
- Separation of Concerns

---

## Roadmap

### Completed

- [x] Authentication
- [x] Reference Data APIs

### Upcoming

- [ ] Fantasy Team
- [ ] Transfers
- [ ] Gameweek Squad
- [ ] Scoring Engine
- [ ] Private League
- [ ] Leaderboard

---

## Future Improvements

Potential future improvements include:

- Swagger/OpenAPI documentation
- Unit Tests
- Integration Tests
- Expanded Docker Compose setup
- CI/CD pipeline
- Redis Cache

---

## License

MIT License

