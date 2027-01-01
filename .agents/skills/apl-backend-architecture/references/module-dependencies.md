# Module dependencies

This page separates Nest dependency-injection wiring from business/data relationships. The list shows observed Nest imports; arrows point from a consumer module to a module it imports:

AppModule → Auth, Users, Clubs, Players, Seasons, Gameweeks, Fixtures, User Teams, User Team Players, Transfers, PrismaModule  
Auth → Users  
User Teams → Seasons  
User Team Players → User Teams, Players  
Transfers → Auth, User Teams, User Team Players, Players, Gameweeks

PrismaModule is global and provides PrismaService to repositories. It is registered by AppModule; feature modules do not need to import it in the observed wiring.

## Exported providers used across modules

| Provider | Exported by | Used by |
| --- | --- | --- |
| GetUserByEmailUseCase, GetUserByUsernameUseCase, CreateUserUseCase | UsersModule | AuthModule |
| GetSeasonByIdUseCase, GetCurrentSeasonUseCase | SeasonsModule | UserTeamsModule consumes GetSeasonByIdUseCase |
| PLAYER_REPOSITORY | PlayersModule | UserTeamPlayersModule and TransfersModule |
| GAMEWEEK_REPOSITORY | GameweeksModule | TransfersModule |
| USER_TEAM_REPOSITORY | UserTeamsModule | UserTeamPlayersModule and TransfersModule |
| USER_TEAM_PLAYER_REPOSITORY | UserTeamPlayersModule | TransfersModule |

TransfersModule imports AuthModule for the JWT infrastructure used by its controller, plus the team/roster/player/gameweek modules for its use case’s repository tokens. UserTeamPlayersModule consumes exported repository tokens from UserTeamsModule and PlayersModule.

## Business-level relationships

- Auth delegates identity lookup and account creation to Users.
- User Teams validate season existence through Seasons.
- User Team Players coordinate team ownership/version, player reads, and membership persistence.
- Transfers coordinate team ownership/state, gameweek deadline, current active roster, player attributes/prices, and transactional writes to TransferBatch, Transfer, UserTeamPlayer, UserTeam, and TransferCreditLedger.
- Fixtures relate seasons, gameweeks, and home/away clubs at the data level; that does not create Nest module imports.
- Gameweek Squad schema declarations relate teams, gameweeks, players, and picks, but have no runtime module dependency graph yet.

## Boundary guidance

Before adding a cross-module call, inspect the consumer and provider module declarations, exported token/use case, and repository interface. Add an explicit Nest import/export consistent with the existing graph. Schema relationships alone do not authorize a new module dependency or settle transactional ownership.

## Source references

- apps/apis/src/app.module.ts
- apps/apis/src/modules/auth/auth.module.ts
- apps/apis/src/modules/users/users.module.ts
- apps/apis/src/modules/seasons/seasons.module.ts
- apps/apis/src/modules/user-teams/user-teams.module.ts
- apps/apis/src/modules/user-team-players/user-team-players.module.ts
- apps/apis/src/modules/transfers/transfers.module.ts
- apps/apis/src/modules/players/players.module.ts
- apps/apis/src/modules/gameweeks/gameweeks.module.ts
