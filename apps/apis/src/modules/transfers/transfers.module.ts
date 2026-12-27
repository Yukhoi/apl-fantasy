import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { UserTeamsModule } from "../user-teams/user-teams.module";
import { UserTeamPlayersModule } from "../user-team-players/user-team-players.module";
import { PlayersModule } from "../players/players.module";
import { GameweeksModule } from "../gameweeks/gameweeks.module";
import { ExecuteTransferBatchUseCase } from "./application/use-cases/execute-transfer-batch.use-case";
import { TRANSFER_BATCH_REPOSITORY } from "./domain/repositories/transfer-batch.repository";
import { PrismaTransferBatchRepository } from "./infrastructure/repositories/prisma-transfer-batch.repository";
import { TransfersController } from "./presentation/controllers/transfers.controller";

@Module({
  imports: [AuthModule, UserTeamsModule, UserTeamPlayersModule, PlayersModule, GameweeksModule],
  controllers: [TransfersController],
  providers: [
    ExecuteTransferBatchUseCase,
    { provide: TRANSFER_BATCH_REPOSITORY, useClass: PrismaTransferBatchRepository },
  ],
})
export class TransfersModule {}
