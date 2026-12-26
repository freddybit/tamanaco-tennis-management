import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentMethod } from '../entities/payment-method.entity';

@Injectable()
export class PaymentMethodRepository {
  constructor(
    @InjectRepository(PaymentMethod)
    private readonly typeOrmRepository: Repository<PaymentMethod>,
  ) {}

  async create(paymentMethod: PaymentMethod): Promise<PaymentMethod> {
    const entity = this.typeOrmRepository.create(paymentMethod);
    return await this.typeOrmRepository.save(entity);
  }

  async findAll(): Promise<PaymentMethod[]> {
    return await this.typeOrmRepository.find({
      order: { payMetKey: 'ASC' },
    });
  }

  async findById(payMetKey: number): Promise<PaymentMethod | null> {
    return await this.typeOrmRepository.findOne({
      where: { payMetKey },
      relations: { payments: true },
    });
  }

  async findByName(typeMethod: string): Promise<PaymentMethod | null> {
    return await this.typeOrmRepository
      .createQueryBuilder('pm')
      .where('LOWER(pm.typeMethod) = LOWER(:typeMethod)', { typeMethod })
      .getOne();
  }

  async update(paymentMethod: PaymentMethod): Promise<PaymentMethod> {
    return await this.typeOrmRepository.save(paymentMethod);
  }

  async deleteById(payMetKey: number): Promise<void> {
    await this.typeOrmRepository.delete({ payMetKey });
  }
}
