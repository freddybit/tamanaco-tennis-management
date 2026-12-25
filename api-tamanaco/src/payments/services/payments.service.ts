import { Injectable } from '@nestjs/common';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import { PaymentRepository } from '../repositories/payment.repository';
import { Payment } from '../entities/payment.entity';

@Injectable()
export class PaymentsService {

  private readonly paymentRepository: PaymentRepository
  
  constructor(paymentRepository: PaymentRepository) {
    this.paymentRepository = paymentRepository;
  }

  create(createPaymentDto: CreatePaymentDto) {
    
    if (!createPaymentDto) {
      throw new Error('El cuerpo de la petición no puede estar vacío');
    }

    const newPayment: Payment = new Payment({
      paymentAmount: createPaymentDto.paymentAmount,
      paymentDate: createPaymentDto.paymentDate,
      bolivarExchange: createPaymentDto.bolivarExchange,
      transmitter: createPaymentDto.transmitter,
      receptor: createPaymentDto.receptor,
      badge: createPaymentDto.badge,
      paymentMethod_payMetKey: createPaymentDto.paymentMethod_payMetKey,
      account_accountKey: createPaymentDto.account_accountKey
    });
    return this.paymentRepository.create(newPayment);
  }

  findAll() {
    return this.paymentRepository.findAll();
  }

  findOne(id: number) {
    return this.paymentRepository.findById(id);
  }

  update(id: number, updatePaymentDto: UpdatePaymentDto) {
    return `This action updates a #${id} payment`;
  }

  remove(id: number) {
    return this.paymentRepository.deleteById(id);
  }
}
