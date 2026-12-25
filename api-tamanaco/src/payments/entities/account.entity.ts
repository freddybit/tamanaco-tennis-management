import { Column, Entity, JoinColumn, OneToMany, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Player } from "../../players/entities/player.entity";
import { Payment } from "./payment.entity";
import { Charge } from "./charge.entity";

@Entity('account')
export class Account {

    @PrimaryGeneratedColumn({ name: 'accountkey', type: 'int' })
    accountKey!: number;

    @Column({ name: 'accountnumber', type: 'int' })
    accountNumber!: number;

    @Column({ name: 'statusaccount', type: 'text' })
    statusAccount!: string;

    @Column({ name: 'balance', type: 'numeric', precision: 10, scale: 2 })
    balance!: number;

    @Column({ name: 'creditlimit', type: 'numeric', precision: 10, scale: 2 })
    creditLimit!: number;

    @Column({ name: 'currency', type: 'text' })
    currency!: string;

    @Column({ name: 'lastpaymentdate', type: 'timestamp' })
    lastPaymentDate!: Date;

    @Column({ name: 'lastchargedate', type: 'timestamp', nullable: true })
    lastChargeDate!: Date | null;

    @Column({ name: 'createdat', type: 'timestamp' })
    createdAt!: Date;

    @Column({ name: 'updatedat', type: 'timestamp' })
    updatedAt!: Date;

    @Column({ name: 'player_profilekey', type: 'int', unique: true })
    player_profileKey!: number;

    @OneToOne(() => Player, (player) => player.account, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player!: Player;

    @OneToMany(() => Payment, (payment) => payment.account)
    payments?: Payment[];

    @OneToMany(() => Charge, (charge) => charge.account)
    charges?: Charge[];

    constructor(partial?: Partial<Account>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
