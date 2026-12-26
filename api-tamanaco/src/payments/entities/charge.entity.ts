import { Check, Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from "typeorm";
import { Product } from "./product.entity";
import { Participation } from "../../tournaments/entities/participation.entity";
import { Account } from "./account.entity";
import { PaymentAllocation } from "./payment-allocation.entity";

@Entity('charge')
@Unique('Charge_Participation_Account_UQ', ['participation_parKey', 'account_accountKey'])
@Check('Arc_Charge_Product_Participation_Check', '((product_productkey IS NOT NULL AND participation_parkey IS NULL) OR (participation_parkey IS NOT NULL AND product_productkey IS NULL))')
export class Charge {

    @PrimaryGeneratedColumn({ name: 'chargekey', type: 'int' })
    chargeKey!: number;

    @Column({ name: 'chargeamount', type: 'numeric', precision: 10, scale: 2 })
    chargeAmount!: number;

    @Column({ name: 'chargedate', type: 'timestamp' })
    chargeDate!: Date;

    @Column({ name: 'chargestatus', type: 'text' })
    chargeStatus!: string;

    @Column({ name: 'paidamount', type: 'numeric', precision: 10, scale: 2 })
    paidAmount!: number;

    @Column({ name: 'balanceremaining', type: 'numeric', precision: 10, scale: 2 })
    balanceRemaining!: number;

    @Column({ name: 'currency', type: 'text' })
    currency!: string;

    @Column({ name: 'product_productkey', type: 'int', nullable: true })
    product_productKey!: number | null;

    @Column({ name: 'participation_parkey', type: 'int', nullable: true })
    participation_parKey!: number | null;

    @Column({ name: 'account_accountkey', type: 'int' })
    account_accountKey!: number;

    @ManyToOne(() => Product, (product) => product.charges, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'product_productkey' })
    product?: Product | null;

    @ManyToOne(() => Participation, (participation) => participation.charges, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'participation_parkey' })
    participation?: Participation | null;

    @ManyToOne(() => Account, (account) => account.charges, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'account_accountkey' })
    account!: Account;

    @OneToMany(() => PaymentAllocation, (allocation) => allocation.charge)
    paymentAllocations?: PaymentAllocation[];

    constructor(partial?: Partial<Charge>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
