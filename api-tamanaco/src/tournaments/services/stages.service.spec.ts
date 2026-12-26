import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StagesService } from './stages.service';
import { StageEngineService } from './stage-engine.service';
import { SeedingService } from './seeding.service';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { TournamentStageLink } from '../entities/tournament-stage-link.entity';
import { Match } from '../entities/match.entity';

describe('StagesService & StageEngineService (SPEC-020)', () => {
  let stagesService: StagesService;
  let engineService: StageEngineService;
  let queryRunner: any;
  let dataSource: DataSource;

  beforeEach(() => {
    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest.fn(),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_e, data) => data),
        save: jest.fn(async (_e, data) => data),
        delete: jest.fn(),
      },
    };
    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
      manager: queryRunner.manager,
    } as unknown as DataSource;

    engineService = new StageEngineService(dataSource, new SeedingService());
    stagesService = new StagesService(dataSource, engineService);
  });

  it('rejects creating a link that introduces a cycle in the DAG with 400', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === TournamentStage) {
        return { tournamentStageKey: opts.where.tournamentStageKey, tournament_tourKey: 1 };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === TournamentStage) {
        return [{ tournamentStageKey: 1 }, { tournamentStageKey: 2 }];
      }
      if (entity === TournamentStageLink) {
        return [{ sourceStageKey: 1, targetStageKey: 2 }];
      }
      return [];
    });

    await expect(
      stagesService.createLink(1, { sourceStageKey: 2, targetStageKey: 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects destructive regeneration without forceReset when matches are completed', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return { tourKey: 1, tennisCategory_catKey: 1 };
      if (entity === TournamentStage) {
        return {
          tournamentStageKey: 10,
          format: 'SINGLE_ELIMINATION',
          controlMode: 'SEMI_MANUAL',
          SubStages: [],
          StageParticipations: [{ Participation_parKey: 1 }],
        };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 99,
            recordStatusMatches: [
              { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
            ],
          },
        ];
      }
      return [];
    });

    await expect(engineService.generate(1, 10, false)).rejects.toThrow(ConflictException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });
});
