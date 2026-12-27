import { Prisma, TransferBatchStatus } from "@prisma/client";

export interface ExecuteTransferBatchResult {
  transferBatchId: string;
  userTeamId: string;
  gameweekId: string;
  status: TransferBatchStatus;
  confirmedAt: Date | null;

  transfersMade: number;

  freeTransfersUsed: number;

  paidTransfers: number;

  pointsCost: number;

  freeTransfersAfter: number;

  budgetBalanceAfter: Prisma.Decimal;
}
