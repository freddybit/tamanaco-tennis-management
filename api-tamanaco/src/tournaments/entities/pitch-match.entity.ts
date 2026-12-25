import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { Pitch } from "../../shared/entities/pitch.entity";
import { Match } from "./match.entity";

@Entity('pitchmatch')
export class PitchMatch {

    @PrimaryColumn({ name: 'datepitchmatch', type: 'timestamp' })
    datePitchMatch!: Date;

    @PrimaryColumn({ name: 'pitch_pitchkey', type: 'int' })
    pitch_pitchKey!: number;

    @PrimaryColumn({ name: 'match_matchkey', type: 'int' })
    match_matchKey!: number;

    @Column({ name: 'price', type: 'numeric', precision: 10, scale: 2 })
    price!: number;

    @ManyToOne(() => Pitch, (pitch) => pitch.pitchMatches)
    @JoinColumn({ name: 'pitch_pitchkey' })
    pitch!: Pitch;

    @ManyToOne(() => Match, (match) => match.pitchMatches, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'match_matchkey' })
    match!: Match;

    constructor(partial?: Partial<PitchMatch>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
