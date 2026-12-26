export interface SeededParticipant {
  participationKey: number;
  seedNumber: number | null;
  rankingPosition: number | null;
}

export interface PlannedMatch {
  tempId: string;
  roundNumber: number;
  matchOrder: number;
  bracketSide?: 'WINNERS' | 'LOSERS' | 'THIRD_PLACE' | 'GRAND_FINAL';
  slot1ParKey: number | null;
  slot2ParKey: number | null;
  isBye: boolean;
  autoWinnerParKey: number | null;
  nextWinnerTempId: string | null;
  nextWinnerSlot: 1 | 2 | null;
  nextLoserTempId: string | null;
  nextLoserSlot: 1 | 2 | null;
}

export interface RoundRobinPairing {
  roundNumber: number;
  matchOrder: number;
  slot1ParKey: number;
  slot2ParKey: number;
}

/**
 * Distributes seeded participants across `groupCount` groups using snake/serpentine order.
 */
export function buildSerpentineGroups(
  participants: SeededParticipant[],
  groupCount: number,
): SeededParticipant[][] {
  const safeCount = Math.max(1, Math.min(groupCount, Math.max(1, participants.length)));
  const groups: SeededParticipant[][] = Array.from({ length: safeCount }, () => []);

  participants.forEach((participant, idx) => {
    const row = Math.floor(idx / safeCount);
    const col = idx % safeCount;
    const targetGroup = row % 2 === 0 ? col : safeCount - 1 - col;
    groups[targetGroup].push(participant);
  });

  return groups;
}

/**
 * Generates Round-Robin pairings using the circle method (1 or 2 legs).
 */
export function buildRoundRobinPairings(
  participationKeys: number[],
  roundsPerPair = 1,
): RoundRobinPairing[] {
  if (participationKeys.length < 2) return [];

  const list: Array<number | null> = [...participationKeys];
  if (list.length % 2 === 1) list.push(null);

  const n = list.length;
  const totalRounds = n - 1;
  const half = n / 2;
  const firstLeg: RoundRobinPairing[] = [];

  for (let r = 0; r < totalRounds; r++) {
    let order = 1;
    for (let i = 0; i < half; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a != null && b != null) {
        firstLeg.push({
          roundNumber: r + 1,
          matchOrder: order++,
          slot1ParKey: a,
          slot2ParKey: b,
        });
      }
    }
    const fixed = list[0];
    const rest = list.slice(1);
    const last = rest.pop()!;
    list.splice(0, list.length, fixed, last, ...rest);
  }

  if (roundsPerPair < 2) return firstLeg;

  const secondLeg: RoundRobinPairing[] = firstLeg.map((m) => ({
    roundNumber: m.roundNumber + totalRounds,
    matchOrder: m.matchOrder,
    slot1ParKey: m.slot2ParKey,
    slot2ParKey: m.slot1ParKey,
  }));
  return [...firstLeg, ...secondLeg];
}

/**
 * Standard tennis bracket seeding slot order for any power-of-2 size (e.g. 8 -> [1,8,4,5,2,7,3,6]).
 */
export function generateSeedPositions(bracketSize: number): number[] {
  if (bracketSize <= 1) return [1];
  let seeds = [1, 2];
  while (seeds.length < bracketSize) {
    const nextSum = seeds.length * 2 + 1;
    const expanded: number[] = [];
    for (const s of seeds) {
      expanded.push(s, nextSum - s);
    }
    seeds = expanded;
  }
  return seeds;
}

/**
 * Generates a Single Elimination bracket plan with standard seeding, optimal BYEs for top seeds,
 * explicit nextWinner links, and an optional 3rd-place match fed by semifinal losers.
 */
export function buildSingleEliminationPlan(
  participants: SeededParticipant[],
  hasThirdPlaceMatch = false,
): PlannedMatch[] {
  if (participants.length === 0) return [];
  if (participants.length === 1) {
    return [
      {
        tempId: 'W-R1-M1',
        roundNumber: 1,
        matchOrder: 1,
        bracketSide: 'WINNERS',
        slot1ParKey: participants[0].participationKey,
        slot2ParKey: null,
        isBye: true,
        autoWinnerParKey: participants[0].participationKey,
        nextWinnerTempId: null,
        nextWinnerSlot: null,
        nextLoserTempId: null,
        nextLoserSlot: null,
      },
    ];
  }

  const totalRounds = Math.ceil(Math.log2(participants.length));
  const bracketSize = 2 ** totalRounds;
  const seedPositions = generateSeedPositions(bracketSize);

  const bySeedSlot = new Map<number, number>();
  participants.forEach((p, idx) => {
    bySeedSlot.set(idx + 1, p.participationKey);
  });

  const rounds: PlannedMatch[][] = [];
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / 2 ** r;
    const roundMatches: PlannedMatch[] = [];
    for (let m = 1; m <= matchCount; m++) {
      roundMatches.push({
        tempId: `W-R${r}-M${m}`,
        roundNumber: r,
        matchOrder: m,
        bracketSide: 'WINNERS',
        slot1ParKey: null,
        slot2ParKey: null,
        isBye: false,
        autoWinnerParKey: null,
        nextWinnerTempId: null,
        nextWinnerSlot: null,
        nextLoserTempId: null,
        nextLoserSlot: null,
      });
    }
    rounds.push(roundMatches);
  }

  // Link nextWinner across rounds
  for (let r = 0; r < totalRounds - 1; r++) {
    for (let m = 0; m < rounds[r].length; m++) {
      const parentIdx = Math.floor(m / 2);
      const slot: 1 | 2 = m % 2 === 0 ? 1 : 2;
      rounds[r][m].nextWinnerTempId = rounds[r + 1][parentIdx].tempId;
      rounds[r][m].nextWinnerSlot = slot;
    }
  }

  // Place participants into Round 1 slots following standard seed positions
  for (let i = 0; i < rounds[0].length; i++) {
    const match = rounds[0][i];
    const seedA = seedPositions[i * 2];
    const seedB = seedPositions[i * 2 + 1];
    const p1 = bySeedSlot.get(seedA) ?? null;
    const p2 = bySeedSlot.get(seedB) ?? null;
    match.slot1ParKey = p1;
    match.slot2ParKey = p2;

    if ((p1 != null && p2 == null) || (p1 == null && p2 != null)) {
      const winner = p1 ?? p2!;
      match.isBye = true;
      match.autoWinnerParKey = winner;
      if (match.nextWinnerTempId && match.nextWinnerSlot) {
        const nextMatch = rounds[1]?.find((nm) => nm.tempId === match.nextWinnerTempId);
        if (nextMatch) {
          if (match.nextWinnerSlot === 1) nextMatch.slot1ParKey = winner;
          else nextMatch.slot2ParKey = winner;
        }
      }
    }
  }

  const allMatches = rounds.flat();

  if (hasThirdPlaceMatch && totalRounds >= 2) {
    const thirdPlace: PlannedMatch = {
      tempId: `TP-R${totalRounds}-M1`,
      roundNumber: totalRounds,
      matchOrder: 2,
      bracketSide: 'THIRD_PLACE',
      slot1ParKey: null,
      slot2ParKey: null,
      isBye: false,
      autoWinnerParKey: null,
      nextWinnerTempId: null,
      nextWinnerSlot: null,
      nextLoserTempId: null,
      nextLoserSlot: null,
    };
    const semis = rounds[totalRounds - 2];
    if (semis.length === 2) {
      semis[0].nextLoserTempId = thirdPlace.tempId;
      semis[0].nextLoserSlot = 1;
      semis[1].nextLoserTempId = thirdPlace.tempId;
      semis[1].nextLoserSlot = 2;
      allMatches.push(thirdPlace);
    }
  }

  return allMatches;
}

/**
 * Generates a Double Elimination / Consolation plan:
 * Winners bracket (standard single elim) + Losers bracket wired from Winners Round 1/2...
 * plus a Grand Final connecting Winners champion and Losers champion.
 */
export function buildDoubleEliminationPlan(
  participants: SeededParticipant[],
): PlannedMatch[] {
  if (participants.length <= 2) {
    return buildSingleEliminationPlan(participants, false);
  }

  const winners = buildSingleEliminationPlan(participants, false);
  const maxWinnersRound = Math.max(...winners.map((m) => m.roundNumber));
  const losersMatches: PlannedMatch[] = [];

  const winnersR1 = winners.filter((m) => m.roundNumber === 1);
  const consolationR1Count = Math.max(1, Math.floor(winnersR1.length / 2));

  // Build simple consolation/losers elimination tree from R1 losers
  let prevRound: PlannedMatch[] = [];
  let currentRoundNum = maxWinnersRound + 1;
  let currentCount = consolationR1Count;

  while (currentCount >= 1) {
    const currentRound: PlannedMatch[] = [];
    for (let i = 1; i <= currentCount; i++) {
      currentRound.push({
        tempId: `L-R${currentRoundNum}-M${i}`,
        roundNumber: currentRoundNum,
        matchOrder: i,
        bracketSide: 'LOSERS',
        slot1ParKey: null,
        slot2ParKey: null,
        isBye: false,
        autoWinnerParKey: null,
        nextWinnerTempId: null,
        nextWinnerSlot: null,
        nextLoserTempId: null,
        nextLoserSlot: null,
      });
    }

    if (prevRound.length > 0) {
      prevRound.forEach((pm, idx) => {
        const parent = currentRound[Math.floor(idx / 2)];
        if (parent) {
          pm.nextWinnerTempId = parent.tempId;
          pm.nextWinnerSlot = idx % 2 === 0 ? 1 : 2;
        }
      });
    }

    losersMatches.push(...currentRound);
    prevRound = currentRound;
    if (currentCount === 1) break;
    currentCount = Math.ceil(currentCount / 2);
    currentRoundNum += 1;
  }

  // Wire Winners R1 losers into Consolation R1
  const losersR1 = losersMatches.filter((m) => m.roundNumber === maxWinnersRound + 1);
  winnersR1.forEach((wm, idx) => {
    const target = losersR1[Math.floor(idx / 2)];
    if (target && !wm.isBye) {
      wm.nextLoserTempId = target.tempId;
      wm.nextLoserSlot = idx % 2 === 0 ? 1 : 2;
    }
  });

  // Grand Final connects Winners final + Losers final
  const winnersFinal = winners.find(
    (m) => m.roundNumber === maxWinnersRound && m.bracketSide === 'WINNERS',
  );
  const losersFinal = prevRound[0];
  const grandFinal: PlannedMatch = {
    tempId: `GF-R${currentRoundNum + 1}-M1`,
    roundNumber: currentRoundNum + 1,
    matchOrder: 1,
    bracketSide: 'GRAND_FINAL',
    slot1ParKey: null,
    slot2ParKey: null,
    isBye: false,
    autoWinnerParKey: null,
    nextWinnerTempId: null,
    nextWinnerSlot: null,
    nextLoserTempId: null,
    nextLoserSlot: null,
  };

  if (winnersFinal) {
    winnersFinal.nextWinnerTempId = grandFinal.tempId;
    winnersFinal.nextWinnerSlot = 1;
  }
  if (losersFinal) {
    losersFinal.nextWinnerTempId = grandFinal.tempId;
    losersFinal.nextWinnerSlot = 2;
  }

  return [...winners, ...losersMatches, grandFinal];
}

export interface SwissCandidate {
  participationKey: number;
  points: number;
  seedOrder: number;
  hadBye: boolean;
}

/**
 * Generates next Swiss round pairings avoiding previous rematches where feasible.
 */
export function buildSwissNextRound(
  candidates: SwissCandidate[],
  previousPairs: ReadonlySet<string>,
): { pairings: Array<{ slot1ParKey: number; slot2ParKey: number }>; byeParKey: number | null } {
  const ordered = [...candidates].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return a.seedOrder - b.seedOrder;
  });

  const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  let byeParKey: number | null = null;

  if (ordered.length % 2 === 1) {
    // Pick lowest-ranked participant who hasn't had a bye yet
    let byeIdx = -1;
    for (let i = ordered.length - 1; i >= 0; i--) {
      if (!ordered[i].hadBye) {
        byeIdx = i;
        break;
      }
    }
    if (byeIdx === -1) byeIdx = ordered.length - 1;
    byeParKey = ordered[byeIdx].participationKey;
    ordered.splice(byeIdx, 1);
  }

  const used = new Set<number>();
  const pairings: Array<{ slot1ParKey: number; slot2ParKey: number }> = [];

  for (let i = 0; i < ordered.length; i++) {
    if (used.has(i)) continue;
    const p1 = ordered[i];
    let matchedIdx = -1;

    // Prefer first unmatched player not yet played
    for (let j = i + 1; j < ordered.length; j++) {
      if (used.has(j)) continue;
      if (!previousPairs.has(pairKey(p1.participationKey, ordered[j].participationKey))) {
        matchedIdx = j;
        break;
      }
    }

    // Fallback to nearest available opponent if all rematches exhausted
    if (matchedIdx === -1) {
      for (let j = i + 1; j < ordered.length; j++) {
        if (!used.has(j)) {
          matchedIdx = j;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      used.add(i);
      used.add(matchedIdx);
      pairings.push({
        slot1ParKey: p1.participationKey,
        slot2ParKey: ordered[matchedIdx].participationKey,
      });
    }
  }

  return { pairings, byeParKey };
}
