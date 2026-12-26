import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentAllocation } from '../entities/payment-allocation.entity';

@Injectable()
export class PaymentAllocationRepository {
  constructor(
    @InjectRepository(PaymentAllocation)
    private readonly typeOrmRepository: Repository<PaymentAllocation>,
  ) {}

  async findByCharge(chargeKey: number): Promise<PaymentAllocation[]> {
    return await this.typeOrmRepository.find({
      where: { charge_chargeKey: chargeKey },
      relations: { payment: { paymentMethod: true } },
    });
  }

  async findByPayment(paymentKey: number): Promise<PaymentAllocation[]> {
    return await this.typeOrmRepository.find({
      where: { payment_paymentKey: paymentKey },
      relations: { charge: true },
    });
  }
}
