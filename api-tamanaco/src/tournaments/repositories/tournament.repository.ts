import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tournament } from '../entities/tournament.entity';
import type { TournamentsQueryDto } from '../dto/tournaments-query.dto';

@Injectable()
export class TournamentRepository {
  constructor(
    @InjectRepository(Tournament)
    private readonly typeOrmRepository: Repository<Tournament>,
  ) {}

  async create(tournament: Partial<Tournament>): Promise<Tournament> {
    const newTournament = this.typeOrmRepository.create(tournament);
    return await this.typeOrmRepository.save(newTournament);
  }

  async findById(tourKey: number): Promise<Tournament | null> {
    return await this.typeOrmRepository.findOne({
      where: { tourKey },
      relations: {
        tennisCategory: { ranking: true },
        participations: {
          player: {
            identityDocument: true,
            playerStatus: { status: true },
            playerTennisCategories: true,
          },
          double: {
            playerDoubles: {
              player: {
                identityDocument: true,
                playerStatus: { status: true },
                playerTennisCategories: true,
              },
            },
          },
          charges: true,
        },
        TournamentStages: true,
      },
    });
  }

  async findAll(filters?: TournamentsQueryDto): Promise<Tournament[]> {
    const qb = this.typeOrmRepository
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.tennisCategory', 'cat')
      .leftJoinAndSelect('t.participations', 'part')
      .leftJoinAndSelect('t.TournamentStages', 'stages')
      .orderBy('t.startDate', 'DESC')
      .addOrderBy('t.tourKey', 'DESC');

    if (filters?.status) {
      qb.andWhere('t.status = :status', { status: filters.status });
    }
    if (filters?.modality) {
      qb.andWhere('t.modality = :modality', { modality: filters.modality });
    }
    if (filters?.categoryKey) {
      qb.andWhere('t.tennisCategory_catKey = :categoryKey', {
        categoryKey: filters.categoryKey,
      });
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(t.tourName) LIKE :q OR LOWER(COALESCE(t.tourDescription, \'\')) LIKE :q)',
        { q },
      );
    }

    return await qb.getMany();
  }

  async save(tournament: Tournament): Promise<Tournament> {
    return await this.typeOrmRepository.save(tournament);
  }

  async remove(tourKey: number): Promise<boolean> {
    const result = await this.typeOrmRepository.delete({ tourKey });
    return (result.affected ?? 0) > 0;
  }
}
