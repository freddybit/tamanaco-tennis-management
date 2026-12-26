import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Player } from "../../players/entities/player.entity";
import { Profile } from "./profile.entity";

@Entity('email')
export class Email {

    @PrimaryGeneratedColumn({ name: 'emailkey', type: 'int' })
    emailKey!: number;

    @Column({ name: 'address', type: 'varchar', length: 255, unique: true })
    address!: string;

    @Column({ name: 'player_profilekey', type: 'int', nullable: true })
    Player_profileKey!: number | null;

    @ManyToOne(() => Player, (player) => player.emails, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player?: Player | null;

    @OneToMany(() => Profile, (profile) => profile.email)
    profiles?: Profile[];

    constructor(partial?: Partial<Email>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
