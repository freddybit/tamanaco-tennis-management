import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Place } from "./place.entity";
import { Club } from "./club.entity";
import { PitchMatch } from "../../tournaments/entities/pitch-match.entity";

@Entity('pitch')
export class Pitch {

    @PrimaryGeneratedColumn({ name: 'pitchkey', type: 'int' })
    pitchKey!: number;

    @Column({ name: 'pitchnumber', type: 'int' })
    pitchNumber!: number;

    @Column({ name: 'description', type: 'text', nullable: true })
    description!: string | null;

    @Column({ name: 'direction', type: 'text', nullable: true })
    direction!: string | null;

    @Column({ name: 'place_placekey', type: 'int' })
    place_placeKey!: number;

    @Column({ name: 'club_clubkey', type: 'int' })
    club_clubKey!: number;

    @ManyToOne(() => Place, (place) => place.pitches)
    @JoinColumn({ name: 'place_placekey' })
    place!: Place;

    @ManyToOne(() => Club, (club) => club.pitches)
    @JoinColumn({ name: 'club_clubkey' })
    club!: Club;

    @OneToMany(() => PitchMatch, (pitchMatch) => pitchMatch.pitch)
    pitchMatches?: PitchMatch[];

    constructor(partial?: Partial<Pitch>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
