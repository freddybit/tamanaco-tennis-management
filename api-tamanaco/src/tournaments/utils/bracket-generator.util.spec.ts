import {
  buildDoubleEliminationPlan,
  buildRoundRobinPairings,
  buildSerpentineGroups,
  buildSingleEliminationPlan,
  buildSwissNextRound,
  generateSeedPositions,
} from './bracket-generator.util';

describe('bracket-generator.util (SPEC-020)', () => {
  it('distributes seeded participants using serpentine order', () => {
    const participants = Array.from({ length: 8 }, (_, i) => ({
      participationKey: i + 1,
      seedNumber: i + 1,
      rankingPosition: i + 1,
    }));
    const groups = buildSerpentineGroups(participants, 3);
    expect(groups).toHaveLength(3);
    expect(groups[0].map((p) => p.participationKey)).toEqual([1, 6, 7]);
    expect(groups[1].map((p) => p.participationKey)).toEqual([2, 5, 8]);
    expect(groups[2].map((p) => p.participationKey)).toEqual([3, 4]);
  });

  it('generates Round-Robin pairings for 1 and 2 legs', () => {
    const oneLeg = buildRoundRobinPairings([1, 2, 3, 4], 1);
    expect(oneLeg).toHaveLength(6);
    const twoLegs = buildRoundRobinPairings([1, 2, 3, 4], 2);
    expect(twoLegs).toHaveLength(12);
    // Odd group of 3 -> 3 matches per leg
    expect(buildRoundRobinPairings([1, 2, 3], 1)).toHaveLength(3);
  });

  it('computes standard power-of-2 tennis seed positions', () => {
    expect(generateSeedPositions(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('generates Single Elimination bracket for 11 players with 5 BYEs to top seeds and 3rd place match', () => {
    const participants = Array.from({ length: 11 }, (_, i) => ({
      participationKey: i + 1,
      seedNumber: i + 1,
      rankingPosition: i + 1,
    }));
    const plan = buildSingleEliminationPlan(participants, true);
    const r1 = plan.filter((m) => m.roundNumber === 1);
    const byes = r1.filter((m) => m.isBye);
    expect(r1).toHaveLength(8);
    expect(byes).toHaveLength(5);
    expect(byes.map((b) => b.autoWinnerParKey).sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4, 5]);

    const thirdPlace = plan.find((m) => m.bracketSide === 'THIRD_PLACE');
    expect(thirdPlace).toBeDefined();
    const semis = plan.filter((m) => m.roundNumber === 3 && m.bracketSide === 'WINNERS');
    expect(semis).toHaveLength(2);
    expect(semis[0].nextLoserTempId).toBe(thirdPlace!.tempId);
    expect(semis[1].nextLoserTempId).toBe(thirdPlace!.tempId);
  });

  it('generates Double Elimination plan with consolation and grand final', () => {
    const participants = Array.from({ length: 4 }, (_, i) => ({
      participationKey: i + 1,
      seedNumber: i + 1,
      rankingPosition: i + 1,
    }));
    const plan = buildDoubleEliminationPlan(participants);
    expect(plan.some((m) => m.bracketSide === 'LOSERS')).toBe(true);
    expect(plan.some((m) => m.bracketSide === 'GRAND_FINAL')).toBe(true);
    expect(plan.filter((m) => m.nextLoserTempId != null).length).toBeGreaterThan(0);
  });

  it('pairs Swiss next round avoiding rematches and assigning fair BYE for odd count', () => {
    const candidates = [
      { participationKey: 1, points: 3, seedOrder: 1, hadBye: false },
      { participationKey: 2, points: 3, seedOrder: 2, hadBye: false },
      { participationKey: 3, points: 0, seedOrder: 3, hadBye: false },
    ];
    const previous = new Set(['1-2']);
    const result = buildSwissNextRound(candidates, previous);
    expect(result.byeParKey).toBe(3);
    expect(result.pairings).toHaveLength(1);
  });
});
