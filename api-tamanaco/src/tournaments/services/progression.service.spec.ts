import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProgressionService } from './progression.service';
import { StandingsService } from './standings.service';
import { StageEngineService } from './stage-engine.service';
import { Match } from '../entities/match.entity';
import { Participation } from '../entities/participation.entity';
import { PlayerMatch } from '../entities/player-match.entity';

describe('ProgressionService (SPEC-021)', () => {
  let service: ProgressionService;
  let manager: any;

  beforeEach(() => {
    manager = {
      findOne: jest.fn(),
      create: jest.fn((_e, d) => d),
      save: jest.fn(async (_e, d) => d),
    };
    service = new ProgressionService(
      {} as DataSource,
      {} as StandingsService,
      {} as StageEngineService,
    );
  });

  it('propagates winner to nextWinnerMatch and loser to nextLoserMatch when pending', async () => {
    manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Participation) {
        return {
          partKey: opts.where.partKey,
          player_profileKey: opts.where.partKey === 101 ? 1 : 2,
          double_doubleKey: null,
        };
      }
      if (entity === Match) {
        return {
          matchKey: opts.where.matchKey,
          playerMatches: [],
          recordStatusMatches: [
            { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } },
          ],
        };
      }
      return null;
    });

    const affected = await service.propagateOutcome(
      manager,
      {
        matchKey: 10,
        nextWinnerMatchKey: 20,
        nextWinnerSlot: 1,
        nextLoserMatchKey: 30,
        nextLoserSlot: 2,
      } as Match,
      101,
      102,
    );

    expect(affected).toEqual([20, 30]);
    expect(manager.save).toHaveBeenCalledWith(
      PlayerMatch,
      expect.objectContaining({ match_matchKey: 20, slotNumber: 1, player_profileKey: 1 }),
    );
    expect(manager.save).toHaveBeenCalledWith(
      PlayerMatch,
      expect.objectContaining({ match_matchKey: 30, slotNumber: 2, player_profileKey: 2 }),
    );
  });

  it('blocks overwriting a downstream match slot with 409 if already completed', async () => {
    manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Participation) {
        return { partKey: 101, player_profileKey: 1, double_doubleKey: null };
      }
      if (entity === Match) {
        return {
          matchKey: opts.where.matchKey,
          playerMatches: [{ slotNumber: 1, player_profileKey: 9, double_doubleKey: null }],
          recordStatusMatches: [
            { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
          ],
        };
      }
      return null;
    });

    await expect(
      service.propagateOutcome(
        manager,
        {
          matchKey: 10,
          nextWinnerMatchKey: 20,
          nextWinnerSlot: 1,
          nextLoserMatchKey: null,
          nextLoserSlot: null,
        } as Match,
        101,
        null,
      ),
    ).rejects.toThrow(ConflictException);
  });
});
