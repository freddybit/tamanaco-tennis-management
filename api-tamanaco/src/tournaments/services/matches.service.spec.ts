import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MatchesService } from './matches.service';
import { StageEngineService } from './stage-engine.service';
import { ProgressionService } from './progression.service';
import { Match } from '../entities/match.entity';
import { Participation } from '../entities/participation.entity';

describe('MatchesService (SPEC-021)', () => {
  let service: MatchesService;
  let progressionService: jest.Mocked<ProgressionService>;
  let stageEngineService: jest.Mocked<StageEngineService>;
  let queryRunner: any;

  beforeEach(() => {
    progressionService = {
      propagateOutcome: jest.fn().mockResolvedValue([200]),
    } as unknown as jest.Mocked<ProgressionService>;

    stageEngineService = {
      resolveMatchStatus: jest.fn().mockResolvedValue({ matchStatusKey: 3, statusName: 'COMPLETED' }),
    } as unknown as jest.Mocked<StageEngineService>;

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest.fn(),
        create: jest.fn((_e, d) => d),
        save: jest.fn(async (_e, d) => d),
        delete: jest.fn(),
      },
    };

    const dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    service = new MatchesService(dataSource, stageEngineService, progressionService);
  });

  const setupMatch = () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Match) {
        if (opts?.lock) {
          return { matchKey: 10 };
        }
        return {
          matchKey: 10,
          isBye: false,
          tournamentStage_tournamentStageKey: 5,
          tournamentStage: { tournament_tourKey: 1 },
          playerMatches: [
            { slotNumber: 1, player_profileKey: 1, double_doubleKey: null },
            { slotNumber: 2, player_profileKey: 2, double_doubleKey: null },
          ],
        };
      }
      if (entity === Participation) {
        return { partKey: opts.where.player_profileKey === 1 ? 101 : 102 };
      }
      return null;
    });
  };

  it('determines winner from sets including tie-break and propagates outcome', async () => {
    setupMatch();
    const res = await service.recordResult(1, 10, {
      status: 'COMPLETED',
      sets: [
        { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
        {
          setNumber: 2,
          gamesPlayerOne: 6,
          gamesPlayerTwo: 6,
          tieBreak: true,
          tiePlayerOne: 7,
          tiePlayerTwo: 5,
        },
      ],
    });
    expect(res.winnerParticipationKey).toBe(101);
    expect(res.affectedMatches).toEqual([200]);
    expect(progressionService.propagateOutcome).toHaveBeenCalledWith(
      queryRunner.manager,
      expect.objectContaining({ matchKey: 10 }),
      101,
      102,
    );
  });

  it('accepts WALKOVER without sets when winnerSlot is specified', async () => {
    setupMatch();
    const res = await service.recordResult(1, 10, {
      status: 'WALKOVER',
      winnerSlot: 2,
    });
    expect(res.winnerParticipationKey).toBe(102);
    expect(res.isWalkover).toBe(true);
  });

  it('rejects tied sets on COMPLETED match with 400 BadRequest', async () => {
    setupMatch();
    await expect(
      service.recordResult(1, 10, {
        status: 'COMPLETED',
        sets: [
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
          { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('rolls back cleanly if propagation throws 409 Conflict', async () => {
    setupMatch();
    progressionService.propagateOutcome.mockRejectedValue(
      new ConflictException('El partido siguiente ya fue jugado'),
    );
    await expect(
      service.recordResult(1, 10, { status: 'WALKOVER', winnerSlot: 1 }),
    ).rejects.toThrow(ConflictException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });
});
