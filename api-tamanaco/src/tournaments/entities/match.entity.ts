import { Check, Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { TournamentStage } from "./tournament-stage.entity";
import { PitchMatch } from "./pitch-match.entity";
import { PlayerMatch } from "./player-match.entity";
import { RecordStatusMatch } from "./record-status-match.entity";
import { Set } from "./set.entity";
import { Participation } from "./participation.entity";

@Entity('match')
@Check('Match_NextWinnerSlot_Check', 'nextwinnerslot IS NULL OR nextwinnerslot IN (1, 2)')
@Check('Match_NextLoserSlot_Check', 'nextloserslot IS NULL OR nextloserslot IN (1, 2)')
export class Match {

    @PrimaryGeneratedColumn({ name: 'matchkey', type: 'int' })
    matchKey!: number;

    @Column({ name: 'roundnumber', type: 'int', default: 1 })
    roundNumber!: number;

    @Column({ name: 'matchorder', type: 'int', default: 1 })
    matchOrder!: number;

    @Column({ name: 'isbye', type: 'boolean', default: false })
    isBye!: boolean;

    @Column({ name: 'iswalkover', type: 'boolean', default: false })
    isWalkover!: boolean;

    @Column({ name: 'isretired', type: 'boolean', default: false })
    isRetired!: boolean;

    @Column({ name: 'nextwinnermatchkey', type: 'int', nullable: true })
    nextWinnerMatchKey!: number | null;

    @Column({ name: 'nextwinnerslot', type: 'smallint', nullable: true })
    nextWinnerSlot!: number | null;

    @Column({ name: 'nextlosermatchkey', type: 'int', nullable: true })
    nextLoserMatchKey!: number | null;

    @Column({ name: 'nextloserslot', type: 'smallint', nullable: true })
    nextLoserSlot!: number | null;

    @Column({ name: 'winnerparticipationkey', type: 'int', nullable: true })
    winnerParticipationKey!: number | null;

    @Column({ name: 'tournamentstage_tournamentstagekey', type: 'int' })
    tournamentStage_tournamentStageKey!: number;

    @ManyToOne(() => TournamentStage, (stage) => stage.matches, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tournamentstage_tournamentstagekey' })
    tournamentStage!: TournamentStage;

    @ManyToOne(() => Match, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'nextwinnermatchkey' })
    nextWinnerMatch?: Match | null;

    @ManyToOne(() => Match, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'nextlosermatchkey' })
    nextLoserMatch?: Match | null;

    @ManyToOne(() => Participation, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'winnerparticipationkey' })
    winnerParticipation?: Participation | null;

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
