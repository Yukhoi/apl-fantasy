import { GetAllGameweeksUseCase } from "./get-all-gameweeks.use-case";
import { GameweekEntity } from "../../domain/entities/gameweek.entity";
import {
  FindGameweeksFilters,
  GameweekRepository,
} from "../../domain/repositories/gameweek.repository";

describe("GetAllGameweeksUseCase", () => {
  let useCase: GetAllGameweeksUseCase;
  let gameweekRepository: jest.Mocked<GameweekRepository>;

  const seasonId = "11111111-1111-4111-8111-111111111111";
  const gameweekId = "22222222-2222-4222-8222-222222222222";
  const gameweek = new GameweekEntity(
    gameweekId,
    seasonId,
    1,
    new Date("2025-09-06T13:00:00+02:00"),
    new Date("2025-09-06T14:00:00+02:00"),
    new Date("2025-09-06T23:59:59.000Z"),
  );
  const expectedResponse = {
    gameweekId,
    seasonId,
    gwNumber: 1,
    deadlineAt: "2025-09-06T11:00:00.000Z",
    startsAt: "2025-09-06T12:00:00.000Z",
    endsAt: "2025-09-06T23:59:59.000Z",
  };

  beforeEach(() => {
    gameweekRepository = {
      findAll: jest.fn(),
      findById: jest.fn(),
    };
    useCase = new GetAllGameweeksUseCase(gameweekRepository);
  });

  it("should return one gameweek with three ISO timestamps and no legacy date field", async () => {
    gameweekRepository.findAll.mockResolvedValue([gameweek]);

    const result = await useCase.execute();

    expect(result).toEqual([expectedResponse]);
    expect(result[0]).not.toHaveProperty("date");
    expect(gameweekRepository.findAll).toHaveBeenCalledTimes(1);
    expect(gameweekRepository.findAll).toHaveBeenCalledWith(undefined);
  });

  it("should map every gameweek and preserve the repository result order", async () => {
    const secondGameweekId = "33333333-3333-4333-8333-333333333333";
    const secondGameweek = new GameweekEntity(
      secondGameweekId,
      seasonId,
      2,
      new Date("2025-09-20T11:00:00.000Z"),
      new Date("2025-09-20T12:00:00.000Z"),
      new Date("2025-09-20T23:59:59.000Z"),
    );
    gameweekRepository.findAll.mockResolvedValue([secondGameweek, gameweek]);

    const result = await useCase.execute();

    expect(result).toEqual([
      {
        gameweekId: secondGameweekId,
        seasonId,
        gwNumber: 2,
        deadlineAt: "2025-09-20T11:00:00.000Z",
        startsAt: "2025-09-20T12:00:00.000Z",
        endsAt: "2025-09-20T23:59:59.000Z",
      },
      expectedResponse,
    ]);
    for (const response of result) {
      expect(response).not.toHaveProperty("date");
    }
    expect(gameweekRepository.findAll).toHaveBeenCalledTimes(1);
  });

  it("should return an empty list when no gameweeks match", async () => {
    gameweekRepository.findAll.mockResolvedValue([]);

    await expect(useCase.execute()).resolves.toEqual([]);
    expect(gameweekRepository.findAll).toHaveBeenCalledTimes(1);
  });

  const filterCases: { name: string; filters: FindGameweeksFilters }[] = [
    { name: "empty filters", filters: {} },
    { name: "seasonId only", filters: { seasonId } },
    { name: "gwNumber only", filters: { gwNumber: 1 } },
    { name: "seasonId and gwNumber", filters: { seasonId, gwNumber: 1 } },
  ];

  it.each(filterCases)("should pass $name to the repository unchanged", async ({ filters }) => {
    gameweekRepository.findAll.mockResolvedValue([gameweek]);

    const result = await useCase.execute(filters);

    expect(gameweekRepository.findAll).toHaveBeenCalledTimes(1);
    expect(gameweekRepository.findAll).toHaveBeenCalledWith(filters);
    expect(result).toEqual([expectedResponse]);
  });
});
