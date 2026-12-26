import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Participation } from '../entities/participation.entity';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { formatParticipationLabel } from '../utils/tournament-helpers.util';

@Injectable()
export class TournamentsSelfService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stagesService: StagesService,
    private readonly standingsService: StandingsService,
  ) {}

  async getMyTournaments(user: AuthUserDto) {
    if (user.playerKey == null) {
      return [];
    }

    const participations = await this.dataSource
      .getRepository(Participation)
      .createQueryBuilder('part')
      .leftJoinAndSelect('part.tournament', 'tournament')
      .leftJoinAndSelect('tournament.tennisCategory', 'category')
      .leftJoinAndSelect('part.player', 'player')
      .leftJoinAndSelect('part.double', 'double')
      .leftJoinAndSelect('double.playerDoubles', 'pd')
      .leftJoinAndSelect('pd.player', 'pdPlayer')
      .where(
        `(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd_filter WHERE pd_filter.double_doublekey = part.double_doublekey AND pd_filter.player_profilekey = :playerKey))`,
        { playerKey: user.playerKey },
      )
      .orderBy('tournament.startDate', 'DESC')
      .getMany();

    const uniqueTours = new Map<number, Participation>();
    for (const p of participations) {
      if (!uniqueTours.has(p.tournament_tourKey)) {
        uniqueTours.set(p.tournament_tourKey, p);
      }
    }

    const views: Array<Record<string, any>> = [];
    for (const [tourKey, myPart] of uniqueTours.entries()) {
      const tour = myPart.tournament;
      const graph = await this.stagesService.getTournamentGraph(tourKey);

      const standingsByStage: Array<Record<string, any>> = [];
      for (const stage of graph.stages) {
        if (
          stage.parentStageKey == null &&
          (stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS')
        ) {
          const st = await this.standingsService.getStageStandings(
            tourKey,
            stage.tournamentStageKey,
          );
          standingsByStage.push(st);
        }
      }

      views.push({
        tourKey,
        tourName: tour.tourName,
        tourDescription: tour.tourDescription,
        status: tour.status,
        modality: tour.modality,
        startDate: tour.startDate,
        endDate: tour.endDate,
        categoryName: tour.tennisCategory?.categoryName ?? null,
        myParticipationKey: myPart.partKey,
        myLabel: formatParticipationLabel(myPart),
        stages: graph.stages,
        links: graph.links,
        standings: standingsByStage,
      });
    }

    return views;
  }
}
