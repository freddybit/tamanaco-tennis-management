import { Injectable } from '@nestjs/common';
import type { Participation } from '../entities/participation.entity';
import type { StageParticipation } from '../entities/stage-participation';
import type { DoublesSeedingMode } from '../interfaces/tournament.interfaces';
import type { SeededParticipant } from '../utils/bracket-generator.util';
import { getPlayerRankingInCategory } from '../utils/tournament-helpers.util';

@Injectable()
export class SeedingService {
  computeRankingForParticipation(
    participation: Participation,
    categoryKey: number,
    doublesMode: DoublesSeedingMode = 'AVG',
  ): number | null {
    if (participation.player) {
      return getPlayerRankingInCategory(participation.player, categoryKey);
    }

    if (doublesMode === 'MANUAL') return null;

    const rankings = (participation.double?.playerDoubles ?? [])
      .map((pd) => getPlayerRankingInCategory(pd.player, categoryKey))
      .filter((r): r is number => r != null && r > 0);

    if (rankings.length === 0) return null;
    if (doublesMode === 'SUM') {
      return rankings.reduce((acc, r) => acc + r, 0);
    }
    return rankings.reduce((acc, r) => acc + r, 0) / rankings.length;
  }

  sortSeededParticipants(
    stageParticipations: StageParticipation[],
    categoryKey: number,
    doublesMode: DoublesSeedingMode = 'AVG',
  ): SeededParticipant[] {
    const items = stageParticipations.map((sp) => {
      const rankingPosition = sp.Participation
        ? this.computeRankingForParticipation(sp.Participation, categoryKey, doublesMode)
        : null;
      return {
        participationKey: sp.Participation_parKey,
        seedNumber: sp.seedNumber ?? null,
        manualSlot: sp.manualSlot ?? null,
        rankingPosition,
      };
    });

    items.sort((a, b) => {
      // 1. Explicit manualSlot wins if both have it
      if (a.manualSlot != null && b.manualSlot != null && a.manualSlot !== b.manualSlot) {
        return a.manualSlot - b.manualSlot;
      }
      // 2. Explicit seedNumber overrides ranking
      if (a.seedNumber != null && b.seedNumber != null && a.seedNumber !== b.seedNumber) {
        return a.seedNumber - b.seedNumber;
      }
      if (a.seedNumber != null && b.seedNumber == null) return -1;
      if (a.seedNumber == null && b.seedNumber != null) return 1;

      // 3. Category ranking ascending (unranked last)
      if (a.rankingPosition != null && b.rankingPosition != null && a.rankingPosition !== b.rankingPosition) {
        return a.rankingPosition - b.rankingPosition;
      }
      if (a.rankingPosition != null && b.rankingPosition == null) return -1;
      if (a.rankingPosition == null && b.rankingPosition != null) return 1;

      return a.participationKey - b.participationKey;
    });

    return items.map((item) => ({
      participationKey: item.participationKey,
      seedNumber: item.seedNumber,
      rankingPosition: item.rankingPosition,
    }));
  }
}
