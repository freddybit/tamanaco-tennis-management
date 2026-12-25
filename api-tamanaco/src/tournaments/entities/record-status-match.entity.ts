import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { MatchStatus } from "./match-status.entity";
import { Match } from "./match.entity";

@Entity('recordstatusmatch')
export class RecordStatusMatch {

    @PrimaryGeneratedColumn({ name: 'recordstatusmatchkey', type: 'int' })
    recordStatusMatchKey!: number;

    @Column({ name: 'daterecordstatusmatch', type: 'timestamp' })
    dateRecordStatusMatch!: Date;

    @Column({ name: 'matchstatus_matchstatuskey', type: 'int' })
    matchStatus_matchStatusKey!: number;

    @Column({ name: 'match_matchkey', type: 'int' })
    match_matchKey!: number;

    @ManyToOne(() => MatchStatus, (matchStatus) => matchStatus.recordStatusMatches)
    @JoinColumn({ name: 'matchstatus_matchstatuskey' })
    matchStatus!: MatchStatus;

    @ManyToOne(() => Match, (match) => match.recordStatusMatches, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'match_matchkey' })
    match!: Match;

    constructor(partial?: Partial<RecordStatusMatch>) {
        if (partial) {
            Object.assign(this, partial);
        }
    }
}
