import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Charge } from '../entities/charge.entity';

export interface ChargeFilters {
  accountKey?: number;
  chargeStatus?: string;
  origin?: 'product' | 'participation' | 'singles' | 'doubles';
  fromDate?: Date;
  toDate?: Date;
}

@Injectable()
export class ChargeRepository {
  constructor(
    @InjectRepository(Charge)
    private readonly typeOrmRepository: Repository<Charge>,
  ) {}

  private applyFilters(qb: SelectQueryBuilder<Charge>, filters?: ChargeFilters): void {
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
    } else if (filters?.origin === 'singles') {
      qb.andWhere(
        'charge.participation_parKey IS NOT NULL AND participation.double_doubleKey IS NULL',
      );
    } else if (filters?.origin === 'doubles') {
      qb.andWhere(
        'charge.participation_parKey IS NOT NULL AND participation.double_doubleKey IS NOT NULL',
      );
    }
    if (filters?.fromDate) {
      qb.andWhere('charge.chargeDate >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      qb.andWhere('charge.chargeDate <= :toDate', { toDate: filters.toDate });
    }
  }

  async findById(chargeKey: number): Promise<Charge | null> {
    return await this.typeOrmRepository.findOne({
      where: { chargeKey },
      relations: {
        product: true,
        participation: { tournament: true, double: true },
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

  async countByFilters(filters?: ChargeFilters): Promise<number> {
    const qb = this.typeOrmRepository.createQueryBuilder('charge');
    if (filters?.origin === 'singles' || filters?.origin === 'doubles') {
      qb.leftJoin('charge.participation', 'participation');
    }
    this.applyFilters(qb, filters);
    return await qb.getCount();
  }

  async findAll(filters?: ChargeFilters): Promise<Charge[]> {
    const qb = this.typeOrmRepository
      .createQueryBuilder('charge')
      .leftJoinAndSelect('charge.product', 'product')
      .leftJoinAndSelect('charge.participation', 'participation')
      .leftJoinAndSelect('participation.double', 'participationDouble')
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

    this.applyFilters(qb, filters);
    return await qb.getMany();
  }
}
