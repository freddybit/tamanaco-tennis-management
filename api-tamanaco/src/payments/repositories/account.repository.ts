import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Participation } from '../../tournaments/entities/participation.entity';

@Injectable()
export class AccountRepository {
  constructor(
    @InjectRepository(Account)
    private readonly typeOrmRepository: Repository<Account>,
    @InjectRepository(Participation)
    private readonly participationRepository: Repository<Participation>,
  ) {}

  async findAllWithSummary(): Promise<Account[]> {
    return await this.typeOrmRepository.find({
      relations: {
        player: {
          identityDocument: true,
          playerClubs: { club: true },
          playerStatus: { status: true },
        },
        charges: true,
        payments: true,
      },
      order: { accountNumber: 'ASC' },
    });
  }

  async findDetailById(accountKey: number): Promise<Account | null> {
    return await this.typeOrmRepository.findOne({
      where: { accountKey },
      relations: {
        player: {
          identityDocument: true,
          playerClubs: { club: true },
          playerStatus: { status: true },
        },
        charges: {
          product: true,
          participation: { tournament: true, double: true },
          paymentAllocations: {
            payment: { paymentMethod: true },
          },
        },
        payments: {
          paymentMethod: true,
          paymentAllocations: {
            charge: {
              product: true,
              participation: { tournament: true },
            },
          },
        },
      },
    });
  }

  async findDetailByPlayerKey(playerKey: number): Promise<Account | null> {
    return await this.typeOrmRepository.findOne({
      where: { player_profileKey: playerKey },
      relations: {
        player: {
          identityDocument: true,
          playerClubs: { club: true },
          playerStatus: { status: true },
        },
        charges: {
          product: true,
          participation: { tournament: true, double: true },
          paymentAllocations: {
            payment: { paymentMethod: true },
          },
        },
        payments: {
          paymentMethod: true,
          paymentAllocations: {
            charge: {
              product: true,
              participation: { tournament: true },
            },
          },
        },
      },
    });
  }

  async findAvailableParticipationsByPlayer(playerKey: number): Promise<Participation[]> {
    const account = await this.typeOrmRepository.findOne({
      where: { player_profileKey: playerKey },
    });
    if (!account) {
      return [];
    }

    return await this.participationRepository
      .createQueryBuilder('part')
      .leftJoinAndSelect('part.tournament', 'tournament')
      .leftJoin('part.double', 'double')
      .leftJoin('double.playerDoubles', 'pd')
      .leftJoin(
        'part.charges',
        'charge',
        'charge.account_accountKey = :accountKey',
        { accountKey: account.accountKey },
      )
      .where(
        '(part.player_profileKey = :playerKey OR pd.player_profileKey = :playerKey)',
        { playerKey },
      )
      .andWhere('charge.chargeKey IS NULL')
      .orderBy('part.startDate', 'DESC')
      .getMany();
  }
}
