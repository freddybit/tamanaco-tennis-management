import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { PaymentMethod } from "./payment-method.entity";
import { Account } from "./account.entity";
import { PaymentAllocation } from "./payment-allocation.entity";

@Entity('payment')
export class Payment {

    @PrimaryGeneratedColumn({ name: 'paymentkey', type: 'int' })
    paymentKey!: number;

    @Column({ name: 'paymentamount', type: 'numeric', precision: 10, scale: 2 })
    paymentAmount!: number;

    @Column({ name: 'originalamount', type: 'numeric', precision: 12, scale: 2 })
    originalAmount!: number;

    @Column({ name: 'paymentdate', type: 'timestamp' })
    paymentDate!: Date;

    @Column({ name: 'bolivarexchange', type: 'numeric', precision: 12, scale: 4 })
    bolivarExchange!: number;

    @Column({ name: 'transmitter', type: 'varchar', length: 100 })
    transmitter!: string;

    @Column({ name: 'receptor', type: 'varchar', length: 100 })
    receptor!: string;

    @Column({ name: 'badge', type: 'varchar', length: 50 })
    badge!: string;

    @Column({ name: 'paymentmethod_paymetkey', type: 'int' })
    paymentMethod_payMetKey!: number;

    @Column({ name: 'account_accountkey', type: 'int' })
    account_accountKey!: number;

    @ManyToOne(() => PaymentMethod, (paymentMethod) => paymentMethod.payments, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'paymentmethod_paymetkey' })
    paymentMethod!: PaymentMethod;

    @ManyToOne(() => Account, (account) => account.payments, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_accountkey' })
    account!: Account;

    @OneToMany(() => PaymentAllocation, (allocation) => allocation.payment)
    paymentAllocations?: PaymentAllocation[];

    constructor(partial?: Partial<Payment>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
