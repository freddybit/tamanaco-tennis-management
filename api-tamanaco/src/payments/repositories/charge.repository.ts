import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Charge } from '../entities/charge.entity';

export interface ChargeFilters {
  accountKey?: number;
  chargeStatus?: string;
  origin?: 'product' | 'participation';
  fromDate?: Date;
  toDate?: Date;
}

@Injectable()
export class ChargeRepository {
  constructor(
    @InjectRepository(Charge)
    private readonly typeOrmRepository: Repository<Charge>,
  ) {}

  async findById(chargeKey: number): Promise<Charge | null> {
    return await this.typeOrmRepository.findOne({
      where: { chargeKey },
      relations: {
        product: true,
        participation: { tournament: true },
        account: {
          player: {
            identityDocument: true,
            playerClubs: { club: true },
          },
        },
        paymentAllocations: {
          payment: { paymentMethod: true },
        },
      },
    });
  }

  async findAll(filters?: ChargeFilters): Promise<Charge[]> {
    const qb = this.typeOrmRepository
      .createQueryBuilder('charge')
      .leftJoinAndSelect('charge.product', 'product')
      .leftJoinAndSelect('charge.participation', 'participation')
      .leftJoinAndSelect('participation.tournament', 'tournament')
      .leftJoinAndSelect('charge.account', 'account')
      .leftJoinAndSelect('account.player', 'player')
      .leftJoinAndSelect('player.identityDocument', 'identityDocument')
      .leftJoinAndSelect('player.playerClubs', 'playerClubs')
      .leftJoinAndSelect('playerClubs.club', 'club')
      .leftJoinAndSelect('charge.paymentAllocations', 'allocations')
      .leftJoinAndSelect('allocations.payment', 'payment')
      .leftJoinAndSelect('payment.paymentMethod', 'paymentMethod')
      .orderBy('charge.chargeDate', 'DESC')
      .addOrderBy('charge.chargeKey', 'DESC');

    if (filters?.accountKey) {
      qb.andWhere('charge.account_accountKey = :accountKey', {
        accountKey: filters.accountKey,
      });
    }
    if (filters?.chargeStatus) {
      qb.andWhere('charge.chargeStatus = :chargeStatus', {
        chargeStatus: filters.chargeStatus,
      });
    }
    if (filters?.origin === 'product') {
      qb.andWhere('charge.product_productKey IS NOT NULL');
    } else if (filters?.origin === 'participation') {
      qb.andWhere('charge.participation_parKey IS NOT NULL');
    }
    if (filters?.fromDate) {
      qb.andWhere('charge.chargeDate >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      qb.andWhere('charge.chargeDate <= :toDate', { toDate: filters.toDate });
    }

    return await qb.getMany();
  }
}
