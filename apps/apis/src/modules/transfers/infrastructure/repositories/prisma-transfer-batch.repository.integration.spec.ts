import { UserTeamConcurrencyConflictError } from "../../../user-teams/domain/errors/user-team-concurrency-conflict.error";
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
import { PrismaUserTeamRepository } from "../../../user-teams/infrastructure/repositories/prisma-user-team.repository";
import { PrismaUserTeamPlayerRepository } from "../../../user-team-players/infrastructure/repositories/prisma-user-team-player.repository";

import { TransferDeadlinePassedError } from "../../domain/errors/transfer-deadline-passed.error";

function createFixture(initialVersion = 0) {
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
    expectedVersion: initialVersion,
    budgetBalanceAfter: new Prisma.Decimal("23.75"),
  };
  return {
    ids,
    data,
    clubIds: [ids.clubId],
    teamIds: [ids.userTeamId],
    userIds: [ids.userId],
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
      { database: string; username: string; schema: string; server_port: number }[]
    >`SELECT current_database() AS database, current_user AS username,
             current_schema() AS schema, inet_server_port() AS server_port`;
    expect(identity).toEqual([{
      database: "apl_fantasy_test",
      username: "apl_test",
      schema: "public",
      server_port: expect.any(Number),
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
        deadlineAt: new Date("2100-09-05T18:00:00Z"),
        startsAt: new Date("2100-09-05T19:00:00Z"),
        endsAt: new Date("2100-09-07T22:00:00Z"),
      } });
      await tx.userTeam.create({ data: {
        userTeamId: ids.userTeamId,
        userId: ids.userId,
        seasonId: ids.seasonId,
        teamName: "Integration team",
        budgetLimit: new Prisma.Decimal("100.00"),
        budgetBalance: data.expectedBudgetBalance,
        freeTransfers: data.expectedFreeTransfers,
        version: data.expectedVersion,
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
          prisma.transferCreditLedger.deleteMany({ where: { userTeamId: { in: fixture.teamIds } } }),
          prisma.transfer.deleteMany({ where: { transferBatch: { userTeamId: { in: fixture.teamIds } } } }),
          prisma.transferBatch.deleteMany({ where: { userTeamId: { in: fixture.teamIds } } }),
          prisma.userTeamPlayer.deleteMany({ where: { userTeamId: { in: fixture.teamIds } } }),
          prisma.userTeam.deleteMany({ where: { userTeamId: { in: fixture.teamIds } } }),
          prisma.gameweek.deleteMany({ where: { gameweekId: ids.gameweekId } }),
          prisma.player.deleteMany({ where: { playerId: { in: fixture.playerIds } } }),
          prisma.club.deleteMany({ where: { clubId: { in: fixture.clubIds } } }),
          prisma.season.deleteMany({ where: { seasonId: ids.seasonId } }),
          prisma.user.deleteMany({ where: { userId: { in: fixture.userIds } } }),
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

  async function addPlayer(clubId: string, price: string, active = false, position: PlayerPosition = PlayerPosition.MID) {
    const playerId = randomUUID();
    fixture.playerIds.push(playerId);
    await prisma.player.create({ data: {
      playerId,
      clubId,
      name: `integration-${playerId}`,
      position,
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
        expectedVersion: before.team.version,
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
    expect(requests.map((input) => input.expectedVersion))
      .toEqual([before.team.version, before.team.version]);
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
      // Test-only gate: the first conditional team UPDATE waits here.
      // FOR UPDATE blocks both until we observe two independent backends.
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
        // The second UPDATE can queue behind the first writer rather than
        // directly behind the gate. Follow the actual blocking chain from our
        // fixture lock so both independent transactions must be observed.
        const waiting = await prisma.$queryRaw<{ pid: number }[]>`
          WITH RECURSIVE blocked(pid) AS (
            SELECT pid FROM pg_stat_activity
            WHERE datname = current_database()
              AND ${blockerPid}::int = ANY(pg_blocking_pids(pid))
            UNION
            SELECT a.pid FROM pg_stat_activity a JOIN blocked b
              ON b.pid = ANY(pg_blocking_pids(a.pid))
            WHERE a.datname = current_database()
          ) SELECT pid FROM blocked`;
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
    const acceptedAt = result.value.confirmedAt;
    expect(acceptedAt).toBeInstanceOf(Date);
    expect(acceptedAt!.getTime()).toBeLessThan(new Date("2100-09-05T18:00:00Z").getTime());
    expect(loser.reason).toBeInstanceOf(UserTeamConcurrencyConflictError);
    expect(loser.reason.message).toBe("User team state has changed concurrently");
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({
      transferBatchId: result.value.transferBatchId,
      userTeamId: fixture.ids.userTeamId,
      gameweekId: fixture.ids.gameweekId,
      status: TransferBatchStatus.Confirmed,
      confirmedAt: acceptedAt,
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
          ? { ...entry, isActive: false, leftAt: acceptedAt }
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
      joinedAt: acceptedAt,
      leftAt: null,
    });
    expect(state.team).toEqual({
      ...before.team,
      budgetBalance: winner.budgetBalanceAfter,
      freeTransfers: winner.freeTransfersAfter,
      version: before.team.version + 1,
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

  // Gates hold real PostgreSQL row locks. They never require both production
  // transactions to reach squad writes: a team-first loser may wait on the team.
  function holdRowLock(query: Prisma.Sql) {
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    let ready!: (pid: number) => void;
    let failed!: (reason: unknown) => void;
    const acquired = new Promise<number>((resolve, reject) => {
      ready = resolve;
      failed = reject;
    });
    const done = prisma.$transaction(async (tx) => {
      await tx.$queryRaw(query);
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      ready(pid);
      await released;
    }, { timeout: 10_000 });
    void done.catch(failed);
    return { acquired, release, done };
  }

  async function waitForBlockedBackend(blockers: number[], exclude: number[] = []) {
    const deadline = performance.now() + 2_000;
    while (true) {
      const rows = await prisma.$queryRaw<{ pid: number }[]>(Prisma.sql`
        SELECT pid FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND pid NOT IN (${Prisma.join([...blockers, ...exclude])})
          AND pg_blocking_pids(pid) && ARRAY[${Prisma.join(blockers)}]::int[]`);
      if (rows.length > 0) {
        expect(rows).toHaveLength(1);
        return rows[0].pid;
      }
      if (performance.now() >= deadline) {
        throw new Error("Could not observe the expected PostgreSQL blocking relationship");
      }
      await setImmediate();
    }
  }

  async function releaseGates(gates: ReturnType<typeof holdRowLock>[]) {
    gates.forEach((gate) => gate.release());
    const outcomes = await Promise.allSettled(gates.map((gate) => gate.done));
    for (const outcome of outcomes) {
      if (outcome.status === "rejected") throw outcome.reason;
    }
  }

  async function within<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Independent team did not finish while the other team was blocked")), milliseconds);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function prepareReversedBatches() {
    const { ids } = fixture;
    await setFinancialState("25.00", 0);
    await prisma.player.updateMany({
      where: { playerId: { in: [ids.playerOutId, ids.playerInId] } },
      data: { currentPrice: new Prisma.Decimal("7.00") },
    });
    const otherClub = await addClub();
    const playerY = await addPlayer(otherClub, "7.00", true);
    const incomingA2 = await addPlayer(otherClub, "7.00");
    const incomingB1 = await addPlayer(otherClub, "7.00");
    const incomingB2 = await addPlayer(ids.clubId, "7.00");
    const before = await readState();
    const transfer = (playerOutId: string, playerInId: string) => ({
      playerOutId, playerInId,
      sellPrice: new Prisma.Decimal("7.00"), buyPrice: new Prisma.Decimal("7.00"),
    });
    const common = {
      ...fixture.data,
      expectedVersion: before.team.version,
      expectedBudgetBalance: before.team.budgetBalance,
      expectedFreeTransfers: before.team.freeTransfers,
      budgetBalanceAfter: before.team.budgetBalance,
      freeTransfersUsed: 0, freeTransfersAfter: 0,
      transfersMade: 2, pointsCost: 8,
    };
    const requests: ExecuteTransferBatchData[] = [
      { ...common, transfers: [transfer(ids.playerOutId, ids.playerInId), transfer(playerY, incomingA2)] },
      { ...common, transfers: [transfer(playerY, incomingB1), transfer(ids.playerOutId, incomingB2)] },
    ];
    return { before, requests, playerY };
  }

  async function executeReversedBatches(requests: ExecuteTransferBatchData[], playerY: string) {
    const clients = [new PrismaService(), new PrismaService()];
    const gates: ReturnType<typeof holdRowLock>[] = [];
    const pending: Promise<PromiseSettledResult<TransferBatchEntity>[]>[] = [];
    try {
      await Promise.all(clients.map((client) => client.$connect()));
      gates.push(holdRowLock(Prisma.sql`
        SELECT user_team_player_id FROM public.user_team_player
        WHERE user_team_id = ${fixture.ids.userTeamId}::uuid
          AND player_id = ${fixture.ids.playerOutId}::uuid AND is_active FOR UPDATE`));
      gates.push(holdRowLock(Prisma.sql`
        SELECT user_team_player_id FROM public.user_team_player
        WHERE user_team_id = ${fixture.ids.userTeamId}::uuid
          AND player_id = ${playerY}::uuid AND is_active FOR UPDATE`));
      const [gateX, gateY] = await Promise.all(gates.map((gate) => gate.acquired));
      pending.push(Promise.allSettled([
        new PrismaTransferBatchRepository(clients[0]).executeConfirmedBatch(requests[0]),
      ]));
      const requestA = await waitForBlockedBackend([gateX]);
      pending.push(Promise.allSettled([
        new PrismaTransferBatchRepository(clients[1]).executeConfirmedBatch(requests[1]),
      ]));
      // Old order: B queues on Y. Team-first order: B waits on A's team row.
      // Both are valid synchronization points, so this gate survives the fix.
      const requestB = await waitForBlockedBackend([gateY, requestA], [gateX]);
      expect(requestB).not.toBe(requestA);
      gates[0].release();
      await gates[0].done;
      expect(await waitForBlockedBackend([gateY, requestB])).toBe(requestA);
      // Old order now gives B the Y lock first, while A already holds X:
      // A waits for B's Y and B waits for A's X. The fix serializes at the team.
    } finally {
      try {
        await releaseGates(gates);
      } finally {
        try {
          await Promise.all(pending);
        } finally {
          await Promise.all(clients.map((client) => client.$disconnect()));
        }
      }
    }
    return (await Promise.all(pending)).flat();
  }

  it("rejects one reversed overlapping multi-player batch with a concurrency conflict", async () => {
    const { before, requests, playerY } = await prepareReversedBatches();
    expect(requests.map((request) => request.expectedVersion)).toEqual([0, 0]);
    const outcomes = await executeReversedBatches(requests, playerY);
    const state = await readState();
    const fulfilled = outcomes.filter((outcome) => outcome.status === "fulfilled");
    const rejected = outcomes.filter((outcome) => outcome.status === "rejected");
    console.info("Reversed overlapping batch results:", {
      outcomes: outcomes.map((outcome) => outcome.status === "fulfilled"
        ? { status: outcome.status }
        : { status: outcome.status, name: outcome.reason?.name, code: outcome.reason?.code, sqlState: outcome.reason?.cause?.originalCode, message: outcome.reason?.message }),
      batches: state.batches.length, transfers: state.transfers.length,
      activePlayers: state.squad.filter((entry) => entry.isActive).map((entry) => entry.playerId),
      budget: state.team.budgetBalance.toFixed(2), freeTransfers: state.team.freeTransfers,
      version: state.team.version, pointsCosts: state.batches.map((batch) => batch.pointsCost),
      ledgers: state.ledgers.length,
    });
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(Error);
    expect(rejected[0].reason.constructor).toBe(UserTeamConcurrencyConflictError);
    expect(rejected[0].reason.message).toBe("User team state has changed concurrently");
    const acceptedAt = fulfilled[0].value.confirmedAt;
    expect(acceptedAt).toBeInstanceOf(Date);
    const winner = requests[outcomes.findIndex((outcome) => outcome.status === "fulfilled")];
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({
      transferBatchId: fulfilled[0].value.transferBatchId,
      status: TransferBatchStatus.Confirmed, confirmedAt: acceptedAt,
      transfersMade: 2, pointsCost: 8, budgetBalanceAfter: new Prisma.Decimal("25.00"),
    });
    expect(state.transfers).toHaveLength(2);
    expect(state.transfers).toEqual(expect.arrayContaining(winner.transfers.map((transfer) =>
      expect.objectContaining({ ...transfer, transferBatchId: state.batches[0].transferBatchId }),
    )));
    expect(state.squad).toHaveLength(before.squad.length + 2);
    for (const entry of before.squad) {
      expect(state.squad.find((row) => row.userTeamPlayerId === entry.userTeamPlayerId))
        .toEqual({ ...entry, isActive: false, leftAt: acceptedAt });
    }
    const incoming = state.squad.filter((entry) => entry.isActive);
    expect(incoming.map((entry) => entry.playerId).sort())
      .toEqual(winner.transfers.map((transfer) => transfer.playerInId).sort());
    for (const entry of incoming) {
      expect(entry).toMatchObject({ purchasePrice: new Prisma.Decimal("7.00"), joinedAt: acceptedAt, leftAt: null });
    }
    const clubs = incoming.map((entry) => entry.player.clubId);
    for (const club of new Set(clubs)) expect(clubs.filter((id) => id === club).length).toBeLessThanOrEqual(3);
    expect(state.team).toEqual({ ...before.team, version: 1 });
    expect(state.ledgers).toHaveLength(0);
  });

  async function addSecondTeam() {
    const { ids } = fixture;
    const secondUserId = randomUUID();
    const secondTeamId = randomUUID();
    fixture.userIds.push(secondUserId);
    fixture.teamIds.push(secondTeamId);
    await prisma.$transaction(async (tx) => {
      await tx.user.create({ data: {
        userId: secondUserId, email: `${secondUserId}@integration.invalid`,
        username: secondUserId, passwordHash: "integration-test-only",
      } });
      await tx.userTeam.create({ data: {
        userTeamId: secondTeamId, userId: secondUserId, seasonId: ids.seasonId,
        teamName: "Independent integration team", budgetLimit: new Prisma.Decimal("100.00"),
        budgetBalance: fixture.data.expectedBudgetBalance,
        freeTransfers: fixture.data.expectedFreeTransfers,
      } });
      await tx.userTeamPlayer.create({ data: {
        userTeamId: secondTeamId, playerId: ids.playerOutId, purchasePrice: new Prisma.Decimal("6.75"),
      } });
    });
    return secondTeamId;
  }

  it("rolls back the first team when the second sorted bulk squad update is stale", async () => {
    const [first, second] = [fixture.ids.userTeamId, await addSecondTeam()].sort();
    await prisma.userTeam.update({ where: { userTeamId: second }, data: { version: 1 } });
    const readTeams = () => prisma.userTeam.findMany({
      where: { userTeamId: { in: [first, second] } },
      include: { squadPlayers: true }, orderBy: { userTeamId: "asc" },
    });
    const before = await readTeams();
    expect(before.map(team => team.version)).toEqual([0, 1]);
    const squads = new PrismaUserTeamPlayerRepository(prisma);
    const entries = [second, first].map(userTeamId => ({
      userTeamId, playerId: fixture.ids.playerInId, purchasePrice: "8.50",
    }));
    await expect(squads.createMany(entries, new Map([[first, 0], [second, 0]])))
      .rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readTeams()).toEqual(before);
  });

  it("executes an independent user team while another team's transfer is blocked", async () => {
    const { ids } = fixture;
    const secondTeamId = await addSecondTeam();
    const clients = [new PrismaService(), new PrismaService()];
    const gate = holdRowLock(Prisma.sql`
      SELECT user_team_id FROM public.user_team WHERE user_team_id = ${ids.userTeamId}::uuid FOR UPDATE`);
    const pending: Promise<PromiseSettledResult<TransferBatchEntity>[]>[] = [];
    try {
      await Promise.all(clients.map((client) => client.$connect()));
      const blocker = await gate.acquired;
      pending.push(Promise.allSettled([
        new PrismaTransferBatchRepository(clients[0]).executeConfirmedBatch(fixture.data),
      ]));
      const requestA = await waitForBlockedBackend([blocker]);
      pending.push(Promise.allSettled([
        new PrismaTransferBatchRepository(clients[1]).executeConfirmedBatch({ ...fixture.data, userTeamId: secondTeamId }),
      ]));
      const [resultB] = await within(pending[1], 2_000);
      expect(resultB.status).toBe("fulfilled");
      expect(await waitForBlockedBackend([blocker])).toBe(requestA);
    } finally {
      try {
        await releaseGates([gate]);
      } finally {
        try {
          await Promise.all(pending);
        } finally {
          await Promise.all(clients.map((client) => client.$disconnect()));
        }
      }
    }
    const outcomes = (await Promise.all(pending)).flat();
    expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "fulfilled"]);
    for (const userTeamId of [ids.userTeamId, secondTeamId]) {
      const team = await prisma.userTeam.findUniqueOrThrow({ where: { userTeamId } });
      const squad = await prisma.userTeamPlayer.findMany({ where: { userTeamId } });
      const batches = await prisma.transferBatch.findMany({ where: { userTeamId }, include: { transfers: true } });
      const ledgers = await prisma.transferCreditLedger.findMany({ where: { userTeamId } });
      expect(batches).toHaveLength(1);
      const acceptedAt = batches[0].confirmedAt;
      expect(acceptedAt).toBeInstanceOf(Date);
      expect(team).toMatchObject({ budgetBalance: fixture.data.budgetBalanceAfter, freeTransfers: 1, version: 1 });
      expect(squad).toHaveLength(2);
      expect(squad.find((entry) => entry.playerId === ids.playerOutId))
        .toMatchObject({ isActive: false, leftAt: acceptedAt });
      expect(squad.find((entry) => entry.playerId === ids.playerInId))
        .toMatchObject({ isActive: true, leftAt: null, joinedAt: acceptedAt, purchasePrice: fixture.data.transfers[0].buyPrice });
      expect(batches).toHaveLength(1);
      expect(batches[0]).toMatchObject({ status: TransferBatchStatus.Confirmed, transfersMade: 1, pointsCost: 0, confirmedAt: acceptedAt });
      expect(batches[0].transfers).toHaveLength(1);
      expect(batches[0].transfers[0]).toMatchObject(fixture.data.transfers[0]);
      expect(ledgers).toHaveLength(1);
      expect(ledgers[0]).toMatchObject({ delta: -1, refType: LedgerRefType.TransferBatch, refId: batches[0].transferBatchId });
    }
  });

  async function completeDeadlineSquad() {
    // The existing fixture contains one MID. Complete a valid 15-player squad
    // whose purchase prices total 75.00, consistent with the 25.00 balance.
    const clubs = [fixture.ids.clubId];
    for (let index = 0; index < 4; index++) clubs.push(await addClub());
    const positions = [
      ...Array<PlayerPosition>(2).fill(PlayerPosition.GK),
      ...Array<PlayerPosition>(5).fill(PlayerPosition.DEF),
      ...Array<PlayerPosition>(4).fill(PlayerPosition.MID),
      ...Array<PlayerPosition>(3).fill(PlayerPosition.FWD),
    ];
    for (const [index, position] of positions.entries()) {
      const club = index < 2 ? clubs[0] : clubs[1 + Math.floor((index - 2) / 3)];
      await addPlayer(club, index === 13 ? "3.25" : "5.00", true, position);
    }
    const state = await readState();
    expect(state.squad).toHaveLength(15);
    expect(state.squad.reduce((total, entry) => total.plus(entry.purchasePrice), new Prisma.Decimal(0)))
      .toEqual(new Prisma.Decimal("75.00"));
  }

  async function waitForDatabaseDeadline(deadlineAt: Date) {
    const timeout = performance.now() + 3_000;
    while (true) {
      const observedAt = await databaseClock();
      if (observedAt.getTime() >= deadlineAt.getTime()) return observedAt;
      if (performance.now() >= timeout) throw new Error("PostgreSQL clock did not reach the deadline within the gate budget");
      await setImmediate();
    }
  }

  const zones = ["UTC", "Europe/Paris", "America/New_York", "Asia/Kathmandu"];

  async function sessionZone(client: Prisma.TransactionClient) {
    const [row] = await client.$queryRaw<{ zone: string }[]>`SELECT current_setting('TimeZone') AS zone`;
    return row.zone;
  }

  async function inZone<T>(
    client: PrismaService,
    zone: string,
    run: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    const original = await sessionZone(client);
    try {
      return await client.$transaction(async (tx) => {
        expect(await sessionZone(tx)).toBe(original);
        await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`;
        const [session] = await tx.$queryRaw<{ zone: string; pid: number }[]>`
          SELECT current_setting('TimeZone') AS zone, pg_backend_pid() AS pid`;
        expect(session.zone).toBe(zone);
        console.info("Transfer session", session);
        return run(tx);
      });
    } finally {
      expect(await sessionZone(client)).toBe(original);
    }
  }

  // Wrap only the transaction entry point. The repository receives the same
  // real transaction client on which the local setting was verified.
  function repositoryInZone(client: PrismaService, zone: string) {
    return new PrismaTransferBatchRepository({
      $transaction: (run: (tx: Prisma.TransactionClient) => Promise<TransferBatchEntity>) =>
        inZone(client, zone, run),
    } as PrismaService);
  }

  async function epochMs() {
    const [row] = await prisma.$queryRaw<{ ms: bigint }[]>`
      SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint AS ms`;
    return Number(row.ms);
  }

  it.each(zones)("timezone: persists the actual UTC transfer instant in %s", async (zone) => {
    await completeDeadlineSquad();
    const lower = await epochMs();
    const result = await repositoryInZone(prisma, zone).executeConfirmedBatch(fixture.data);
    const upper = await epochMs();
    const { team, squad, batches, transfers, ledgers } = await readState();
    const confirmedAt = batches[0].confirmedAt!;
    const leftAt = squad.find(row => row.playerId === fixture.ids.playerOutId)?.leftAt;
    const joinedAt = squad.find(row => row.playerId === fixture.ids.playerInId)?.joinedAt;
    console.info("Transfer UTC bounds", { zone, lower: new Date(lower), upper: new Date(upper),
      confirmedAt, leftAt, joinedAt, returned: result.confirmedAt });
    expect(confirmedAt.getTime()).toBeGreaterThanOrEqual(lower);
    expect(confirmedAt.getTime()).toBeLessThanOrEqual(upper);
    expect([leftAt, joinedAt, result.confirmedAt]).toEqual([confirmedAt, confirmedAt, confirmedAt]);
    expect(team).toMatchObject({ version: 1, budgetBalance: new Prisma.Decimal("23.75"), freeTransfers: 1 });
    expect(batches).toMatchObject([{ transferBatchId: result.transferBatchId,
      gameweekId: fixture.ids.gameweekId, status: TransferBatchStatus.Confirmed, pointsCost: 0, transfersMade: 1 }]);
    expect(transfers).toMatchObject([{ ...fixture.data.transfers[0], transferBatchId: result.transferBatchId }]);
    expect(ledgers).toMatchObject([{ delta: -1, refType: LedgerRefType.TransferBatch, refId: result.transferBatchId }]);
  });

  it.each(zones)("timezone: rejects an expired deadline and restores all state in %s", async (zone) => {
    await completeDeadlineSquad();
    await setVersion(5);
    const deadlineAt = new Date(await epochMs() - 1000);
    await prisma.gameweek.update({ where: { gameweekId: fixture.ids.gameweekId }, data: { deadlineAt } });
    const before = await readState();
    const failure = repositoryInZone(prisma, zone).executeConfirmedBatch(fixture.data);
    await expect(failure).rejects.toBeInstanceOf(TransferDeadlinePassedError);
    expect(await readState()).toEqual(before);
    await expect(failure).rejects.toMatchObject({ deadlineAt });
  });

  // Fixed instants replace only the volatile clock in this conversion probe.
  // The tests above exercise the real production query with a live clock.
  it.each(zones)("timezone: decodes fixed UTC instants and DST boundaries in %s", async (zone) => {
    await inZone(prisma, zone, async (tx) => {
      const first = "2026-10-25T00:59:59.999Z";
      const second = "2026-10-25T01:00:00.000Z";
      for (const [deadline, clock] of [
        [first, second], [second, first], [second, second],
        [second, "2026-10-25T00:59:59.999999Z"],
        [second, "2026-10-25T01:00:00.000999Z"],
        ["2026-03-29T01:00:00.000Z", "2026-03-29T00:59:59.999Z"],
        ["2026-12-23T19:00:00.000Z", "2026-12-23T18:59:59.999999Z"],
      ]) {
        const [row] = await tx.$queryRaw<{
          deadline: Date; accepted: Date; legacyDeadline: Date; legacyClock: Date;
          types: string[];
        }[]>`
          WITH sample AS (SELECT ${deadline}::timestamp(3) AS d, ${clock}::timestamptz AS t)
          SELECT d AS deadline, t AT TIME ZONE 'UTC' AS accepted,
                 d AT TIME ZONE 'UTC' AS "legacyDeadline", t AS "legacyClock",
                 ARRAY[pg_typeof(d)::text, pg_typeof(t AT TIME ZONE 'UTC')::text,
                       pg_typeof(d AT TIME ZONE 'UTC')::text, pg_typeof(clock_timestamp())::text] AS types
          FROM sample`;
        const expired = Date.parse(clock) >= Date.parse(deadline);
        console.info("UTC probe", JSON.stringify({ zone, expectedDeadline: deadline, clock, expired, ...row,
          legacyExpired: row.legacyClock >= row.legacyDeadline }));
        expect(row.types).toEqual(["timestamp without time zone", "timestamp without time zone",
          "timestamp with time zone", "timestamp with time zone"]);
        expect(row.deadline.getTime()).toBe(Date.parse(deadline));
        expect(row.accepted.getTime()).toBe(Date.parse(clock));
        expect(row.accepted >= row.deadline).toBe(expired);
      }
    });
  });

  async function databaseClock() {
    return new Date(await epochMs());
  }

  it.each(["UTC", "Europe/Paris"])("rejects a transfer whose unchanged team-lock wait crosses the persisted deadline (%s)", async (zone) => {
    await completeDeadlineSquad();
    await setVersion(5);
    const before = await readState();
    const client = new PrismaService();
    const gate = holdRowLock(Prisma.sql`
      SELECT user_team_id FROM public.user_team
      WHERE user_team_id = ${fixture.ids.userTeamId}::uuid FOR UPDATE`);
    let pending: Promise<PromiseSettledResult<TransferBatchEntity>[]> | undefined;
    let deadlineAt!: Date;
    let startedAt!: Date;
    let releasedAt!: Date;
    try {
      await client.$connect();
      const blocker = await gate.acquired;
      deadlineAt = new Date((await databaseClock()).getTime() + 1_500);
      await prisma.gameweek.update({
        where: { gameweekId: fixture.ids.gameweekId }, data: { deadlineAt },
      });
      startedAt = await databaseClock();
      expect(startedAt.getTime()).toBeLessThan(deadlineAt.getTime());
      pending = Promise.allSettled([
        repositoryInZone(client, zone).executeConfirmedBatch(fixture.data),
      ]);
      await waitForBlockedBackend([blocker]);
      expect((await databaseClock()).getTime()).toBeLessThan(deadlineAt.getTime());
      releasedAt = await waitForDatabaseDeadline(deadlineAt);
      // The gate only locks: version and finances still match the original CAS.
      expect((await readState()).team).toEqual(before.team);
    } finally {
      try {
        await releaseGates([gate]);
      } finally {
        try {
          await pending;
        } finally {
          await client.$disconnect();
        }
      }
    }
    const [outcome] = (await pending)!;
    const state = await readState();
    const finishedAt = await databaseClock();
    console.info("Deadline lock-wait state:", {
      startedAt: startedAt.toISOString(), deadlineAt: deadlineAt.toISOString(),
      releasedAt: releasedAt.toISOString(), finishedAt: finishedAt.toISOString(),
      outcome: outcome.status,
      error: outcome.status === "rejected" ? { name: outcome.reason?.name, message: outcome.reason?.message, acceptedAt: outcome.reason?.acceptedAt?.toISOString() } : null,
      confirmedAt: state.batches[0]?.confirmedAt?.toISOString(),
      version: state.team.version, budget: state.team.budgetBalance.toFixed(2),
      freeTransfers: state.team.freeTransfers, batches: state.batches.length,
      transfers: state.transfers.length, ledgers: state.ledgers.length,
    });
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") throw new Error("Expired lock-wait transfer unexpectedly committed");
    expect(outcome.reason).toBeInstanceOf(TransferDeadlinePassedError);
    expect(outcome.reason.message).toBe("Transfer deadline has passed for this gameweek");
    expect(outcome.reason.acceptedAt).toBeInstanceOf(Date);
    expect(outcome.reason.acceptedAt.getTime()).toBeGreaterThanOrEqual(deadlineAt.getTime());
    expect(outcome.reason.deadlineAt).toEqual(deadlineAt);
    expect(state).toEqual(before);
    expect(state.team).toMatchObject({ version: 5, budgetBalance: new Prisma.Decimal("25.00"), freeTransfers: 2 });
  });

  it("rejects an already expired persisted Gameweek without relying on the UseCase", async () => {
    await completeDeadlineSquad();
    await setVersion(5);
    const deadlineAt = new Date((await databaseClock()).getTime() - 1_000);
    await prisma.gameweek.update({ where: { gameweekId: fixture.ids.gameweekId }, data: { deadlineAt } });
    const before = await readState();
    await expect(repository.executeConfirmedBatch(fixture.data)).rejects.toThrow(TransferDeadlinePassedError);
    expect(await readState()).toEqual(before);
  });

  it("uses post-CAS PostgreSQL acceptance time and may commit after the deadline", async () => {
    await completeDeadlineSquad();
    const earliest = await databaseClock();
    const deadlineAt = new Date(earliest.getTime() + 1_500);
    await prisma.gameweek.update({ where: { gameweekId: fixture.ids.gameweekId }, data: { deadlineAt } });
    // This test-only Gameweek lock blocks the batch INSERT's FK check, AFTER
    // acceptance. It is not a new production Gameweek locking protocol.
    const gate = holdRowLock(Prisma.sql`
      SELECT gameweek_id FROM public.gameweek WHERE gameweek_id = ${fixture.ids.gameweekId}::uuid FOR UPDATE`);
    const client = new PrismaService();
    let pending: Promise<PromiseSettledResult<TransferBatchEntity>[]> | undefined;
    try {
      await client.$connect();
      const blocker = await gate.acquired;
      pending = Promise.allSettled([
        new PrismaTransferBatchRepository(client).executeConfirmedBatch(fixture.data),
      ]);
      const backend = await waitForBlockedBackend([blocker]);
      const [{ query }] = await prisma.$queryRaw<{ query: string }[]>`
        SELECT query FROM pg_stat_activity WHERE pid = ${backend}::int`;
      expect(query).toMatch(/INSERT INTO .*transfer_batch/i);
      expect((await databaseClock()).getTime()).toBeLessThan(deadlineAt.getTime());
      await waitForDatabaseDeadline(deadlineAt);
    } finally {
      try {
        await releaseGates([gate]);
      } finally {
        try {
          await pending;
        } finally {
          await client.$disconnect();
        }
      }
    }
    const [outcome] = (await pending)!;
    expect(outcome.status).toBe("fulfilled");
    if (outcome.status !== "fulfilled") throw outcome.reason;
    const result = outcome.value;
    const latest = await databaseClock();
    expect(result.confirmedAt).toBeInstanceOf(Date);
    const acceptedAt = result.confirmedAt!;
    expect(acceptedAt.getTime()).toBeGreaterThanOrEqual(earliest.getTime());
    expect(acceptedAt.getTime()).toBeLessThan(deadlineAt.getTime());
    expect(latest.getTime()).toBeGreaterThanOrEqual(deadlineAt.getTime());
    const state = await readState();
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0].confirmedAt).toEqual(acceptedAt);
    expect(state.squad.find((entry) => entry.playerId === fixture.ids.playerOutId)?.leftAt).toEqual(acceptedAt);
    expect(state.squad.find((entry) => entry.playerId === fixture.ids.playerInId)?.joinedAt).toEqual(acceptedAt);
    expect(state.squad.filter((entry) => entry.isActive)).toHaveLength(15);
    expect(state.team).toMatchObject({ version: 1, budgetBalance: fixture.data.budgetBalanceAfter, freeTransfers: 1 });
    expect(state.transfers).toHaveLength(1);
    expect(state.transfers[0]).toMatchObject(fixture.data.transfers[0]);
    expect(state.ledgers).toHaveLength(1);
    expect(state.ledgers[0]).toMatchObject({ delta: -1, refType: LedgerRefType.TransferBatch, refId: result.transferBatchId });
    console.info("Accepted-before-deadline commit:", {
      acceptedAt: acceptedAt.toISOString(), deadlineAt: deadlineAt.toISOString(),
      observedCommitAt: latest.toISOString(), version: state.team.version,
    });
  });

  it("allows only one concurrent transfer when both requests sell the same player", async () => {
    const { before, requests } = await prepareConcurrentTransfers("same outgoing");
    const outcomes = await executeConcurrently(requests);
    expectSingleCommit(outcomes, requests, before, await readState());
  });

  it("rejects one concurrent transfer when both requests use the same stale financial snapshot", async () => {
    const { before, requests } = await prepareConcurrentTransfers("stale finances");
    expect(requests.map((request) => request.budgetBalanceAfter.toFixed(2)))
      .toEqual(["23.00", "21.00"]);
    const outcomes = await executeConcurrently(requests);
    expectSingleCommit(outcomes, requests, before, await readState());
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
      expect(request.expectedVersion).toBe(0);
    }

    // Club validation belongs to the UseCase. Here each prevalidated request
    // would add a third Club X player; persistence must reject a stale squad write.
    const outcomes = await executeConcurrently(requests);
    const state = await readState();
    const clubXCount = state.squad.filter((entry) => entry.isActive && entry.player.clubId === clubX).length;
    // Preserve persisted evidence for the previously failing RED scenario.
    console.info("Unchanged-finances concurrency state:", {
      outcomes: outcomes.map((outcome) => outcome.status),
      batches: state.batches.length,
      transfers: state.transfers.length,
      activeClubXPlayers: clubXCount,
      budgetBalance: state.team.budgetBalance.toFixed(2),
      freeTransfers: state.team.freeTransfers,
      pointsCosts: state.batches.map((batch) => batch.pointsCost),
      ledgers: state.ledgers.length,
      version: state.team.version,
    });
    expectSingleCommit(outcomes, requests, before, state);
    expect(clubXCount).toBe(3);
  });

  it("commits the batch, transfers, squad, finances and ledger together", async () => {
    const { ids, data } = fixture;
    const result = await repository.executeConfirmedBatch(data);
    const state = await readState();
    const acceptedAt = result.confirmedAt;
    expect(acceptedAt).toBeInstanceOf(Date);

    expect(result).toBeInstanceOf(TransferBatchEntity);
    expect(state.batches).toHaveLength(1);
    expect(state.batches[0]).toMatchObject({
      transferBatchId: result.transferBatchId,
      userTeamId: ids.userTeamId,
      gameweekId: ids.gameweekId,
      status: TransferBatchStatus.Confirmed,
      confirmedAt: acceptedAt,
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
        leftAt: acceptedAt,
        purchasePrice: new Prisma.Decimal("6.75"),
      }),
      expect.objectContaining({
        userTeamId: ids.userTeamId,
        playerId: ids.playerInId,
        isActive: true,
        joinedAt: acceptedAt,
        leftAt: null,
        purchasePrice: data.transfers[0].buyPrice,
      }),
    ]));
    expect(state.team.budgetBalance).toEqual(data.budgetBalanceAfter);
    expect(state.team.freeTransfers).toBe(data.freeTransfersAfter);
    expect(state.team.version).toBe(data.expectedVersion + 1);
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

  it("rolls back early team updates when the outgoing player is inactive", async () => {
    await setVersion(5);
    await prisma.userTeamPlayer.update({
      where: { userTeamPlayerId: fixture.ids.userTeamPlayerId },
      data: { isActive: false, leftAt: new Date("2026-09-01T00:00:00Z") },
    });
    const before = await readState();
    const execution = repository.executeConfirmedBatch(fixture.data);
    await expect(execution).rejects.not.toBeInstanceOf(UserTeamConcurrencyConflictError);
    await expect(execution).rejects.toThrow(
      `Failed to deactivate outgoing player ${fixture.ids.playerOutId}`,
    );
    expect(await readState()).toEqual(before);
    expect(before.team).toMatchObject({
      version: 5, budgetBalance: new Prisma.Decimal("25.00"), freeTransfers: 2,
    });
    expect(fixture.data.budgetBalanceAfter).not.toEqual(before.team.budgetBalance);
    expect(fixture.data.freeTransfersAfter).not.toBe(before.team.freeTransfers);
  });

  it.each(["budget", "free transfers"])(
    "rejects the expected stale %s without changing persisted state",
    async (field) => {
      const before = await readState();
      const data = { ...fixture.data };
      if (field === "budget") {
        data.expectedBudgetBalance = new Prisma.Decimal("26.00");
      } else {
        data.expectedFreeTransfers = 3;
      }
      await expect(repository.executeConfirmedBatch(data)).rejects.toThrow(UserTeamConcurrencyConflictError);
      expect(await readState()).toEqual(before);
    },
  );

  async function expectLedgerRollback() {
    const before = await readState();
    ledgerConstraint = `integration_ledger_${randomUUID().replace(/-/g, "")}`;
    try {
      // NOT VALID avoids scanning existing rows. PostgreSQL still checks new inserts.
      // Only this fixture's UUID is rejected; unrelated teams are unaffected.
      await prisma.$executeRawUnsafe(
        `ALTER TABLE public.transfer_credit_ledger ADD CONSTRAINT "${ledgerConstraint}"
         CHECK (user_team_id <> '${fixture.ids.userTeamId}'::uuid) NOT VALID`,
      );
      const execution = repository.executeConfirmedBatch(fixture.data);
      await expect(execution).rejects.not.toBeInstanceOf(UserTeamConcurrencyConflictError);
      await expect(execution).rejects.toThrow(
        ledgerConstraint,
      );
      expect(await readState()).toEqual(before);
    } finally {
      await removeLedgerConstraint();
    }
  }

  it("rolls back every write when PostgreSQL rejects the final ledger insertion", async () => {
    await expectLedgerRollback();

    // Prove the same input can commit once the temporary failure is removed.
    await repository.executeConfirmedBatch(fixture.data);
    expect((await readState()).ledgers).toHaveLength(1);
  });

  async function setVersion(version: number) {
    await prisma.userTeam.update({
      where: { userTeamId: fixture.ids.userTeamId },
      data: { version },
    });
    fixture.data.expectedVersion = version;
  }

  it("increments the user team version after a successful transfer", async () => {
    await setVersion(5);
    const teams = new PrismaUserTeamRepository(prisma);
    expect((await teams.findById(fixture.ids.userTeamId))?.version).toBe(5);
    expect((await teams.findByUserAndSeason(fixture.ids.userId, fixture.ids.seasonId))?.version).toBe(5);
    await repository.executeConfirmedBatch(fixture.data);
    const state = await readState();
    expect(state.team.version).toBe(6);
    expect((await teams.findById(fixture.ids.userTeamId))?.version).toBe(6);
    expect(state.batches).toHaveLength(1);
    expect(state.transfers).toHaveLength(1);
  });

  it("rejects a transfer with a stale version even when financial values match", async () => {
    await setVersion(5);
    const before = await readState();
    await expect(repository.executeConfirmedBatch({ ...fixture.data, expectedVersion: 4 }))
      .rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readState()).toEqual(before);
    expect(before.team.version).toBe(5);
  });

  it("rolls back the version increment when ledger insertion fails", async () => {
    await setVersion(5);
    await expectLedgerRollback();
    expect((await readState()).team.version).toBe(5);
  });

  it("accepts a subsequent valid transfer using the latest version", async () => {
    const thirdPlayerId = await addPlayer(fixture.ids.clubId, "9.00");
    await repository.executeConfirmedBatch(fixture.data);
    const latest = (await readState()).team;
    expect(latest.version).toBe(1);
    const second: ExecuteTransferBatchData = {
      ...fixture.data,
      expectedVersion: latest.version,
      expectedBudgetBalance: latest.budgetBalance,
      expectedFreeTransfers: latest.freeTransfers,
      budgetBalanceAfter: new Prisma.Decimal("23.25"),
      freeTransfersAfter: 0,
      transfers: [{
        playerOutId: fixture.ids.playerInId,
        playerInId: thirdPlayerId,
        sellPrice: new Prisma.Decimal("8.50"),
        buyPrice: new Prisma.Decimal("9.00"),
      }],
    };
    await repository.executeConfirmedBatch(second);
    const state = await readState();
    expect(state.team.version).toBe(2);
    expect(state.team.budgetBalance).toEqual(new Prisma.Decimal("23.25"));
    expect(state.team.freeTransfers).toBe(0);
    expect(state.batches).toHaveLength(2);
    expect(state.batches.every((batch) => batch.status === TransferBatchStatus.Confirmed)).toBe(true);
    expect(state.transfers).toHaveLength(2);
    expect(state.transfers).toEqual(expect.arrayContaining([
      expect.objectContaining(fixture.data.transfers[0]),
      expect.objectContaining(second.transfers[0]),
    ]));
    expect(state.squad).toHaveLength(3);
    expect(state.squad.filter((entry) => entry.isActive).map((entry) => entry.playerId))
      .toEqual([thirdPlayerId]);
    expect(state.squad.filter((entry) => !entry.isActive).every((entry) => entry.leftAt !== null)).toBe(true);
    expect(state.ledgers).toHaveLength(2);
    for (const batch of state.batches) {
      expect(state.ledgers).toContainEqual(expect.objectContaining({
        refId: batch.transferBatchId, refType: LedgerRefType.TransferBatch, delta: -1,
      }));
    }
  });

  it("increments version only once for a batch with multiple transfers", async () => {
    const { before, requests } = await prepareConcurrentTransfers("stale finances");
    await repository.executeConfirmedBatch({
      ...requests[0],
      transfers: requests.flatMap((request) => request.transfers),
      transfersMade: 2,
      freeTransfersUsed: 2,
      freeTransfersAfter: 0,
      budgetBalanceAfter: new Prisma.Decimal("19.00"),
    });
    const state = await readState();
    expect(state.team.version).toBe(before.team.version + 1);
    expect(state.team.budgetBalance).toEqual(new Prisma.Decimal("19.00"));
    expect(state.team.freeTransfers).toBe(0);
    expect(state.batches).toHaveLength(1);
    expect(state.transfers).toHaveLength(2);
    expect(state.ledgers).toHaveLength(1);
    expect(state.ledgers[0].delta).toBe(-2);
  });

  it("protects standalone budget updates with the original version", async () => {
    const teams = new PrismaUserTeamRepository(prisma);
    await teams.updateBudgetBalance(fixture.ids.userTeamId, new Prisma.Decimal("24.00"), 0);
    const before = await readState();
    expect(before.team.version).toBe(1);
    await expect(teams.updateBudgetBalance(fixture.ids.userTeamId, new Prisma.Decimal("20.00"), 0))
      .rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readState()).toEqual(before);
    await expect(repository.executeConfirmedBatch(fixture.data))
      .rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readState()).toEqual(before);
  });

  it("versions batch squad additions and rolls back a stale attempt", async () => {
    const squads = new PrismaUserTeamPlayerRepository(prisma);
    const input = [{
      userTeamId: fixture.ids.userTeamId,
      playerId: fixture.ids.playerInId,
      purchasePrice: "8.50",
    }];
    const versions = new Map([[fixture.ids.userTeamId, 0]]);
    await squads.createMany(input, versions);
    const before = await readState();
    expect(before.team.version).toBe(1);
    expect(before.squad).toHaveLength(2);
    await expect(squads.createMany(input, versions))
      .rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readState()).toEqual(before);
    await expect(squads.createMany(input, new Map()))
      .rejects.toThrow("Expected version is required for every user team");
    expect(await readState()).toEqual(before);
  });

  it("versions initial squad creation and rejects an outdated or duplicate setup", async () => {
    await prisma.userTeamPlayer.deleteMany({ where: { userTeamId: fixture.ids.userTeamId } });
    const squads = new PrismaUserTeamPlayerRepository(prisma);
    const input = [{
      userTeamId: fixture.ids.userTeamId,
      playerId: fixture.ids.playerOutId,
      purchasePrice: "7.25",
    }];
    const originalVersion = fixture.data.expectedVersion;
    await setVersion(originalVersion + 1);
    const empty = await readState();
    await expect(squads.createInitialSquadWithBudgetUpdate(
      input, fixture.ids.userTeamId, new Prisma.Decimal("92.75"), originalVersion,
    )).rejects.toThrow(UserTeamConcurrencyConflictError);
    expect(await readState()).toEqual(empty);
    await squads.createInitialSquadWithBudgetUpdate(input, fixture.ids.userTeamId, new Prisma.Decimal("92.75"), empty.team.version);
    const before = await readState();
    expect(before.team.version).toBe(empty.team.version + 1);
    expect(before.team.budgetBalance).toEqual(new Prisma.Decimal("92.75"));
    expect(before.squad).toHaveLength(1);
    for (const expectedVersion of [empty.team.version, before.team.version]) {
      await expect(squads.createInitialSquadWithBudgetUpdate(input, fixture.ids.userTeamId, new Prisma.Decimal("90.00"), expectedVersion))
        .rejects.toThrow(UserTeamConcurrencyConflictError);
      expect(await readState()).toEqual(before);
    }
  });
});
