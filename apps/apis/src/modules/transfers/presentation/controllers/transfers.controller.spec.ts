import { TestingModule, Test } from "@nestjs/testing";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, TransferBatchStatus } from "@prisma/client";

import { JwtPayload } from "../../../auth/domain/interfaces/token-service.interface";
import { ExecuteTransferBatchResult } from "../../application/dto/execute-transfer-batch-result";
import { ExecuteTransferBatchUseCase } from "../../application/use-cases/execute-transfer-batch.use-case";
import { ExecuteTransferBatchRequestDto } from "../dto/execute-transfer-batch-request.dto";
import { TransfersController } from "./transfers.controller";

describe("TransfersController", () => {
  let moduleRef: TestingModule;
  let controller: TransfersController;
  let executeMock: jest.Mocked<Pick<ExecuteTransferBatchUseCase, "execute">>;

  const user: JwtPayload = {
    sub: "11111111-1111-4111-8111-111111111111",
    email: "owner@example.com",
    username: "owner",
  };
  const userTeamId = "22222222-2222-4222-8222-222222222222";
  const gameweekId = "33333333-3333-4333-8333-333333333333";
  const transferBatchId = "44444444-4444-4444-8444-444444444444";
  const outFirstId = "55555555-5555-4555-8555-555555555555";
  const inFirstId = "66666666-6666-4666-8666-666666666666";
  const outSecondId = "77777777-7777-4777-8777-777777777777";
  const inSecondId = "88888888-8888-4888-8888-888888888888";

  const body: ExecuteTransferBatchRequestDto = {
    gameweekId,
    transfers: [
      { playerOutId: outFirstId, playerInId: inFirstId },
      { playerOutId: outSecondId, playerInId: inSecondId },
    ],
  };

  const successResult = (
    overrides: Partial<ExecuteTransferBatchResult> = {},
  ): ExecuteTransferBatchResult => ({
    transferBatchId,
    userTeamId,
    gameweekId,
    status: TransferBatchStatus.Confirmed,
    confirmedAt: new Date("2026-12-27T10:30:00.123Z"),
    transfersMade: 2,
    freeTransfersUsed: 1,
    paidTransfers: 1,
    pointsCost: 4,
    freeTransfersAfter: 0,
    budgetBalanceAfter: new Prisma.Decimal("12345678.91"),
    ...overrides,
  });

  beforeEach(async () => {
    executeMock = {
      execute: jest.fn(),
    };

    moduleRef = await Test.createTestingModule({
      controllers: [TransfersController],
      providers: [
        {
          provide: ExecuteTransferBatchUseCase,
          useValue: executeMock,
        },
      ],
    }).compile();

    controller = moduleRef.get(TransfersController);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it("resolves the Controller with a mocked Use Case", () => {
    expect(controller).toBeInstanceOf(TransfersController);
  });

  it("forwards authenticated identity, user-team, gameweek, and all transfer items once", async () => {
    executeMock.execute.mockResolvedValue(successResult());

    await controller.execute(user, userTeamId, body);

    expect(executeMock.execute).toHaveBeenCalledTimes(1);
    expect(executeMock.execute).toHaveBeenCalledWith(user.sub, userTeamId, {
      gameweekId,
      transfers: [
        { playerOutId: outFirstId, playerInId: inFirstId },
        { playerOutId: outSecondId, playerInId: inSecondId },
      ],
    });
  });

  it("maps all eleven response fields and preserves the Controller envelope", async () => {
    executeMock.execute.mockResolvedValue(successResult());

    await expect(controller.execute(user, userTeamId, body)).resolves.toEqual({
      data: {
        transferBatchId,
        userTeamId,
        gameweekId,
        status: "Confirmed",
        transfersMade: 2,
        freeTransfersUsed: 1,
        paidTransfers: 1,
        pointsCost: 4,
        freeTransfersAfter: 0,
        budgetBalanceAfter: "12345678.91",
        confirmedAt: "2026-12-27T10:30:00.123Z",
      },
    });
  });

  it("preserves zero and fractional monetary precision as fixed-scale strings", async () => {
    executeMock.execute.mockResolvedValue(
      successResult({ budgetBalanceAfter: new Prisma.Decimal("0.00") }),
    );
    await expect(controller.execute(user, userTeamId, body)).resolves.toMatchObject({
      data: { budgetBalanceAfter: "0.00" },
    });

    executeMock.execute.mockResolvedValue(
      successResult({ budgetBalanceAfter: new Prisma.Decimal("0.01") }),
    );
    await expect(controller.execute(user, userTeamId, body)).resolves.toMatchObject({
      data: { budgetBalanceAfter: "0.01" },
    });

    executeMock.execute.mockResolvedValue(
      successResult({ budgetBalanceAfter: new Prisma.Decimal("2.50") }),
    );
    await expect(controller.execute(user, userTeamId, body)).resolves.toMatchObject({
      data: { budgetBalanceAfter: "2.50" },
    });
  });

  it("serializes the authoritative timestamp without replacing it", async () => {
    executeMock.execute.mockResolvedValue(successResult());

    const response = await controller.execute(user, userTeamId, body);

    expect(response.data.confirmedAt).toBe("2026-12-27T10:30:00.123Z");
  });

  it("defensively preserves a null timestamp", async () => {
    executeMock.execute.mockResolvedValue(
      successResult({ confirmedAt: null, budgetBalanceAfter: new Prisma.Decimal("2.50") }),
    );

    await expect(controller.execute(user, userTeamId, body)).resolves.toMatchObject({
      data: {
        transferBatchId,
        budgetBalanceAfter: "2.50",
        confirmedAt: null,
      },
    });
  });

  it("propagates BadRequestException unchanged and does not retry", async () => {
    const error = new BadRequestException("Test business rejection");
    executeMock.execute.mockRejectedValue(error);

    await expect(controller.execute(user, userTeamId, body)).rejects.toBe(error);
    expect(executeMock.execute).toHaveBeenCalledTimes(1);
  });

  it("propagates ForbiddenException unchanged and does not retry", async () => {
    const error = new ForbiddenException("Forbidden team");
    executeMock.execute.mockRejectedValue(error);

    await expect(controller.execute(user, userTeamId, body)).rejects.toBe(error);
    expect(executeMock.execute).toHaveBeenCalledTimes(1);
  });

  it("propagates NotFoundException unchanged and does not retry", async () => {
    const error = new NotFoundException("Gameweek not found");
    executeMock.execute.mockRejectedValue(error);

    await expect(controller.execute(user, userTeamId, body)).rejects.toBe(error);
    expect(executeMock.execute).toHaveBeenCalledTimes(1);
  });

  it("propagates ConflictException unchanged and does not retry", async () => {
    const error = new ConflictException("Concurrent team update");
    executeMock.execute.mockRejectedValue(error);

    await expect(controller.execute(user, userTeamId, body)).rejects.toBe(error);
    expect(executeMock.execute).toHaveBeenCalledTimes(1);
  });

  it("propagates unexpected errors unchanged and does not retry", async () => {
    const error = new Error("Unexpected mocked failure");
    executeMock.execute.mockRejectedValue(error);

    await expect(controller.execute(user, userTeamId, body)).rejects.toBe(error);
    expect(executeMock.execute).toHaveBeenCalledTimes(1);
  });
});
