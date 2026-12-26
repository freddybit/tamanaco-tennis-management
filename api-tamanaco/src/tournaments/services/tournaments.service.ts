import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { Match } from '../entities/match.entity';
import { roundMoney } from '../../payments/utils/money.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import { TERMINAL_MATCH_STATUSES } from '../interfaces/tournament.interfaces';
import {
  formatParticipationLabel,
  formatPlayerShortName,
  getPlayerRankingInCategory,
  latestDelinquencyStatus,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';

@Injectable()
export class TournamentsService {
  constructor(
    private readonly tournamentRepository: TournamentRepository,
    @InjectRepository(Match)
    private readonly matchRepository: Repository<Match>,
  ) {}

  private assertDateRange(startDate?: Date | null, endDate?: Date | null): void {
    if (startDate && endDate && new Date(endDate).getTime() < new Date(startDate).getTime()) {
      throw new BadRequestException(
        'La fecha de cierre no puede ser anterior a la fecha de inicio.',
      );
    }
  }

  private mapSummary(t: Tournament) {
    return {
      tourKey: t.tourKey,
      tourName: t.tourName,
      tourDescription: t.tourDescription,
      startDate: t.startDate,
      endDate: t.endDate,
      status: t.status,
      modality: t.modality,
      defaultFee: roundMoney(t.defaultFee ?? 0),
      tennisCategory_catKey: t.tennisCategory_catKey,
      tennisCategory: t.tennisCategory
        ? {
            catKey: t.tennisCategory.catKey,
            categoryName: t.tennisCategory.categoryName,
          }
        : null,
      participantsCount: t.participations?.length ?? 0,
      stagesCount: (t.TournamentStages ?? []).filter(
        (s) => s.tournamentStage_tournamentStageKey == null,
      ).length,
    };
  }

  private mapDetail(t: Tournament) {
    const base = this.mapSummary(t);
    const participations = (t.participations ?? []).map((p) => {
      const playerList = p.player
        ? [p.player]
        : (p.double?.playerDoubles ?? [])
            .map((pd) => pd.player)
            .filter((pl): pl is NonNullable<typeof pl> => Boolean(pl));

      return {
        partKey: p.partKey,
        tournament_tourKey: p.tournament_tourKey,
        tournamentAmount: roundMoney(p.tournamentAmount),
        startDate: p.startDate,
        endDate: p.endDate,
        player_profileKey: p.player_profileKey,
        double_doubleKey: p.double_doubleKey,
        label: formatParticipationLabel(p),
        players: playerList.map((pl) => ({
          profileKey: pl.profileKey,
          fullName: formatPlayerShortName(pl),
          docNumber: pl.identityDocument?.docNumber ?? null,
          delinquencyStatus: latestDelinquencyStatus(pl),
          rankingPosition: getPlayerRankingInCategory(pl, t.tennisCategory_catKey),
        })),
        charges: (p.charges ?? []).map((ch) => ({
          chargeKey: ch.chargeKey,
          account_accountKey: ch.account_accountKey,
          chargeAmount: roundMoney(ch.chargeAmount),
          paidAmount: roundMoney(ch.paidAmount),
          balanceRemaining: roundMoney(ch.balanceRemaining),
          chargeStatus: ch.chargeStatus,
        })),
      };
    });

    return {
      ...base,
      participations,
    };
  }

  async create(dto: CreateTournamentDto) {
    this.assertDateRange(dto.startDate, dto.endDate);
    try {
      const created = await this.tournamentRepository.create({
        tourName: dto.tourName.trim(),
        tourDescription: dto.tourDescription?.trim() || null,
        startDate: dto.startDate ?? null,
        endDate: dto.endDate ?? null,
        status: dto.status ?? 'DRAFT',
        modality: dto.modality,
        defaultFee: roundMoney(dto.defaultFee ?? 0),
        tennisCategory_catKey: dto.categoryKey,
      });
      return await this.findOne(created.tourKey);
    } catch (error) {
      mapPgError(error, 'Error al crear el torneo');
    }
  }

  async findAll(filters?: TournamentsQueryDto) {
    const items = await this.tournamentRepository.findAll(filters);
    return items.map((t) => this.mapSummary(t));
  }

  async findOne(tourKey: number) {
    const tournament = await this.tournamentRepository.findById(tourKey);
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }
    return this.mapDetail(tournament);
  }

  async update(tourKey: number, dto: UpdateTournamentDto) {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const nextStart = dto.startDate !== undefined ? dto.startDate : existing.startDate;
    const nextEnd = dto.endDate !== undefined ? dto.endDate : existing.endDate;
    this.assertDateRange(nextStart, nextEnd);

    if (
      dto.modality !== undefined &&
      dto.modality !== existing.modality &&
      (existing.participations?.length ?? 0) > 0
    ) {
      throw new ConflictException(
        'No se puede cambiar la modalidad de un torneo que ya tiene inscripciones.',
      );
    }

    if (dto.tourName !== undefined) existing.tourName = dto.tourName.trim();
    if (dto.tourDescription !== undefined) {
      existing.tourDescription = dto.tourDescription?.trim() || null;
    }
    if (dto.startDate !== undefined) existing.startDate = dto.startDate;
    if (dto.endDate !== undefined) existing.endDate = dto.endDate;
    if (dto.status !== undefined) existing.status = dto.status;
    if (dto.modality !== undefined) existing.modality = dto.modality;
    if (dto.defaultFee !== undefined) existing.defaultFee = roundMoney(dto.defaultFee);
    if (dto.categoryKey !== undefined) {
      existing.tennisCategory_catKey = dto.categoryKey;
      // Clear loaded relation so TypeORM persists the updated scalar FK column
      (existing as { tennisCategory?: unknown }).tennisCategory = undefined;
    }

    try {
      await this.tournamentRepository.save(existing);
      return await this.findOne(tourKey);
    } catch (error) {
      mapPgError(error, 'Error al actualizar el torneo');
    }
  }

  async remove(tourKey: number) {
    const existing = await this.tournamentRepository.findById(tourKey);
    if (!existing) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const matches = await this.matchRepository.find({
      where: { tournamentStage: { tournament_tourKey: tourKey } },
      relations: { recordStatusMatches: { matchStatus: true } },
    });
    const hasPlayedMatch = matches.some((m) => {
      const st = latestMatchStatusName(m.recordStatusMatches);
      return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
    });
    if (hasPlayedMatch) {
      throw new ConflictException(
        `El torneo #${tourKey} tiene partidos finalizados y no puede eliminarse.`,
      );
    }

    try {
      await this.tournamentRepository.remove(tourKey);
      return { message: `Torneo #${tourKey} eliminado exitosamente` };
    } catch (error) {
      mapPgError(error, 'Error al eliminar el torneo');
    }
  }
}
