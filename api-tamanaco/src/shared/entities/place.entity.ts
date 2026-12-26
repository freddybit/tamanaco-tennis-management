import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { Player } from '../../players/entities/player.entity';
import { Club } from './club.entity';
import { Pitch } from './pitch.entity';

@Entity('place')
export class Place {
    @PrimaryGeneratedColumn({ name: 'placekey', type: 'int' })
    placeKey!: number;

    @Column({ name: 'type', type: 'varchar', length: 50 })
    type!: string;

    @Column({ name: 'name', type: 'varchar', length: 100 })
    name!: string;

    @Column({ name: 'place_placekey', type: 'int', nullable: true })
    place_placeKey!: number | null;

    @OneToMany(() => Place, (place) => place.place)
    places!: Place[];

    @ManyToOne(() => Place, (place) => place.places, { nullable: true })
    @JoinColumn({ name: 'place_placekey' })
    place!: Place | null;

    @OneToMany(() => Player, (player) => player.place)
    players!: Player[];

    @OneToMany(() => Club, (club) => club.place)
    clubs!: Club[];

    @OneToMany(() => Pitch, (pitch) => pitch.place)
    pitches?: Pitch[];

    constructor(partial?: Partial<Place>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
