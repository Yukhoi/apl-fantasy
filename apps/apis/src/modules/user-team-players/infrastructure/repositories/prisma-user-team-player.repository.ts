import { UserTeamConcurrencyConflictError } from "../../../user-teams/domain/errors/user-team-concurrency-conflict.error";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../../prisma/prisma.service";
import { UserTeamPlayerEntity } from "../../domain/entities/user-team-player.entity";
import {
  CreateUserTeamPlayerData,
  UserTeamPlayerRepository,
} from "../../domain/repositories/user-team-player.repository";
import {
  SquadPlayerClubEntity,
  SquadPlayerEntity,
} from "../../domain/entities/squad-player.entity";
import { Prisma } from "@prisma/client";

@Injectable()
export class PrismaUserTeamPlayerRepository implements UserTeamPlayerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveByUserTeamId(
    userTeamId: string,
  ): Promise<UserTeamPlayerEntity[]> {
    const entries = await this.prisma.userTeamPlayer.findMany({
      where: {
        userTeamId,
        isActive: true,
      },
      include: {
        player: {
          include: {
            club: true,
          },
        },
      },
      orderBy: {
        joinedAt: "asc",
      },
    });

    return entries.map(
      (entry) =>
        new UserTeamPlayerEntity(
          entry.userTeamPlayerId,
          entry.userTeamId,
          entry.playerId,
          entry.purchasePrice,
          entry.isActive,
          entry.joinedAt,
          entry.leftAt,

          new SquadPlayerEntity(
            entry.player.playerId,
            entry.player.name,
            entry.player.clubId,
            entry.player.position,
            entry.player.status,
            entry.player.currentPrice,

            new SquadPlayerClubEntity(
              entry.player.club.clubId,
              entry.player.club.name,
              entry.player.club.shortName ?? null,
            ),
          ),
        ),
    );
  }

  async createMany(
    players: CreateUserTeamPlayerData[],
    expectedVersions: ReadonlyMap<string, number>,
  ): Promise<UserTeamPlayerEntity[]> {
    const teamIds = [...new Set(players.map((player) => player.userTeamId))].sort();
    const entries = await this.prisma.$transaction(async (tx) => {
      for (const userTeamId of teamIds) {
        const expectedVersion = expectedVersions.get(userTeamId);
        if (expectedVersion === undefined) {
          throw new Error("Expected version is required for every user team");
        }
        const result = await tx.userTeam.updateMany({
          where: { userTeamId, version: expectedVersion },
          data: { version: { increment: 1 } },
        });
        if (result.count === 0) {
          throw new UserTeamConcurrencyConflictError();
        }
        if (result.count !== 1) {
          throw new Error("Unexpected UserTeam update count");
        }
      }
      return Promise.all(players.map((player) =>
        tx.userTeamPlayer.create({
          data: {
            userTeamId: player.userTeamId,
            playerId: player.playerId,
            purchasePrice: player.purchasePrice,
          },
        }),
      ));
    });

    return entries.map(
      (entry) =>
        new UserTeamPlayerEntity(
          entry.userTeamPlayerId,
          entry.userTeamId,
          entry.playerId,
          entry.purchasePrice,
          entry.isActive,
          entry.joinedAt,
          entry.leftAt,
        ),
    );
  }

  async createInitialSquadWithBudgetUpdate(
    players: CreateUserTeamPlayerData[],
    userTeamId: string,
    budgetBalance: Prisma.Decimal,
    expectedVersion: number,
  ): Promise<void> {
    if (players.some((player) => player.userTeamId !== userTeamId)) {
      throw new Error("Initial squad players must belong to the same user team");
    }
    await this.prisma.$transaction(async (tx) => {
      // Recheck the initial-squad precondition together with the original version.
      const result = await tx.userTeam.updateMany({
        where: {
          userTeamId,
          version: expectedVersion,
          squadPlayers: { none: { isActive: true } },
        },
        data: {
          budgetBalance,
          version: { increment: 1 },
        },
      });
      if (result.count === 0) {
        throw new UserTeamConcurrencyConflictError();
      }
      if (result.count !== 1) {
        throw new Error("Unexpected UserTeam update count");
      }
      await tx.userTeamPlayer.createMany({ data: players });
    });
  }
}
