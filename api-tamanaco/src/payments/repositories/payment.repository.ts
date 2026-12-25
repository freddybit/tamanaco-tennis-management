import { Injectable } from "@nestjs/common";
import { Payment } from "../entities/payment.entity";
import { In, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";

@Injectable()
export class PaymentRepository {

    private readonly typeOrmRepository: Repository<Payment>;

    constructor(
        @InjectRepository(Payment)
        typeOrmRepository: Repository<Payment>
    ) {
        this.typeOrmRepository = typeOrmRepository;
    }

    async create(payment: Payment) {
        const newPayment = this.typeOrmRepository.create(payment);
        return await this.typeOrmRepository.save(newPayment);
    }

    async findById(paymentKey: number): Promise<Payment | null> {
        return await this.typeOrmRepository.findOne({
            where: { paymentKey },
            relations: {
                paymentMethod: true,
                account: true,
                paymentAllocations: true
            }
        });
    }

    async findAll(): Promise<Payment[]> {
        return await this.typeOrmRepository.find();
    }

    async update(updatePayment: Payment) {
        await this.typeOrmRepository.update(
            { paymentKey: updatePayment.paymentKey },
            {
                paymentAmount: updatePayment.paymentAmount,
                paymentDate: updatePayment.paymentDate,
                bolivarExchange: updatePayment.bolivarExchange,
                transmitter: updatePayment.transmitter,
                receptor: updatePayment.receptor,
                badge: updatePayment.badge,
                paymentMethod_payMetKey: updatePayment.paymentMethod_payMetKey,
                account_accountKey: updatePayment.account_accountKey
            }
        );
    }

    async deleteById(paymentKey: number) {
        await this.typeOrmRepository.delete({ paymentKey });
    }

}