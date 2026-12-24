import { UserTeamConcurrencyConflictError } from "../../../user-teams/domain/errors/user-team-concurrency-conflict.error";
import { PrismaService } from "../../../../prisma/prisma.service";
import { PrismaUserTeamPlayerRepository } from "./prisma-user-team-player.repository";

it("checks bulk squad versions in team order before inserting any memberships", async () => {
  const updateMany = jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  const create = jest.fn();
  const tx = { userTeam: { updateMany }, userTeamPlayer: { create } };
  const repository = new PrismaUserTeamPlayerRepository({
    $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
  } as unknown as PrismaService);
  const players = ["b", "a"].map(userTeamId => ({ userTeamId, playerId: "p", purchasePrice: "5.00" }));
  await expect(repository.createMany(players, new Map([["b", 2], ["a", 1]])))
    .rejects.toThrow(UserTeamConcurrencyConflictError);
  expect(updateMany.mock.calls.map(([args]) => args.where)).toEqual([
    { userTeamId: "a", version: 1 }, { userTeamId: "b", version: 2 },
  ]);
  expect(create).not.toHaveBeenCalled();
});
