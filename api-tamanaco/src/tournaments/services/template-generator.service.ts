import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { TournamentStageLink } from '../entities/tournament-stage-link.entity';
import { Participation } from '../entities/participation.entity';
import { StageParticipation } from '../entities/stage-participation';
import { DEFAULT_STAGE_CONFIG } from '../interfaces/tournament.interfaces';
import { mapPgError } from '../../payments/utils/pg-error.util';
import type { ApplyTemplateDto } from '../dto/stage.dto';

@Injectable()
export class TemplateGeneratorService {
  constructor(private readonly dataSource: DataSource) {}

  async applyTemplate(tourKey: number, dto: ApplyTemplateDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const tournament = await queryRunner.manager.findOne(Tournament, {
        where: { tourKey },
      });
      if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

      const controlMode = dto.controlMode ?? 'AUTO';
      const cfg = { ...DEFAULT_STAGE_CONFIG, ...(dto.stageConfig ?? {}) };
      const stages: TournamentStage[] = [];
      const links: TournamentStageLink[] = [];

      const createStage = async (
        stageName: string,
        format: string,
        stageOrder: number,
        extraCfg: Record<string, any> = {},
      ) => {
        const s = await queryRunner.manager.save(
          TournamentStage,
          queryRunner.manager.create(TournamentStage, {
            stageName,
            tournamentStageType: format,
            stageOrder,
            format,
            controlMode,
            status: 'DRAFT',
            stageConfig: { ...cfg, ...extraCfg },
            tournament_tourKey: tourKey,
            tournamentStage_tournamentStageKey: null,
          }),
        );
        stages.push(s);
        return s;
      };

      const createLink = async (source: TournamentStage, target: TournamentStage, linkType = 'QUALIFIERS') => {
        const l = await queryRunner.manager.save(
          TournamentStageLink,
          queryRunner.manager.create(TournamentStageLink, {
            sourceStageKey: source.tournamentStageKey,
            targetStageKey: target.tournamentStageKey,
            linkType,
            linkRule: {},
          }),
        );
        links.push(l);
        return l;
      };

      switch (dto.template) {
        case 'ROUND_ROBIN':
          await createStage('Fase de Grupos', 'ROUND_ROBIN', 1);
          break;
        case 'SINGLE_ELIMINATION':
          await createStage('Cuadro Principal', 'SINGLE_ELIMINATION', 1);
          break;
        case 'GROUPS_TO_KNOCKOUT': {
          const groups = await createStage('Fase de Grupos', 'ROUND_ROBIN', 1);
          const ko = await createStage('Cuadro Principal', 'SINGLE_ELIMINATION', 2, {
            hasThirdPlaceMatch: cfg.hasThirdPlaceMatch ?? true,
          });
          await createLink(groups, ko, 'QUALIFIERS');
          break;
        }
        case 'QUALY_TO_MAIN': {
          const qualy = await createStage('Fase Clasificatoria (Qualy)', 'SINGLE_ELIMINATION', 1);
          const main = await createStage('Cuadro Principal', 'SINGLE_ELIMINATION', 2, {
            hasThirdPlaceMatch: cfg.hasThirdPlaceMatch ?? true,
          });
          await createLink(qualy, main, 'QUALIFIERS');
          break;
        }
        case 'DOUBLE_ELIMINATION':
          await createStage('Doble Eliminación / Consolación', 'DOUBLE_ELIMINATION', 1, {
            includeConsolation: true,
          });
          break;
        case 'SWISS':
          await createStage('Sistema Suizo', 'SWISS', 1);
          break;
      }

      if (dto.assignAllParticipants !== false && stages.length > 0) {
        const participations = await queryRunner.manager.find(Participation, {
          where: { tournament_tourKey: tourKey },
          order: { partKey: 'ASC' },
        });
        const entryStage = stages[0];
        for (const p of participations) {
          await queryRunner.manager.save(
            StageParticipation,
            queryRunner.manager.create(StageParticipation, {
              TournamentStage_tournamentStageKey: entryStage.tournamentStageKey,
              Participation_parKey: p.partKey,
              entryType: 'MANUAL',
            }),
          );
        }
      }

      await queryRunner.commitTransaction();
      return { stages, links };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al aplicar la plantilla de torneo');
    } finally {
      await queryRunner.release();
    }
  }
}
