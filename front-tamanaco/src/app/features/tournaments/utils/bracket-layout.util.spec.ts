import { computeBracketLayout } from './bracket-layout.util';
import type { MatchNode } from '../models/tournament.model';

describe('bracket-layout.util (SPEC-022)', () => {
  it('returns empty layout when there are no matches', () => {
    const res = computeBracketLayout([]);
    expect(res.nodes).toHaveLength(0);
    expect(res.edges).toHaveLength(0);
  });

  it('computes finite coordinates and winner/loser connectors without NaN', () => {
    const matches: MatchNode[] = [
      {
        matchKey: 1,
        stageKey: 10,
        roundNumber: 1,
        matchOrder: 1,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        status: 'PENDING',
        nextWinnerMatchKey: 3,
        nextWinnerSlot: 1,
        nextLoserMatchKey: 4,
        nextLoserSlot: 1,
        winnerParticipationKey: null,
        slots: [
          { slotNumber: 1, participationKey: 1, label: 'P1', seedNumber: 1, entryType: null },
          { slotNumber: 2, participationKey: 4, label: 'P4', seedNumber: 4, entryType: null },
        ],
        sets: [],
      },
      {
        matchKey: 2,
        stageKey: 10,
        roundNumber: 1,
        matchOrder: 2,
        isBye: true,
        isWalkover: false,
        isRetired: false,
        status: 'BYE',
        nextWinnerMatchKey: 3,
        nextWinnerSlot: 2,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: 2,
        slots: [
          { slotNumber: 1, participationKey: 2, label: 'P2', seedNumber: 2, entryType: 'RANKING_BYE' },
          { slotNumber: 2, participationKey: null, label: 'BYE', seedNumber: null, entryType: null },
        ],
        sets: [],
      },
      {
        matchKey: 3,
        stageKey: 10,
        roundNumber: 2,
        matchOrder: 1,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        status: 'PENDING',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: null,
        slots: [
          { slotNumber: 1, participationKey: null, label: 'Por definir', seedNumber: null, entryType: null },
          { slotNumber: 2, participationKey: 2, label: 'P2', seedNumber: 2, entryType: null },
        ],
        sets: [],
      },
      {
        matchKey: 4,
        stageKey: 10,
        roundNumber: 2,
        matchOrder: 2,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        status: 'PENDING',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: null,
        slots: [
          { slotNumber: 1, participationKey: null, label: 'Por definir', seedNumber: null, entryType: null },
          { slotNumber: 2, participationKey: null, label: 'Por definir', seedNumber: null, entryType: null },
        ],
        sets: [],
      },
    ];

    const layout = computeBracketLayout(matches);
    expect(layout.nodes).toHaveLength(4);
    expect(layout.edges.filter((e) => e.type === 'winner')).toHaveLength(2);
    expect(layout.edges.filter((e) => e.type === 'loser')).toHaveLength(1);
    for (const n of layout.nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
    }
  });
});
