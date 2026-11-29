import { NotFoundException } from "@nestjs/common";
import { GetGameweekByIdUseCase } from "./get-gameweek-by-id.use-case";
import { GameweekEntity } from "../../domain/entities/gameweek.entity";
import { GameweekRepository } from "../../domain/repositories/gameweek.repository";

describe("GetGameweekByIdUseCase", () => {
  let useCase: GetGameweekByIdUseCase;
  let gameweekRepository: jest.Mocked<GameweekRepository>;

  const gameweekId = "22222222-2222-4222-8222-222222222222";
  const seasonId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    gameweekRepository = {
      findAll: jest.fn(),
      findById: jest.fn(),
    };
    useCase = new GetGameweekByIdUseCase(gameweekRepository);
  });

  it("should return the requested gameweek with three ISO timestamps and no legacy date field", async () => {
    gameweekRepository.findById.mockResolvedValue(new GameweekEntity(
      gameweekId,
      seasonId,
      1,
      new Date("2025-09-06T13:00:00+02:00"),
      new Date("2025-09-06T14:00:00+02:00"),
      new Date("2025-09-06T23:59:59.000Z"),
    ));

    const result = await useCase.execute(gameweekId);

    expect(result).toEqual({
      gameweekId,
      seasonId,
      gwNumber: 1,
      deadlineAt: "2025-09-06T11:00:00.000Z",
      startsAt: "2025-09-06T12:00:00.000Z",
      endsAt: "2025-09-06T23:59:59.000Z",
    });
    expect(result).not.toHaveProperty("date");
    expect(gameweekRepository.findById).toHaveBeenCalledWith(gameweekId);
    expect(gameweekRepository.findById).toHaveBeenCalledTimes(1);
    expect(gameweekRepository.findAll).not.toHaveBeenCalled();
  });

  it("should throw the existing NotFoundException when the gameweek does not exist", async () => {
    gameweekRepository.findById.mockResolvedValue(null);

    const result = useCase.execute(gameweekId);

    await expect(result).rejects.toThrow(NotFoundException);
    await expect(result).rejects.toThrow(`Gameweek with id "${gameweekId}" not found`);
    expect(gameweekRepository.findById).toHaveBeenCalledWith(gameweekId);
    expect(gameweekRepository.findById).toHaveBeenCalledTimes(1);
    expect(gameweekRepository.findAll).not.toHaveBeenCalled();
  });
});
