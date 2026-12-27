import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards, ValidationPipe } from "@nestjs/common";
import { JwtAuthGuard } from "../../../auth/infrastructure/guards/jwt-auth.guard";
import { CurrentUser } from "../../../auth/infrastructure/decorators/current-user.decorator";
import { JwtPayload } from "../../../auth/domain/interfaces/token-service.interface";
import { ExecuteTransferBatchUseCase } from "../../application/use-cases/execute-transfer-batch.use-case";
import { ExecuteTransferBatchRequestDto } from "../dto/execute-transfer-batch-request.dto";
import { ExecuteTransferBatchResponseDto } from "../dto/execute-transfer-batch-response.dto";

@Controller("user-teams/:userTeamId/transfers")
@UseGuards(JwtAuthGuard)
export class TransfersController {
  constructor(private readonly executeTransferBatchUseCase: ExecuteTransferBatchUseCase) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async execute(
    @CurrentUser() user: JwtPayload,
    @Param("userTeamId", new ParseUUIDPipe()) userTeamId: string,
    @Body(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transformOptions: { enableImplicitConversion: false },
    })) body: ExecuteTransferBatchRequestDto,
  ): Promise<{ data: ExecuteTransferBatchResponseDto }> {
    const result = await this.executeTransferBatchUseCase.execute(user.sub, userTeamId, {
      gameweekId: body.gameweekId,
      transfers: body.transfers.map(({ playerOutId, playerInId }) => ({ playerOutId, playerInId })),
    });

    return {
      data: {
        transferBatchId: result.transferBatchId,
        userTeamId: result.userTeamId,
        gameweekId: result.gameweekId,
        status: result.status,
        transfersMade: result.transfersMade,
        freeTransfersUsed: result.freeTransfersUsed,
        paidTransfers: result.paidTransfers,
        pointsCost: result.pointsCost,
        freeTransfersAfter: result.freeTransfersAfter,
        budgetBalanceAfter: result.budgetBalanceAfter.toFixed(2),
        confirmedAt: result.confirmedAt?.toISOString() ?? null,
      },
    };
  }
}
