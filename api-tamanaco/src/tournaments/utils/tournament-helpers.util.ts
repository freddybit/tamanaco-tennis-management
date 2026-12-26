import { fromCents, toCents } from '../../payments/utils/money.util';
import type { Player } from '../../players/entities/player.entity';
import type { Participation } from '../entities/participation.entity';

/**
 * Splits a Doubles fee 50/50 exact in cents. If odd cents, the remainder cent
 * is assigned to Player 1.
 */
export function splitDoublesFee(amount: number): [number, number] {
  const totalCents = toCents(amount);
  const half = Math.floor(totalCents / 2);
  const remainder = totalCents % 2;
  return [fromCents(half + remainder), fromCents(half)];
}

export function formatPlayerShortName(player?: Player | null): string {
  if (!player) return 'Por definir';
  return `${player.firstName} ${player.firstLastname}`.trim();
}

export function formatParticipationLabel(participation?: Participation | null): string {
  if (!participation) return 'Por definir';
  if (participation.player) {
    return formatPlayerShortName(participation.player);
  }
  const pds = participation.double?.playerDoubles ?? [];
  if (pds.length > 0) {
    return pds
      .map((pd) => formatPlayerShortName(pd.player))
      .sort()
      .join(' / ');
  }
  if (participation.player_profileKey) {
    return `Jugador #${participation.player_profileKey}`;
  }
  if (participation.double_doubleKey) {
    return `Pareja #${participation.double_doubleKey}`;
  }
  return `Inscripción #${participation.partKey}`;
}

export function latestDelinquencyStatus(player?: Player | null): string {
  const statuses = player?.playerStatus ?? [];
  if (statuses.length === 0) return 'Al día';
  const sorted = [...statuses].sort((a, b) => {
    const diff =
      new Date(b.playerStatusDate).getTime() - new Date(a.playerStatusDate).getTime();
    return diff !== 0 ? diff : b.playerStatusKey - a.playerStatusKey;
  });
  return sorted[0]?.status?.statusName ?? 'Al día';
}

export function getPlayerRankingInCategory(
  player: Player | null | undefined,
  categoryKey: number,
): number | null {
  const entries = player?.playerTennisCategories ?? [];
  const found = entries.find((e) => e.tennisCategory_catKey === categoryKey);
  if (!found || !found.rankingPosition || found.rankingPosition <= 0) return null;
  return found.rankingPosition;
}

export function latestMatchStatusName(
  records?: Array<{ recordStatusMatchKey: number; dateRecordStatusMatch: Date; matchStatus?: { statusName: string } }> | null,
): string {
  if (!records || records.length === 0) return 'PENDING';
  const sorted = [...records].sort((a, b) => {
    const diff =
      new Date(b.dateRecordStatusMatch).getTime() -
      new Date(a.dateRecordStatusMatch).getTime();
    return diff !== 0 ? diff : b.recordStatusMatchKey - a.recordStatusMatchKey;
  });
  return sorted[0]?.matchStatus?.statusName ?? 'PENDING';
}
