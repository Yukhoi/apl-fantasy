import { TransferBatchStatus } from "@prisma/client";

export interface ExecuteTransferBatchResponseDto {
  transferBatchId: string;
  userTeamId: string;
  gameweekId: string;
  status: TransferBatchStatus;
  transfersMade: number;
  freeTransfersUsed: number;
  paidTransfers: number;
  pointsCost: number;
  freeTransfersAfter: number;
  budgetBalanceAfter: string;
  confirmedAt: string | null;
}
