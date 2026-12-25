import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Player } from "../../players/entities/player.entity";

@Entity('phone')
export class Phone {

    @PrimaryGeneratedColumn({ name: 'phonekey', type: 'int' })
    phoneKey!: number;

    @Column({ name: 'areacode', type: 'varchar', length: 10 })
    areaCode!: string;

    @Column({ name: 'operatorcode', type: 'varchar', length: 10 })
    operatorCode!: string;

    @Column({ name: 'phonenumber', type: 'varchar', length: 20 })
    phoneNumber!: string;

    @Column({ name: 'player_profilekey', type: 'int' })
    Player_profileKey!: number;

    @ManyToOne(() => Player, (player) => player.phones, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player!: Player;

    constructor(partial?: Partial<Phone>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
