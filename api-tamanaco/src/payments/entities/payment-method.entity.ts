import { Column, Entity, OneToMany, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Payment } from "./payment.entity";

@Entity('paymentmethod')
@Unique('PaymentMethod_TypeMethod_UQ', ['typeMethod'])
export class PaymentMethod {

    @PrimaryGeneratedColumn({ name: 'paymetkey', type: 'int'})
    payMetKey!: number;

    @Column({ name: 'typemethod', type: 'varchar', length: 50, unique: true })
    typeMethod!: string;

    @OneToMany(() => Payment, payment => payment.paymentMethod)
    payments!: Payment[];

    constructor(partial?: Partial<PaymentMethod>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
