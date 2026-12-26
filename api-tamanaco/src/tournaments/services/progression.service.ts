import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Match } from '../entities/match.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { Participation } from '../entities/participation.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { StageParticipation } from '../entities/stage-participation';
import { StandingsService } from './standings.service';
import { StageEngineService } from './stage-engine.service';
import { TERMINAL_MATCH_STATUSES } from '../interfaces/tournament.interfaces';
import { latestMatchStatusName } from '../utils/tournament-helpers.util';
import { mapPgError } from '../../payments/utils/pg-error.util';

@Injectable()
export class ProgressionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly standingsService: StandingsService,
    private readonly stageEngineService: StageEngineService,
  ) {}

  private async checkAndWriteSlot(
    manager: EntityManager,
    sourceTourKey: number | null,
    targetMatchKey: number | null,
    targetSlot: number | null,
    participation: Participation | null,
  ): Promise<number | null> {
    if (!targetMatchKey || !targetSlot || !participation) return null;

    const targetMatch = await manager.findOne(Match, {
      where: { matchKey: targetMatchKey },
      relations: {
        tournamentStage: true,
        playerMatches: true,
        recordStatusMatches: { matchStatus: true },
      },
    });
    if (!targetMatch) return null;
    if (
      sourceTourKey != null &&
      targetMatch.tournamentStage?.tournament_tourKey != null &&
      targetMatch.tournamentStage.tournament_tourKey !== sourceTourKey
    ) {
      throw new BadRequestException(
        `El partido destino #${targetMatchKey} pertenece a otro torneo y no puede recibir resultados cruzados.`,
      );
    }

    const targetStatus = latestMatchStatusName(targetMatch.recordStatusMatches);
    const currentInSlot = (targetMatch.playerMatches ?? []).find(
      (pm) => pm.slotNumber === targetSlot,
    );
    const isSame =
      currentInSlot &&
      (participation.player_profileKey != null
        ? currentInSlot.player_profileKey === participation.player_profileKey
        : currentInSlot.double_doubleKey === participation.double_doubleKey);

    if (!isSame && TERMINAL_MATCH_STATUSES.has(targetStatus) && targetStatus !== 'BYE') {
      throw new ConflictException(
        `El partido siguiente #${targetMatchKey} ya tiene resultado registrado (${targetStatus}); reviértelo primero.`,
      );
    }

    if (currentInSlot) {
      currentInSlot.player_profileKey = participation.player_profileKey;
      currentInSlot.double_doubleKey = participation.double_doubleKey;
      currentInSlot.matchDate = new Date();
      await manager.save(PlayerMatch, currentInSlot);
    } else {
      await manager.save(
        PlayerMatch,
        manager.create(PlayerMatch, {
          matchDate: new Date(),
          slotNumber: targetSlot as 1 | 2,
          match_matchKey: targetMatchKey,
          player_profileKey: participation.player_profileKey,
          double_doubleKey: participation.double_doubleKey,
        }),
      );
    }

    return targetMatchKey;
  }

  async propagateOutcome(
    manager: EntityManager,
    match: Match,
    winnerParKey: number,
    loserParKey: number | null,
  ): Promise<number[]> {
    const [winnerPar, loserPar] = await Promise.all([
      manager.findOne(Participation, { where: { partKey: winnerParKey } }),
      loserParKey != null
        ? manager.findOne(Participation, { where: { partKey: loserParKey } })
        : Promise.resolve(null),
    ]);

    const affected: number[] = [];
    const sourceTourKey =
      match.tournamentStage?.tournament_tourKey ?? winnerPar?.tournament_tourKey ?? null;

    const winnerTarget = await this.checkAndWriteSlot(
      manager,
      sourceTourKey,
      match.nextWinnerMatchKey,
      match.nextWinnerSlot,
      winnerPar,
    );
    if (winnerTarget != null) affected.push(winnerTarget);

    const loserTarget = await this.checkAndWriteSlot(
      manager,
      sourceTourKey,
      match.nextLoserMatchKey,
      match.nextLoserSlot,
      loserPar,
    );
    if (loserTarget != null) affected.push(loserTarget);

    return affected;
  }

  /**
   * Reverts downstream slots previously filled by this match when reverting it to PENDING/CANCELLED.
   * Rejects with 409 if any downstream match has already been played.
   */
  async clearPropagatedSlots(manager: EntityManager, match: Match): Promise<void> {
    for (const [targetKey, targetSlot] of [
      [match.nextWinnerMatchKey, match.nextWinnerSlot],
      [match.nextLoserMatchKey, match.nextLoserSlot],
    ] as Array<[number | null, number | null]>) {
      if (!targetKey || !targetSlot) continue;
      const targetMatch = await manager.findOne(Match, {
        where: { matchKey: targetKey },
        relations: { recordStatusMatches: { matchStatus: true } },
      });
      if (!targetMatch) continue;
      const targetStatus = latestMatchStatusName(targetMatch.recordStatusMatches);
      if (TERMINAL_MATCH_STATUSES.has(targetStatus) && targetStatus !== 'BYE') {
        throw new ConflictException(
          `El partido siguiente #${targetKey} ya tiene resultado registrado (${targetStatus}); reviértelo primero.`,
        );
      }
      await manager.delete(PlayerMatch, {
        match_matchKey: targetKey,
        slotNumber: targetSlot,
      });
    }
  }

  async promoteStage(
    tourKey: number,
    sourceStageKey: number,
    targetStageKey: number,
    autoGenerate = false,
  ) {
    if (sourceStageKey === targetStageKey) {
      throw new BadRequestException('La fase origen y destino deben ser distintas.');
    }

    const standings = await this.standingsService.getStageStandings(tourKey, sourceStageKey);
    const qualifiedParKeys = [
      ...new Set([
        ...standings.groups.flatMap((g) =>
          g.rows.filter((r) => r.qualified).map((r) => r.participationKey),
        ),
        ...standings.bestRunnersUp.map((r) => r.participationKey),
      ]),
    ];

    if (qualifiedParKeys.length === 0) {
      throw new BadRequestException('No hay participantes clasificados para promover.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let promotedCount = 0;
    let shouldGenerate = false;

    try {
      const targetStage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: targetStageKey, tournament_tourKey: tourKey },
      });
      if (!targetStage) {
        throw new NotFoundException(`Fase destino #${targetStageKey} no encontrada.`);
      }

      for (const pk of qualifiedParKeys) {
        const existing = await queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: targetStageKey,
            Participation_parKey: pk,
          },
        });
        // Preserve direct entries (RANKING_BYE / WILDCARD / MANUAL) if already present
        if (!existing) {
          await queryRunner.manager.save(
            StageParticipation,
            queryRunner.manager.create(StageParticipation, {
              TournamentStage_tournamentStageKey: targetStageKey,
              Participation_parKey: pk,
              entryType: 'QUALIFIED',
            }),
          );
          promotedCount += 1;
        }
      }

      shouldGenerate = autoGenerate && targetStage.controlMode !== 'MANUAL';
      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al promover clasificados a la siguiente fase');
    } finally {
      await queryRunner.release();
    }

    if (shouldGenerate) {
      await this.stageEngineService.generate(tourKey, targetStageKey, false);
    }

    return {
      promotedCount,
      qualifiedTotal: qualifiedParKeys.length,
      targetStageKey,
    };
  }
}
