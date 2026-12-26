import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Match } from '../entities/match.entity';
import { Set as MatchSet } from '../entities/set.entity';
import { Participation } from '../entities/participation.entity';
import { RecordStatusMatch } from '../entities/record-status-match.entity';
import { StageEngineService } from './stage-engine.service';
import { ProgressionService } from './progression.service';
import { mapPgError } from '../../payments/utils/pg-error.util';
import type { RecordMatchResultDto, UpdateMatchStatusDto } from '../dto/match-result.dto';

@Injectable()
export class MatchesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stageEngineService: StageEngineService,
    private readonly progressionService: ProgressionService,
  ) {}

  private determineWinnerFromSets(
    sets: NonNullable<RecordMatchResultDto['sets']>,
  ): 1 | 2 {
    if (sets.length === 0) {
      throw new BadRequestException(
        'Debes registrar al menos un set para finalizar el partido normalmente.',
      );
    }

    const seenNumbers = new Set<number>();
    let setsWon1 = 0;
    let setsWon2 = 0;

    for (const s of sets) {
      if (seenNumbers.has(s.setNumber)) {
        throw new BadRequestException(`El número de set ${s.setNumber} está duplicado.`);
      }
      seenNumbers.add(s.setNumber);

      if (s.tieBreak || s.superTieBreak) {
        if (s.tiePlayerOne == null || s.tiePlayerTwo == null) {
          throw new BadRequestException(
            `Debes indicar tiePlayerOne y tiePlayerTwo en el set ${s.setNumber} con tie-break.`,
          );
        }
        if (s.tiePlayerOne < 0 || s.tiePlayerTwo < 0) {
          throw new BadRequestException(
            `Los puntos de tie-break del set ${s.setNumber} deben ser >= 0.`,
          );
        }
      }

      if (s.gamesPlayerOne > s.gamesPlayerTwo) {
        setsWon1 += 1;
      } else if (s.gamesPlayerTwo > s.gamesPlayerOne) {
        setsWon2 += 1;
      } else if (s.tieBreak || s.superTieBreak) {
        const t1 = s.tiePlayerOne!;
        const t2 = s.tiePlayerTwo!;
        if (t1 === t2) {
          throw new BadRequestException(
            `El tie-break del set ${s.setNumber} no puede terminar empatado.`,
          );
        }
        if (t1 > t2) setsWon1 += 1;
        else setsWon2 += 1;
      } else {
        throw new BadRequestException(
          `El set ${s.setNumber} no puede terminar empatado sin tie-break.`,
        );
      }
    }

    if (setsWon1 === setsWon2) {
      throw new BadRequestException(
        'El partido no puede finalizar empatado en sets ganados.',
      );
    }
    return setsWon1 > setsWon2 ? 1 : 2;
  }

  async recordResult(tourKey: number, matchKey: number, dto: RecordMatchResultDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lockedMatch = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedMatch) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }

      const match = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        relations: {
          tournamentStage: true,
          playerMatches: true,
          sets: true,
          recordStatusMatches: { matchStatus: true },
        },
      });
      if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }
      if (match.isBye) {
        throw new BadRequestException(
          'No se puede registrar un resultado manual en un partido BYE.',
        );
      }

      const pm1 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
      const pm2 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
      if (!pm1 || !pm2) {
        throw new BadRequestException(
          'El partido debe tener ambos participantes asignados (slot 1 y slot 2) para registrar resultado.',
        );
      }

      const resolveParKey = async (pm: typeof pm1): Promise<number> => {
        const found = await queryRunner.manager.findOne(Participation, {
          where:
            pm.player_profileKey != null
              ? { tournament_tourKey: tourKey, player_profileKey: pm.player_profileKey }
              : { tournament_tourKey: tourKey, double_doubleKey: pm.double_doubleKey! },
        });
        if (!found) {
          throw new BadRequestException(
            'No se encontró la inscripción correspondiente al participante del partido.',
          );
        }
        return found.partKey;
      };

      const [par1Key, par2Key] = await Promise.all([
        resolveParKey(pm1),
        resolveParKey(pm2),
      ]);

      const sets = dto.sets ?? [];
      let winnerSlot: 1 | 2;
      if (dto.status === 'COMPLETED') {
        winnerSlot = this.determineWinnerFromSets(sets);
      } else {
        if (!dto.winnerSlot) {
          throw new BadRequestException(
            `Debes indicar winnerSlot (1 o 2) para un partido ${dto.status}.`,
          );
        }
        winnerSlot = dto.winnerSlot;
      }

      const winnerParKey = winnerSlot === 1 ? par1Key : par2Key;
      const loserParKey = winnerSlot === 1 ? par2Key : par1Key;

      // Propagate first so a 409 on downstream played match aborts cleanly before altering sets
      const affectedMatches = await this.progressionService.propagateOutcome(
        queryRunner.manager,
        match,
        winnerParKey,
        loserParKey,
      );

      // Replace sets
      await queryRunner.manager.delete(MatchSet, { match_matchKey: matchKey });
      const savedSets: MatchSet[] = [];
      for (const s of sets) {
        savedSets.push(
          await queryRunner.manager.save(
            MatchSet,
            queryRunner.manager.create(MatchSet, {
              setNumber: s.setNumber,
              gamesPlayerOne: s.gamesPlayerOne,
              gamesPlayerTwo: s.gamesPlayerTwo,
              tieBreak: Boolean(s.tieBreak),
              tiePlayerOne: s.tieBreak || s.superTieBreak ? (s.tiePlayerOne ?? 0) : null,
              tiePlayerTwo: s.tieBreak || s.superTieBreak ? (s.tiePlayerTwo ?? 0) : null,
              superTieBreak: Boolean(s.superTieBreak),
              match_matchKey: matchKey,
            }),
          ),
        );
      }

      match.winnerParticipationKey = winnerParKey;
      match.isWalkover = dto.status === 'WALKOVER';
      match.isRetired = dto.status === 'RETIRED';
      await queryRunner.manager.save(Match, match);

      const statusRow = await this.stageEngineService.resolveMatchStatus(
        queryRunner.manager,
        dto.status,
      );
      await queryRunner.manager.save(
        RecordStatusMatch,
        queryRunner.manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: statusRow.matchStatusKey,
          match_matchKey: matchKey,
        }),
      );

      await queryRunner.commitTransaction();

      return {
        matchKey: match.matchKey,
        stageKey: match.tournamentStage_tournamentStageKey,
        status: dto.status,
        winnerParticipationKey: winnerParKey,
        isWalkover: match.isWalkover,
        isRetired: match.isRetired,
        sets: savedSets,
        affectedMatches,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al registrar el resultado del partido');
    } finally {
      await queryRunner.release();
    }
  }

  async updateStatus(tourKey: number, matchKey: number, dto: UpdateMatchStatusDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const locked = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }

      const match = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        relations: {
          tournamentStage: true,
          recordStatusMatches: { matchStatus: true },
        },
      });
      if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }
      if (match.isBye) {
        throw new BadRequestException(
          'No se puede modificar el estado de un partido BYE.',
        );
      }

      if (dto.status === 'PENDING' || dto.status === 'CANCELLED') {
        if (match.winnerParticipationKey != null) {
          await this.progressionService.clearPropagatedSlots(queryRunner.manager, match);
        }
        await queryRunner.manager.delete(MatchSet, { match_matchKey: matchKey });
        match.winnerParticipationKey = null;
        match.isWalkover = false;
        match.isRetired = false;
        await queryRunner.manager.save(Match, match);
      }

      const statusRow = await this.stageEngineService.resolveMatchStatus(
        queryRunner.manager,
        dto.status,
      );
      await queryRunner.manager.save(
        RecordStatusMatch,
        queryRunner.manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: statusRow.matchStatusKey,
          match_matchKey: matchKey,
        }),
      );

      await queryRunner.commitTransaction();
      return {
        matchKey: match.matchKey,
        status: dto.status,
        winnerParticipationKey: match.winnerParticipationKey,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al actualizar el estado del partido');
    } finally {
      await queryRunner.release();
    }
  }
}
