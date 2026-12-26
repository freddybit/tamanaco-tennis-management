import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Payment } from '../entities/payment.entity';

export interface PaymentFilters {
  accountKey?: number;
  paymentMethodKey?: number;
  badge?: string;
  fromDate?: Date;
  toDate?: Date;
}

@Injectable()
export class PaymentRepository {
  constructor(
    @InjectRepository(Payment)
    private readonly typeOrmRepository: Repository<Payment>,
  ) {}

  private applyFilters(qb: SelectQueryBuilder<Payment>, filters?: PaymentFilters): void {
    if (filters?.accountKey) {
      qb.andWhere('payment.account_accountKey = :accountKey', {
        accountKey: filters.accountKey,
      });
    }
    if (filters?.paymentMethodKey) {
      qb.andWhere('payment.paymentMethod_payMetKey = :paymentMethodKey', {
        paymentMethodKey: filters.paymentMethodKey,
      });
    }
    if (filters?.badge) {
      qb.andWhere('UPPER(payment.badge) = UPPER(:badge)', {
        badge: filters.badge,
      });
    }
    if (filters?.fromDate) {
      qb.andWhere('payment.paymentDate >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      qb.andWhere('payment.paymentDate <= :toDate', { toDate: filters.toDate });
    }
  }

  async findById(paymentKey: number): Promise<Payment | null> {
    return await this.typeOrmRepository.findOne({
      where: { paymentKey },
      relations: {
        paymentMethod: true,
        account: {
          player: {
            identityDocument: true,
            playerClubs: { club: true },
          },
        },
        paymentAllocations: {
          charge: {
            product: true,
            participation: { tournament: true },
          },
        },
      },
    });
  }

  async countByFilters(filters?: PaymentFilters): Promise<number> {
    const qb = this.typeOrmRepository.createQueryBuilder('payment');
    this.applyFilters(qb, filters);
    return await qb.getCount();
  }

  async findAll(filters?: PaymentFilters): Promise<Payment[]> {
    const qb = this.typeOrmRepository
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.paymentMethod', 'paymentMethod')
      .leftJoinAndSelect('payment.account', 'account')
      .leftJoinAndSelect('account.player', 'player')
      .leftJoinAndSelect('player.identityDocument', 'identityDocument')
      .leftJoinAndSelect('player.playerClubs', 'playerClubs')
      .leftJoinAndSelect('playerClubs.club', 'club')
      .leftJoinAndSelect('payment.paymentAllocations', 'allocations')
      .leftJoinAndSelect('allocations.charge', 'charge')
      .leftJoinAndSelect('charge.product', 'product')
      .leftJoinAndSelect('charge.participation', 'participation')
      .leftJoinAndSelect('participation.tournament', 'tournament')
      .orderBy('payment.paymentDate', 'DESC')
      .addOrderBy('payment.paymentKey', 'DESC');

    this.applyFilters(qb, filters);
    return await qb.getMany();
  }
}
