import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Test, TestingModule } from "@nestjs/testing";
import { Prisma, PlayerPosition, PlayerStatus, SeasonStatus, TransferBatchStatus } from "@prisma/client";
import request from "supertest";

import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  TRANSFER_BATCH_REPOSITORY,
  TransferBatchRepository,
} from "../src/modules/transfers/domain/repositories/transfer-batch.repository";

type Scenario = {
  seasonId: string;
  gameweekId: string;
  userId: string;
  otherUserId: string;
  userTeamId: string;
  clubIds: string[];
  playerIds: string[];
  outgoingId: string;
  incomingId: string;
};

describe("Transfer HTTP E2E", () => {
  let moduleRef: TestingModule;
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: JwtService;
  let ownerToken: string;

  const taskUserIds = new Set<string>();
  const taskTeamIds = new Set<string>();
  const taskSeasonIds = new Set<string>();
  const taskClubIds = new Set<string>();
  const taskPlayerIds = new Set<string>();
  const taskGameweekIds = new Set<string>();

  const trackScenario = (s: Scenario) => {
    taskUserIds.add(s.userId);
    taskUserIds.add(s.otherUserId);
    taskTeamIds.add(s.userTeamId);
    taskSeasonIds.add(s.seasonId);
    s.clubIds.forEach((id) => taskClubIds.add(id));
    s.playerIds.forEach((id) => taskPlayerIds.add(id));
    taskGameweekIds.add(s.gameweekId);
  };

  const createScenario = async (options: {
    budget?: string;
    freeTransfers?: number;
    outgoingPrice?: string;
    incomingPrice?: string;
    outgoingPosition?: PlayerPosition;
    incomingPosition?: PlayerPosition;
    outgoingClubIndex?: number;
    incomingClubIndex?: number;
    gameweekPast?: boolean;
  } = {}): Promise<Scenario> => {
    const seasonId = randomUUID();
    const clubOutId = randomUUID();
    const clubInId = randomUUID();
    const outgoingId = randomUUID();
    const incomingId = randomUUID();
    const userId = randomUUID();
    const otherUserId = randomUUID();
    const userTeamId = randomUUID();
    const gameweekId = randomUUID();

    await prisma.season.create({
      data: {
        seasonId,
        name: `Batch-C-Season-${seasonId}`,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: new Date("2027-01-01T00:00:00Z"),
        status: SeasonStatus.Active,
      },
    });
    await prisma.club.createMany({
      data: [
        { clubId: clubOutId, name: `Batch-C-Club-Out-${clubOutId}` },
        { clubId: clubInId, name: `Batch-C-Club-In-${clubInId}` },
      ],
    });
    await prisma.player.createMany({
      data: [
        {
          playerId: outgoingId,
          name: `Batch-C-Out-${outgoingId}`,
          clubId: clubOutId,
          position: options.outgoingPosition ?? PlayerPosition.FWD,
          status: PlayerStatus.Available,
          currentPrice: new Prisma.Decimal(options.outgoingPrice ?? "10.00"),
        },
        {
          playerId: incomingId,
          name: `Batch-C-In-${incomingId}`,
          clubId: clubInId,
          position: options.incomingPosition ?? options.outgoingPosition ?? PlayerPosition.FWD,
          status: PlayerStatus.Available,
          currentPrice: new Prisma.Decimal(options.incomingPrice ?? "10.00"),
        },
      ],
    });
    await prisma.user.createMany({
      data: [
        {
          userId,
          email: `owner-${userId}@batch-c.invalid`,
          username: `owner-${userId}`,
          passwordHash: "synthetic-test-only",
          isActive: true,
        },
        {
          userId: otherUserId,
          email: `other-${otherUserId}@batch-c.invalid`,
          username: `other-${otherUserId}`,
          passwordHash: "synthetic-test-only",
          isActive: true,
        },
      ],
    });
    await prisma.userTeam.create({
      data: {
        userTeamId,
        userId,
        seasonId,
        teamName: `Batch-C-Team-${userTeamId}`,
        budgetLimit: new Prisma.Decimal("100.00"),
        budgetBalance: new Prisma.Decimal(options.budget ?? "100.00"),
        freeTransfers: options.freeTransfers ?? 2,
        version: 0,
      },
    });
    await prisma.gameweek.create({
      data: {
        gameweekId,
        seasonId,
        gwNumber: 1,
        deadlineAt: options.gameweekPast
          ? new Date("2020-01-01T00:00:00Z")
          : new Date("2035-01-01T00:00:00Z"),
        startsAt: new Date("2035-01-02T00:00:00Z"),
        endsAt: new Date("2035-01-09T00:00:00Z"),
      },
    });
    await prisma.userTeamPlayer.create({
      data: {
        userTeamId,
        playerId: outgoingId,
        purchasePrice: new Prisma.Decimal(options.outgoingPrice ?? "10.00"),
        isActive: true,
      },
    });

    const scenario: Scenario = {
      seasonId,
      gameweekId,
      userId,
      otherUserId,
      userTeamId,
      clubIds: [clubOutId, clubInId],
      playerIds: [outgoingId, incomingId],
      outgoingId,
      incomingId,
    };
    trackScenario(scenario);
    return scenario;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await prisma.$executeRaw`DELETE FROM public.transfer_credit_ledger WHERE user_team_id IN (SELECT t.user_team_id FROM public.user_team t JOIN public."user" u ON u.user_id=t.user_id WHERE u.email LIKE '%@batch-c.invalid')`;
    await prisma.$executeRaw`DELETE FROM public.transfer WHERE transfer_batch_id IN (SELECT tb.transfer_batch_id FROM public.transfer_batch tb JOIN public.user_team t ON t.user_team_id=tb.user_team_id JOIN public."user" u ON u.user_id=t.user_id WHERE u.email LIKE '%@batch-c.invalid')`;
    await prisma.$executeRaw`DELETE FROM public.transfer_batch WHERE user_team_id IN (SELECT t.user_team_id FROM public.user_team t JOIN public."user" u ON u.user_id=t.user_id WHERE u.email LIKE '%@batch-c.invalid')`;
    await prisma.$executeRaw`DELETE FROM public.user_team_player WHERE user_team_id IN (SELECT t.user_team_id FROM public.user_team t JOIN public."user" u ON u.user_id=t.user_id WHERE u.email LIKE '%@batch-c.invalid')`;
    await prisma.$executeRaw`DELETE FROM public.user_team WHERE user_team_id IN (SELECT t.user_team_id FROM public.user_team t JOIN public."user" u ON u.user_id=t.user_id WHERE u.email LIKE '%@batch-c.invalid')`;
    await prisma.$executeRaw`DELETE FROM public.gameweek WHERE season_id IN (SELECT season_id FROM public.season WHERE name LIKE 'Batch-C-%')`;
    await prisma.$executeRaw`DELETE FROM public."user" WHERE email LIKE '%@batch-c.invalid'`;
    await prisma.$executeRaw`DELETE FROM public.player WHERE name LIKE 'Batch-C-%'`;
    await prisma.$executeRaw`DELETE FROM public.club WHERE name LIKE 'Batch-C-%'`;
    await prisma.$executeRaw`DELETE FROM public.season WHERE name LIKE 'Batch-C-%'`;
    await prisma.$disconnect();
    await app.close();
  });

  const signToken = async (payload: { sub: string; email: string; username: string }) =>
    jwt.signAsync(payload);

  it("TC-E01/E02: boots the full AppModule and reaches the effective POST route", async () => {
    const s = await createScenario();
    ownerToken = await signToken({
      sub: s.userId,
      email: `owner-${s.userId}@batch-c.invalid`,
      username: `owner-${s.userId}`,
    });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(201);
  });

  it("TC-E03: rejects missing JWT", async () => {
    const s = await createScenario();
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(401);
  });

  it("TC-E04: rejects invalid JWT", async () => {
    const s = await createScenario();
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", "Bearer invalid.signature.token")
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(401);
  });

  it("TC-E05: rejects expired JWT", async () => {
    const s = await createScenario();
    const expired = await jwt.signAsync({
      sub: s.userId,
      email: `owner-${s.userId}@batch-c.invalid`,
      username: `owner-${s.userId}`,
    }, { expiresIn: -1 });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${expired}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(401);
  });

  it("TC-E06/E07: valid owner succeeds and another user receives 403", async () => {
    const s = await createScenario();
    const owner = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const ownerResponse = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${owner}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(ownerResponse.status).toBe(201);

    const s2 = await createScenario();
    const other = await signToken({ sub: s2.otherUserId, email: "other@batch-c.invalid", username: "other" });
    const forbidden = await request(app.getHttpServer())
      .post(`/api/user-teams/${s2.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${other}`)
      .send({ gameweekId: s2.gameweekId, transfers: [{ playerOutId: s2.outgoingId, playerInId: s2.incomingId }] });
    expect(forbidden.status).toBe(403);
  });

  it.each([
    ["TC-E08 invalid UserTeam UUID", "not-a-uuid", "gameweek-placeholder", "body-valid", 400],
  ])("%s", async (_name, userTeamId, _gameweek, _body, expected) => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(expected);
  });

  it.each([
    ["TC-E09 invalid gameweek UUID", "not-a-uuid"],
    ["TC-E10 missing gameweek", undefined],
  ])("%s", async (_name, gameweekId) => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const body: Record<string, unknown> = {
      transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }],
    };
    if (gameweekId !== undefined) body.gameweekId = gameweekId;
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send(body);
    expect(response.status).toBe(400);
  });

  it("TC-E11/E12/E13 reject missing, empty, and non-array transfers", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    for (const body of [
      { gameweekId: s.gameweekId },
      { gameweekId: s.gameweekId, transfers: [] },
      { gameweekId: s.gameweekId, transfers: { playerOutId: s.outgoingId, playerInId: s.incomingId } },
      { gameweekId: s.gameweekId, transfers: "invalid" },
      { gameweekId: s.gameweekId, transfers: null },
    ]) {
      const response = await request(app.getHttpServer())
        .post(`/api/user-teams/${s.userTeamId}/transfers`)
        .set("Authorization", `Bearer ${token}`)
        .send(body);
      expect(response.status).toBe(400);
    }
  });

  it("TC-E14/E15/E16/E17/E18 reject malformed nested transfer items", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const malformed = [
      [{ playerOutId: "bad", playerInId: s.incomingId }],
      [{ playerOutId: s.outgoingId, playerInId: "bad" }],
      [{ playerOutId: s.outgoingId }],
      [{ playerInId: s.incomingId }],
      [null],
      ["invalid"],
      [42],
      [true],
    ];
    for (const transfers of malformed) {
      const response = await request(app.getHttpServer())
        .post(`/api/user-teams/${s.userTeamId}/transfers`)
        .set("Authorization", `Bearer ${token}`)
        .send({ gameweekId: s.gameweekId, transfers });
      expect(response.status).toBe(400);
    }
  });

  it("TC-E19/E20 verifies fifteen-item boundary and rejects sixteen", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const fifteen = Array.from({ length: 15 }, () => ({
      playerOutId: randomUUID(),
      playerInId: randomUUID(),
    }));
    const useCase = moduleRef.get(
      (await import("../src/modules/transfers/application/use-cases/execute-transfer-batch.use-case")).ExecuteTransferBatchUseCase,
    );
    const observe = jest.spyOn(useCase, "execute");
    const fifteenResponse = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: fifteen });
    expect(fifteenResponse.status).toBe(400);
    expect(observe).toHaveBeenCalled();
    observe.mockRestore();

    const sixteen = [...fifteen, { playerOutId: randomUUID(), playerInId: randomUUID() }];
    const sixteenResponse = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: sixteen });
    expect(sixteenResponse.status).toBe(400);
  });

  it("TC-E21/E22 rejects unknown top-level and nested fields", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    for (const body of [
      { gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }], userId: s.otherUserId },
      { gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId, currentPrice: "10.00" }] },
    ]) {
      const response = await request(app.getHttpServer())
        .post(`/api/user-teams/${s.userTeamId}/transfers`)
        .set("Authorization", `Bearer ${token}`)
        .send(body);
      expect(response.status).toBe(400);
    }
  });

  it("TC-E23-E31: real free transfer response, persistence, exact decimal and timestamp", async () => {
    const s = await createScenario({ budget: "20.00", freeTransfers: 2 });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });

    expect(response.status).toBe(201);
    expect(Object.keys(response.body)).toEqual(["data"]);
    expect(Object.keys(response.body.data).sort()).toEqual([
      "budgetBalanceAfter", "confirmedAt", "freeTransfersAfter", "freeTransfersUsed",
      "gameweekId", "paidTransfers", "pointsCost", "status", "transferBatchId",
      "transfersMade", "userTeamId",
    ].sort());
    expect(response.body.data).toMatchObject({
      userTeamId: s.userTeamId,
      gameweekId: s.gameweekId,
      status: "Confirmed",
      transfersMade: 1,
      freeTransfersUsed: 1,
      paidTransfers: 0,
      pointsCost: 0,
      freeTransfersAfter: 1,
      budgetBalanceAfter: "20.00",
    });
    expect(typeof response.body.data.confirmedAt).toBe("string");
    expect(response.body.data.confirmedAt).toMatch(/Z$/);

    const batch = await prisma.transferBatch.findUniqueOrThrow({
      where: { transferBatchId: response.body.data.transferBatchId },
    });
    expect(batch.status).toBe(TransferBatchStatus.Confirmed);
    expect(batch.confirmedAt).not.toBeNull();
    expect(batch.confirmedAt?.toISOString()).toBe(response.body.data.confirmedAt);
    expect(batch.budgetBalanceAfter?.toFixed(2)).toBe("20.00");
  });

  it("TC-E28/E48/E50: exact zero budget and paid-transfer settlement", async () => {
    const s = await createScenario({ budget: "10.00", freeTransfers: 0, outgoingPrice: "10.00", incomingPrice: "20.00" });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(201);
    expect(response.body.data.budgetBalanceAfter).toBe("0.00");
    expect(response.body.data.pointsCost).toBe(4);
  });

  it("TC-E28/E49/E50: multiple paid-free settlement preserves exact values", async () => {
    const s = await createScenario({ budget: "100.00", freeTransfers: 1, outgoingPrice: "10.00", incomingPrice: "10.00" });
    const secondOut = await prisma.player.create({
      data: {
        playerId: randomUUID(),
        name: `Batch-C-Second-Out-${randomUUID()}`,
        clubId: s.clubIds[0],
        position: PlayerPosition.FWD,
        status: PlayerStatus.Available,
        currentPrice: new Prisma.Decimal("10.00"),
      },
    });
    const secondIn = await prisma.player.create({
      data: {
        playerId: randomUUID(),
        name: `Batch-C-Second-In-${randomUUID()}`,
        clubId: s.clubIds[1],
        position: PlayerPosition.FWD,
        status: PlayerStatus.Available,
        currentPrice: new Prisma.Decimal("10.00"),
      },
    });
    taskPlayerIds.add(secondOut.playerId);
    taskPlayerIds.add(secondIn.playerId);
    await prisma.userTeamPlayer.create({
      data: { userTeamId: s.userTeamId, playerId: secondOut.playerId, purchasePrice: new Prisma.Decimal("10.00"), isActive: true },
    });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        gameweekId: s.gameweekId,
        transfers: [
          { playerOutId: s.outgoingId, playerInId: s.incomingId },
          { playerOutId: secondOut.playerId, playerInId: secondIn.playerId },
        ],
      });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      transfersMade: 2,
      freeTransfersUsed: 1,
      paidTransfers: 1,
      pointsCost: 4,
      freeTransfersAfter: 0,
      budgetBalanceAfter: "100.00",
    });
    const batch = await prisma.transferBatch.findUniqueOrThrow({
      where: { transferBatchId: response.body.data.transferBatchId },
      include: { transfers: true },
    });
    expect(batch.pointsCost).toBe(4);
    expect(batch.transfers).toHaveLength(2);
    await expect(prisma.transferCreditLedger.count({ where: { userTeamId: s.userTeamId } })).resolves.toBe(1);
  });

  it("TC-E32 missing gameweek returns 404", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const missing = randomUUID();
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: missing, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(404);
  });

  it("TC-E33 season mismatch returns 400", async () => {
    const s = await createScenario();
    const otherSeasonId = randomUUID();
    const mismatchGameweekId = randomUUID();
    await prisma.season.create({
      data: {
        seasonId: otherSeasonId,
        name: `Batch-C-Mismatch-${otherSeasonId}`,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: new Date("2027-01-01T00:00:00Z"),
        status: SeasonStatus.Active,
      },
    });
    await prisma.gameweek.create({
      data: {
        gameweekId: mismatchGameweekId,
        seasonId: otherSeasonId,
        gwNumber: 2,
        deadlineAt: new Date("2035-01-01T00:00:00Z"),
        startsAt: new Date("2035-01-02T00:00:00Z"),
        endsAt: new Date("2035-01-09T00:00:00Z"),
      },
    });
    taskSeasonIds.add(otherSeasonId);
    taskGameweekIds.add(mismatchGameweekId);
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: mismatchGameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E34 deadline passed returns 400", async () => {
    const s = await createScenario({ gameweekPast: true });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E52: deadline rejection leaves complete fixture state unchanged", async () => {
    const s = await createScenario({ gameweekPast: true, budget: "50.00", freeTransfers: 2 });
    const beforeTeam = await prisma.userTeam.findUniqueOrThrow({ where: { userTeamId: s.userTeamId } });
    const beforeBatches = await prisma.transferBatch.count({ where: { userTeamId: s.userTeamId } });
    const beforeTransfers = await prisma.transfer.count({ where: { transferBatch: { userTeamId: s.userTeamId } } });
    const beforeLedger = await prisma.transferCreditLedger.count({ where: { userTeamId: s.userTeamId } });
    const beforeMembership = await prisma.userTeamPlayer.findFirstOrThrow({
      where: { userTeamId: s.userTeamId, playerId: s.outgoingId },
    });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
    const afterTeam = await prisma.userTeam.findUniqueOrThrow({ where: { userTeamId: s.userTeamId } });
    expect(afterTeam.budgetBalance.toFixed(2)).toBe(beforeTeam.budgetBalance.toFixed(2));
    expect(afterTeam.freeTransfers).toBe(beforeTeam.freeTransfers);
    expect(afterTeam.version).toBe(beforeTeam.version);
    await expect(prisma.transferBatch.count({ where: { userTeamId: s.userTeamId } })).resolves.toBe(beforeBatches);
    await expect(prisma.transfer.count({ where: { transferBatch: { userTeamId: s.userTeamId } } })).resolves.toBe(beforeTransfers);
    await expect(prisma.transferCreditLedger.count({ where: { userTeamId: s.userTeamId } })).resolves.toBe(beforeLedger);
    const afterMembership = await prisma.userTeamPlayer.findFirstOrThrow({
      where: { userTeamId: s.userTeamId, playerId: s.outgoingId },
    });
    expect(afterMembership.isActive).toBe(beforeMembership.isActive);
    expect(afterMembership.leftAt).toEqual(beforeMembership.leftAt);
  });

  it("TC-E35/E36 duplicate outgoing/incoming return 400", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    for (const transfers of [
      [{ playerOutId: s.outgoingId, playerInId: s.incomingId }, { playerOutId: s.outgoingId, playerInId: randomUUID() }],
      [{ playerOutId: s.outgoingId, playerInId: s.incomingId }, { playerOutId: randomUUID(), playerInId: s.incomingId }],
    ]) {
      const response = await request(app.getHttpServer())
        .post(`/api/user-teams/${s.userTeamId}/transfers`)
        .set("Authorization", `Bearer ${token}`)
        .send({ gameweekId: s.gameweekId, transfers });
      expect(response.status).toBe(400);
    }
  });

  it("TC-E37 outgoing player not in active squad returns 400", async () => {
    const s = await createScenario();
    const outsider = await prisma.player.create({
      data: {
        playerId: randomUUID(),
        name: `Batch-C-Outsider-${randomUUID()}`,
        clubId: s.clubIds[0],
        position: PlayerPosition.FWD,
        status: PlayerStatus.Available,
        currentPrice: new Prisma.Decimal("10.00"),
      },
    });
    taskPlayerIds.add(outsider.playerId);
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: outsider.playerId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E38 incoming player already active returns 400", async () => {
    const s = await createScenario();
    await prisma.userTeamPlayer.create({
      data: { userTeamId: s.userTeamId, playerId: s.incomingId, purchasePrice: new Prisma.Decimal("10.00"), isActive: true },
    });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E39 missing player returns 404", async () => {
    const s = await createScenario();
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: randomUUID() }] });
    expect(response.status).toBe(404);
  });

  it("TC-E40 position mismatch returns 400", async () => {
    const s = await createScenario({ outgoingPosition: PlayerPosition.FWD, incomingPosition: PlayerPosition.MID });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E41 club limit exceeded returns 400", async () => {
    const s = await createScenario();
    for (let i = 0; i < 3; i += 1) {
      const playerId = randomUUID();
      await prisma.player.create({
        data: {
          playerId,
          name: `Batch-C-ClubLimit-${playerId}`,
          clubId: s.clubIds[1],
          position: PlayerPosition.FWD,
          status: PlayerStatus.Available,
          currentPrice: new Prisma.Decimal("10.00"),
        },
      });
      await prisma.userTeamPlayer.create({
        data: { userTeamId: s.userTeamId, playerId, purchasePrice: new Prisma.Decimal("10.00"), isActive: true },
      });
      taskPlayerIds.add(playerId);
    }
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E42 insufficient budget returns 400", async () => {
    const s = await createScenario({ budget: "4.00", outgoingPrice: "5.00", incomingPrice: "10.00" });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(400);
  });

  it("TC-E43: real stale-state CAS produces one 201 and one 409", async () => {
    const s = await createScenario({ budget: "100.00", freeTransfers: 2 });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const repository = moduleRef.get<TransferBatchRepository>(TRANSFER_BATCH_REPOSITORY);
    const original = repository.executeConfirmedBatch.bind(repository);
    let arrivals = 0;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    const spy = jest.spyOn(repository, "executeConfirmedBatch").mockImplementation(async (data) => {
      arrivals += 1;
      if (arrivals === 2) release();
      await barrier;
      return original(data);
    });

    const body = { gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] };
    const [first, second] = await Promise.all([
      request(app.getHttpServer()).post(`/api/user-teams/${s.userTeamId}/transfers`).set("Authorization", `Bearer ${token}`).send(body),
      request(app.getHttpServer()).post(`/api/user-teams/${s.userTeamId}/transfers`).set("Authorization", `Bearer ${token}`).send(body),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(arrivals).toBe(2);
    await expect(prisma.transferBatch.count({ where: { userTeamId: s.userTeamId } })).resolves.toBe(1);
    await expect(prisma.transfer.count({ where: { transferBatch: { userTeamId: s.userTeamId } } })).resolves.toBe(1);
    await expect(prisma.transferCreditLedger.count({ where: { userTeamId: s.userTeamId } })).resolves.toBe(1);
    const team = await prisma.userTeam.findUniqueOrThrow({ where: { userTeamId: s.userTeamId } });
    expect(team.version).toBe(1);
    expect(team.freeTransfers).toBe(1);

    spy.mockRestore();
  });

  it("TC-E44/E45/E46/E47/E49/E51 persistence after a real successful transfer", async () => {
    const s = await createScenario({ budget: "50.00", freeTransfers: 2, outgoingPrice: "10.00", incomingPrice: "12.50" });
    const token = await signToken({ sub: s.userId, email: "owner@batch-c.invalid", username: "owner" });
    const response = await request(app.getHttpServer())
      .post(`/api/user-teams/${s.userTeamId}/transfers`)
      .set("Authorization", `Bearer ${token}`)
      .send({ gameweekId: s.gameweekId, transfers: [{ playerOutId: s.outgoingId, playerInId: s.incomingId }] });
    expect(response.status).toBe(201);

    const batch = await prisma.transferBatch.findUniqueOrThrow({ where: { transferBatchId: response.body.data.transferBatchId }, include: { transfers: true } });
    expect(batch.status).toBe(TransferBatchStatus.Confirmed);
    expect(batch.transfers).toHaveLength(1);
    expect(batch.transfers[0].playerOutId).toBe(s.outgoingId);
    expect(batch.transfers[0].playerInId).toBe(s.incomingId);
    expect(batch.transfers[0].sellPrice.toFixed(2)).toBe("10.00");
    expect(batch.transfers[0].buyPrice.toFixed(2)).toBe("12.50");

    const outgoing = await prisma.userTeamPlayer.findFirstOrThrow({ where: { userTeamId: s.userTeamId, playerId: s.outgoingId } });
    expect(outgoing.isActive).toBe(false);
    expect(outgoing.leftAt).not.toBeNull();
    const incoming = await prisma.userTeamPlayer.findFirstOrThrow({ where: { userTeamId: s.userTeamId, playerId: s.incomingId } });
    expect(incoming.isActive).toBe(true);
    expect(incoming.purchasePrice.toFixed(2)).toBe("12.50");

    const team = await prisma.userTeam.findUniqueOrThrow({ where: { userTeamId: s.userTeamId } });
    expect(team.budgetBalance.toFixed(2)).toBe("47.50");
    expect(team.freeTransfers).toBe(1);

    const ledger = await prisma.transferCreditLedger.findFirst({ where: { userTeamId: s.userTeamId } });
    expect(ledger).not.toBeNull();
    expect(ledger?.delta).toBe(-1);
  });
});
