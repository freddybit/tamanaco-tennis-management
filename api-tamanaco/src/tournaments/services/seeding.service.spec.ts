import { SeedingService } from './seeding.service';
import type { StageParticipation } from '../entities/stage-participation';

describe('SeedingService (SPEC-020)', () => {
  const service = new SeedingService();

  const makeSp = (
    parKey: number,
    opts: { seed?: number | null; ranking?: number | null; doubleRankings?: number[] },
  ): StageParticipation =>
    ({
      Participation_parKey: parKey,
      seedNumber: opts.seed ?? null,
      manualSlot: null,
      Participation: opts.doubleRankings
        ? {
            partKey: parKey,
            player: null,
            double: {
              playerDoubles: opts.doubleRankings.map((r) => ({
                player: { playerTennisCategories: [{ tennisCategory_catKey: 1, rankingPosition: r }] },
              })),
            },
          }
        : {
            partKey: parKey,
            player: {
              playerTennisCategories:
                opts.ranking != null ? [{ tennisCategory_catKey: 1, rankingPosition: opts.ranking }] : [],
            },
          },
    }) as any;

  it('sorts manual seeds first, then category ranking ascending, then unranked last', () => {
    const list = [
      makeSp(1, { ranking: null }),
      makeSp(2, { ranking: 5 }),
      makeSp(3, { seed: 1, ranking: 12 }),
      makeSp(4, { ranking: 2 }),
    ];
    const sorted = service.sortSeededParticipants(list, 1, 'AVG');
    expect(sorted.map((s) => s.participationKey)).toEqual([3, 4, 2, 1]);
  });

  it('computes Doubles ranking using SUM or AVG mode', () => {
    const list = [
      makeSp(10, { doubleRankings: [2, 10] }), // avg 6, sum 12
      makeSp(20, { doubleRankings: [4, 5] }), // avg 4.5, sum 9
    ];
    expect(service.sortSeededParticipants(list, 1, 'AVG').map((s) => s.participationKey)).toEqual([20, 10]);
    expect(service.sortSeededParticipants(list, 1, 'SUM').map((s) => s.participationKey)).toEqual([20, 10]);
  });
});
