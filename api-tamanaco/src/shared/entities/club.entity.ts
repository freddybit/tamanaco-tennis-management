import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Place } from "./place.entity";
import { PlayerClub } from "./player-club.entity";
import { Pitch } from "./pitch.entity";

@Entity('club')
export class Club {
    @PrimaryGeneratedColumn({ name: 'clubkey', type: 'int' })
    clubKey!: number;

    @Column({ name: 'clubname', type: 'varchar', length: 100 })
    clubName!: string;

    @Column({ name: 'place_placekey', type: 'int' })
    Place_placeKey!: number;

    @OneToMany(() => PlayerClub, (playerClub) => playerClub.club)
    playerClubs!: PlayerClub[];

    @OneToMany(() => Pitch, (pitch) => pitch.club)
    pitches?: Pitch[];

    @ManyToOne(() => Place, (place) => place.clubs)
    @JoinColumn({ name: 'place_placekey' })
    place!: Place;

    constructor(partial?: Partial<Club>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }

}
