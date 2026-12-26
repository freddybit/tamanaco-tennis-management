import { computeTopologicalLevels, wouldCreateCycle } from './dag-validator.util';

describe('dag-validator.util (SPEC-020)', () => {
  it('detects self-loops, direct cycles, and indirect cycles', () => {
    expect(wouldCreateCycle([], 1, 1)).toBe(true);
    expect(wouldCreateCycle([{ sourceStageKey: 1, targetStageKey: 2 }], 2, 1)).toBe(true);
    expect(
      wouldCreateCycle(
        [
          { sourceStageKey: 1, targetStageKey: 2 },
          { sourceStageKey: 2, targetStageKey: 3 },
        ],
        3,
        1,
      ),
    ).toBe(true);
  });

  it('allows valid DAG edges including diamond structures', () => {
    const edges = [
      { sourceStageKey: 1, targetStageKey: 2 },
      { sourceStageKey: 1, targetStageKey: 3 },
      { sourceStageKey: 2, targetStageKey: 4 },
    ];
    expect(wouldCreateCycle(edges, 3, 4)).toBe(false);

    const levels = computeTopologicalLevels([1, 2, 3, 4], [
      ...edges,
      { sourceStageKey: 3, targetStageKey: 4 },
    ]);
    expect(levels.get(1)).toBe(0);
    expect(levels.get(2)).toBe(1);
    expect(levels.get(3)).toBe(1);
    expect(levels.get(4)).toBe(2);
  });
});
