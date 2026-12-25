import { Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { PlayerDouble } from "./player-double.entity";
import { Participation } from "../../tournaments/entities/participation.entity";
import { PlayerMatch } from "../../tournaments/entities/player-match.entity";

@Entity('double')
export class Double {

    @PrimaryGeneratedColumn({ name: 'doublekey', type: 'int' })
    doubleKey!: number;

    @OneToMany(() => PlayerDouble, (playerDouble) => playerDouble.double)
    playerDoubles!: PlayerDouble[];

    @OneToMany(() => Participation, (participation) => participation.double)
    participations?: Participation[];

    @OneToMany(() => PlayerMatch, (playerMatch) => playerMatch.double)
    playerMatches?: PlayerMatch[];

    constructor(partial?: Partial<Double>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
