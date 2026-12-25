import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { TournamentStage } from "./tournament-stage.entity";
import { PitchMatch } from "./pitch-match.entity";
import { PlayerMatch } from "./player-match.entity";
import { RecordStatusMatch } from "./record-status-match.entity";
import { Set } from "./set.entity";

@Entity('match')
export class Match {

    @PrimaryGeneratedColumn({ name: 'matchkey', type: 'int' })
    matchKey!: number;

    @Column({ name: 'tournamentstage_tournamentstagekey', type: 'int' })
    tournamentStage_tournamentStageKey!: number;

    @ManyToOne(() => TournamentStage, (stage) => stage.matches, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournamentstage_tournamentstagekey' })
    tournamentStage!: TournamentStage;

    @OneToMany(() => PitchMatch, (pitchMatch) => pitchMatch.match)
    pitchMatches?: PitchMatch[];

    @OneToMany(() => PlayerMatch, (playerMatch) => playerMatch.match)
    playerMatches?: PlayerMatch[];

    @OneToMany(() => RecordStatusMatch, (record) => record.match)
    recordStatusMatches?: RecordStatusMatch[];

    @OneToMany(() => Set, (set) => set.match)
    sets?: Set[];

    constructor(partial?: Partial<Match>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
