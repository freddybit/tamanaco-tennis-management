import { DataSource } from 'typeorm';
import { StandingsService } from './standings.service';
import { DEFAULT_STAGE_CONFIG, type StandingRowDto } from '../interfaces/tournament.interfaces';

describe('StandingsService (SPEC-021)', () => {
  const service = new StandingsService({} as DataSource);

  const row = (overrides: Partial<StandingRowDto>): StandingRowDto => ({
    participationKey: 1,
    label: 'P',
    seedNumber: null,
    position: 0,
    played: 2,
    won: 1,
    lost: 1,
    walkoverWins: 0,
    walkoverLosses: 0,
    setsWon: 2,
    setsLost: 2,
    setsDiff: 0,
    gamesWon: 12,
    gamesLost: 12,
    gamesDiff: 0,
    points: 4,
    rankingPosition: 10,
    manualTiebreakRank: null,
    qualified: false,
    isTied: false,
    groupStageKey: 1,
    groupName: 'Grupo A',
    ...overrides,
  });

  it('switches ranking dynamically when tiebreaker order swaps HEAD_TO_HEAD vs GAMES_DIFF', () => {
    const rows = [
      row({ participationKey: 1, label: 'P1', points: 4, gamesDiff: 2 }),
      row({ participationKey: 2, label: 'P2', points: 4, gamesDiff: 6 }),
    ];
    const matches = [
      {
        slot1ParKey: 1,
        slot2ParKey: 2,
        winnerParKey: 1,
        status: 'COMPLETED',
        sets1: 2,
        sets2: 0,
        games1: 12,
        games2: 8,
      },
    ];

    const h2hFirst = service.rankRows(rows, matches, {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF'],
    });
    expect(h2hFirst.map((r) => r.participationKey)).toEqual([1, 2]);

    const gamesFirst = service.rankRows(rows, matches, {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'GAMES_DIFF', 'HEAD_TO_HEAD'],
    });
    expect(gamesFirst.map((r) => r.participationKey)).toEqual([2, 1]);
  });

  it('marks rows as isTied when all automatic tiebreakers remain equal', () => {
    const rows = [
      row({ participationKey: 1, points: 3, setsDiff: 0, gamesDiff: 0, rankingPosition: null }),
      row({ participationKey: 2, points: 3, setsDiff: 0, gamesDiff: 0, rankingPosition: null }),
    ];
    const ranked = service.rankRows(rows, [], {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'SETS_DIFF', 'GAMES_DIFF', 'RANKING'],
    });
    expect(ranked[0].isTied).toBe(true);
    expect(ranked[1].isTied).toBe(true);
  });

  it('respects MANUAL tiebreak order when configured', () => {
    const rows = [
      row({ participationKey: 1, points: 4, manualTiebreakRank: 2 }),
      row({ participationKey: 2, points: 4, manualTiebreakRank: 1 }),
    ];
    const ranked = service.rankRows(rows, [], {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'MANUAL'],
    });
    expect(ranked.map((r) => r.participationKey)).toEqual([2, 1]);
  });
});
