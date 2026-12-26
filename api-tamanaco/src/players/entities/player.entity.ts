import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Email } from "../../shared/entities/email.entity";
import { IdentityDocument } from "../../shared/entities/identity-document.entity";
import { Phone } from "../../shared/entities/phone.entity";
import { Verification } from "../../shared/entities/verification.entity";
import { Place } from "../../shared/entities/place.entity";
import { PlayerClub } from "../../shared/entities/player-club.entity";
import { PlayerDouble } from "./player-double.entity";
import { Stats } from "../../shared/entities/stats.entity";
import { Participation } from "../../tournaments/entities/participation.entity";
import { PlayerTennisCategory } from "../../tennis-categories/entities/player-tennis-category.entity";
import { PlayerStatus } from "../../shared/entities/player-status.entity";
import { Account } from "../../payments/entities/account.entity";
import { Profile } from "../../shared/entities/profile.entity";
import { PlayerMatch } from "../../tournaments/entities/player-match.entity";

@Entity('player')
export class Player {
    @PrimaryGeneratedColumn({ name: 'profilekey', type: 'int' })
    profileKey!: number;

    @Column({ name: 'firstname', type: 'varchar', length: 50 })
    firstName!: string;

    @Column({ name: 'secondname', type: 'varchar', length: 50, nullable: true })
    secondName!: string | null;

    @Column({ name: 'firstlastname', type: 'varchar', length: 50 })
    firstLastname!: string;

    @Column({ name: 'secondlastname', type: 'varchar', length: 50, nullable: true })
    secondLastname!: string | null;

    @Column({ name: 'birthday', type: 'date', nullable: true })
    birthday!: Date | null;

    @Column({ name: 'sex', type: 'varchar', length: 10 })
    sex!: string;

    @Column({ name: 'photoone', type: 'text', nullable: true })
    photoOne!: string | null;

    @Column({ name: 'phototwo', type: 'text', nullable: true })
    photoTwo!: string | null;

    @Column({ name: 'place_placekey', type: 'int' })
    place_placeKey!: number;

    @OneToOne(() => IdentityDocument, (identityDocument) => identityDocument.player)
    identityDocument?: IdentityDocument | null;

    @OneToOne(() => Stats, (stats) => stats.player)
    stats?: Stats | null;

    @OneToOne(() => Account, (account) => account.player)
    account?: Account | null;

    @OneToOne(() => Profile, (profile) => profile.player)
    profile?: Profile | null;

    @OneToMany(() => Email, (email) => email.player)
    emails?: Email[];

    @OneToMany(() => Phone, (phone) => phone.player)
    phones?: Phone[];

    @OneToMany(() => PlayerClub, (playerClub) => playerClub.player)
    playerClubs?: PlayerClub[];

    @OneToMany(() => Verification, (verification) => verification.player)
    verifications?: Verification[];

    @OneToMany(() => PlayerDouble, (playerDouble) => playerDouble.player)
    playerDoubles?: PlayerDouble[];

    @OneToMany(() => Participation, (participation) => participation.player)
    participations?: Participation[];

    @OneToMany(() => PlayerTennisCategory, (playerTennisCategory) => playerTennisCategory.player)
    playerTennisCategories?: PlayerTennisCategory[];

    @OneToMany(() => PlayerStatus, (playerStatus) => playerStatus.player)
    playerStatus?: PlayerStatus[];

    @OneToMany(() => PlayerMatch, (playerMatch) => playerMatch.player)
    playerMatches?: PlayerMatch[];

    @ManyToOne(() => Place, (place) => place.players)
    @JoinColumn({ name: 'place_placekey' })
    place?: Place;

    constructor(partial?: Partial<Player>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
