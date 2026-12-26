import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Payment } from "./payment.entity";
import { Charge } from "./charge.entity";

@Entity('paymentallocation')
@Unique('PaymentAllocation_UQ', ['payment_paymentKey', 'charge_chargeKey'])
export class PaymentAllocation {

    @PrimaryGeneratedColumn({ name: 'paymentallocationkey', type: 'int' })
    paymentAllocationKey!: number;

    @Column({ name: 'amountapplied', type: 'numeric', precision: 10, scale: 2 })
    amountApplied!: number;

    @Column({ name: 'payment_paymentkey', type: 'int' })
    payment_paymentKey!: number;

    @Column({ name: 'charge_chargekey', type: 'int' })
    charge_chargeKey!: number;

    @ManyToOne(() => Payment, (payment) => payment.paymentAllocations, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'payment_paymentkey' })
    payment!: Payment;

    @ManyToOne(() => Charge, (charge) => charge.paymentAllocations, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'charge_chargekey' })
    charge!: Charge;

    constructor(partial?: Partial<PaymentAllocation>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
