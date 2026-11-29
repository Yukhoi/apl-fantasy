import { randomUUID } from "node:crypto";
import { setImmediate } from "node:timers/promises";
import {
  LedgerRefType,
  PlayerPosition,
  PlayerStatus,
  Prisma,
  SeasonStatus,
  TransferBatchStatus,
} from "@prisma/client";

import { PrismaService } from "../../../../prisma/prisma.service";
import { ExecuteTransferBatchData } from "../../domain/repositories/transfer-batch.repository";
import { TransferBatchEntity } from "../../domain/entities/transfer-batch.entity";
import { PrismaTransferBatchRepository } from "./prisma-transfer-batch.repository";

function createFixture() {
  const ids = {
    userId: randomUUID(),
    seasonId: randomUUID(),
    clubId: randomUUID(),
    gameweekId: randomUUID(),
    userTeamId: randomUUID(),
    playerOutId: randomUUID(),
    playerInId: randomUUID(),
    userTeamPlayerId: randomUUID(),
  };
  const data: ExecuteTransferBatchData = {
    userTeamId: ids.userTeamId,
    gameweekId: ids.gameweekId,
    transfers: [{
      playerOutId: ids.playerOutId,
      playerInId: ids.playerInId,
      sellPrice: new Prisma.Decimal("7.25"),
      buyPrice: new Prisma.Decimal("8.50"),
    }],
    transfersMade: 1,
    pointsCost: 0,
    freeTransfersUsed: 1,
    freeTransfersAfter: 1,
    expectedBudgetBalance: new Prisma.Decimal("25.00"),
    expectedFreeTransfers: 2,
    budgetBalanceAfter: new Prisma.Decimal("23.75"),
    confirmedAt: new Date("2026-09-05T17:59:00Z"),
  };
  return {
    ids,
    data,
    clubIds: [ids.clubId],
    playerIds: [ids.playerOutId, ids.playerInId],
  };
}

describe("PrismaTransferBatchRepository (PostgreSQL integration)", () => {
  let prisma: PrismaService;
  let repository: PrismaTransferBatchRepository;
  let fixture: ReturnType<typeof createFixture>;
  let ledgerConstraint: string | undefined;

  beforeAll(async () => {
    // The Jest setup validates .env.test before this client is constructed.
    prisma = new PrismaService();
    await prisma.$connect();
    const identity = await prisma.$queryRaw<
      { database: string; username: string; schema: string }[]
    >`SELECT current_database() AS database, current_user AS username,
             current_schema() AS schema`;
    expect(identity).toEqual([{
      database: "apl_fantasy_test",
      username: "apl_test",
      schema: "public",
    }]);
    repository = new PrismaTransferBatchRepository(prisma);
  });

  beforeEach(async () => {
    // Keep IDs available to cleanup even if fixture creation fails.
    fixture = createFixture();
    const { ids, data } = fixture;
    await prisma.$transaction(async (tx) => {
      await tx.user.create({ data: {
        userId: ids.userId,
        email: `${ids.userId}@integration.invalid`,
        username: ids.userId,
        passwordHash: "integration-test-only",
      } });
      await tx.season.create({ data: {
        seasonId: ids.seasonId,
        name: `integration-${ids.seasonId}`,
        startDate: new Date("2026-08-01T00:00:00Z"),
        endDate: new Date("2027-06-01T00:00:00Z"),
        status: SeasonStatus.Active,
      } });
      await tx.club.create({ data: {
        clubId: ids.clubId,
        name: `integration-${ids.clubId}`,
      } });
      await tx.player.createMany({ data: [ids.playerOutId, ids.playerInId].map(
        (playerId) => ({
          playerId,
          name: `integration-${playerId}`,
          clubId: ids.clubId,
          position: PlayerPosition.MID,
          status: PlayerStatus.Available,
          currentPrice: playerId === ids.playerOutId
            ? data.transfers[0].sellPrice : data.transfers[0].buyPrice,
        }),
      ) });
      await tx.gameweek.create({ data: {
        gameweekId: ids.gameweekId,
        seasonId: ids.seasonId,
        gwNumber: 1,
        deadlineAt: new Date("2026-09-05T18:00:00Z"),
        startsAt: new Date("2026-09-05T19:00:00Z"),
        endsAt: new Date("2026-09-07T22:00:00Z"),
      } });
      await tx.userTeam.create({ data: {
        userTeamId: ids.userTeamId,
        userId: ids.userId,
        seasonId: ids.seasonId,
        teamName: "Integration team",
        budgetLimit: new Prisma.Decimal("100.00"),
        budgetBalance: data.expectedBudgetBalance,
        freeTransfers: data.expectedFreeTransfers,
      } });
      await tx.userTeamPlayer.create({ data: {
        userTeamPlayerId: ids.userTeamPlayerId,
        userTeamId: ids.userTeamId,
        playerId: ids.playerOutId,
        purchasePrice: new Prisma.Decimal("6.75"),
        joinedAt: new Date("2026-08-01T00:00:00Z"),
        isActive: true,
      } });
    });
  });

  async function removeLedgerConstraint() {
    if (ledgerConstraint) {
      // Identifier is generated solely from randomUUID(), never external input.
      await prisma.$executeRawUnsafe(
        `ALTER TABLE public.transfer_credit_ledger DROP CONSTRAINT IF EXISTS "${ledgerConstraint}"`,
      );
      ledgerConstraint = undefined;
    }
  }

  afterEach(async () => {
    try {
      await removeLedgerConstraint();
    } finally {
      if (fixture) {
        const { ids } = fixture;
        await prisma.$transaction([
          prisma.transferCreditLedger.deleteMany({ where: { userTeamId: ids.userTeamId } }),
          prisma.transfer.deleteMany({ where: { transferBatch: { userTeamId: ids.userTeamId } } }),
          prisma.transferBatch.deleteMany({ where: { userTeamId: ids.userTeamId } }),
          prisma.userTeamPlayer.deleteMany({ where: { userTeamId: ids.userTeamId } }),
          prisma.userTeam.deleteMany({ where: { userTeamId: ids.userTeamId } }),
          prisma.gameweek.deleteMany({ where: { gameweekId: ids.gameweekId } }),
          prisma.player.deleteMany({ where: { playerId: { in: fixture.playerIds } } }),
          prisma.club.deleteMany({ where: { clubId: { in: fixture.clubIds } } }),
          prisma.season.deleteMany({ where: { seasonId: ids.seasonId } }),
          prisma.user.deleteMany({ where: { userId: ids.userId } }),
        ]);
      }
    }
  });

  afterAll(async () => {
    try {
      await removeLedgerConstraint();
    } finally {
      await prisma?.$disconnect();
    }
  });

  async function readState() {
    const { ids } = fixture;
    const [team, squad, batches, transfers, ledgers] = await Promise.all([
      prisma.userTeam.findUniqueOrThrow({ where: { userTeamId: ids.userTeamId } }),
      prisma.userTeamPlayer.findMany({ where: { userTeamId: ids.userTeamId }, include: { player: true }, orderBy: { userTeamPlayerId: "asc" } }),
      prisma.transferBatch.findMany({ where: { userTeamId: ids.userTeamId } }),
      // Filter by our players as well, to catch a leaked transfer even if its batch is gone.
      prisma.transfer.findMany({ where: { OR: [{ playerOutId: { in: fixture.playerIds } }, { playerInId: { in: fixture.playerIds } }] } }),
      prisma.transferCreditLedger.findMany({ where: { userTeamId: ids.userTeamId } }),
    ]);
    return { team, squad, batches, transfers, ledgers };
  }

  async function addClub() {
    const clubId = randomUUID();
    fixture.clubIds.push(clubId);
    await prisma.club.create({ data: { clubId, name: `integration-${clubId}` } });
    return clubId;
  }

  async function addPlayer(clubId: string, price: string, active = false) {
    const playerId = randomUUID();
    fixture.playerIds.push(playerId);
    await prisma.player.create({ data: {
      playerId,
      clubId,
      name: `integration-${playerId}`,
      position: PlayerPosition.MID,
      status: PlayerStatus.Available,
      currentPrice: new Prisma.Decimal(price),
      squadEntries: active ? { create: {
        userTeamId: fixture.ids.userTeamId,
        purchasePrice: new Prisma.Decimal(price),
        joinedAt: new Date("2026-08-01T00:00:00Z"),
        isActive: true,
      } } : undefined,
    } });
    return playerId;
  }

  async function setFinancialState(budgetBalance: string, freeTransfers: number) {
    await prisma.userTeam.update({
      where: { userTeamId: fixture.ids.userTeamId },
      data: { budgetBalance: new Prisma.Decimal(budgetBalance), freeTransfers },
    });
  }

  async function prepareConcurrentTransfers(
    scenario: "same outgoing" | "stale finances" | "unchanged finances",
  ) {
    const { ids } = fixture;
    const neutral = scenario === "unchanged finances";
    await setFinancialState("25.00", neutral ? 0 : 2);
    await prisma.player.update({
      where: { playerId: ids.playerOutId },
      data: { currentPrice: new Prisma.Decimal("7.00") },
    });
    await prisma.player.update({
      where: { playerId: ids.playerInId },
      data: { currentPrice: new Prisma.Decimal(neutral ? "7.00" : "9.00") },
    });

    let secondOutgoing = ids.playerOutId;
    if (scenario !== "same outgoing") {
      const outgoingClub = await addClub();
      secondOutgoing = await addPlayer(outgoingClub, "7.00", true);
      if (neutral) {
        const firstOutgoingClub = await addClub();
        await prisma.player.update({
          where: { playerId: ids.playerOutId },
          data: { clubId: firstOutgoingClub },
        });
        await addPlayer(ids.clubId, "7.00", true);
        await addPlayer(ids.clubId, "7.00", true);
      }
    }
    const secondIncoming = await addPlayer(ids.clubId, neutral ? "7.00" : "11.00");

    // Both inputs are calculated from this one persisted financial/squad snapshot.
    const before = await readState();
    const players = await prisma.player.findMany({
      where: { playerId: { in: fixture.playerIds } },
    });
    function request(playerOutId: string, playerInId: string): ExecuteTransferBatchData {
      const outgoing = players.find((player) => player.playerId === playerOutId)!;
      const incoming = players.find((player) => player.playerId === playerInId)!;
      const freeTransfersUsed = Math.min(1, before.team.freeTransfers);
      return {
        ...fixture.data,
        transfers: [{ playerOutId, playerInId, sellPrice: outgoing.currentPrice, buyPrice: incoming.currentPrice }],
        expectedBudgetBalance: before.team.budgetBalance,
        expectedFreeTransfers: before.team.freeTransfers,
        budgetBalanceAfter: before.team.budgetBalance.plus(outgoing.currentPrice).minus(incoming.currentPrice),
        freeTransfersUsed,
        freeTransfersAfter: before.team.freeTransfers - freeTransfersUsed,
        pointsCost: freeTransfersUsed === 0 ? 4 : 0,
      };
    }
    const requests = [
      request(ids.playerOutId, ids.playerInId),
      request(secondOutgoing, secondIncoming),
    ];
    return { before, requests };
  }

  async function executeConcurrently(requests: ExecuteTransferBatchData[]) {
    const clients = requests.map(() => new PrismaService());
    let releaseLock!: () => void;
    const release = new Promise<void>((resolve) => { releaseLock = resolve; });
    let lockReady!: (pid: number) => void;
    let lockFailed!: (reason: unknown) => void;
    const ready = new Promise<number>((resolve, reject) => {
      lockReady = resolve;
      lockFailed = reject;
    });
    let settled: Promise<PromiseSettledResult<TransferBatchEntity>[]> | undefined;
    let lockTransaction: Promise<void> | undefined;
    try {
      await Promise.all(clients.map((client) => client.$connect()));
      // Test-only gate: batch INSERTs need a foreign-key KEY SHARE lock on this
      // team. FOR UPDATE blocks both until we observe two independent backends.
      // No production locks, transaction hooks, mocks or schema changes are used.
      lockTransaction = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT user_team_id FROM public.user_team
          WHERE user_team_id = ${fixture.ids.userTeamId}::uuid FOR UPDATE`;
        const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        lockReady(pid);
        await release;
      }, { timeout: 10_000 });
      // Handle a failed gate immediately rather than leaving ready unresolved.
      void lockTransaction.catch(lockFailed);
      const blockerPid = await ready;
      settled = Promise.allSettled(clients.map((client, index) =>
        new PrismaTransferBatchRepository(client).executeConfirmedBatch(requests[index]),
      ));
      const deadline = performance.now() + 2_000;
      while (true) {
        const waiting = await prisma.$queryRaw<{ pid: number }[]>`
          SELECT pid FROM pg_stat_activity
          WHERE datname = current_database()
            AND ${blockerPid}::int = ANY(pg_blocking_pids(pid))`;
        if (new Set(waiting.map(({ pid }) => pid)).size === clients.length) {
          break;
        }
        if (performance.now() >= deadline) {
          throw new Error("Could not observe both concurrent transactions blocked on the fixture team");
        }
        // Yield between actual database observations; no timing-based sleep.
        await setImmediate();
      }
    } finally {
      releaseLock();
      // Even a synchronization/assertion failure must wait for ALL writes before cleanup.
      try {
        await lockTransaction;
      } finally {
        try {
          await settled;
        } finally {
          await Promise.all(clients.map((client) => client.$disconnect()));
        }
      }
    }
    return settled!;
  }

  function expectSingleCommit(
    outcomes: PromiseSettledResult<TransferBatchEntity>[],
    requests: ExecuteTransferBatchData[],
    before: Awaited<ReturnType<typeof readState>>,
    state: Awaited<ReturnType<typeof readState>>,
    allowedConflicts: string[],
  ) {
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toHaveLength(1);
    const winnerIndex = outcomes.findIndex((outcome) => outcome.status === "fulfilled");
    const winner = requests[winnerIndex];
    const result = outcomes[winnerIndex];
    const loser = outcomes.find((outcome) => outcome.status === "rejected");
    if (result.status !== "fulfilled" || loser?.status !== "rejected") {
      throw new Error("Expected one successful transfer and one rejected transfer");
    }
    expect(loser.reason).toBeInstanceOf(Error);
    expect(allowedConflicts).toContain((loser.reason as Error).message);
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({
      transferBatchId: result.value.transferBatchId,
      userTeamId: fixture.ids.userTeamId,
      gameweekId: fixture.ids.gameweekId,
      status: TransferBatchStatus.Confirmed,
      confirmedAt: winner.confirmedAt,
      pointsCost: winner.pointsCost,
      transfersMade: 1,
      budgetBalanceAfter: winner.budgetBalanceAfter,
    });
    expect(state.transfers).toHaveLength(1);
    expect(state.transfers[0]).toMatchObject({
      transferBatchId: result.value.transferBatchId,
      ...winner.transfers[0],
    });
    expect(state.squad).toHaveLength(before.squad.length + 1);
    for (const entry of before.squad) {
      expect(state.squad.find((row) => row.userTeamPlayerId === entry.userTeamPlayerId))
        .toEqual(entry.playerId === winner.transfers[0].playerOutId
          ? { ...entry, isActive: false, leftAt: winner.confirmedAt }
          : entry);
    }
    const incoming = state.squad.filter((entry) =>
      !before.squad.some((row) => row.userTeamPlayerId === entry.userTeamPlayerId),
    );
    expect(incoming).toHaveLength(1);
    expect(incoming[0]).toMatchObject({
      userTeamId: fixture.ids.userTeamId,
      playerId: winner.transfers[0].playerInId,
      purchasePrice: winner.transfers[0].buyPrice,
      isActive: true,
      joinedAt: winner.confirmedAt,
      leftAt: null,
    });
    expect(state.team).toEqual({
      ...before.team,
      budgetBalance: winner.budgetBalanceAfter,
      freeTransfers: winner.freeTransfersAfter,
    });
    expect(state.ledgers).toHaveLength(winner.freeTransfersUsed > 0 ? 1 : 0);
    if (winner.freeTransfersUsed > 0) {
      expect(state.ledgers[0]).toMatchObject({
        userTeamId: fixture.ids.userTeamId,
        gameweekId: fixture.ids.gameweekId,
        delta: -winner.freeTransfersUsed,
        reason: "TRANSFER_USAGE",
        refType: LedgerRefType.TransferBatch,
        refId: result.value.transferBatchId,
      });
    }
  }

  it("allows only one concurrent transfer when both requests sell the same player", async () => {
    const { before, requests } = await prepareConcurrentTransfers("same outgoing");
    const outcomes = await executeConcurrently(requests);
    expectSingleCommit(outcomes, requests, before, await readState(), [
      `Failed to deactivate outgoing player ${fixture.ids.playerOutId}`,
      "User team state has changed concurrently",
    ]);
  });

  it("rejects one concurrent transfer when both requests use the same stale financial snapshot", async () => {
    const { before, requests } = await prepareConcurrentTransfers("stale finances");
    expect(requests.map((request) => request.budgetBalanceAfter.toFixed(2)))
      .toEqual(["23.00", "21.00"]);
    const outcomes = await executeConcurrently(requests);
    expectSingleCommit(outcomes, requests, before, await readState(), [
      "User team state has changed concurrently",
    ]);
  });

  it("rejects a concurrent transfer based on an outdated squad snapshot even when financial values remain unchanged", async () => {
    const { before, requests } = await prepareConcurrentTransfers("unchanged finances");
    const clubX = fixture.ids.clubId;
    expect(before.squad.filter((entry) => entry.isActive && entry.player.clubId === clubX))
      .toHaveLength(2);
    expect(before.squad.filter((entry) => entry.isActive && entry.player.clubId !== clubX))
      .toHaveLength(2);
    for (const request of requests) {
      expect(request.expectedBudgetBalance).toEqual(new Prisma.Decimal("25.00"));
      expect(request.budgetBalanceAfter).toEqual(request.expectedBudgetBalance);
      expect(request.expectedFreeTransfers).toBe(0);
      expect(request.freeTransfersAfter).toBe(0);
      expect(request.freeTransfersUsed).toBe(0);
      expect(request.pointsCost).toBe(4);
    }

    // Club validation belongs to the UseCase. Here each prevalidated request
    // would add a third Club X player; persistence must reject a stale squad write.
    const outcomes = await executeConcurrently(requests);
    const state = await readState();
    const clubXCount = state.squad.filter((entry) => entry.isActive && entry.player.clubId === clubX).length;
    // Preserve actual persisted evidence in Jest output before the expected RED assertion.
    console.info("Unchanged-finances concurrency state:", {
      outcomes: outcomes.map((outcome) => outcome.status),
      batches: state.batches.length,
      transfers: state.transfers.length,
      activeClubXPlayers: clubXCount,
      budgetBalance: state.team.budgetBalance.toFixed(2),
      freeTransfers: state.team.freeTransfers,
      pointsCosts: state.batches.map((batch) => batch.pointsCost),
      ledgers: state.ledgers.length,
    });
    expectSingleCommit(outcomes, requests, before, state, [
      "User team state has changed concurrently",
    ]);
    expect(clubXCount).toBe(3);
  });

  it("commits the batch, transfers, squad, finances and ledger together", async () => {
    const { ids, data } = fixture;
    const result = await repository.executeConfirmedBatch(data);
    const state = await readState();

    expect(result).toBeInstanceOf(TransferBatchEntity);
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({
      transferBatchId: result.transferBatchId,
      userTeamId: ids.userTeamId,
      gameweekId: ids.gameweekId,
      status: TransferBatchStatus.Confirmed,
      confirmedAt: data.confirmedAt,
      transfersMade: 1,
      pointsCost: 0,
      budgetBalanceAfter: data.budgetBalanceAfter,
    });
    expect(result).toEqual(expect.objectContaining(state.batches[0]));
    expect(state.transfers).toHaveLength(1);
    expect(state.transfers[0]).toMatchObject({
      transferBatchId: result.transferBatchId,
      ...data.transfers[0],
    });
    expect(state.squad).toHaveLength(2);
    expect(state.squad).toEqual(expect.arrayContaining([
      expect.objectContaining({
        userTeamPlayerId: ids.userTeamPlayerId,
        userTeamId: ids.userTeamId,
        playerId: ids.playerOutId,
        isActive: false,
        leftAt: data.confirmedAt,
        purchasePrice: new Prisma.Decimal("6.75"),
      }),
      expect.objectContaining({
        userTeamId: ids.userTeamId,
        playerId: ids.playerInId,
        isActive: true,
        joinedAt: data.confirmedAt,
        leftAt: null,
        purchasePrice: data.transfers[0].buyPrice,
      }),
    ]));
    expect(state.team.budgetBalance).toEqual(data.budgetBalanceAfter);
    expect(state.team.freeTransfers).toBe(data.freeTransfersAfter);
    expect(state.ledgers).toHaveLength(1);
    expect(state.ledgers[0]).toMatchObject({
      userTeamId: ids.userTeamId,
      gameweekId: ids.gameweekId,
      delta: -1,
      reason: "TRANSFER_USAGE",
      refType: LedgerRefType.TransferBatch,
      refId: result.transferBatchId,
    });
  });

  it("rolls back earlier writes when the outgoing player is inactive", async () => {
    await prisma.userTeamPlayer.update({
      where: { userTeamPlayerId: fixture.ids.userTeamPlayerId },
      data: { isActive: false, leftAt: new Date("2026-09-01T00:00:00Z") },
    });
    const before = await readState();
    await expect(repository.executeConfirmedBatch(fixture.data)).rejects.toThrow(
      `Failed to deactivate outgoing player ${fixture.ids.playerOutId}`,
    );
    expect(await readState()).toEqual(before);
  });

  it.each(["budget", "free transfers"])(
    "rolls back all writes when the expected %s is stale",
    async (field) => {
      const before = await readState();
      const data = { ...fixture.data };
      if (field === "budget") {
        data.expectedBudgetBalance = new Prisma.Decimal("26.00");
      } else {
        data.expectedFreeTransfers = 3;
      }
      await expect(repository.executeConfirmedBatch(data)).rejects.toThrow(
        "User team state has changed concurrently",
      );
      expect(await readState()).toEqual(before);
    },
  );

  it("rolls back every write when PostgreSQL rejects the final ledger insertion", async () => {
    const before = await readState();
    ledgerConstraint = `integration_ledger_${randomUUID().replace(/-/g, "")}`;
    try {
      // NOT VALID avoids scanning existing rows. PostgreSQL still checks new inserts.
      // Only this fixture's UUID is rejected; unrelated teams are unaffected.
      await prisma.$executeRawUnsafe(
        `ALTER TABLE public.transfer_credit_ledger ADD CONSTRAINT "${ledgerConstraint}"
         CHECK (user_team_id <> '${fixture.ids.userTeamId}'::uuid) NOT VALID`,
      );
      await expect(repository.executeConfirmedBatch(fixture.data)).rejects.toThrow(
        ledgerConstraint,
      );
      expect(await readState()).toEqual(before);
    } finally {
      await removeLedgerConstraint();
    }

    // Prove the same input can commit once the temporary failure is removed.
    await repository.executeConfirmedBatch(fixture.data);
    expect((await readState()).ledgers).toHaveLength(1);
  });
});
