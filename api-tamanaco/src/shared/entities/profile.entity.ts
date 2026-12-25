import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Email } from "./email.entity";
import { Player } from "../../players/entities/player.entity";
import { ProfileRole } from "./profile-role.entity";

@Entity('profile')
export class Profile {

    @PrimaryGeneratedColumn({ name: 'profilekey', type: 'int' })
    profileKey!: number;

    @Column({ name: 'hashpassword', type: 'text' })
    hashPassword!: string;

    @Column({ name: 'profilecreationdate', type: 'timestamp' })
    profileCreationDate!: Date;

    @Column({ name: 'email_emailkey', type: 'int', unique: true })
    email_emailKey!: number;

    @Column({ name: 'player_profilekey', type: 'int', nullable: true, unique: true })
    player_profileKey!: number | null;

    @ManyToOne(() => Email, (email) => email.profiles, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'email_emailkey' })
    email!: Email;

    @OneToOne(() => Player, (player) => player.profile, { nullable: true, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'player_profilekey' })
    player?: Player | null;

    @OneToMany(() => ProfileRole, (profileRole) => profileRole.profile)
    profileRoles?: ProfileRole[];

    constructor(partial?: Partial<Profile>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
